import copy,json,sys,unittest
from itertools import product
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from src.word_delta import admission,impact,count,certificate
from src.environment import game,policy
from src.feedback.runtime import ROOT,digest


class TestWord(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.old,cls.new,cls.left,cls.right,cls.scope,cls.sol,cls.change,cls.A,cls.B=certificate.bind()

    def test_actual_sparse_and_upper_bound(self):
        d=count.delta(self.A,self.B,4);self.assertTrue(count.verify(self.A,self.B,4,d))
        self.assertEqual((d['oldCount'],d['newCount'],d['addedDistinctWords']),(954,960,6))
        self.assertEqual([x['sum'] for x in d['terms']],[0,0,2,4])
        self.assertEqual((d['work']['newRecomputedStateCells'],d['work']['newReusedStateCells'],d['work']['newBackwardLabelTerms']),(14,22,52))
        b=certificate.bounds(self.old,self.left,d)
        self.assertEqual((b['oldOptimisticUpper'],b['oldUnknownSuffixUpperOnly'],b['newExactOnAdmittedDriver']),(974,20,960))
        self.assertEqual(self.change['work']['lower']['changedOfferFacts'],2)
        self.assertEqual(self.change['work']['upper']['reusedOfferFacts'],52)
        self.assertEqual(self.sol,self.new['solution']) # independent archived comparison, not issuer dependency

    def test_signed_net_and_insertions(self):
        # same source/target with different action names: equal cardinality
        # is not mutual inclusion and cannot assert no changed words.
        a={'initial':'x','actions':['a','b'],'edges':{'x':{'a':'x'}}}
        b={**a,'edges':{'x':{'b':'x'}}};d=count.delta(a,b,3)
        self.assertTrue(count.verify(a,b,3,d));self.assertEqual(d['netDelta'],0)
        self.assertFalse(d['insertionOnly']);self.assertIsNone(d['addedDistinctWords'])
        n={'initial':'x','actions':['a','b'],'edges':{'x':{'a':'x','b':'x'}}}
        for H in (0,1,2,4):
            z=count.delta(a,n,H);self.assertTrue(count.verify(a,n,H,z));self.assertEqual(z['addedDistinctWords'],2**H-1)
            self.assertEqual(sum(x['sum'] for x in z['terms']),2**H-1)
        # Mixed edge retargeting plus deletion/addition on distinct paths.
        a={'initial':'x','actions':['a','b'],'edges':{'x':{'a':'x','b':'y'},'y':{'a':'x'}}}
        b={**a,'edges':{'x':{'a':'y'},'y':{'a':'y','b':'x'}}}
        def words(g,H):
            out=set()
            for w in product(g['actions'],repeat=H):
                s=g['initial']
                for x in w:
                    if x not in g['edges'][s]:break
                    s=g['edges'][s][x]
                else:out.add(w)
            return out
        for H in range(6):
            x,y=words(a,H),words(b,H);z=count.delta(a,b,H)
            self.assertTrue(count.verify(a,b,H,z));self.assertEqual(z['netDelta'],len(y)-len(x))

    def test_nd_unknown_and_wrong_clock(self):
        a={'initial':'x','actions':['a'],'edges':{'x':{'a':['x','y']},'y':{}}}
        with self.assertRaisesRegex(ValueError,'NOT_DETERMINISTIC_TARGET'):count.delta(a,a,1)
        with self.assertRaisesRegex(ValueError,'NOT_QUALIFIED_PASS'):
            count.automaton(self.left,self.old['solution']['upper']['layers'][-1])
        with self.assertRaisesRegex(ValueError,'SCOPE_OR_AUTHORITY_CHANGED'):
            impact.update(self.left,{**self.right,'H':4},self.old['solution'])
        b=copy.deepcopy(self.right);b['required']['state_1']=['start-A']
        with self.assertRaisesRegex(ValueError,'SCOPE_OR_AUTHORITY_CHANGED'):
            impact.update(self.left,b,self.old['solution'])

    def test_nonvacuity_and_whole_carrier(self):
        old={'initial':'state_0','H':'all','actions':['a'],'rows':{'state_0':{'a':{'kind':'pass','to':'state_0'}}},'required':{'state_0':[]}}
        new={**old,'rows':{'state_0':{'a':{'kind':'bad','reason':'declared-loss'}}}}
        with self.assertRaisesRegex(ValueError,'NOT_WHOLE_CARRIER_CLOSED'):impact.update(old,new,game.solve(old))
        # Old invariant still safe after a formerly losing state is repaired,
        # but it is no longer greatest. Local whole-carrier shortcut refuses.
        old={'initial':'state_0','H':'all','actions':['a'],'rows':{'state_0':{'a':{'kind':'pass','to':'state_0'}},
              'state_1':{'a':{'kind':'bad','reason':'declared-loss'}}},'required':{'state_0':[],'state_1':[]}}
        new=copy.deepcopy(old);new['rows']['state_1']['a']={'kind':'pass','to':'state_1'}
        prior=game.solve(old);self.assertIsNone(policy._reachable(new,prior['lower']['layers'][-1])[1])
        self.assertNotEqual(prior['lower']['layers'][-1],game.solve(new)['lower']['layers'][-1])
        with self.assertRaisesRegex(ValueError,'NOT_WHOLE_CARRIER_REQUIRES_LOSS_RANKS'):impact.update(old,new,prior)

    def test_false_reuse_and_count_mutations(self):
        d=count.delta(self.A,self.B,4)
        for field,mut,reason in [('oldPrefix',lambda x:x[1].__setitem__('state_0',99),'OLD_COUNT_RECURRENCE'),
             ('newSuffix',lambda x:x[1].__setitem__('state_0',99),'UNSAFE_SUFFIX_REUSE'),
             ('suffixImpact',lambda x:x[0]['dirtyStates'].clear(),'IMPACT_PARTITION'),
             ('terms',lambda x:x[2]['terms'][0].__setitem__('sign',True),'DELTA_TERM')]:
            z=copy.deepcopy(d);mut(z[field])
            with self.assertRaisesRegex(ValueError,reason):count.verify(self.A,self.B,4,z)
        z=copy.deepcopy(d);z['addedDistinctWords']=0
        with self.assertRaisesRegex(ValueError,'LANGUAGE_INCLUSION'):count.verify(self.A,self.B,4,z)

    def test_resealed_scope_and_bound(self):
        p=json.loads((ROOT/'experiments/word-delta/receipts/proof.json').read_bytes())
        for k,v in [('mayPromoteLive',True),('scope',{**p['scope'],'clock':'different'})]:
            q={**p,k:v};q['seal']=digest({k:v for k,v in q.items() if k!='seal'})
            with self.assertRaisesRegex(ValueError,'SCOPE_DRIFT'):certificate.check_receipt(q)
        q=copy.deepcopy(p);q['inputs'][admission.LEDGER]='0'*64;q['seal']=digest({k:v for k,v in q.items() if k!='seal'})
        with self.assertRaisesRegex(ValueError,'SCOPE_DRIFT'):certificate.check_receipt(q)
        p['bounds']['oldUnknownSuffixUpperOnly']=0;p['seal']=digest({k:v for k,v in p.items() if k!='seal'})
        with self.assertRaisesRegex(ValueError,'BOUND_DIFFERS'):certificate.check_receipt(p)


if __name__=='__main__':unittest.main()

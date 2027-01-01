import copy,json,sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from src.strategy_rebind import certificate,fixture,local
from src.feedback.runtime import ROOT,digest


class TestStrategy(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.f,cls.scope,cls.old,cls.new,cls.ps=certificate.admitted()
        cls.prior=cls.ps['old'];cls.accepted=local.accept(cls.old,cls.prior);cls.tree=certificate.repaired_tree(cls.prior)

    def test_exact_local_repair_and_separate_lex(self):
        r=local.verify(self.old,self.prior,self.new,self.tree,self.accepted)
        self.assertEqual((r['oldWorstLower'],r['upper']['worst'],r['newTotalInterval']),(3,3,[9,11]))
        self.assertFalse(r['sameLexOptimum']);self.assertEqual(r['newLowerNodes'],0)
        self.assertEqual(r['newWork'],{'freshNodes':3,'freshRowTraversals':2,'freshLeafRows':2,'retainedChecks':2,'retainedSplitChecks':1})
        self.assertEqual(r['repaired'][0]['rows'],['B0','B1']);self.assertEqual(r['repaired'][0]['newReadFields'],['b'])
        self.assertEqual(r['oldReadFields'],['a','g']);self.assertEqual(r['newReadFields'],['a','b','g'])
        full=local.fresh_upper(self.new,self.tree);self.assertEqual(full['result'],r['upper'])
        self.assertEqual(full['work'],{'nodes':8,'rowTraversals':9,'leafRows':5})
        ref=certificate.reference();self.assertEqual((ref['worst'],ref['total'],ref['lowerNodes']),(3,11,17))

    def test_old_tree_and_uncovered_branch_fail(self):
        with self.assertRaisesRegex(ValueError,'UNQUALIFIED_LEAF'):
            local.verify(self.old,self.prior,self.new,self.prior['policy'],self.accepted)
        for branch in ('1','2'):
            t=copy.deepcopy(self.tree);del t['if'][branch]
            with self.assertRaisesRegex(ValueError,'BRANCH_COVERAGE'):local.verify(self.old,self.prior,self.new,t,self.accepted)
        t=copy.deepcopy(self.tree);del t['if']['1']['if']['1']
        with self.assertRaisesRegex(ValueError,'BRANCH_COVERAGE'):local.verify(self.old,self.prior,self.new,t,self.accepted)

    def test_polarities_and_future_family(self):
        r=certificate.controls(self.f,self.scope,self.old,self.prior,self.tree,self.accepted,self.ps)
        self.assertEqual((r['unknownD']['status'],r['unknownD']['minimumWorstInterval']),('UNKNOWN',[3,None]))
        self.assertEqual(r['refutedD']['status'],'NO_POLICY_IN_DECLARED_MENU');self.assertEqual(r['refutedD']['witness'],'B1')
        self.assertEqual(r['revokedB']['exclusions'],{'D':'B0','M':'B1'})
        h=certificate.local_bounds(self.old,self.new,self.prior)
        self.assertEqual([x['transferredHeadroom'] for x in h['children']],[0,2,2])
        self.assertEqual(h['futureSeparate'],{'B':{'cost':1,'common':[]},'C':{'cost':0,'common':['M']}})
        self.assertEqual((len(h['oldCores']),len(h['newCores'])),(3,6))

    def test_drift_and_reverse_not_authorized(self):
        mutations=[({**self.new,'qualification':'changing-cut'},'MUTABLE_OR_OPEN'),
                   ({**self.new,'binding':{**self.new['binding'],'clock':'different'}},'SCOPE_DRIFT'),
                   ({**self.new,'binding':{**self.new['binding'],'fixtureRef':'bad'}},'SCOPE_DRIFT'),
                   ({**self.new,'cost':{**self.new['cost'],'b':2}},'MENU_OR_PRICE_DRIFT'),
                   ({**self.new,'rows':self.new['rows'][:-1]},'DOMAIN_DRIFT')]
        for g,why in mutations:
            with self.assertRaisesRegex(ValueError,why):local.bind(self.old,g)
        g=copy.deepcopy(self.new);g['rows'][0]['obs']['g']=False
        with self.assertRaisesRegex(ValueError,'ROW_DRIFT'):local.bind(self.old,g)
        with self.assertRaisesRegex(ValueError,'NOT_STRENGTHENING'):local.bind(self.new,self.old)
        with self.assertRaisesRegex(ValueError,'SCOPE_DRIFT'):
            local.bind(self.old,fixture.game(self.f,self.scope,'new',revoked=True))

    def test_prior_token_and_selfseal_tamper(self):
        with self.assertRaisesRegex(ValueError,'UNCHECKED_OR_CHANGED_PRIOR'):
            local.verify(self.old,{**self.prior,'worst':2},self.new,self.tree,self.accepted)
        with self.assertRaisesRegex(ValueError,'UNCHECKED_OR_CHANGED_PRIOR'):
            local.verify(self.old,self.prior,self.new,self.tree,self.accepted.lower)
        p=json.loads((ROOT/'experiments/strategy-rebind/receipts/proof.json').read_bytes());p['result']['rebind']['sameLexOptimum']=True
        p['seal']=digest({k:v for k,v in p.items() if k!='seal'})
        with self.assertRaisesRegex(ValueError,'RESULT_DIFFERS'):certificate.check(p)
        p=json.loads((ROOT/'experiments/strategy-rebind/receipts/proof.json').read_bytes());p['mayPromoteLive']=True
        p['seal']=digest({k:v for k,v in p.items() if k!='seal'})
        with self.assertRaisesRegex(ValueError,'SCOPE_DRIFT'):certificate.check(p)


if __name__=='__main__':unittest.main()

import copy,json
from pathlib import Path
from unittest import TestCase,main
from src.assessment import entry,entry_v2,roster,typescript_calls as tc
from src.feedback.runtime import digest

ROOT=Path(__file__).resolve().parents[2]
BASE=ROOT/'experiments/assessment-typescript'
OLD=ROOT/'experiments/assessment-entry'
def req(n,base=BASE):return json.loads((base/'requests'/f'{n}.json').read_text())
def proof(n,base=BASE):return json.loads((base/'receipts'/f'{n}-proof.json').read_text())
def reseal(p):p['seal']=digest({k:v for k,v in p.items() if k!='seal'});return p


class TypedExtension(TestCase):
    @classmethod
    def setUpClass(cls):cls.p,cls.c=tc.load_provider()
    def eval(self,name):
        n=req(name)['nativeRequest'];r=tc.bind(n,self.p,self.c)
        hist=self.p['historical']['rows'] if n['source']['case']==tc.CASE_IDS[0] else []
        return roster.assess(n['requirement'],tc.ingest(r,hist))
    def test_exact_and_independent_counterexample(self):
        a=self.eval('typed-returns')
        self.assertEqual((a['primaryStatus'],a['counts']),('SAT',{'PASS':19}))
        b=self.eval('only-select-true')
        self.assertEqual((b['primaryStatus'],b['counts']),('UNSAT',{'PASS':15,'BAD':4}))
        self.assertTrue(all(z['evidenceClass']=='ARCHIVED_ISOLATED_NATIVE_RETURN' for z in b['qualifiedBadWitnesses']))
        self.assertTrue(all(z['outcome']['kind']=='RETURN' for z in b['classified']))
    def test_mixed_open_blocks_pass_but_not_bad(self):
        a=self.eval('mixed-accept')
        self.assertEqual((a['primaryStatus'],a['counts']),('UNKNOWN',{'PASS':1,'OPEN_SOURCE':2}))
        self.assertFalse(a['semanticRosterClosed'])
        self.assertTrue(all(g['qualifiedClockConsumed'] is None for g in a['frontier']))
        b=self.eval('mixed-refute')
        self.assertEqual((b['primaryStatus'],b['counts']),('UNSAT',{'BAD':1,'OPEN_SOURCE':2}))
        w=b['qualifiedBadWitnesses'][0]
        self.assertEqual(w['params'],{'tool':'select'})
        self.assertEqual(w['evidenceClass'],'CONDITIONAL_SOURCE_ONLY')
        self.assertEqual(w['completedClock'],1)
    def test_dom_open_never_fake_completion(self):
        a=self.eval('dom-open')
        self.assertEqual((a['primaryStatus'],a['counts']),('UNKNOWN',{'OPEN_SOURCE':1}))
        self.assertFalse(a['allDeclaredCompletionsQualified'])
        self.assertEqual(a['multiInvocationHorizon'],'NOT_QUALIFIED')
    def test_branch_and_exit_port_rejection(self):
        n=req('typed-returns')['nativeRequest'];r=tc.bind(n,self.p,self.c)
        bad=copy.deepcopy(r);bad['controlCoverage']['branches'][0]['pointRefs'].pop()
        with self.assertRaises(ValueError):tc.ingest(bad,[])
        bad=copy.deepcopy(r);bad['rows'][0]['outcome']={'kind':'RAISE','exception':{'type':'Error'}}
        with self.assertRaises(ValueError):tc.ingest(bad,[])
        r=tc.bind(req('mixed-accept')['nativeRequest'],self.p,self.c)
        bad=copy.deepcopy(r);bad['rows'][1]['exit']={'kind':'RETURN_TO_CALLER','completedBoundary':True}
        with self.assertRaises(ValueError):tc.ingest(bad,[])
    def test_cross_type_replay_and_descriptor(self):
        r=req('typed-returns');p=proof('typed-returns')
        self.assertEqual(p['typedScope']['parameterType'],tc.PARAM)
        self.assertNotEqual(p['typedScope']['registeredSourceReceipt'],
                            proof('python-typed-exits',OLD)['typedScope']['registeredSourceReceipt'])
        with self.assertRaisesRegex(ValueError,'ENTRY_UNREGISTERED_PROVIDER'):entry.issue(r)
        with self.assertRaisesRegex(ValueError,'ENTRY_V2_PROOF_SCOPE'):
            entry_v2.check(r,proof('python-typed-exits',OLD))
        p['nativeProof']=proof('python-typed-exits',OLD)['nativeProof']
        p['nativeProofRef']=digest(p['nativeProof']);reseal(p)
        with self.assertRaisesRegex(ValueError,'ENTRY_NATIVE_PROOF_SCOPE'):entry_v2.check(r,p)
        r['nativeRequest']['source']['provider']='ARCHIVED_PYTHON_QUALIFICATION'
        with self.assertRaisesRegex(ValueError,'ENTRY_V2_SOURCE_RECEIPT'):entry_v2.issue(r)
    def test_old_proofs_replay_byte_stable(self):
        for n in ('storybook-policy','python-typed-exits'):
            r=req(n,OLD);p=proof(n,OLD)
            self.assertEqual(entry_v2.check(r,p),entry.summary(p))
    def test_report_contract_and_resealed_fake(self):
        r=req('mixed-accept');p=proof('mixed-accept')
        self.assertEqual(entry_v2.check(r,p)['report']['primaryStatus'],'UNKNOWN')
        self.assertEqual(set(p['nativeReport']),set(proof('python-typed-exits',OLD)['nativeReport']))
        p['nativeReport']['primaryStatus']='SAT';reseal(p)
        with self.assertRaisesRegex(ValueError,'ENTRY_V2_PROOF_REPLAY'):entry_v2.check(r,p)


if __name__=='__main__':main()

import copy,json
from pathlib import Path
from unittest import TestCase,main
from src.assessment import cpp_methods as cp,method_roster as ro,entry,entry_catalog
from src.feedback.runtime import digest

ROOT=Path(__file__).resolve().parents[2];BASE=ROOT/'experiments/assessment-method'
OLD=ROOT/'experiments/assessment-entry';TS=ROOT/'experiments/assessment-typescript'
def req(n,base=BASE):return json.loads((base/'requests'/f'{n}.json').read_text())
def proof(n,base=BASE):return json.loads((base/'receipts'/f'{n}-proof.json').read_text())
def reseal(p):p['seal']=digest({k:v for k,v in p.items() if k!='seal'});return p


class MethodAssessment(TestCase):
    @classmethod
    def setUpClass(cls):cls.p,cls.c=cp.load_provider()
    def admitted(self,name):
        n=req(name)['nativeRequest'];r=cp.bind(n,self.p,self.c)
        history=self.p['historical']['rows'] if n['source']['case']==cp.CASE_IDS[0] else []
        return n,cp.ingest(r,history)
    def eval(self,name):
        n,r=self.admitted(name);return ro.assess(n['requirement'],r)
    def test_before_params_cells_and_ordered_effects(self):
        n,r=self.admitted('reader-count-preserved')
        self.assertEqual(len({json.dumps(x['params'],sort_keys=True) for x in r['rows']}),1)
        self.assertEqual(len(r['declaredPoints']),6)
        self.assertEqual(self.eval('reader-count-preserved')['counts'],{'PASS':6})
        self.assertEqual(self.eval('zero-clears-even-empty')['counts'],{'PASS':6})
        x=self.eval('never-write-empty')
        self.assertEqual((x['primaryStatus'],x['counts']),('UNSAT',{'PASS':5,'BAD':1}))
        w=x['qualifiedBadWitnesses'][0]
        self.assertEqual(w['before'],w['after'])
        self.assertEqual(w['journal'][1]['access'],'WRITE')
        self.assertEqual(w['journal'][1]['before'],w['journal'][1]['after'])
        self.assertEqual(w['effectEvidenceClass'],cp.EFFECT)
        self.assertEqual(w['evidenceClass'],'ARCHIVED_ISOLATED_NATIVE_PROJECTED_BEFORE_AFTER_RETURN')
    def test_mixed_and_publish_open(self):
        x=self.eval('mixed-accept')
        self.assertEqual((x['primaryStatus'],x['counts']),('UNKNOWN',{'PASS':1,'OPEN_SOURCE':1}))
        self.assertTrue(all(g['qualifiedClockConsumed'] is None for g in x['frontier']))
        y=self.eval('mixed-no-write')
        self.assertEqual((y['primaryStatus'],y['counts']),('UNSAT',{'BAD':1,'OPEN_SOURCE':1}))
        self.assertEqual(y['qualifiedBadWitnesses'][0]['evidenceClass'],'CONDITIONAL_SOURCE_ONLY')
        z=self.eval('publish-open')
        self.assertEqual((z['primaryStatus'],z['counts']),('UNKNOWN',{'OPEN_SOURCE':1}))
        self.assertFalse(z['allDeclaredCompletionsQualified'])
        self.assertEqual(z['multiInvocationHorizon'],'NOT_QUALIFIED')
    def test_duplicate_point_missing_observation_and_clock(self):
        n,r=self.admitted('reader-count-preserved')
        bad=copy.deepcopy(r);bad['rows'][1]['before']=bad['rows'][0]['before']
        with self.assertRaises(ValueError):ro.assess(n['requirement'],bad)
        req0=copy.deepcopy(n['requirement']);req0['clock']='SERIAL_FUNCTION_CALL_COMPLETION'
        with self.assertRaises(ValueError):ro.assess(req0,r)
        req0=copy.deepcopy(n['requirement']);req0['forbidden']=['eq',['read','choices','secret'],['lit',0]]
        with self.assertRaises(ValueError):ro.assess(req0,r)
        req0=copy.deepcopy(n['requirement']);req0['forbidden']=['eq',['read','outcome','journal',99,'access'],['lit','WRITE']]
        y=ro.assess(req0,r)
        self.assertEqual((y['primaryStatus'],y['counts']),('UNKNOWN',{'UNKNOWN_OBSERVATION':6}))
    def test_provider_branch_and_open_port(self):
        r=copy.deepcopy(cp.bind(req('reader-count-preserved')['nativeRequest'],self.p,self.c))
        r['controlCoverage']['branches'][0]['pointRefs'].pop()
        with self.assertRaises(ValueError):cp.ingest(r,[])
        r=copy.deepcopy(cp.bind(req('mixed-accept')['nativeRequest'],self.p,self.c))
        r['rows'][1]['after']={'readerCount':3,'retiredNonempty':True}
        with self.assertRaises(ValueError):cp.ingest(r,[])
    def test_cross_language_receipt_and_unregistered_rust(self):
        r=req('zero-clears-even-empty');p=proof('zero-clears-even-empty')
        self.assertEqual(p['typedScope']['clock'],ro.CLOCK)
        with self.assertRaisesRegex(ValueError,'CATALOG_METHOD_PROOF_SCOPE'):
            entry_catalog.check(r,proof('typed-returns',TS))
        p['nativeProof']=proof('typed-returns',TS)['nativeProof'];p['nativeProofRef']=digest(p['nativeProof']);reseal(p)
        with self.assertRaisesRegex(ValueError,'ENTRY_NATIVE_PROOF_SCOPE'):entry_catalog.check(r,p)
        r['provider']='RUST_LOOKUP_OBLIGATIONS'
        with self.assertRaisesRegex(ValueError,'ENTRY_UNREGISTERED_PROVIDER'):entry_catalog.issue(r)
    def test_old_providers_keep_exact_receipts(self):
        for n,base in [('storybook-policy',OLD),('python-typed-exits',OLD),('typed-returns',TS)]:
            p=proof(n,base);self.assertEqual(entry_catalog.check(req(n,base),p),entry.summary(p))
    def test_resealed_report_rejected(self):
        r=req('mixed-accept');p=proof('mixed-accept')
        self.assertEqual(entry_catalog.check(r,p)['report']['primaryStatus'],'UNKNOWN')
        p['nativeReport']['primaryStatus']='SAT';reseal(p)
        with self.assertRaisesRegex(ValueError,'CATALOG_METHOD_PROOF_REPLAY'):entry_catalog.check(r,p)


if __name__=='__main__':main()

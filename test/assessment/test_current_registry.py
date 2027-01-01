"""Focused registry independence and actual-source archived-byte controls.
All drift/registry tests are in disposable directories, not the real apps or
live registry. The owner still independently checks source bytes and receipt.
"""
import unittest,tempfile,json
from pathlib import Path
from unittest.mock import patch
from copy import deepcopy
from src.assessment import current_registry as reg,raw_python as py,raw_ts as ts
from src.feedback.runtime import ROOT,canonical,digest,sha

P='PYTHON_CURRENT_RAW_CALL';T='TYPESCRIPT_CURRENT_RAW_CALL'
B=ROOT/'experiments/assessment-current';OLD=ROOT/'experiments/assessment-active'

def read(p):return json.loads(p.read_bytes())

class Current(unittest.TestCase):
    def setUp(self):
        self.dir=tempfile.TemporaryDirectory(prefix='sbs-current-registry-')
        self.addCleanup(self.dir.cleanup)
        self.root=Path(self.dir.name);self.registry=self.root/reg.DIRECTORY
        self.registry.mkdir(parents=True)
        self.wp=self.root/'py';self.pt=self.wp/py.SOURCE
        self.pt.parent.mkdir(parents=True)
        self.pt.write_bytes((ROOT/'experiments/python-qualification/archive/research_dng.py.txt').read_bytes())
        self.wt=self.root/'ts';self.tt=self.wt/ts.SOURCE
        self.tt.parent.mkdir(parents=True)
        self.tt.write_bytes((ROOT/'experiments/typescript-qualification/archive/tools.ts.txt').read_bytes())
    def add(self,provider):
        name=provider+'.json';(self.registry/name).write_bytes((ROOT/reg.DIRECTORY/name).read_bytes())
    def check_python(self,key,owner=py):
        q=read(B/'requests'/f'assess-{key}.json')
        r=B/'receipts'/f'qualification-{key}.json'
        p=read(B/'receipts'/f'proof-{key}.json')
        return owner.check(str(self.wp),q,r,p)
    def check_ts(self,owner=ts):
        return owner.check(str(self.wt),read(OLD/'requests/selection-contract.json'),OLD/'receipts/qualification-eight.json',
                           read(OLD/'receipts/selection-contract-proof.json'))

    def test_growth_and_exact_old_owner(self):
        self.add(T)
        with patch.object(reg,'ROOT',self.root):
            before=reg.inventory();old=self.check_ts(reg.select(T))
            self.assertEqual(before['status'],'DESCRIPTOR_IDENTITIES_ONLY')
            self.assertEqual(before['providers'][0]['status'],'NOT_REGISTERED')
            with self.assertRaisesRegex(ValueError,'CURRENT_UNREGISTERED_PROVIDER'):reg.select(P)
            self.add(P)
            after=reg.inventory();new=self.check_ts(reg.select(T))
            self.assertEqual(after['status'],'DESCRIPTOR_IDENTITIES_ONLY')
            self.assertEqual(new,old)
            self.assertEqual(new,read(OLD/'receipts/selection-contract-report.json'))
            self.assertTrue(reg.select(P) is py)

    def test_sibling_drift_not_a_target_dependency(self):
        self.add(T);self.add(P)
        with patch.object(reg,'ROOT',self.root):
            before=self.check_ts(reg.select(T))
            (self.registry/(P+'.json')).write_text('{"id":"'+P+'"}')
            self.assertEqual(reg.inventory()['status'],'INVALID')
            with self.assertRaisesRegex(ValueError,'CURRENT_DESCRIPTOR_DRIFT'):reg.select(P)
            self.assertEqual(self.check_ts(reg.select(T)),before)
            self.add(P);(self.registry/(T+'.json')).write_text('{}')
            self.assertEqual(reg.inventory()['status'],'INVALID')
            self.assertEqual(self.check_python('orientation-six',reg.select(P)),read(B/'receipts/report-orientation-six.json'))
            with self.assertRaisesRegex(ValueError,'CURRENT_DESCRIPTOR_DRIFT'):reg.select(T)

    def test_unknown_alias_and_duplicates(self):
        self.add(T);self.add(P)
        b=(self.registry/(T+'.json')).read_bytes();(self.registry/'alias.json').write_bytes(b)
        with patch.object(reg,'ROOT',self.root):
            self.assertEqual(reg.inventory()['status'],'INVALID')
            self.assertEqual(reg.inventory()['unexpectedEntries'],['alias.json'])
            with self.assertRaisesRegex(ValueError,'CURRENT_UNREGISTERED_PROVIDER'):reg.select('alias')
            with self.assertRaisesRegex(ValueError,'CURRENT_UNREGISTERED_PROVIDER'):reg.select('../'+T)
            # Duplicated fields in a selected descriptor cannot inherit trust.
            (self.registry/(T+'.json')).write_bytes(b.replace(b'"id":',b'"id":"duplicate","id":',1))
            with self.assertRaisesRegex(ValueError,'CURRENT_DESCRIPTOR_DRIFT'):reg.select(T)

    def test_current_raw_exit_rosters(self):
        cases={'orientation-six':('SAT',{'PASS':6}),'return-one':('SAT',{'PASS':1}),
               'raise-one':('UNSAT',{'BAD':1}),'matrix-open':('UNKNOWN',{'OPEN_SOURCE':1})}
        for k,(status,counts) in cases.items():
            with self.subTest(k=k):
                r=self.check_python(k)
                self.assertEqual(r,read(B/'receipts'/f'report-{k}.json'))
                self.assertEqual((r['report']['primaryStatus'],r['report']['stages'][0]['monitor']['counts']),(status,counts))
                self.assertFalse(r['mayPromoteLive'])
                proof=read(B/'receipts'/f'proof-{k}.json')
                self.assertEqual(proof['qualificationRechecksInThisIssue'],1)
                self.assertTrue(all(x['historicalEvidence'] is None for x in proof['qualifiedRoster']['rows']))
                self.assertNotIn('scripts/sbs_current.py',proof['tools'])
                self.assertNotIn(reg.DIRECTORY+'/'+T+'.json',proof['tools'])
                if k in ('return-one','raise-one'):
                    branches=proof['sourceQualification']['relation']['controlCoverage']['branches']
                    self.assertEqual([(b['pointRefs'],b['status']) for b in branches if not b['pointRefs']],
                                     [([], 'NO_POINTS_IN_EXACT_DECLARED_DOMAIN_NOT_GLOBAL_UNREACHABILITY')])
                    self.assertEqual(branches,r['report']['stages'][0]['sourceRelation']['semanticBranchRoster']['branches'])
                if k=='matrix-open':
                    self.assertIsNone(proof['qualifiedRoster']['rows'][0]['completedClock'])

    def test_explicit_source_drift_and_forged_branch(self):
        req=read(B/'requests/assess-return-one.json');q=req['qualificationRequest']
        rc=B/'receipts/qualification-return-one.json'
        old=self.pt.read_bytes();self.pt.write_bytes(old+b'\n# disposable change\n')
        with self.assertRaisesRegex(ValueError,'CURRENT_PY_SOURCE_DRIFT'):py.issue(str(self.wp),req,rc)
        q['source']['sha256']=sha(self.pt.read_bytes())
        with self.assertRaisesRegex(ValueError,'CURRENT_PY_RECEIPT_SCOPE'):py.issue(str(self.wp),req,rc)
        self.pt.write_bytes(old)
        req=read(B/'requests/assess-return-one.json')
        fake=read(rc);b=fake['relation']['controlCoverage']['branches'][0]
        self.assertEqual(b['pointRefs'],[])
        # False branch coverage self-seal cannot replace independent source proof.
        b['status']='QUALIFIED_ALL_MATCHING_DECLARED_POINTS'
        fake['seal']=digest({k:v for k,v in fake.items() if k!='seal'})
        f=self.root/'fake.json';f.write_text(canonical(fake))
        with self.assertRaisesRegex(ValueError,'CURRENT_PY_QUALIFICATION_REJECTED'):py.issue(str(self.wp),req,f)

    def test_caller_cross_provider_and_empty_partition(self):
        req=read(B/'requests/assess-return-one.json');q=req['qualificationRequest']
        for vals in ([True],[0.0],[2**53],[],[0,0]):
            x=deepcopy(q);x['caller']['values']=vals
            with self.assertRaisesRegex(ValueError,'CURRENT_PY_CALLER_SCOPE'):py.source_request(x,self.pt.read_bytes())
        with self.assertRaisesRegex(ValueError,'CURRENT_PY_ASSESS_REQUEST'):
            py.issue(str(self.wp),read(OLD/'requests/selection-contract.json'),OLD/'receipts/qualification-eight.json')
        with self.assertRaisesRegex(ValueError,'CURRENT_PY_RECEIPT_SCOPE'):
            py.issue(str(self.wp),req,OLD/'receipts/qualification-eight.json')
        r=deepcopy(read(B/'receipts/qualification-return-one.json')['relation'])
        r['controlCoverage']['branches'][1]['pointRefs']=[]
        with self.assertRaisesRegex(ValueError,'CURRENT_PY_BRANCH_PORT'):py.ingest_checked(r)

    def test_selected_owner_descriptor_pinned(self):
        # Registry is deliberately not authority. Independent owner still
        # checks its canonical selected descriptor in its own source root.
        self.add(P)
        with patch.object(py,'ROOT',self.root):
            self.assertEqual(py.descriptor()['id'],P)
            (self.registry/(P+'.json')).write_text('{}')
            with self.assertRaisesRegex(ValueError,'CURRENT_PY_DESCRIPTOR_DRIFT'):py.descriptor()

if __name__=='__main__':unittest.main()

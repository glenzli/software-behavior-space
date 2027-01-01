import copy,json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase,main
from unittest.mock import patch
from src.assessment import raw_ts
from src.feedback.runtime import digest,canonical,sha

ROOT=Path(__file__).resolve().parents[2];BASE=ROOT/'experiments/assessment-active'
ARCHIVE=ROOT/'experiments/typescript-qualification/archive/tools.ts.txt'
def request(n):return json.loads((BASE/'requests'/f'{n}.json').read_text())
def proof(n):return json.loads((BASE/'receipts'/f'{n}-proof.json').read_text())
def receipt(n):return str(BASE/'receipts'/f'qualification-{n}.json')
def reseal(p):p['seal']=digest({k:v for k,v in p.items() if k!='seal'});return p


class ActiveSourceBridge(TestCase):
    def setUp(self):
        self.temp=TemporaryDirectory(prefix='sbs-active-fixture-')
        self.addCleanup(self.temp.cleanup);self.workspace=self.temp.name
        self.source=Path(self.workspace)/raw_ts.SOURCE;self.source.parent.mkdir(parents=True)
        self.source.write_bytes(ARCHIVE.read_bytes())
    def test_real_raw_scope_one_check_and_no_history(self):
        r=request('selection-contract')
        with patch('src.assessment.raw_ts.native_call',wraps=raw_ts.native_call) as spy:
            p=raw_ts.issue(self.workspace,r,receipt('eight'))
            self.assertEqual(spy.call_count,1)
            self.assertIsNotNone(spy.call_args.args[2])
        self.assertEqual(p,proof('selection-contract'))
        self.assertEqual(p['report']['primaryStatus'],'SAT')
        self.assertTrue(all(x['evidenceClass']=='CONDITIONAL_SOURCE_ONLY' for x in p['qualifiedRoster']['rows']))
        self.assertTrue(all(x['historicalEvidence'] is None for x in p['qualifiedRoster']['rows']))
        self.assertFalse(p['report']['stages'][0]['sourceRelation']['historicalEvidenceImported'])
    def test_independent_requirement_and_mixed_open(self):
        for n,r,status,counts in [('mask-not-selection','eight','UNSAT',{'BAD':1,'PASS':7}),
                                  ('mixed-accept','mixed','UNKNOWN',{'PASS':1,'OPEN_SOURCE':2})]:
            x=raw_ts.issue(self.workspace,request(n),receipt(r))
            self.assertEqual(x['report']['primaryStatus'],status)
            self.assertEqual(x['report']['stages'][0]['monitor']['counts'],counts)
            self.assertEqual(x,proof(n))
        x=proof('mixed-accept')
        self.assertTrue(all(c['completedClock'] is None for c in x['qualifiedRoster']['rows'] if c['status']=='OPEN'))
    def test_wrong_scope_and_entry_fail_closed(self):
        q=request('selection-contract');q['qualificationRequest']['caller']['id']='different-caller'
        with self.assertRaisesRegex(ValueError,'ACTIVE_RECEIPT_SCOPE'):raw_ts.issue(self.workspace,q,receipt('eight'))
        q=request('selection-contract');q['qualificationRequest']['entry']='textInput'
        with self.assertRaisesRegex(ValueError,'ACTIVE_SOURCE_REQUEST'):raw_ts.issue(self.workspace,q,receipt('eight'))
        q=request('selection-contract');q['qualificationRequest']['source']['file']='other.ts'
        with self.assertRaisesRegex(ValueError,'ACTIVE_SOURCE_SCOPE'):raw_ts.issue(self.workspace,q,receipt('eight'))
    def test_stale_scope_after_source_change(self):
        self.source.write_bytes(self.source.read_bytes()+b'\n')
        q=request('selection-contract')
        with self.assertRaisesRegex(ValueError,'ACTIVE_SOURCE_DRIFT'):raw_ts.issue(self.workspace,q,receipt('eight'))
        q['qualificationRequest']['source']['sha256']=sha(self.source.read_bytes())
        with self.assertRaisesRegex(ValueError,'ACTIVE_RECEIPT_SCOPE'):raw_ts.issue(self.workspace,q,receipt('eight'))
    def test_resealed_false_source_receipt_rejected_by_native_checker(self):
        p=json.loads(Path(receipt('eight')).read_text());p['relation']['rows'][0]['outcome']['value']=True
        reseal(p);f=Path(self.workspace)/'forged.json';f.write_text(canonical(p))
        with self.assertRaisesRegex(ValueError,'ACTIVE_QUALIFICATION_REJECTED'):
            raw_ts.issue(self.workspace,request('selection-contract'),str(f))
    def test_resealed_assessment_false_report_and_explicit_check(self):
        r=request('selection-contract');p=proof('selection-contract')
        self.assertTrue(raw_ts.check(self.workspace,r,receipt('eight'),p)['checked'])
        p['report']['primaryStatus']='UNSAT';reseal(p)
        with self.assertRaisesRegex(ValueError,'ACTIVE_PROOF_REPLAY'):raw_ts.check(self.workspace,r,receipt('eight'),p)


if __name__=='__main__':main()

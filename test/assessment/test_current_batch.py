"""Focused controls: one checked source/clock/receipt only, no shared writes."""
import json,tempfile,unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch
from src.feedback.runtime import ROOT,digest,canonical
from src.assessment import current_batch as cb,raw_ts as ts,raw_python as py,roster

B=ROOT/'experiments/assessment-batch'
A=ROOT/'experiments/assessment-active';C=ROOT/'experiments/assessment-current'
def read(p):return json.loads(p.read_bytes())

class Batch(unittest.TestCase):
    def setUp(self):
        self.t=tempfile.TemporaryDirectory(prefix='sbs-current-batch-test-');self.addCleanup(self.t.cleanup)
        self.base=Path(self.t.name);self.wt=self.base/'ts';self.wp=self.base/'py'
        self.pt=self.wt/ts.SOURCE;self.pp=self.wp/py.SOURCE
        self.pt.parent.mkdir(parents=True);self.pp.parent.mkdir(parents=True)
        self.pt.write_bytes((ROOT/'experiments/typescript-qualification/archive/tools.ts.txt').read_bytes())
        self.pp.write_bytes((ROOT/'experiments/python-qualification/archive/research_dng.py.txt').read_bytes())
        self.qt=A/'receipts/qualification-eight.json';self.qm=A/'receipts/qualification-mixed.json'
        self.qp=C/'receipts/qualification-orientation-six.json'
        self.rt=read(B/'requests/ts-two.json');self.rp=read(B/'requests/python-three.json')
        self.ct=read(B/'receipts/ts-two-proof.json');self.cp=read(B/'receipts/python-three-proof.json')

    def test_one_qualification_all_independent_results(self):
        with patch.object(py,'native_call',wraps=py.native_call) as q,patch.object(py,'ingest_checked',wraps=py.ingest_checked) as ing,patch.object(roster,'assess',wraps=roster.assess) as mon:
            r=cb.check(str(self.wp),self.rp,self.qp,self.cp)
        self.assertEqual((q.call_count,ing.call_count,mon.call_count),(1,1,3))
        self.assertEqual(r,read(B/'receipts/python-three-report.json'))
        self.assertEqual([x['result']['primaryStatus'] for x in r['requirements']],['SAT','UNSAT','UNKNOWN'])
        self.assertEqual(r['requirements'][2]['result']['counts'],{'PASS':3,'UNKNOWN_OBSERVATION':3})
        self.assertTrue(all(g['qualifiedClockConsumed']==1 for g in r['requirements'][2]['result']['frontier']))
        self.assertEqual(self.cp['qualificationRechecksInThisIssue'],1)
        self.assertFalse(self.cp['crossTransactionReuse'])
        self.assertNotIn('scripts/sbs_current.py',self.cp['tools'])
        self.assertNotIn('src/assessment/providers/TYPESCRIPT_CURRENT_RAW_CALL.json',self.cp['tools'])

    def test_open_does_not_filter_or_gain_clock(self):
        req=read(B/'requests/ts-mixed-two.json');candidate=read(B/'receipts/ts-mixed-two-proof.json')
        with patch.object(ts,'native_call',wraps=ts.native_call) as q:
            r=cb.check(str(self.wt),req,self.qm,candidate)
        self.assertEqual(q.call_count,1)
        self.assertEqual(r,read(B/'receipts/ts-mixed-two-report.json'))
        self.assertEqual([x['result']['primaryStatus'] for x in r['requirements']],['UNKNOWN','UNSAT'])
        for x in r['requirements']:
            self.assertEqual(x['result']['counts']['OPEN_SOURCE'],2)
            for item in x['result']['classified']:
                if item['classification']=='OPEN_SOURCE':self.assertIsNone(item['completedClock'])
            self.assertTrue(all(not g['actualProbeAuthorized'] for g in x['result']['frontier']))

    def test_request_binding_duplicate_and_observation(self):
        for req in ([],[self.rt['requirements'][0]],self.rt['requirements']*5):
            r={**self.rt,'requirements':req}
            with self.assertRaisesRegex(ValueError,'CURRENT_BATCH_REQUEST'):cb.issue(str(self.wt),r,self.qt)
        r={**self.rt,'requirements':[self.rt['requirements'][0]]*2}
        with self.assertRaisesRegex(ValueError,'CURRENT_BATCH_DUPLICATE_REQUIREMENT'):cb.issue(str(self.wt),r,self.qt)
        r=deepcopy(self.rt);r['requirements'][1]['clock']='SERIAL_METHOD_COMPLETION'
        with self.assertRaisesRegex(ValueError,'ROSTER_REQUIREMENT'):cb.issue(str(self.wt),r,self.qt)
        r=deepcopy(self.rt);r['requirements'][1]['forbidden']=['eq',['read','before','x'],['lit',0]]
        with self.assertRaisesRegex(ValueError,'ROSTER_READ_NOT_QUALIFIED'):cb.issue(str(self.wt),r,self.qt)
        r=deepcopy(self.rt);r['requirements'].reverse()
        with self.assertRaisesRegex(ValueError,'CURRENT_BATCH_PROOF_SCOPE'):cb.check(str(self.wt),r,self.qt,self.ct)

    def test_cross_scope_and_self_seal(self):
        r=deepcopy(self.rt);r['qualificationRequest']['caller']['id']+='-other'
        with self.assertRaisesRegex(ValueError,'ACTIVE_RECEIPT_SCOPE'):cb.issue(str(self.wt),r,self.qt)
        with self.assertRaisesRegex(ValueError,'ACTIVE_RECEIPT_SCOPE'):cb.issue(str(self.wt),self.rt,self.qm)
        with self.assertRaisesRegex(ValueError,'ACTIVE_RECEIPT_SCOPE'):cb.issue(str(self.wt),self.rt,self.qp)
        bad=deepcopy(self.ct);bad['requirements'][1]['result']['primaryStatus']='SAT'
        bad['seal']=digest({k:v for k,v in bad.items() if k!='seal'})
        with self.assertRaisesRegex(ValueError,'CURRENT_BATCH_PROOF_REPLAY'):cb.check(str(self.wt),self.rt,self.qt,bad)

    def test_source_drift_during_transaction(self):
        original=roster.assess;old=self.pt.read_bytes()
        def drift(req,rr):
            out=original(req,rr);self.pt.write_bytes(old+b'\n// private drift\n');return out
        with patch.object(roster,'assess',side_effect=drift):
            with self.assertRaisesRegex(ValueError,'CURRENT_BATCH_SOURCE_OR_TOOL_DRIFT'):cb.issue(str(self.wt),self.rt,self.qt)
        self.pt.write_bytes(old)

    def test_receipt_drift_and_roster_mutation(self):
        q=self.base/'receipt.json';q.write_bytes(self.qt.read_bytes())
        original=roster.assess
        def drift(req,rr):
            out=original(req,rr);q.write_bytes(b'{}');return out
        with patch.object(roster,'assess',side_effect=drift):
            with self.assertRaisesRegex(ValueError,'CURRENT_BATCH_SOURCE_OR_TOOL_DRIFT'):cb.issue(str(self.wt),self.rt,q)
        def mutate(req,rr):
            out=original(req,rr);rr['semanticRosterClosed']=not rr['semanticRosterClosed'];return out
        with patch.object(roster,'assess',side_effect=mutate):
            with self.assertRaisesRegex(ValueError,'CURRENT_BATCH_ROSTER_MUTATION'):cb.issue(str(self.wt),self.rt,self.qt)

    def test_issue_replay_share_utf8_document_budget(self):
        probe={'text':'含多字节'}
        n=len(canonical(probe).encode('utf-8'))+1
        with patch.object(cb,'PROOF_DOCUMENT_LIMIT',n):
            self.assertEqual(cb.bounded_proof(probe),probe)
        with patch.object(cb,'PROOF_DOCUMENT_LIMIT',n-1):
            with self.assertRaisesRegex(ValueError,'CURRENT_BATCH_PROOF_SIZE'):cb.bounded_proof(probe)
        # Reduced budget, actual small raw relation. No giant input/compute.
        with patch.object(cb,'PROOF_DOCUMENT_LIMIT',1024):
            with self.assertRaisesRegex(ValueError,'CURRENT_BATCH_PROOF_SIZE'):
                cb.issue(str(self.wt),self.rt,self.qt)

    def test_original_owner_direct_check_still_exact(self):
        c=read(A/'receipts/selection-contract-proof.json');r=read(A/'requests/selection-contract.json')
        self.assertEqual(ts.check(str(self.wt),r,self.qt,c),read(A/'receipts/selection-contract-report.json'))

if __name__=='__main__':unittest.main()

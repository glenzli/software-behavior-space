"""Explicit reissue tests: actual static checkers, only disposable source edits."""
import unittest,tempfile,json
from pathlib import Path
from copy import deepcopy
from unittest.mock import patch
from src.feedback.runtime import ROOT,digest,canonical
from src.assessment import current_reissue as cr,raw_ts,raw_python

M=ROOT/'experiments/assessment-maintenance'; A=ROOT/'experiments/assessment-active'
C=ROOT/'experiments/assessment-current';B=ROOT/'experiments/assessment-batch';E=ROOT/'experiments/assessment-reissue'
def read(p):return json.loads(p.read_bytes())

class Reissue(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='sbs-reissue-test-');self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)
        ts=(ROOT/'experiments/typescript-qualification/archive/tools.ts.txt').read_bytes()
        py=(ROOT/'experiments/python-qualification/archive/research_dng.py.txt').read_bytes()
        self.old=self.root/'paint-old';self.new=self.root/'paint-new';self.alt=self.root/'paint-alternate'
        self.op=self.root/'paint-open';self.po=self.root/'python-old';self.pn=self.root/'python-new'
        changed=ts.replace(b"tool === 'mask' || isImageSelectionTool(tool)",b"tool === 'brush' || isImageSelectionTool(tool)")
        opened=ts.replace(b"return tool === 'select' || tool === 'lasso' || tool === 'mask' || isImageSelectionTool(tool);",b"return Boolean(tool);")
        for w,s,b in ((self.old,raw_ts.SOURCE,ts),(self.new,raw_ts.SOURCE,changed),(self.alt,raw_ts.SOURCE,changed),(self.op,raw_ts.SOURCE,opened),
                      (self.po,raw_python.SOURCE,py),(self.pn,raw_python.SOURCE,py.replace(b"mapping = {0: 1, 3: 3, 5: 8, 6: 6}",b"mapping = {0: 2, 3: 3, 5: 8, 6: 6}"))):
            p=w/s;p.parent.mkdir(parents=True);p.write_bytes(b)
        self.record=read(M/'receipts/paint-original-record.json')
        self.oldargs=(self.record,str(self.old),A/'requests/selection-contract.json',A/'receipts/qualification-eight.json',A/'receipts/selection-contract-proof.json')
        self.args=(*self.oldargs,str(self.new))
        self.pyargs=(read(M/'receipts/python-batch-original-record.json'),str(self.po),B/'requests/python-three.json',C/'receipts/qualification-orientation-six.json',B/'receipts/python-three-proof.json',str(self.pn))

    def test_plan_only_old_check_original_order(self):
        with patch.object(raw_ts,'native_call',wraps=raw_ts.native_call) as n:
            plan=cr.plan(*self.args)
        self.assertEqual(n.call_count,1)
        req=deepcopy(plan['newAssessmentRequest'])
        req['qualificationRequest']['source']['sha256']=self.record['inputs']['sourceSHA']
        self.assertEqual(req,read(A/'requests/selection-contract.json'))
        self.assertEqual(plan['originalCarrier'],self.record['originalCarrier'])
        self.assertTrue(plan['originalProofRechecked']);self.assertFalse(plan['newQualificationPerformed'])
        self.assertFalse(plan['newProofIssued']);self.assertFalse(plan['actualProbeExecuted'])

    def test_explicit_single_to_original_carrier(self):
        plan=cr.plan(*self.args)
        with patch.object(raw_ts,'native_call',wraps=raw_ts.native_call) as n:
            out=cr.execute(*self.args,approved_plan=plan)
        self.assertEqual(n.call_count,4)
        self.assertEqual(out['newAssessmentProof'],read(A/'controls/changed-source-proof.json'))
        self.assertEqual(out['comparison'],read(E/'receipts/paint-bundle.json')['comparison'])
        self.assertEqual(out['comparison']['requirements'][0]['currentOriginalCarrierStatus'],'UNSAT')
        self.assertEqual(out['comparison']['memberCounts'],{'original':8,'current':8,'common':8,'added':0,'removed':0})
        self.assertFalse(out['catalogMutation']);self.assertFalse(out['externalActionExecuted'])
        self.assertLessEqual(len((canonical(out)+'\n').encode()),cr.cm.LIMIT)

    def test_batch_keeps_all_original_requirements(self):
        with patch.object(raw_python,'native_call',wraps=raw_python.native_call) as n:
            out=cr.execute(*self.pyargs)
        self.assertEqual(n.call_count,4)
        self.assertEqual(out['newAssessmentProof'],read(M/'receipts/proof-changed-python-batch.json'))
        self.assertEqual(out['comparison'],read(E/'receipts/python-batch-bundle.json')['comparison'])
        self.assertEqual([r['currentOriginalCarrierStatus'] for r in out['comparison']['requirements']],['UNSAT','UNSAT','UNKNOWN'])
        req=out['plan']['newAssessmentRequest']
        self.assertEqual(req['requirements'],read(B/'requests/python-three.json')['requirements'])
        self.assertEqual(len(out['comparison']['requirements'][2]['unmatchedQualificationOrObservation']),3)

    def test_unsupported_new_source_explicit_unknown(self):
        out=cr.execute(*self.oldargs,str(self.op))
        self.assertEqual(out['comparison'],read(E/'receipts/paint-open-bundle.json')['comparison'])
        result=out['comparison']['requirements'][0]
        self.assertEqual(result['currentOriginalCarrierStatus'],'UNKNOWN')
        self.assertEqual(len(result['unmatchedQualificationOrObservation']),8)
        self.assertEqual(result['currentCounts'],{'OPEN_SOURCE':8})
        self.assertTrue(all(x['new']['completedClock'] is None for x in result['unmatchedQualificationOrObservation']))

    def test_approved_plan_binds_root_and_source_bytes(self):
        plan=cr.plan(*self.args)
        with patch.object(raw_ts,'qualify',side_effect=AssertionError('no new qualification on rejected plan')):
            with self.assertRaisesRegex(ValueError,'REISSUE_APPROVED_PLAN_MISMATCH'):
                cr.execute(*self.oldargs,str(self.alt),approved_plan=plan)
            p=self.new/raw_ts.SOURCE;old=p.read_bytes();p.write_bytes(old+b'\n// disposable changed after plan\n')
            with self.assertRaisesRegex(ValueError,'REISSUE_APPROVED_PLAN_MISMATCH'):
                cr.execute(*self.args,approved_plan=plan)
            p.write_bytes(old)
            # Same root and bytes: re-self-sealing a consistently narrowed
            # proposed new request still cannot replace original caller.
            altered=deepcopy(plan)
            altered['newAssessmentRequest']['qualificationRequest']['caller']['values']=['select']
            altered['newQualificationRequest']['caller']['values']=['select']
            altered['seal']=digest({k:v for k,v in altered.items() if k!='seal'})
            with self.assertRaisesRegex(ValueError,'REISSUE_APPROVED_PLAN_MISMATCH'):
                cr.execute(*self.args,approved_plan=altered)

    def test_original_record_must_independently_replay(self):
        fake=deepcopy(self.record);fake['originalCarrier']=[{'tool':'select'}]
        fake['seal']=digest({k:v for k,v in fake.items() if k!='seal'})
        with self.assertRaisesRegex(ValueError,'MAINTENANCE_RECORD_REPLAY'):
            cr.plan(fake,*self.args[1:])
        p=self.old/raw_ts.SOURCE;p.write_bytes(p.read_bytes()+b'\n// lost original\n')
        with self.assertRaisesRegex(ValueError,'ACTIVE_SOURCE_DRIFT'):cr.plan(*self.args)

    def test_new_source_and_receipt_drift_fail_closed(self):
        qualify=raw_ts.qualify
        def drift_source(w,q):
            p=Path(w)/raw_ts.SOURCE;p.write_bytes(p.read_bytes()+b'\n// transient test drift\n')
            return qualify(w,q)
        p=self.new/raw_ts.SOURCE;b=p.read_bytes()
        with patch.object(raw_ts,'qualify',side_effect=drift_source):
            with self.assertRaisesRegex(ValueError,'ACTIVE_SOURCE_DRIFT'):cr.execute(*self.args)
        p.write_bytes(b)
        issue=raw_ts.issue
        def drift_receipt(w,r,receipt):
            proof=issue(w,r,receipt)
            # Only change the new transaction's temporary receipt. Never
            # mutate the original caller's archived proof or qualifier file.
            f=Path(receipt)
            if f.parent.name.startswith('sbs-current-reissue-'):
                f.write_bytes(b'{}')
            return proof
        with patch.object(raw_ts,'issue',side_effect=drift_receipt):
            with self.assertRaisesRegex(ValueError,'ACTIVE_RECEIPT_SCOPE'):cr.execute(*self.args)

    def test_bundle_reseal_and_utf8_budget(self):
        out=cr.execute(*self.args)
        fake=deepcopy(out);fake['comparison']['requirements'][0]['currentOriginalCarrierStatus']='SAT'
        fake['seal']=digest({k:v for k,v in fake.items() if k!='seal'})
        with self.assertRaisesRegex(ValueError,'REISSUE_BUNDLE_REPLAY'):cr.check(*self.args,fake)
        doc={'x':'多字节'};n=len((canonical(doc)+'\n').encode('utf-8'));p=self.root/'bounded.json'
        cr.write_bounded(p,doc,n);self.assertEqual(len(p.read_bytes()),n)
        with self.assertRaisesRegex(ValueError,'REISSUE_DOCUMENT_LIMIT'):cr.write_bounded(p,doc,n-1)

if __name__=='__main__':unittest.main()

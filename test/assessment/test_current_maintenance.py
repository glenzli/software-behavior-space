"""Current proof maintenance controls on disposable source copies only."""
import unittest,tempfile,json
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch
from src.feedback.runtime import ROOT,digest,canonical
from src.assessment import current_maintenance as cm,raw_ts,raw_python

E=ROOT/'experiments/assessment-maintenance';A=ROOT/'experiments/assessment-active'
C=ROOT/'experiments/assessment-current';B=ROOT/'experiments/assessment-batch'
def read(p):return json.loads(p.read_bytes())

class Maintenance(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='sbs-maintenance-test-');self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name);self.old=self.root/'paint-old';self.new=self.root/'paint-new'
        self.po=self.root/'python-old';self.pn=self.root/'python-new'
        ts=(ROOT/'experiments/typescript-qualification/archive/tools.ts.txt').read_bytes()
        py=(ROOT/'experiments/python-qualification/archive/research_dng.py.txt').read_bytes()
        self.paths=[]
        for w,s,b in ((self.old,raw_ts.SOURCE,ts),
                      (self.new,raw_ts.SOURCE,ts.replace(b"tool === 'mask' || isImageSelectionTool(tool)",b"tool === 'brush' || isImageSelectionTool(tool)")),
                      (self.po,raw_python.SOURCE,py),
                      (self.pn,raw_python.SOURCE,py.replace(b"mapping = {0: 1, 3: 3, 5: 8, 6: 6}",b"mapping = {0: 2, 3: 3, 5: 8, 6: 6}"))):
            p=w/s;p.parent.mkdir(parents=True);p.write_bytes(b);self.paths.append(p)
        self.orig=(str(self.old),A/'requests/selection-contract.json',A/'receipts/qualification-eight.json',A/'receipts/selection-contract-proof.json')
        self.changed=(str(self.new),A/'controls/changed-source-request.json',A/'controls/changed-qualification.json',A/'controls/changed-source-proof.json')
        self.record=read(E/'receipts/paint-original-record.json')

    def test_intake_and_metadata_only_inspection(self):
        with patch.object(raw_ts,'check',wraps=raw_ts.check) as checker:
            c=cm.intake(*self.orig)
        self.assertEqual(checker.call_count,1)
        self.assertEqual(c,self.record)
        self.assertFalse(c['catalogMutation'])
        with patch.object(raw_ts,'check',side_effect=AssertionError('metadata must not recheck')):
            i=cm.inspect(*self.orig,self.record)
            d=cm.inspect(str(self.new),*self.orig[1:],self.record)
        self.assertTrue(all(x=='MATCHES_RECORDED_IDENTITY_ONLY' for x in i['identity'].values()))
        self.assertEqual(i['recordStatus'],'SUPPLIED_RECORD_INTEGRITY_ONLY_NOT_PROVENANCE')
        self.assertFalse(i['proofRechecked']);self.assertFalse(i['parserEnvironmentRechecked'])
        self.assertEqual(d,read(E/'receipts/paint-source-drift-inspection.json'))
        self.assertIn('SUPPLIED_SOURCE_REQUEST_STALE',d['plans'])
        self.assertIn('WITHDRAW_CURRENT_ELIGIBILITY_AND_EXPLICIT_SOURCE_REQUALIFICATION_REQUIRED',d['plans'])

    def test_exact_original_domain_source_change(self):
        c=cm.compare(self.record,*self.orig,*self.changed)
        self.assertEqual(c,read(E/'receipts/paint-source-comparison.json'))
        self.assertEqual(c['currentRecord'],read(E/'receipts/paint-changed-original-record.json'))
        self.assertEqual(c['originalCatalogKey'],c['currentCatalogKey'])
        self.assertFalse(c['sameSourceByteIdentity']);self.assertTrue(c['sameOriginalCallerDeclaration'])
        r=c['requirements'][0]
        self.assertEqual((r['originalStatus'],r['currentOriginalCarrierStatus']),('SAT','UNSAT'))
        self.assertEqual({x['params']['tool'] for x in r['matchedKnown'] if x['transition']=='PASS_TO_BAD'},{'mask','brush'})
        self.assertFalse(c['sourceEquivalenceProved']);self.assertFalse(c['qualificationTransported'])

    def test_domain_only_change_does_not_fix_removed_bad(self):
        current=read(E/'receipts/paint-changed-original-record.json')
        n=(str(self.new),E/'requests/changed-narrow.json',E/'receipts/qualification-changed-narrow.json',E/'receipts/proof-changed-narrow.json')
        r=cm.compare(current,*self.changed,*n)
        self.assertEqual(r,read(E/'receipts/paint-carrier-comparison.json'))
        self.assertTrue(r['sameSourceByteIdentity']);self.assertFalse(r['sameOriginalCallerDeclaration'])
        self.assertNotEqual(r['originalCatalogKey'],r['currentCatalogKey'])
        self.assertEqual(r['memberCounts'],{'original':8,'current':7,'common':6,'added':1,'removed':2})
        z=r['requirements'][0]
        self.assertEqual((z['originalStatus'],z['currentDeclaredStatus'],z['currentOriginalCarrierStatus']),('UNSAT','SAT','NOT_EXPLICITLY_REISSUED'))
        self.assertEqual({p['params']['tool'] for p in z['removedOriginalPoints'] if p['classification']=='BAD'},{'mask','brush'})

    def test_open_and_observation_unmatched(self):
        o=(str(self.old),A/'requests/mixed-accept.json',A/'receipts/qualification-mixed.json',A/'receipts/mixed-accept-proof.json')
        n=(str(self.new),E/'requests/changed-mixed.json',E/'receipts/qualification-changed-mixed.json',E/'receipts/proof-changed-mixed.json')
        r=cm.compare(read(E/'receipts/paint-mixed-original-record.json'),*o,*n)
        self.assertEqual(r,read(E/'receipts/paint-open-comparison.json'))
        self.assertEqual(len(r['requirements'][0]['unmatchedQualificationOrObservation']),2)
        self.assertEqual(r['memberCounts']['removed'],0);self.assertEqual(r['memberCounts']['added'],0)
        a=(str(self.po),B/'requests/python-three.json',C/'receipts/qualification-orientation-six.json',B/'receipts/python-three-proof.json')
        b=(str(self.pn),E/'requests/changed-python-batch.json',C/'controls/changed-qualification.json',E/'receipts/proof-changed-python-batch.json')
        r=cm.compare(read(E/'receipts/python-batch-original-record.json'),*a,*b)
        self.assertEqual(r,read(E/'receipts/python-batch-comparison.json'))
        self.assertEqual([x['currentOriginalCarrierStatus'] for x in r['requirements']],['UNSAT','UNSAT','UNKNOWN'])
        self.assertEqual(len(r['requirements'][2]['unmatchedQualificationOrObservation']),3)
        point=next(x for x in r['requirements'][1]['matchedKnown'] if x['params']=={'libraw_orientation':0})
        self.assertEqual(point['transition'],'PASS_TO_PASS');self.assertFalse(point['sameOutcomeValue'])
        self.assertFalse(point['sameEvidenceIdentity'])

    def test_resealed_record_is_not_provenance(self):
        bad=deepcopy(self.record);bad['independentResults'][0]['result']['primaryStatus']='UNSAT'
        bad['seal']=digest({k:v for k,v in bad.items() if k!='seal'})
        i=cm.inspect(*self.orig,bad);self.assertFalse(i['proofRechecked'])
        self.assertEqual(i['recordStatus'],'SUPPLIED_RECORD_INTEGRITY_ONLY_NOT_PROVENANCE')
        with self.assertRaisesRegex(ValueError,'MAINTENANCE_RECORD_REPLAY'):cm.compare(bad,*self.orig,*self.changed)
        fake=deepcopy(self.record);fake['tools']['not-a-trusted-path']= '0'*64
        fake['seal']=digest({k:v for k,v in fake.items() if k!='seal'})
        self.assertFalse(cm.inspect(*self.orig,fake)['toolBytesMatch'])

    def test_requirement_and_scope_contract_mismatch(self):
        n=(str(self.old),A/'requests/mask-not-selection.json',A/'receipts/qualification-eight.json',A/'receipts/mask-not-selection-proof.json')
        with self.assertRaisesRegex(ValueError,'MAINTENANCE_REQUIREMENT_CHANGED'):cm.compare(self.record,*self.orig,*n)
        # Internal alignment control; external comparison always independently
        # checks both records first, so these cannot be supplied as checked.
        b=deepcopy(self.record);b['scopeContract']['clock']='SERIAL_METHOD_COMPLETION'
        with self.assertRaisesRegex(ValueError,'MAINTENANCE_SCOPE_OR_ENVIRONMENT_MISMATCH'):cm._comparison_checked(self.record,b)
        b=deepcopy(self.record);b['scopeContract']['semanticContract']['parserConfig']['version']='different'
        with self.assertRaisesRegex(ValueError,'MAINTENANCE_SCOPE_OR_ENVIRONMENT_MISMATCH'):cm._comparison_checked(self.record,b)

    def test_old_input_rebind_after_new_independent_check(self):
        original=cm.intake;n=0
        def drift(*args):
            nonlocal n
            out=original(*args);n+=1
            if n==2:self.paths[0].write_bytes(self.paths[0].read_bytes()+b'\n// disposable drift\n')
            return out
        with patch.object(cm,'intake',side_effect=drift):
            with self.assertRaisesRegex(ValueError,'MAINTENANCE_COMPARE_DRIFT'):cm.compare(self.record,*self.orig,*self.changed)

if __name__=='__main__':unittest.main()

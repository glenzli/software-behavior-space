"""Typed metadata intake controls, no native application or shared drift."""
import json,tempfile,unittest,subprocess
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch
from src.feedback.runtime import ROOT,digest
from src.assessment import wave_pair_maintenance as wm,raw_wave_pair as owner,current_registry as registry

E=ROOT/'experiments/assessment-wave-maintenance'
W=ROOT/'experiments/assessment-wave-pair'
Q=ROOT/'experiments/raii-release/receipts/proof.json'
def read(p):return json.loads(p.read_bytes())

class WaveMaintenance(unittest.TestCase):
    def setUp(self):
        self.t=tempfile.TemporaryDirectory(prefix='sbs-wave-maintenance-test-');self.addCleanup(self.t.cleanup)
        self.root=Path(self.t.name);self.work=self.root/'wave'
        self.h=self.work/owner.SOURCE;self.test=self.work/owner.TEST
        self.h.parent.mkdir(parents=True);self.test.parent.mkdir(parents=True)
        self.h.write_bytes((ROOT/'experiments/state-erasure/archive/original.hpp').read_bytes())
        self.test.write_bytes((ROOT/'experiments/raii-release/archive/playback_session_handoff_test.cpp.txt').read_bytes())
        self.r=read(E/'receipts/g1-admitted-record.json')
    def args(self,k='g1-admitted',qual=Q):
        return (str(self.work),W/'requests'/f'{k}.json',qual,W/'receipts'/f'{k}-proof.json')

    def test_one_exact_external_owner_check(self):
        with patch.object(owner,'native_call',wraps=owner.native_call) as c:
            r=wm.check_record(*self.args(),self.r)
        self.assertEqual(c.call_count,1)
        self.assertEqual(r,self.r)
        self.assertEqual(r['externalQualificationReceiptRef']['byteLimit'],8_388_608)
        self.assertTrue(r['externalQualificationReceiptRef']['externalReceiptRequiredForCheck'])
        self.assertNotIn('sourceQualification',r);self.assertFalse(r['catalogMutation'])
        self.assertEqual(r['typedScope']['clock'],'SERIAL_FIXTURE_ACTION_COMPLETION')
        self.assertEqual(r['conditionalCarrier']['fullDeclaredPointCount'],504)
        self.assertEqual(r['conditionalCarrier']['qualifiedOfferedPairCount'],352)
        self.assertEqual(r['conditionalCarrier']['unofferedSourceOpenCount'],152)
        self.assertEqual(r['conditionalCarrier']['selectedPointCount'],144)
        self.assertEqual(r['conditionalCarrier']['notSelectedPointCount'],360)
        self.assertEqual(r['currentCallerCoverage']['test'],'UNKNOWN')

    def test_offer_and_continuation_partitions(self):
        cases={'g1-required-slot0':('UNSAT',{'MISSING_REQUIRED_OFFER':36,'PASS':36},'MISSING_REQUIRED_OFFER'),
               'g1-attempt-slot0':('UNKNOWN',{'OPEN_SOURCE':36,'PASS':36},'OPEN_SOURCE'),
               'g3-repeat':('UNKNOWN',{'OPEN_CONTINUATION':104,'OUTSIDE_ENTERED_DOMAIN':104},'OPEN_CONTINUATION')}
        keys={self.r['catalogKey']}
        for k,(status,counts,kind) in cases.items():
            r=wm.check_record(*self.args(k),read(E/'receipts'/f'{k}-record.json'))
            z=r['independentResult'];self.assertEqual((z['primaryStatus'],z['monitor']['counts']),(status,counts))
            self.assertEqual(r['conditionalCarrier']['completePointIdentityRef'],self.r['conditionalCarrier']['completePointIdentityRef'])
            for x in z['monitor']['classifications']:
                if x['classification']==kind:self.assertIsNone(x['completedClock'])
                elif x['classification']=='PASS':self.assertEqual(x['completedClock'],2)
            self.assertNotIn(r['catalogKey'],keys);keys.add(r['catalogKey'])

    def test_metadata_source_vector_drift_unavailable(self):
        with patch.object(owner,'check',side_effect=AssertionError('no metadata proof check')):
            self.assertEqual(wm.inspect(*self.args(),self.r),read(E/'receipts/unchanged-inspection.json'))
            h=self.h.read_bytes();t=self.test.read_bytes()
            self.h.write_bytes(h+b'\n// disposable header comment\n')
            a=wm.inspect(*self.args(),self.r)
            self.assertEqual(a,read(E/'receipts/header-drift-inspection.json'))
            self.h.write_bytes(h);self.test.write_bytes(t+b'\n// disposable diagnostic-only test comment\n')
            b=wm.inspect(*self.args(),self.r)
            self.assertEqual(b,read(E/'receipts/test-drift-inspection.json'))
            self.assertIn('WITHDRAW_ENTIRE_EXACT_SOURCE_QUALIFICATION_AND_DEPENDENT_PROOF',b['plans'])
            self.test.unlink()
            c=wm.inspect(*self.args(),self.r)
            self.assertEqual(c,read(E/'receipts/missing-test-inspection.json'))
        self.assertFalse(c['parserEnvironmentRechecked']);self.assertFalse(c['changedSourceReissueAvailable'])

    def test_external_receipt_missing_and_resealed_record(self):
        q=self.root/'absent.json'
        i=wm.inspect(*self.args(qual=q),self.r)
        self.assertEqual(i,read(E/'receipts/missing-external-receipt-inspection.json'))
        fake=deepcopy(self.r);fake['independentResult']['primaryStatus']='UNSAT'
        fake['seal']=digest({k:v for k,v in fake.items() if k!='seal'})
        m=wm.inspect(*self.args(),fake)
        self.assertEqual(m['recordStatus'],'SUPPLIED_RECORD_INTEGRITY_ONLY_NOT_PROVENANCE')
        self.assertFalse(m['proofRechecked'])
        with self.assertRaisesRegex(ValueError,'WAVE_MAINTENANCE_RECORD_REPLAY'):wm.check_record(*self.args(),fake)
        fake['tools']['not-a-trusted-path']='0'*64;fake['seal']=digest({k:v for k,v in fake.items() if k!='seal'})
        self.assertFalse(wm.inspect(*self.args(),fake)['toolBytesMatch'])

    def test_source_drift_during_intake_and_changed_demand(self):
        original=owner.check
        def drift(*a):
            r=original(*a)
            self.test.write_bytes(self.test.read_bytes()+b'\n// disposable drift\n')
            return r
        with patch.object(owner,'check',side_effect=drift):
            with self.assertRaisesRegex(ValueError,'WAVE_MAINTENANCE_EXTERNAL_BINDING'):wm.intake(*self.args())
        self.test.write_bytes((ROOT/'experiments/raii-release/archive/playback_session_handoff_test.cpp.txt').read_bytes())
        x=wm.inspect(*self.args('g1-required-slot0'),self.r)
        self.assertFalse(x['sameIndependentRequirement']);self.assertIn('DIFFERENT_OR_UNAVAILABLE_INDEPENDENT_REQUIREMENT_SEPARATE_RECORD',x['plans'])

    def test_route_intake_rejects_symlink_and_stdin_before_dispatch(self):
        # The original maintenance bounded-file contract must apply before
        # reading a request to select a provider. Malformed content of these
        # disallowed channels must not be parsed first.
        target=self.root/'malformed.json';target.write_text('not-json')
        alias=self.root/'alias.json';alias.symlink_to(target)
        for request in (str(alias),'-'):
            p=subprocess.run(['python3','-B',str(ROOT/'scripts/sbs_current.py'),'maintain','intake',
                  '--workspace',str(self.work),'--request',request,'--qualification',str(Q),
                  '--proof',str(W/'receipts/g1-admitted-proof.json')],cwd=ROOT,input='not-json',
                  capture_output=True,text=True)
            self.assertEqual(p.returncode,2)
            self.assertEqual(json.loads(p.stdout)['reason'],'MAINTENANCE_INPUT_FILE')

    def test_route_action_view_and_unsupported_modes(self):
        cli=['python3','-B',str(ROOT/'scripts/sbs_current.py')]
        def run(args):
            p=subprocess.run(cli+args,cwd=ROOT,capture_output=True,text=True)
            return p.returncode,json.loads(p.stdout)
        code,old=run(['providers']);self.assertEqual((code,old),(0,registry.inventory()))
        code,view=run(['providers','--actions']);archived=read(E/'receipts/provider-actions.json')
        ids={x['id'] for x in archived['providers']}
        # The old archived three-provider view stays exact; only the current
        # registry roster grew. Every old record and top-level field agrees.
        self.assertEqual((code,{**view,'providers':[x for x in view['providers'] if x['id'] in ids]}),(0,archived))
        new=next(x for x in view['providers'] if x['id']=='CPP_CURRENT_WAVE_ARCHIVE_REPEAT_SUFFIX')
        self.assertEqual(new['supportedActions'],['qualify','assess','verify'])
        self.assertEqual(new['qualificationMode'],'PINNED_CURRENT_BYTES_ARCHIVED_CONDITIONAL_CALLER')

        wave=next(x for x in view['providers'] if x['id']==owner.PROVIDER)
        self.assertEqual(wave['supportedActions'],['qualify','assess','verify','maintain-intake','maintain-inspect'])
        self.assertEqual(len(wave['qualificationInputs']),2)
        self.assertFalse(view['proofRechecked'])
        w,r,q,p=map(str,self.args());rec=str(E/'receipts/g1-admitted-record.json')
        oldargs=['--old-workspace',w,'--old-request',r,'--old-qualification',q,'--old-proof',p]
        code,x=run(['maintain','reissue','--record',rec,'--workspace',w,*oldargs,'--plan'])
        self.assertEqual((code,x['reason']),(2,'CURRENT_WAVE_MAINTENANCE_REISSUE_UNAVAILABLE'))
        code,x=run(['maintain','compare','--record',rec,'--workspace',w,'--request',r,'--qualification',q,'--proof',p,*oldargs])
        self.assertEqual((code,x['reason']),(2,'CURRENT_WAVE_MAINTENANCE_COMPARE_UNAVAILABLE'))

if __name__=='__main__':unittest.main()

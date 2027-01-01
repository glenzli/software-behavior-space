"""Focused current owner/offer/clock/unknown controls; no app or native test."""
import copy,json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from src.assessment import raw_wave_pair as owner,current_registry as registry,wave_chain_roster as roster
from src.feedback.runtime import ROOT,canonical,digest,sha
from scripts import sbs_current

B=ROOT/'experiments/assessment-wave-pair'
Q=ROOT/'experiments/raii-release/receipts/proof.json'
def read(p):return json.loads(p.read_bytes())
def request(k):return read(B/'requests'/f'{k}.json')
def proof(k):return read(B/'receipts'/f'{k}-proof.json')


class WavePair(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='sbs-wave-pair-tests-')
        self.addCleanup(self.tmp.cleanup);self.work=Path(self.tmp.name)
        for name,src in [(owner.SOURCE,'experiments/state-erasure/archive/original.hpp'),
                         (owner.TEST,'experiments/raii-release/archive/playback_session_handoff_test.cpp.txt')]:
            p=self.work/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes((ROOT/src).read_bytes())
        self.ws=str(self.work)

    def test_frozen_independent_requirements(self):
        expected={
            'g1-admitted':('SAT',{'PASS':72,'OUTSIDE_ENTERED_DOMAIN':72},True),
            'g1-required-slot0':('UNSAT',{'PASS':36,'MISSING_REQUIRED_OFFER':36},False),
            'g1-attempt-slot0':('UNKNOWN',{'PASS':36,'OPEN_SOURCE':36},False),
            'g1-all-positive':('UNSAT',{'PASS':72,'BAD':192,'OUTSIDE_ENTERED_DOMAIN':72},True),
            'g2-local':('SAT',{'PASS':88,'OUTSIDE_ENTERED_DOMAIN':52},True),
            'g3-repeat':('UNKNOWN',{'OPEN_CONTINUATION':104,'OUTSIDE_ENTERED_DOMAIN':104},False)}
        for k,(status,counts,qualified) in expected.items():
            with self.subTest(k=k):
                q,p=request(k),proof(k)
                with patch.object(owner,'native_call',wraps=owner.native_call) as call:
                    report=owner.check(self.ws,q,Q,p);call.assert_called_once()
                self.assertEqual(report,owner.summary(p))
                s=report['report']['stages'][0]
                self.assertEqual((report['report']['primaryStatus'],s['monitor']['counts'],s['certificate']['allDeclaredCompletionsQualified']),
                                 (status,counts,qualified))
                self.assertEqual(s['sourceRelation']['unfilteredRows'],504)
                self.assertEqual((s['sourceRelation']['knownRows'],s['sourceRelation']['unknownRows']),(352,152))
                self.assertEqual(p['qualificationRechecksInThisIssue'],1)
                self.assertNotIn('sourceQualification',p) # external receipt, not repeated embedded owner proof
                self.assertNotIn('qualifiedRoster',p) # not a stateless single-call roster
                self.assertLess(len(canonical(p).encode())+1,owner.PROOF_LIMIT)
                self.assertFalse(report['mayPromoteLive']);self.assertFalse(report['actualProbeExecuted'])
                if k=='g1-required-slot0':
                    witness=s['certificate']['knownBadWitnesses'][0]
                    self.assertEqual(witness['qualification'],'EXACT_DECLARED_MISSING_OFFER_NOT_COMPLETED_SOURCE_WITNESS')
                    self.assertIsNone(witness['completedClock']);self.assertIsNone(witness['outcome'])
                    self.assertFalse(witness['offer']['offered'])
                if k=='g1-attempt-slot0':
                    gaps=s['gapPlan']['candidatePoints'];self.assertEqual(len(gaps),36)
                    self.assertTrue(all(g['kind']=='OPEN_SOURCE' and g['completedClock'] is None and g['outcome'] is None
                                        for g in gaps))
                if k=='g1-all-positive':
                    self.assertEqual(s['gapPlan']['candidatePoints'],[])
                    self.assertEqual(s['certificate']['witnessCount'],192)
                    self.assertTrue(all(w['completedClock']==2 and w['outcome']['value'] is False
                                        for w in s['certificate']['knownBadWitnesses']))
                if k=='g3-repeat':
                    gaps=s['gapPlan']['candidatePoints'];self.assertEqual(len(gaps),104)
                    self.assertTrue(all(g['kind']=='UNQUALIFIED_COLLECT_CONTINUATION'
                       and g['knownCompletedPrefix']['completedClock']==2 and g['knownCompletedPrefix']['outcome']['clearExpressionCount']==1
                       and g['nextRequestedOrdinal']==3 and g['remainingCollects']==2 and g['completedClock'] is None
                       and g['outcome'] is None and g['predicateEvaluated'] is False for g in gaps))

    def test_g2_repeat_unknown_and_single_clear(self):
        for name,expect in [('g2-repeat',{'OPEN_CONTINUATION':160,'OUTSIDE_SUCCESS_FILTER':192,'OUTSIDE_ENTERED_DOMAIN':152}),
                            ('g3-single',{'PASS':104,'OUTSIDE_ENTERED_DOMAIN':104})]:
            p=owner.issue(self.ws,request(name),Q);s=p['report']['stages'][0]
            self.assertEqual(s['monitor']['counts'],expect)
            if name=='g2-repeat':self.assertEqual(p['report']['primaryStatus'],'UNKNOWN')
            else:self.assertEqual(p['report']['primaryStatus'],'SAT')

    def test_unknown_selection_observation_and_nonempty_domain(self):
        q=request('g1-admitted')
        q['requirement']['where']=['read','before','unknownField']
        p=owner.issue(self.ws,q,Q);s=p['report']['stages'][0]
        self.assertEqual(s['monitor']['counts'],{'UNKNOWN_SELECTION':504})
        self.assertEqual(p['report']['primaryStatus'],'UNKNOWN')
        self.assertFalse(s['certificate']['nonemptyDeclaredDomain'])
        q=request('g1-admitted');q['requirement']['forbidden']=['eq',['read','afterPrefix','missing'],['lit',True]]
        p=owner.issue(self.ws,q,Q);s=p['report']['stages'][0]
        self.assertEqual(s['monitor']['counts'],{'UNKNOWN_OBSERVATION':72,'OUTSIDE_ENTERED_DOMAIN':72})
        self.assertTrue(s['certificate']['allDeclaredCompletionsQualified'])
        self.assertEqual(p['report']['primaryStatus'],'UNKNOWN')
        q=request('g1-admitted');q['requirement']['where']=['lit',False]
        p=owner.issue(self.ws,q,Q);self.assertEqual(p['report']['primaryStatus'],'UNKNOWN')
        self.assertFalse(p['report']['stages'][0]['certificate']['nonemptyDeclaredDomain'])

    def test_fixed_source_and_receipt_identity(self):
        q=request('g1-admitted');h=self.work/owner.SOURCE;original=h.read_bytes()
        # Header drift and separate syntax diagnostic test drift must reject
        # this current qualification; no inferred semantic weakening.
        for relative in (owner.SOURCE,owner.TEST):
            p=self.work/relative;old=p.read_bytes();p.write_bytes(old+b'\n')
            with patch.object(owner,'native_call') as call,self.assertRaisesRegex(ValueError,'CURRENT_WAVE_SOURCE_DRIFT'):
                owner.issue(self.ws,q,Q)
            call.assert_not_called();p.write_bytes(old)
        fake=read(Q);fake['relation']['known'][0]['release']['completedClock']=3
        fake['seal']=digest({k:v for k,v in fake.items() if k!='seal'})
        bad=self.work/'fake.json';bad.write_text(canonical(fake))
        with patch.object(owner,'native_call') as call,self.assertRaisesRegex(ValueError,'CURRENT_WAVE_RECEIPT_SCOPE'):
            owner.issue(self.ws,q,bad)
        call.assert_not_called()
        # Byte-format changes alone can keep the exact qualified semantic seal,
        # but must be bound to the exact new provided receipt bytes.
        same=self.work/'canonical.json';same.write_text(canonical(read(Q))+'\n')
        self.assertGreater(same.stat().st_size,2_097_152)
        self.assertLess(same.stat().st_size,owner.RECEIPT_LIMIT)
        p=owner.issue(self.ws,q,same)
        self.assertEqual(p['qualificationReceiptRef']['byteSHA'],sha(same.read_bytes()))
        self.assertEqual(p['qualificationReceiptRef']['seal'],owner.QUALIFICATION_SEAL)
        self.assertNotEqual(p['qualificationReceiptRef']['byteSHA'],proof('g1-admitted')['qualificationReceiptRef']['byteSHA'])
        self.assertEqual(p['report']['primaryStatus'],'SAT')
        # Path symlink cannot supply a hidden source file even if bytes match.
        h.unlink();external=self.work/'copy.hpp';external.write_bytes(original);h.symlink_to(external)
        with self.assertRaisesRegex(ValueError,'CURRENT_WAVE_SOURCE_PATH'):owner.snapshot(self.ws)

    def test_request_and_proof_tampering(self):
        q=request('g1-admitted')
        for key,value in [('clock','SERIAL_METHOD_COMPLETION'),('additionalCollects',1),
                          ('slots',[True]),('where',['read','outcome','value'])]:
            x=copy.deepcopy(q);x['requirement'][key]=value
            with self.subTest(key=key),patch.object(owner,'native_call') as call,self.assertRaisesRegex(ValueError,'WAVE_PAIR_'):
                owner.issue(self.ws,x,Q)
            call.assert_not_called()
        q=request('g1-required-slot0');p=proof('g1-required-slot0')
        fake=copy.deepcopy(p);row=fake['report']['stages'][0]['certificate']['knownBadWitnesses'][0];row['completedClock']=2
        fake['seal']=digest({k:v for k,v in fake.items() if k!='seal'})
        with self.assertRaisesRegex(ValueError,'CURRENT_WAVE_PROOF_REPLAY'):owner.check(self.ws,q,Q,fake)
        fake=copy.deepcopy(p);fake['report']['actualRuntime']='SAFE';fake['seal']=digest({k:v for k,v in fake.items() if k!='seal'})
        with self.assertRaisesRegex(ValueError,'CURRENT_WAVE_PROOF_REPLAY'):owner.check(self.ws,q,Q,fake)

    def test_existing_persistent_route_only(self):
        p=registry.inventory()
        self.assertEqual(p['status'],'DESCRIPTOR_IDENTITIES_ONLY')
        self.assertIs(registry.select(owner.PROVIDER),owner)
        archived=read(ROOT/'experiments/assessment-wave-maintenance/receipts/provider-actions.json')['providers']
        keys=('id','status','descriptorSHA','sourceFile','clock','owner')
        original=[{k:x[k] for k in keys} for x in archived];ids={x['id'] for x in original}
        self.assertEqual([x for x in p['providers'] if x['id'] in ids],original)
        self.assertEqual([x for x in p['providers'] if x['id'] not in ids],[{
            'id':'CPP_CURRENT_WAVE_ARCHIVE_REPEAT_SUFFIX','status':'REGISTERED_DESCRIPTOR_IDENTITY_ONLY',
            'descriptorSHA':'8b88da3b4b5e5e81ac9ee7ef13844f136c5317273195b0e7649a2a6f1ea71820',
            'sourceFile':owner.SOURCE,'clock':roster.CLOCK,'owner':'CURRENT_WAVE_ARCHIVE_REPEAT_SUFFIX'}])
        req=str(B/'requests/g1-admitted.json');qual=str(Q);pr=str(B/'receipts/g1-admitted-proof.json')
        with patch('sys.argv',['sbs_current.py','verify','--workspace',self.ws,'--qualification',qual,
                 '--request',req,'--proof',pr]),patch.object(owner,'native_call',wraps=owner.native_call) as call:
            report=sbs_current.main();call.assert_called_once()
        self.assertEqual(report,owner.summary(proof('g1-admitted')))
        source=str(ROOT/owner.SOURCE_REQUEST)
        with patch('sys.argv',['sbs_current.py','qualify','--provider',owner.PROVIDER,'--workspace',self.ws,'--source-request',source]),patch.object(owner,'native_call',wraps=owner.native_call) as call:
            receipt=sbs_current.main();call.assert_called_once()
        self.assertEqual(receipt['seal'],owner.QUALIFICATION_SEAL)
        with patch('sys.argv',['sbs_current.py','assess','--workspace',self.ws,'--qualification',qual,'--request',req]),patch.object(owner,'native_call',wraps=owner.native_call) as call:
            report=sbs_current.main();call.assert_called_once()
        self.assertEqual(report,owner.summary(proof('g1-admitted')))
        # New pair owner is not a single-call batch or maintenance reissue provider.
        from src.assessment import current_batch
        self.assertNotIn(owner.PROVIDER,current_batch.ADMISSIONS)


if __name__=='__main__':unittest.main()

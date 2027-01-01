"""Frozen fixture glue, explicit projection-counterexamples, no native execution."""
from copy import deepcopy
from pathlib import Path
import json,sys,unittest
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT))
from src.partial_glue import certificate as c

class PartialGlue(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.proof=json.loads((ROOT/'experiments/partial-glue/receipts/proof.json').read_bytes())

    def test_fixed_receipt_and_joint_counts(self):
        r=c.check(self.proof)
        self.assertEqual(c.canonical(c.issue()),c.canonical(self.proof))
        self.assertEqual(r['counts']['releaseEdges'],352)
        self.assertEqual(r['counts']['collectFibres'],252)
        self.assertEqual(r['counts']['projectedEqualityPairs'],16944)
        self.assertEqual(r['counts']['exactJointModelStatePairs'],352)
        self.assertEqual(r['counts']['wrongIntermediatePairs'],16592)
        self.assertEqual(r['counts']['wrongFullFinal'],16460)
        self.assertEqual(r['counts']['sameFullFinalWrongIntermediate'],132)
        self.assertEqual(r['counts']['actualRuntimeErrorsInferred'],0)
        self.assertEqual(r['liveRuntime'],'UNKNOWN')
        self.assertFalse(r['mayPromoteLive'])
        self.assertEqual(r['newActualRows'],0)
        self.assertEqual(len(self.proof['validJoinEntries']),352)
        self.assertTrue(all(t['afterLeftRef']==t['beforeRightRef'] for t in self.proof['validJoinEntries']))

    def test_positive_is_same_conditional_full_fixture_path_not_same_two_physical_captures(self):
        p=self.proof['positive']
        self.assertEqual((p['beforeState'],p['afterLeftState'],p['beforeRightState'],p['finalState']),(25,74,74,16))
        self.assertEqual((p['leftTrialIndex'],p['rightTrialIndex']),(179,507))
        self.assertEqual(p['path'],['acquire:0','publish:A','publish:B','release:0','collect'])
        self.assertEqual(p['statuses']['leftBeforeAndResultCapture'],'SEPARATE_TRIAL_179_NOT_SAME_PHYSICAL_OBSERVATION')
        self.assertEqual(p['statuses']['finalCapture'],'NATIVE_ARCHIVED_FINAL_EDGE_ONLY')
        self.assertEqual(p['clockTransport']['count'],2)
        self.assertIsNone(p['clockTransport']['physicalTime'])

    def test_wrong_middle_even_when_full_final_matches(self):
        n=self.proof['negativeSameFinalWrongMiddle']
        self.assertEqual((n['beforeState'],n['afterLeftState'],n['beforeRightState'],n['finalState']),(26,76,88,17))
        self.assertNotEqual(n['afterLeftRef'],n['beforeRightRef'])
        self.assertEqual(n['disposition'],'REJECT_MISMATCHED_FULL_INTERMEDIATE_DESPITE_EQUAL_FINAL')
        exact=next(r for r in self.proof['validJoinEntries'] if r['beforeState']==26 and r['afterLeftState']==76)
        self.assertEqual(exact['finalState'],n['finalState'])
        self.assertNotEqual(exact['rightNativeRef'],n['rightNativeRef'])
        a=self.proof['negativeWrongFinal']
        self.assertEqual((a['afterLeftState'],a['beforeRightState']),(74,76))
        self.assertNotEqual(a['finalState'],self.proof['positive']['finalState'])

    def test_rust_and_environment_remain_unqualified(self):
        r=self.proof['rustBoundary']
        self.assertNotEqual(r['equalProjectedMiddleButWrongExit']['gateRow'],r['equalProjectedMiddleButWrongExit']['requiredClaim1Row'])
        self.assertEqual(r['equalProjectedMiddleButWrongExit']['lifecycle'],1)
        self.assertEqual(r['lookupToClaim1'],'OPEN_NO_QUALIFIED_RESOURCE_OR_EPOCH_TRANSPORT')
        self.assertEqual(r['cancelGateTail'],'OPEN_NO_COMPLETE_EXIT')
        self.assertEqual(r['waveToRust'],'NO_COMMON_RESOURCE_CLOCK_OR_OWNER')
        self.assertEqual(self.proof['bridgePolicy']['interveningEnvironment'],'REQUIRES_INDEPENDENT_FINE_RELATION_IDENTITY_AUTHORITY_FRAME_CLOCK')

    def test_resealed_invalid_witnesses(self):
        operations={
          'wrong_middle_same_projection':lambda x:x['positive'].update(beforeRightState=x['negativeWrongFinal']['beforeRightState'],beforeRightRef=x['negativeWrongFinal']['beforeRightRef']),
          'same_full_final_wrong_witness':lambda x:x.update(positive=dict(x['positive'],**x['negativeSameFinalWrongMiddle'])),
          'other_owner_epoch':lambda x:x['positive'].update(epochBinder='fresh other fixture epoch'),
          'merged_invocation':lambda x:x['positive']['rightInvocation'].update(fixtureCommandOrdinal=3),
          'cross_atomic_clock':lambda x:x['positive']['clockTransport'].update(right='ATOMIC_MICROSTEP'),
          'fake_physical_trace':lambda x:x['positive']['statuses'].update(leftBeforeAndResultCapture='SAME_PHYSICAL_TRACE'),
          'lost_frame':lambda x:x['positive']['frame'].update(allOtherRecordedFieldsPreservedByEachAction=False),
          'unqualified_environment_identity':lambda x:x['bridgePolicy'].update(interveningEnvironment='ASSUME_IDENTITY'),
          'fake_claim2_control':lambda x:x['rustBoundary']['equalProjectedMiddleButWrongExit'].update(requiredClaim1Row=x['rustBoundary']['equalProjectedMiddleButWrongExit']['gateRow']),
          'close_lookup':lambda x:x['rustBoundary'].update(lookupToClaim1='QUALIFIED'),
          'promote_actual_rows':lambda x:x.update(newActualRows=352,actualRuntime='VERIFIED'),
          'omit_join_entry':lambda x:x['validJoinEntries'].pop(),
          'false_pair_count':lambda x:x['counts'].update(sameFullFinalWrongIntermediate=0),
          'bool_as_reader_count':lambda x:x['counts']['cellCounts'][0].update(readerCount=False),
        }
        for name,f in operations.items():
            with self.subTest(name=name):
                x=deepcopy(self.proof);f(x);x.pop('seal');x['seal']=c.digest(x)
                with self.assertRaisesRegex(ValueError,'PARTIAL_GLUE_INDEPENDENT_REPLAY_MISMATCH'):c.check(x)

    def test_invalid_scope_and_seal(self):
        for f in [lambda x:x['inputs'].update({'experiments/state-erasure/receipts/proof.json':'0'*64}),
                  lambda x:x['tools'].update({'scripts/partial_glue.py':'0'*64}),
                  lambda x:x.update(mayPromoteLive=True)]:
            x=deepcopy(self.proof);f(x);x.pop('seal');x['seal']=c.digest(x)
            with self.assertRaisesRegex(ValueError,'PARTIAL_GLUE_RECEIPT_SCOPE'):c.check(x)
        x=deepcopy(self.proof);x['counts']['releaseEdges']=0
        with self.assertRaisesRegex(ValueError,'PARTIAL_GLUE_CANDIDATE_SEAL'):c.check(x)

if __name__=='__main__':unittest.main()

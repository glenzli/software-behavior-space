"""Focused conditional fixture products and extremal information witnesses."""
from pathlib import Path
from copy import deepcopy
import sys,json,unittest
from unittest.mock import patch
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT))
from src.fixture_assessment import certificate as c
from src.horizon_rank import rank
class FixtureAssessment(unittest.TestCase):
 @classmethod
 def setUpClass(cls):cls.p=json.loads((ROOT/'experiments/fixture-assessment/receipts/proof.json').read_bytes())
 def test_receipt_rank_checker_not_rank_generator(self):
  with patch.object(rank,'issue',side_effect=AssertionError('check cannot generate rank')):
   z=c.check(self.p)
  self.assertEqual(z['newActualRows'],0);self.assertEqual(z['liveRuntime'],'UNKNOWN')
  self.assertEqual(z['dualCover']['positiveChecks'],19);self.assertEqual(z['dualCover']['negativeWitnessChecks'],11)
 def test_serial_closed_cases_and_two_clear_occurrences(self):
  x=self.p['serialMonitor']['cases']
  self.assertEqual([a['firstBadCompletedMethod'] for a in x],[1,2,4,None,None,None,None])
  self.assertEqual([len(a['arena']['rows']) for a in x],[1,2,4,1,1,2,1])
  y=x[1]['conditionalBadWitness'];self.assertEqual([q['invocationOrdinal'] for q in y],[1,2])
  self.assertEqual([q['from'] for q in y],[0,0]);self.assertEqual([q['to'] for q in y],[0,0])
  self.assertNotEqual(y[0]['clearOccurrence'],y[1]['clearOccurrence'])
  self.assertTrue(x[4]['allFiniteModelHorizonsSafe'])
  self.assertEqual(x[3]['transfers']['state_0']['outcome']['value'],False)
 def test_open_frontier_is_not_completed(self):
  z=self.p['serialMonitor']['mixed'];self.assertEqual(z['knownCompletedMethodCount'],1)
  self.assertEqual(z['firstUnqualifiedFrontier']['ordinalInRequestedWord'],2)
  self.assertIsNone(z['firstUnqualifiedFrontier']['completedClock'])
  self.assertEqual(z['remainingCommandsNotEvaluated'],['collect'])
  self.assertEqual(z['wholeRequestedSequenceStatus'],'UNKNOWN')
 def test_minimum_facts_and_extremal_cover(self):
  i=self.p['informationCalibration'];a=i['goals']
  self.assertEqual([a[k]['feasibleMasks'] for k in a],[416,336,384,0,448])
  self.assertEqual([a[k]['minimumUnitCost'] for k in a],[1,2,1,None,1])
  self.assertEqual(i['counts']['G1TwoReaderFailure'],96);self.assertEqual(i['counts']['G3ZeroReaderAfterTrueGenuineModelBad'],10)
  self.assertEqual(i['counts']['G3NoPublishWithReleasesHasModelBadStarts'],70)
  self.assertEqual([v['minimumUnitFactsAcrossTwoBoundaries'] for v in i['perBoundaryG1'].values()],[2,3])
  g2=a['G2_no_publish']['maximalInfeasibleWitnesses'][0]['risk']
  self.assertEqual(g2['joins'][0]['blockerFacts'],['retiredNonempty','retiredOrdered'])
  g3=a['G3_all_after_success']['maximalInfeasibleWitnesses'][0]['risk']
  self.assertTrue(g3['genuineConditionalModelBad']);self.assertEqual(g3['joins'][0]['blockerFacts'],[])
 def test_spurious_boundary_independence(self):
  z=self.p['informationCalibration']['twoJoinSpuriousG1']
  self.assertEqual((z['joinBeforeRelease']['from'],z['joinBeforeRelease']['to']), (25,59))
  self.assertEqual((z['joinBeforeCollect']['from'],z['joinBeforeCollect']['to']), (34,35))
  self.assertTrue(z['actualCollectReturn']);self.assertFalse(z['candidateCollect']['out'])
  self.assertFalse(z['joinBeforeCollect']['identityPreserved'])
 def test_resealed_monitor_invalid(self):
  ops={
   'no_shortest_bad':lambda p:p['serialMonitor']['cases'][1]['rank']['first'].update(bad=None),
   'false_rank_distance':lambda p:p['serialMonitor']['cases'][1]['rank']['distance'].update(state_1=0),
   'bad_scope_binding':lambda p:p['serialMonitor']['cases'][1]['rank'].update(scopeRef='fake'),
   'erase_clear_write':lambda p:p['serialMonitor']['cases'][1]['transfers']['state_1'].update(deltaClear=0),
   'endpoint_implies_event':lambda p:p['serialMonitor']['cases'][1].update(allFiniteModelHorizonsSafe=True),
   'duplicate_occurrence':lambda p:p['serialMonitor']['cases'][1]['conditionalBadWitness'][1].update(invocationOrdinal=1),
   'lifetime_reset':lambda p:p['serialMonitor']['cases'][2]['scope']['initialization'].update(counterScope='ENTIRE_EPOCH'),
   'unknown_clock':lambda p:p['serialMonitor']['mixed']['firstUnqualifiedFrontier'].update(completedClock=1),
   'unknown_noop':lambda p:p['serialMonitor']['mixed']['firstUnqualifiedFrontier'].update(after={}),
   'false_return_incomplete':lambda p:p['serialMonitor']['mixed'].update(knownCompletedMethodCount=0),
   'skip_open':lambda p:p['serialMonitor']['mixed'].update(remainingCommandsNotEvaluated=[]),
   'fake_cross_clock':lambda p:p['serialMonitor']['cases'][0]['scope'].update(clock='ATOMIC_MICROSTEP')}
  self.mutations(ops)
 def test_resealed_info_invalid(self):
  ops={
   'omit_positive':lambda p:p['informationCalibration']['goals']['G1_admitted_release']['inclusionMinimal'].pop(),
   'false_negative_cover':lambda p:p['informationCalibration']['goals']['G2_no_publish']['maximalInfeasibleWitnesses'].clear(),
   'erase_genuine_model_bad':lambda p:p['informationCalibration']['goals']['G3_all_after_success'].update(minimumUnitCost=1),
   'fake_blocker':lambda p:p['informationCalibration']['twoJoinSpuriousG1']['joinBeforeRelease'].update(blockerFacts=[]),
   'join_world_promote':lambda p:p['informationCalibration']['twoJoinSpuriousG1']['joinBeforeCollect'].update(identityPreserved=True),
   'false_unit_cost':lambda p:p['informationCalibration']['perBoundaryG1']['requiredOffer'].update(minimumUnitFactsAcrossTwoBoundaries=2),
   'real_runtime_errors':lambda p:p['informationCalibration'].update(actualRuntime='VERIFIED',newActualRows=1)}
  self.mutations(ops)
 def test_bad_receipt_scope_and_seal(self):
  self.mutations({'source_pin':lambda p:p['sourcePins'].update({'experiments/cpp-qualification/receipts/proof.json':'0'*64}),
                  'tool_pin':lambda p:p['tools'].update({'scripts/fixture_assessment.py':'0'*64}),
                  'promote':lambda p:p.update(mayPromoteLive=True),
                  'new_source_composition':lambda p:p.update(preservesSourceComposition='QUALIFIED')})
  q=deepcopy(self.p);q['serialMonitor']['mixed']['knownCompletedMethodCount']=0
  with self.assertRaisesRegex(ValueError,'FIXTURE_ASSESSMENT_SEAL'):c.check(q)
 def mutations(self,ops):
  for name,f in ops.items():
   with self.subTest(name=name):
    q=deepcopy(self.p);f(q);q.pop('seal');q['seal']=c.digest(q)
    with self.assertRaises(ValueError):c.check(q)
if __name__=='__main__':unittest.main()

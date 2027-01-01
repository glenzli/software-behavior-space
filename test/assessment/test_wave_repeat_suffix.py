"""Lightweight conditional theorem controls on frozen Stage72 archive bytes.
These deliberately do NOT issue current source proofs or invoke native.
Actual CLI qualification/check is a separate coordinated transaction.
"""
import unittest,json
from copy import deepcopy
from collections import Counter
from unittest.mock import patch
from tempfile import TemporaryDirectory
from pathlib import Path
from src.feedback.runtime import ROOT,digest
from src.assessment import raw_wave_repeat as owner,wave_repeat_roster as r,raw_wave_pair as parent,current_registry

E=ROOT/'experiments/assessment-wave-repeat'
def read(path):return json.loads(path.read_bytes())
EX=read(E/'archive/interface-example.json')
O=read(E/'archive/independent-oracle.json')
P=read(ROOT/owner.PARENT_RECEIPT)
REL=P['relation']
EV=owner.caller_evidence(P,REL)


def q_for(N,j,k):
    q=deepcopy(EX['sourceRequestExample'])
    q['position']={'trialActionCount':N,'pairFinalMethodOrdinal':j}
    q['requestedSuffix']=[2]*k
    q['assumptions']['entries']=[deepcopy(q['assumptions']['entries'][0]) for _ in range(k)]
    q['assumptions']['driverTails']=[r.NORMAL]*(k+1)
    return q


def oracle_q(o):
    q=q_for(o['trialCount'],o['hypotheticalPairEndsAtCallerOrdinal'],o['requestedAdditional'])
    name=o['name'];a=q['assumptions'];entries=a['entries'];tails=a['driverTails']
    if name=='one_position_two_requested_earlier_tail_open':tails[0]=r.OPEN
    if name=='position_but_input_symbol_unknown':entries[0]['input']['supply']=r.OPEN
    if name=='position_but_other_symbol_supplied':entries[0]['input']={'supply':r.DIFFERENT,'parse':r.NORMAL,'token':1}
    if name=='token2_but_read_response_unqualified':entries[0]['input']['parse']=r.OPEN
    if name=='token2_parsed_but_before_readback_open':entries[0]['beforeReadback']=r.OPEN
    if name=='owner_trial_or_frame_not_bound':entries[0]['seam']=r.OTHER
    if name=='entered_but_local_completion_unqualified':entries[0]['methodFrame']=r.OPEN
    if name=='one_more_return_then_caller_tail_open':tails[1]=r.OPEN
    if name.startswith('final_method_return_'):tails[-1]=r.OPEN
    return q


def req_for(g3=False,goal=r.ATTEMPT,horizon=r.METHOD):
    req=deepcopy(EX['positiveAndNegativeIndependentRequirements']['g3PartialRequiredCapacity' if g3 else 'g2OneAdditionalMethod'])
    req.update(goal=goal,horizon=horizon);return req


class Repeat(unittest.TestCase):
    def setUp(self):
        n=patch.object(parent,'native_call',side_effect=AssertionError('pure conditional controls cannot issue actual source proof'))
        n.start();self.addCleanup(n.stop)
    def derive(self,q):return r.source_relation(q,REL,EV)
    def assess(self,q,req):
        relation,states,details=self.derive(q)
        return r.assess(req,relation,states,details)

    def test_independent_oracle_all_sixteen_supported_cases(self):
        cases=[o for o in O['oracleCases'] if o['requestedAdditional'] in (1,2)]
        self.assertEqual(len(cases),16)
        for o in cases:
            with self.subTest(o=o['name']):
                q=oracle_q(o);x,s,d=self.derive(q);ctx=x['sourceContext'];t=o['conditionalAdditionalMethodReturns']
                self.assertEqual(x['counts'],{'TRUE_PAIR':160,'FALSE_PAIR':192,'OPEN_ORIGINAL_PAIR':152})
                self.assertEqual(ctx['conditionalTemplateApplicationCount'],t)
                self.assertEqual(ctx['capacity']['requiredPositionCapacityFails'],o['requiredPositionCapacityFails'])
                self.assertEqual(ctx['capacity']['remaining'],o['sameTrialPositionCapacity'])
                expected_phase={'capacity':'position','driverTail':'previousTail','token':'inputSupply','input':'parse',
                                'before':'beforeReadback','identity':'sameWorldFrame','method':'methodPrimitiveFrame'}.get(o['conditionalStopPhase'])
                self.assertEqual(None if ctx['firstOperationalGap'] is None else ctx['firstOperationalGap']['phase'],expected_phase)
                if o['conditionalStopPhase']=='finalTail':self.assertEqual(ctx['finalDriverTailGap']['phase'],'finalDriverTail')

                group=Counter()
                for p in x['sourceRows']:
                    if p['status']=='OPEN_ORIGINAL_UNOFFERED_PAIR':
                        self.assertIsNone(p['knownMethodPrefixClock']);self.assertFalse(p['conditionalPrefixRminus']);continue
                    n=s[p['finalStateRef']]['state']['readers']
                    group[(n,p['parentPairReturn'],p['knownPrefixOutcome']['clearExpressionCount'])]+=1
                    self.assertEqual(p['knownMethodPrefixClock'],o['knownMethodPrefixClockRelativeToPairStart'])
                    target=p['fullDriverRequestedClock'] if o['name']=='final_method_return_driver_readback_required_open' else p['fullMethodRequestedClock']
                    self.assertEqual(target,o['requestedTargetCompletionClock'])
                self.assertEqual(group,Counter({(g['finalReaders'],g['originalCollectReturn'],g['knownCumulativeClearIncludingOriginal']):g['originalPairPoints']
                    for g in o['outcomesOnFixedPairGroups']}))
                self.assertEqual(x['RminusActual'],[]);self.assertEqual(x['RplusActual'],{'carrierClosed':False,'kind':'OPEN'})
                self.assertEqual(x['actualRuntime'],'UNKNOWN');self.assertEqual(x['newActualRows'],0)

    def test_terminal_goals_capacity_and_shorter_prefix(self):
        a=self.assess(q_for(3,2,1),req_for())
        self.assertEqual((a['primaryStatus'],a['counts']),( 'SAT', {'PASS':160,'OUTSIDE_SUCCESS_FILTER':192,'OUTSIDE_ENTERED_DOMAIN':152}))
        b=self.assess(q_for(4,2,2),req_for(True))
        self.assertEqual((b['primaryStatus'],b['counts']),('UNSAT',{'BAD':104,'OUTSIDE_ENTERED_DOMAIN':104}))
        self.assertEqual(b['notSelectedPoints'],296)
        for goal,status,kind in ((r.REQUIRED,'UNSAT','MISSING_REQUIRED_POSITION_CAPACITY'),(r.ATTEMPT,'UNKNOWN','OPEN_CONTINUATION')):
            for early in (False,True):
                q=q_for(3,2,2)
                if early:q['assumptions']['driverTails'][0]=r.OPEN
                z=self.assess(q,req_for(True,goal))
                self.assertEqual((z['primaryStatus'],z['counts'][kind]),(status,104))
                for y in z['classified']:
                    if y['classification']==kind:
                        self.assertEqual(y['knownCompletedPrefix']['methodClock'],2 if early else 3)
                        self.assertEqual(y['knownCompletedPrefix']['cumulativeClearExpressionCount'],1 if early else 2)
                        self.assertEqual(y['firstOperationalGap']['phase'],'previousTail' if early else 'position')
                        self.assertIsNone(y['requestedTarget']['completedClock'])
                        self.assertFalse(y['terminalPredicateEvaluated'])

    def test_driver_tail_distinct_target_and_unknown_selection(self):
        q=q_for(4,2,2);q['assumptions']['driverTails'][-1]=r.OPEN
        a=self.assess(q,req_for(True,horizon=r.METHOD));b=self.assess(q,req_for(True,horizon=r.DRIVER))
        self.assertEqual((a['primaryStatus'],b['primaryStatus']),('UNSAT','UNKNOWN'))
        self.assertEqual((a['counts']['BAD'],b['counts']['OPEN_CONTINUATION']),(104,104))
        for row in b['classified']:
            if row['classification']=='OPEN_CONTINUATION':
                self.assertEqual(row['knownCompletedPrefix']['methodClock'],4)
                self.assertEqual(row['knownCompletedPrefix']['cumulativeClearExpressionCount'],3)
                self.assertIsNone(row['requestedTarget']['completedClock']);self.assertFalse(row['terminalPredicateEvaluated'])
                self.assertEqual(row['firstOperationalGap']['phase'],'finalDriverTail')
        req=req_for(goal=r.REQUIRED);req['where']=['read','before','nonexistent']
        z=self.assess(q_for(2,2,1),req)
        self.assertEqual((z['primaryStatus'],z['counts']),('UNKNOWN',{'UNKNOWN_SELECTION':504}));self.assertEqual(z['witnessCount'],0)

    def test_unknown_observation_and_empty_domain(self):
        q=q_for(3,2,1);req=req_for()
        req['forbidden']=['read','outcome','unsupported']
        z=self.assess(q,req);self.assertEqual(z['primaryStatus'],'UNKNOWN');self.assertEqual(z['counts']['UNKNOWN_OBSERVATION'],160)
        req['where']=['lit',False];z=self.assess(q,req)
        self.assertEqual(z['primaryStatus'],'UNKNOWN');self.assertFalse(z['nonemptyDeclaredDomain'])

    def test_event_identity_no_endpoint_dedup_or_clock_by_ordinal(self):
        q=q_for(127+1,126,2);x,s,d=self.derive(q)
        refs=[]
        for p in x['sourceRows']:
            if p['status']!='CONDITIONAL_PAIR_WITH_SUFFIX_PREFIX':continue
            a,b=p['additionalOccurrences']
            self.assertEqual((a['callerOrdinal'],b['callerOrdinal']),(127,128))
            self.assertEqual((a['invocationOrdinal'],b['invocationOrdinal']),(3,4))
            self.assertEqual(a['worldRef'],b['worldRef'])
            self.assertEqual(a['localTemplateRef'],b['localTemplateRef'])
            self.assertEqual(a['methodEntryStateRef'],b['methodExitStateRef'])
            self.assertNotEqual(a['occurrenceRef'],b['occurrenceRef'])
            refs+=a['eventOccurrenceRefs']+b['eventOccurrenceRefs']
            self.assertEqual(p['knownMethodPrefixClock'],4)
            self.assertNotEqual(p['fullMethodTargetRef'],p['fullDriverTargetRef'])
        self.assertEqual(len(refs),len(set(refs)));self.assertEqual(len(refs),x['freshConditionalEventOccurrences'])
        q['assumptions']['trialOwnerRetainedFrame']=r.OPEN
        y,_,_=self.derive(q)
        self.assertEqual(y['sourceContext']['conditionalTemplateApplicationCount'],0)
        self.assertEqual(y['sourceContext']['firstOperationalGap']['phase'],'previousTail')
        for p in y['sourceRows']:
            if p['status']=='CONDITIONAL_PAIR_WITH_SUFFIX_PREFIX':
                self.assertIsNone(p['boundWorldRef']);self.assertIsNone(p['boundWorld'])
                self.assertEqual(p['conditionalPrefixRminus'],[]);self.assertTrue(p['parentPrefixRef'])
                self.assertEqual(p['knownMethodPrefixClock'],2)
        z=self.assess(q,req_for(True))
        self.assertEqual(z['primaryStatus'],'UNKNOWN')
        self.assertTrue(all(y['knownCompletedPrefix']['conditionalPrefixRef'] is None
                            and y['knownCompletedPrefix']['parentPrefixRef'] and y['knownCompletedPrefix']['methodClock']==2
                            for y in z['classified'] if y['classification']=='OPEN_CONTINUATION'))


    def test_strict_input_source_scope_and_invalid_template(self):
        invalid=[q_for(4,1,1),q_for(2,3,1),q_for(129,2,1),q_for(4,2,0),q_for(4,True,1),q_for(4,2,3)]
        q=q_for(3,2,1);q['requestedSuffix']=[True];invalid.append(q)
        q=q_for(3,2,1);q['premiseAuthority']='ACTUAL_CALLER_QUALIFIED';invalid.append(q)
        q=q_for(3,2,1);q['assumptions']['entries'][0]['input']={'supply':r.DIFFERENT,'parse':r.NORMAL,'token':2};invalid.append(q)
        q=q_for(3,2,1);q['assumptions']['entries'][0]['input']={'supply':r.DIFFERENT,'parse':r.NORMAL,'token':True};invalid.append(q)
        for q in invalid:
            with self.assertRaises(ValueError):r.source_shape(q)
        rr=deepcopy(REL);rr['known'][0]['collect']['journal'][0]['observed']=999
        with self.assertRaises(ValueError):r.local_templates(rr)
        rr=deepcopy(REL);rr['open'].pop()
        with self.assertRaises(ValueError):r.local_templates(rr)

    def test_receipt_scope_selfseal_not_independent_qualification(self):
        q=q_for(4,2,2);req=req_for(True)
        request={'format':'sbs.assessment-current-raw/1','provider':owner.PROVIDER,'qualificationRequest':q,'requirement':req}
        # This mock is only the future independently checked source seam. It
        # proves rejection of an inconsistent resealed receipt, not issuance
        # or any claim of a source proof from the archive.
        expected=owner.seal(owner.QUAL_FORMAT,{'request':q,'mockBoundaryForNegativeControl':True})
        forged=deepcopy(expected);forged['request']['position']['trialActionCount']=3
        forged['seal']=digest({k:v for k,v in forged.items() if k!='seal'})
        with TemporaryDirectory() as td:
            path=Path(td)/'fake.json';path.write_text(json.dumps(forged))
            with patch.object(owner,'_current_source',return_value=(expected,None,None,None,None)) as current:
                with self.assertRaisesRegex(ValueError,'WAVE_REPEAT_QUAL_RECEIPT_REPLAY'):
                    owner.issue(td,request,str(path))
                self.assertEqual(current.call_count,1)

    def test_source_or_diagnostic_drift_rejects_before_native(self):
        q=q_for(3,2,1)
        data={parent.SOURCE:(ROOT/'experiments/state-erasure/archive/original.hpp').read_bytes(),
              parent.TEST:(ROOT/'experiments/raii-release/archive/playback_session_handoff_test.cpp.txt').read_bytes()}
        with TemporaryDirectory() as td:
            base=Path(td)
            for changed in data:
                for name,b in data.items():
                    p=base/name;p.parent.mkdir(parents=True,exist_ok=True)
                    p.write_bytes(b+(b'\n// disposable drift\n' if name==changed else b''))
                with self.assertRaisesRegex(ValueError,'CURRENT_WAVE_SOURCE_DRIFT'):
                    owner.qualify(td,q)
        parent.native_call.assert_not_called()

    def test_parent_archive_pins_and_old_scope_preserved(self):
        self.assertTrue(current_registry.select(owner.PROVIDER) is owner)
        self.assertTrue(current_registry.select(parent.PROVIDER) is parent)
        self.assertEqual(EV['typedCallerAST'],'ABSENT')
        self.assertEqual(len(EV['anchorRefs']),17)
        self.assertEqual(REL['priorCollectComposition'],'NOT_QUALIFIED')
        old=read(ROOT/'experiments/assessment-wave-pair/receipts/g3-repeat-proof.json')
        self.assertEqual(old['report']['primaryStatus'],'UNKNOWN')
        self.assertEqual(old['report']['stages'][0]['monitor']['counts']['OPEN_CONTINUATION'],104)
        self.assertEqual(owner.tools()[owner.PARENT_RECEIPT],r.PARENT_SHA)

if __name__=='__main__':unittest.main()

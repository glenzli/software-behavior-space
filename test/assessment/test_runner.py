import copy,json,unittest
from src.assessment import runner,admission
from src.feedback.runtime import ROOT,digest


def get(name,kind='requests'):
    if kind=='requests':p=ROOT/'experiments/assessment/requests'/(name+'.json')
    else:p=ROOT/'experiments/assessment/receipts'/(name+'-proof.json')
    return json.loads(p.read_text())


class AssessmentTests(unittest.TestCase):
    def test_demand_primary_rebind(self):
        x=runner.check(get('demand-rebind'),get('demand-rebind','receipts'))
        self.assertEqual(x['admittedStages'],[0,1])
        a,b=x['stages'];self.assertEqual(a['certificate']['primaryStatus'],'UNKNOWN')
        self.assertEqual(b['certificate']['primaryStatus'],'SAT')
        self.assertEqual(b['certificate']['unrestricted']['status'],'UNKNOWN')
        self.assertFalse(b['certificate']['policy']['boundsAgree'])
        self.assertEqual(b['certificate']['policy']['schedule']['wordCounts'],{'2':'35'})
        point=a['gapPlan']['candidatePoints'][0]
        self.assertEqual(point['contexts'][0]['word'],['start-A','abort-A'])
        self.assertEqual(point['point']['missing']['id'],'events.once.abort')
        self.assertIsNone(point['point']['afterStateId'])
        self.assertFalse(point['point']['actualProbeAuthorized'])
        self.assertEqual(x['rebind']['unchangedProductRows'],51)
        self.assertEqual(len(x['rebind']['changedContextsOfSameSourceCell']),3)
        self.assertTrue(all(c['after']['kind']=='pass' for c in x['rebind']['changedContextsOfSameSourceCell']))
        self.assertFalse(x['rebind']['incrementalSolverReuseClaim'])
        self.assertEqual(x['actualRuntime'],'UNKNOWN')

    def test_archive_budget_and_wrong_next(self):
        for n,why in [('no-advance','UNKNOWN_NO_APPROVED_ARCHIVE_SUCCESSOR'),
                      ('unmatched-next','UNKNOWN_APPROVED_NEXT_STAGE_NOT_MATCHED_TO_DEMAND')]:
            x=runner.check(get(n),get(n,'receipts'))
            self.assertEqual(x['admittedStages'],[0])
            self.assertEqual(x['primaryStatus'],'UNKNOWN');self.assertEqual(x['stopReason'],why)
            self.assertIsNone(x['rebind']);a=x['stages'][0]['gapPlan']
            self.assertNotIn('matchedRecordedPoint',a)
        self.assertEqual(a['candidatePoints'][0]['point']['actionId'],'abort-B')

    def test_independent_unrestricted_requirement(self):
        x=runner.check(get('unrestricted-rebind'),get('unrestricted-rebind','receipts'))
        self.assertEqual(x['primaryGoal'],'UNRESTRICTED_PREFIX_SAFETY')
        self.assertEqual(x['admittedStages'],[1,2]);self.assertEqual(x['primaryStatus'],'SAT')
        a,b=x['stages']
        self.assertEqual(a['certificate']['unrestricted']['status'],'UNKNOWN')
        self.assertEqual(b['certificate']['unrestricted']['safeThrough'],2)
        self.assertEqual(b['certificate']['unrestricted']['knownBad']['distance'],3)
        self.assertFalse(b['certificate']['unrestricted']['knownBad']['withinRequestedH'])
        self.assertEqual(b['certificate']['unrestricted']['knownBad']['terminal']['remaining']['base'],None)

    def test_reject_unpinned_or_unsupported_claim(self):
        r=get('demand-rebind')
        bad=copy.deepcopy(r);bad['source']['sourceSHA']='0'*64
        with self.assertRaisesRegex(ValueError,'ASSESS_SOURCE_SCOPE'):runner.issue(bad)
        bad=copy.deepcopy(r);bad['requirement']['clock']='wall time'
        with self.assertRaisesRegex(ValueError,'ASSESS_REQUIREMENT_NOT_ADMITTED'):runner.issue(bad)
        bad=copy.deepcopy(r);bad['requirement']['observation']='actual runtime observer'
        with self.assertRaisesRegex(ValueError,'ASSESS_REQUIREMENT_NOT_ADMITTED'):runner.issue(bad)
        bad=copy.deepcopy(r);doc=admission.load();bad['source']['approvedStages'][1]={'stage':2,'semanticRef':doc['stages'][2]['semanticRef']}
        with self.assertRaisesRegex(ValueError,'ASSESS_NO_STAGE_SKIP'):runner.issue(bad)
        bad=copy.deepcopy(r);bad['source']['approvedStages'][1]['semanticRef']='0'*64
        with self.assertRaisesRegex(ValueError,'ASSESS_STAGE_PINS'):runner.issue(bad)

    def test_stop_when_primary_already_proved_or_refuted(self):
        r=get('demand-rebind');r['requirement']['H']=1
        p=runner.issue(r)['report'];self.assertEqual(p['admittedStages'],[0])
        self.assertEqual(p['primaryStatus'],'SAT');self.assertIsNone(p['rebind'])
        r=get('demand-rebind');doc=admission.load();r['source']['approvedStages']=[{'stage':4,'semanticRef':doc['stages'][4]['semanticRef']}]
        r['requirement']['H']=3;r['requirement']['always']=['start-A']
        p=runner.issue(r)['report'];self.assertEqual(p['primaryStatus'],'UNSAT')
        self.assertEqual(p['stopReason'],'PRIMARY_REFUTED_ON_DECLARED_MODEL')
        self.assertEqual(p['actualRuntime'],'UNKNOWN')
        self.assertEqual(p['stages'][0]['gapPlan']['candidatePoints'],[])

    def test_resealed_fake_runtime_or_source_plan_refused(self):
        p=get('demand-rebind','receipts');bad=copy.deepcopy(p)
        bad['report']['actualRuntime']='SAFE';bad['seal']=digest({k:v for k,v in bad.items() if k!='seal'})
        with self.assertRaisesRegex(ValueError,'ASSESS_ROUTE_OR_REPORT_DIFFERS'):runner.check(get('demand-rebind'),bad)
        bad=copy.deepcopy(p);bad['report']['stages'][0]['gapPlan']['candidatePoints'][0]['point']['sourceStateId']='state_2'
        bad['seal']=digest({k:v for k,v in bad.items() if k!='seal'})
        with self.assertRaisesRegex(ValueError,'ASSESS_ROUTE_OR_REPORT_DIFFERS'):runner.check(get('demand-rebind'),bad)


if __name__=='__main__':unittest.main()

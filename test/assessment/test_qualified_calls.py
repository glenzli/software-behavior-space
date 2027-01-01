import copy
import json
from pathlib import Path
import unittest
from src.assessment import roster,qualified_calls as q
from src.feedback.runtime import digest

ROOT=Path(__file__).resolve().parents[2]
BASE=ROOT/'experiments/assessment-completion'


def request(name):
    return json.loads((BASE/'requests'/f'{name}.json').read_text())


def archived(name):
    return json.loads((BASE/'receipts'/f'{name}-proof.json').read_text())


class QualifiedCallAssessment(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.provider,cls.checked=q.load_provider()
        cls.ori=q.bind(request('typed-exits'),cls.provider,cls.checked)
        cls.r=q.ingest(cls.ori,cls.provider['historical']['rows'])

    def test_typed_completion_and_counterexample(self):
        status=lambda name:roster.assess(request(name)['requirement'],self.r)
        x=status('typed-exits')
        self.assertEqual((x['primaryStatus'],x['counts']),('SAT',{'PASS':8}))
        self.assertTrue(x['allDeclaredCompletionsQualified'])
        x=status('no-raise')
        self.assertEqual((x['primaryStatus'],x['counts']),('UNSAT',{'BAD':4,'PASS':4}))
        self.assertEqual(sorted(z['params']['libraw_orientation'] for z in x['qualifiedBadWitnesses']),[-1,1,2,7])
        self.assertEqual(sum(z['evidenceClass']=='ARCHIVED_ISOLATED_NATIVE_RAISE' for z in x['qualifiedBadWitnesses']),2)
        self.assertEqual(sum(z['evidenceClass']=='CONDITIONAL_SOURCE_ONLY_NO_ARCHIVED_NATIVE_ROW' for z in x['qualifiedBadWitnesses']),2)
        x=status('wrong-normal')
        self.assertEqual(x['primaryStatus'],'UNSAT')
        self.assertEqual(x['qualifiedBadWitnesses'][0]['outcome'],{'kind':'RETURN','type':'int','value':8})

    def test_open_even_tautology_has_no_completion_clock(self):
        req=request('open-even-tautology')
        rr=q.ingest(q.bind(req,self.provider,self.checked),[])
        x=roster.assess(req['requirement'],rr)
        self.assertEqual(x['primaryStatus'],'UNKNOWN')
        self.assertFalse(x['semanticRosterClosed'])
        self.assertFalse(x['allDeclaredCompletionsQualified'])
        self.assertEqual([y['kind'] for y in x['frontier']],['OPEN_SOURCE','SEMANTIC_ROSTER_OPEN'])
        self.assertTrue(all(y['qualifiedClockConsumed'] is None for y in x['frontier']))
        self.assertEqual(x['multiInvocationHorizon'],'NOT_QUALIFIED')
        self.assertFalse(x['qualifiedBadWitnesses'])

    def test_missing_observation_known_completion_not_source_open(self):
        x=roster.assess(request('missing-observation')['requirement'],self.r)
        self.assertEqual((x['primaryStatus'],x['counts']),('UNKNOWN',{'UNKNOWN_OBSERVATION':8}))
        self.assertTrue(x['allDeclaredCompletionsQualified'])
        self.assertTrue(all(y['kind']=='MONITOR_READ_GAP' and y['qualifiedClockConsumed']==1 for y in x['frontier']))

    def test_roster_coverage_and_identity(self):
        req=request('typed-exits')['requirement']
        for mutate in [lambda r:r['rows'].pop(),lambda r:r['declaredPoints'].clear(),
                       lambda r:r['rows'][1].update(params=r['rows'][0]['params']),
                       lambda r:r['rows'][0].update(scopeRef='0'*64),
                       lambda r:r.update(clock='DECLARED_DRIVER_COMMAND_INCLUDING_IDLE_OR_REJECTION'),
                       lambda r:r.update(policyFiltered=True)]:
            rr=copy.deepcopy(self.r);mutate(rr)
            with self.assertRaises(ValueError):roster.assess(req,rr)

    def test_partial_roster_counterexample_dominance(self):
        # Pure consumer control, not a claimed provider/source execution:
        # replace one previously known point with explicitly unresolved evidence.
        rr=copy.deepcopy(self.r);x=rr['rows'][0]
        x.update(status='OPEN',outcome=None,completedClock=None,relationRef=None,journalRef=None,
                 branch=None,reason='DECLARED_TEST_GAP',evidenceClass='UNQUALIFIED_OPEN',historicalEvidence=None)
        rr['semanticRosterClosed']=False
        self.assertEqual(roster.assess(request('typed-exits')['requirement'],rr)['primaryStatus'],'UNKNOWN')
        self.assertEqual(roster.assess(request('no-raise')['requirement'],rr)['primaryStatus'],'UNSAT')
        rr['rows'][0]['completedClock']=1
        with self.assertRaises(ValueError):roster.assess(request('typed-exits')['requirement'],rr)

    def test_source_request_cannot_rebind_clock_or_source(self):
        for field in ('sourceRef','scopeRef','qualificationRef','actorRef','actionRef','receiptSHA','receiptSeal'):
            req=request('typed-exits');req['source'][field]='0'*64
            with self.assertRaises(ValueError):q.bind(req,self.provider,self.checked)
        req=request('typed-exits');req['requirement']['clock']='DECLARED_DRIVER_COMMAND_INCLUDING_IDLE_OR_REJECTION'
        with self.assertRaises(ValueError):q.bind(req,self.provider,self.checked)
        req=request('typed-exits');req['requirement']['forbidden']=['eq',['read','before','secret'],['lit',True]]
        with self.assertRaises(ValueError):q.bind(req,self.provider,self.checked)

    def test_native_roster_port_rejects_omitted_branch_and_open_completion(self):
        relation=copy.deepcopy(self.ori)
        relation['controlCoverage']['branches'][0]['pointRefs'].pop()
        with self.assertRaises(ValueError):q.ingest(relation,[])
        rr=copy.deepcopy(self.ori);rr['rows'][0]['Rplus']['carrierClosed']=False
        with self.assertRaises(ValueError):q.ingest(rr,[])
        req=request('open-even-tautology')
        rr=copy.deepcopy(q.bind(req,self.provider,self.checked))
        rr['rows'][0]['outcome']={'kind':'RETURN','type':'int','value':0}
        with self.assertRaises(ValueError):q.ingest(rr,[])

    def test_report_contract_keeps_stage50_owner_and_distinct_clocks(self):
        a=json.loads((ROOT/'experiments/assessment/receipts/demand-rebind-report.json').read_text())
        b=json.loads((BASE/'receipts/typed-exits-report.json').read_text())
        self.assertEqual(set(a),set(b))
        self.assertEqual(set(a['stages'][0]),set(b['stages'][0]))
        self.assertEqual(a['format'],b['format'])
        self.assertNotEqual(a['primaryGoal'],b['primaryGoal'])
        self.assertEqual(b['stages'][0]['monitor']['clock'],roster.CLOCK)
        self.assertEqual(b['stages'][0]['certificate']['multiInvocationHorizon'],'NOT_QUALIFIED')

    def test_resealed_false_report_rejected(self):
        req=request('typed-exits');real=archived('typed-exits')
        self.assertEqual(q.check(req,real)['primaryStatus'],'SAT')
        candidate=copy.deepcopy(real);candidate['report']['actualRuntime']='SAT'
        candidate['seal']=digest({k:v for k,v in candidate.items() if k!='seal'})
        with self.assertRaises(ValueError):q.check(req,candidate)


if __name__=='__main__':unittest.main()

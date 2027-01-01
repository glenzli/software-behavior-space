import copy,json,unittest
from pathlib import Path
from unittest.mock import patch
from src.assessment.wave_goal_projection import synthetic_readout as s,core
from src.assessment import wave_chain_roster as native
from src.feedback.runtime import digest

REQ=Path('experiments/assessment-wave-synthetic/requests/requirements.json')
class SyntheticReadout(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r=json.loads(REQ.read_bytes());cls.p,cls.parent,cls.bridge,cls.pins=s.replay()
        # Neither old complete-source row intake nor old formula/result expansion
        # is allowed to implement synthetic goal decisions.
        with patch.object(core,'_values',side_effect=AssertionError('old formula')),patch.object(core,'certify',side_effect=AssertionError('old roster')),patch.object(core,'calculate',side_effect=AssertionError('old calculation')),patch.object(core,'expand',side_effect=AssertionError('old source expansion')),patch.object(native,'_ports',side_effect=AssertionError('old native source roster')):
            cls.proof=s.derive(cls.r,cls.p,cls.parent,cls.bridge,cls.pins)
        cls.views={v['view']:v for v in cls.proof['results']}
        cls.bases={b['view']:b for b in cls.proof['bases']}
    def result(self,v,q):return next(z['result'] for z in self.views[v]['requirements'] if z['id']==q)
    def counts(self,v,q,status,**expected):
        z=self.result(v,q);self.assertEqual(z['primaryStatus'],status)
        self.assertEqual({k:n for k,n in z['counts'].items() if k!='NOT_SELECTED'},expected)
        self.assertEqual(sum(z['counts'].values()),504)
        self.assertEqual(len({ref for c in z['classes'] for ref in c['pointRefs']}),504)
    def test_independent_where_forbidden_all_six(self):
        for v in ('baseline','variant','variant-clear-withdrawn'):
            q=self.result(v,'g1-admitted');self.assertEqual(q['selectedPoints'],144)
        self.counts('baseline','g1-admitted','SAT',PASS=72,OUTSIDE_ENTERED_DOMAIN=72)
        self.counts('variant','g1-admitted','UNSAT',BAD=72,OUTSIDE_ENTERED_DOMAIN=72)
        self.counts('variant-clear-withdrawn','g1-admitted','UNKNOWN',OPEN_SOURCE=72,OUTSIDE_ENTERED_DOMAIN=72)
        self.counts('baseline','g1-all-positive','UNSAT',PASS=72,BAD=192,OUTSIDE_ENTERED_DOMAIN=72)
        self.counts('variant','g1-all-positive','UNSAT',BAD=264,OUTSIDE_ENTERED_DOMAIN=72)
        self.counts('variant-clear-withdrawn','g1-all-positive','UNSAT',OPEN_SOURCE=72,BAD=192,OUTSIDE_ENTERED_DOMAIN=72)
        self.counts('baseline','g1-attempt-slot0','UNKNOWN',PASS=36,OPEN_SOURCE=36)
        self.counts('variant','g1-attempt-slot0','UNSAT',BAD=36,OPEN_SOURCE=36)
        self.counts('variant-clear-withdrawn','g1-attempt-slot0','UNKNOWN',OPEN_SOURCE=72)
        self.counts('baseline','g1-required-slot0','UNSAT',PASS=36,MISSING_REQUIRED_OFFER=36)
        self.counts('variant','g1-required-slot0','UNSAT',BAD=36,MISSING_REQUIRED_OFFER=36)
        self.counts('variant-clear-withdrawn','g1-required-slot0','UNSAT',OPEN_SOURCE=36,MISSING_REQUIRED_OFFER=36)
        for v in ('baseline','variant'):self.counts(v,'g2-local','SAT',PASS=88,OUTSIDE_ENTERED_DOMAIN=52)
        self.counts('variant-clear-withdrawn','g2-local','UNKNOWN',OPEN_SOURCE=32,PASS=56,OUTSIDE_ENTERED_DOMAIN=52)
        self.counts('baseline','g3-repeat','UNKNOWN',OPEN_CONTINUATION=104,OUTSIDE_ENTERED_DOMAIN=104)
        self.counts('variant','g3-repeat','UNKNOWN',OPEN_CONTINUATION=32,OUTSIDE_SUCCESS_FILTER=72,OUTSIDE_ENTERED_DOMAIN=104)
        self.counts('variant-clear-withdrawn','g3-repeat','UNKNOWN',OPEN_SOURCE=104,OUTSIDE_ENTERED_DOMAIN=104)
    def test_no_old_identity_transfer_and_prefix_scope(self):
        sets=[]
        old={x['oldPointRefCalibrationOnly'] for key in ('matchedKnown','matchedOpen') for x in self.p['comparison'][key]}
        for view,b in self.bases.items():
            ids={x['pointRef'] for c in b['members'] for x in c['points']};sets.append(ids);self.assertFalse(ids&old)
            self.assertEqual(len(ids),504)
            if view=='variant-clear-withdrawn':
                opened=[c for c in b['members'] if c['offer'] and not c['targetComplete']]
                self.assertEqual(sum(c['weight'] for c in opened),104)
                for c in opened:
                    self.assertEqual(c['knownPrefixClock'],1);self.assertIsNone(c['targetCompletedClock']);self.assertEqual(set(c['roleValues']),{'n','b','i'})
                    self.assertEqual(c['firstOpen']['primitive'],'ClearOrdered');self.assertTrue(all('conditionalRelationRef' not in z and z['pointRef']!=z['inputTemplatePointRef'] for z in c['points']))
        self.assertEqual(len(set.union(*sets)),1512)
        for v in self.views:
            for q in self.views[v]['requirements']:
                for c in q['result']['classes']:
                    if c['classification'] in ('OPEN_SOURCE','OPEN_CONTINUATION','OUTSIDE_SUCCESS_FILTER','MISSING_REQUIRED_OFFER'):
                        self.assertIsNone(c['targetCompletedClock']);self.assertFalse(c['terminalPredicateEvaluated'])
                    if c['classification']=='OPEN_SOURCE' and c['knownPrefixClock'] is not None:self.assertEqual(c['knownPrefixClock'],1)
                    if c['classification']=='OPEN_CONTINUATION':self.assertEqual(c['knownPrefixClock'],2)
        self.assertEqual(self.proof['actualRminus'],[]);self.assertEqual(self.proof['actualRuntime'],'UNKNOWN')
    def test_selected_constant_terminal_cannot_discharge_open(self):
        q=copy.deepcopy(self.r['requirements'][0]['requirement']);q['forbidden']=['lit',False]
        z=s.assessment(q,self.bases['variant-clear-withdrawn']);self.assertEqual(z['primaryStatus'],'UNKNOWN');self.assertEqual(z['counts']['OPEN_SOURCE'],72)
        self.assertEqual(z['forbidden']['notEvaluated'],'NO_ENTERED_QUALIFIED_TARGET_COMPLETION')
        # Unsupported terminal syntax not evaluated on exclusively OPEN target;
        # same entered syntax refuses on complete carrier.
        q['forbidden']=['eq',['read','outcome','releaseOutcome','oldFixtureMarker'],['lit',None]]
        self.assertEqual(s.assessment(q,self.bases['variant-clear-withdrawn'])['primaryStatus'],'UNKNOWN')
        with self.assertRaises(core.RefinementRequired):s.assessment(q,self.bases['variant'])
    def test_refusal_authority_and_selfseal(self):
        for k,v in [('authority','CURRENT_SOURCE'),('statementProofSHA','0'*64),('views',['variant'])]:
            q=copy.deepcopy(self.r);q[k]=v
            with self.assertRaises(ValueError):s.request_shape(q)
        p=copy.deepcopy(self.proof);p['results'][1]['requirements'][0]['result']['primaryStatus']='SAT';p['seal']=digest({k:v for k,v in p.items() if k!='seal'})
        with patch.object(s,'issue',return_value=self.proof):
            with self.assertRaisesRegex(ValueError,'SYNTHETIC_PROOF_REPLAY'):s.check(self.r,p)
        with self.assertRaises(ValueError):s.load_doc('-',100)

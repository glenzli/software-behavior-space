import copy,json,unittest
from pathlib import Path
from unittest.mock import patch
from src.assessment import archived_generated_calls as a,roster,qualified_calls as py,typescript_calls as ts
from src.feedback.runtime import digest,sha

ROOT=Path.cwd();REQUEST=ROOT/'experiments/assessment-generated-calls/requests/requirements.json'
EXPECT={
 'py-missing-observation':('UNKNOWN',{'UNKNOWN_OBSERVATION':8}),
 'py-no-raise':('UNSAT',{'BAD':4,'PASS':4}),
 'py-open-even-tautology':('UNKNOWN',{'OPEN_SOURCE':1}),
 'py-typed-exits':('SAT',{'PASS':8}),
 'py-wrong-normal':('UNSAT',{'BAD':1,'PASS':7}),
 'ts-dom-open':('UNKNOWN',{'OPEN_SOURCE':1}),
 'ts-mixed-accept':('UNKNOWN',{'OPEN_SOURCE':2,'PASS':1}),
 'ts-mixed-refute':('UNSAT',{'BAD':1,'OPEN_SOURCE':2}),
 'ts-only-select-true':('UNSAT',{'BAD':4,'PASS':15}),
 'ts-typed-returns':('SAT',{'PASS':19}),
 'py-typed-pair-membership':('SAT',{'PASS':8}),
}
class ArchivedGeneratedCalls(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r=json.loads(REQUEST.read_bytes())
        # Old source verifier and owner re-issue are not permitted in Python
        # path; sole child is the fixed math bridge (it calls buildRelation,
        # independently checked serials, NEVER symbolic_roster.admission.load).
        with patch.object(py,'load_provider',side_effect=AssertionError('old source checker')),patch.object(ts,'load_provider',side_effect=AssertionError('old source checker')),patch.object(py,'issue',side_effect=AssertionError('old owner')),patch.object(ts,'issue',side_effect=AssertionError('old owner')):
            cls.b,cls.orig,cls.sym,cls.pins=a.replay();cls.proof=a.derive(cls.r,cls.b,cls.orig,cls.sym,cls.pins)
        cls.bases={x['sourceCase']:x for x in cls.proof['bases']};cls.goals={x['id']:x for x in cls.proof['goals']}
    def test_exact_native_reports_and_independent_pairs(self):
        self.assertEqual(set(self.goals),set(EXPECT))
        for key,(status,counts) in EXPECT.items():
            q=self.goals[key];r=q['result'];self.assertEqual((r['primaryStatus'],r['counts']),(status,counts))
            self.assertEqual(sum(counts.values()),len(self.bases[q['sourceCase']]['typedRoster']['rows']))
            if key=='py-typed-pair-membership':continue
            pre,stem=key.split('-',1);d='assessment-completion' if pre=='py' else 'assessment-typescript'
            old=json.loads((ROOT/'experiments'/d/'receipts'/(stem+'-proof.json')).read_bytes());self.assertTrue(a.seal_ok(old))
            old=old.get('nativeProof',old);self.assertTrue(a.seal_ok(old));stage=old['report']['stages'][0]
            self.assertEqual(r['classified'],stage['monitor']['classifications'])
            self.assertEqual(r['qualifiedBadWitnesses'],stage['certificate']['knownBadWitnesses'])
            self.assertEqual(r['frontier'],stage['gapPlan']['candidatePoints'])
            self.assertEqual(r['primaryStatus'],old['report']['primaryStatus'])
        # New pair goal not based on archived Stage60 literal monitor; alter only
        # independent allowed pair x=5 output8 -> 5 to make exactly one BAD.
        q=copy.deepcopy(next(z['requirement'] for z in self.r['goals'] if z['id']=='py-typed-pair-membership'))
        q['forbidden'][1][1][3][1][1][2][1]=5
        r=roster.assess(q,self.bases['shadow-orientation']['typedRoster'])
        self.assertEqual(r['counts'],{'PASS':7,'BAD':1})
        self.assertEqual(r['qualifiedBadWitnesses'][0]['params'],{'libraw_orientation':5})
    def test_raise_is_complete_open_is_not(self):
        allrows=[]
        for basis in self.bases.values():allrows.extend(basis['typedRoster']['rows'])
        self.assertEqual(len(allrows),32);self.assertEqual(len({z['pointRef'] for z in allrows}),32)
        complete=[z for z in allrows if z['status']=='EXACT_CONDITIONAL_COMPLETION'];raised=[z for z in complete if z['outcome']['kind']=='RAISE'];opened=[z for z in allrows if z['status']=='OPEN']
        self.assertEqual((len(complete),len(raised),len(opened)),(28,4,4));self.assertTrue(all(z['completedClock']==1 for z in raised))
        self.assertTrue(all(z['outcome'] is None and z['completedClock'] is None and z['journalRef'] is None and z['relationRef'] is None for z in opened))
        self.assertFalse(self.bases['paint-mixed-carrier']['typedRoster']['semanticRosterClosed'])
        self.assertEqual(self.proof['currentSourceVerifierInvocations'],0);self.assertEqual(self.proof['archiveSourceVerifierInvocations'],0)
        self.assertEqual(self.proof['actualRuntime'],'UNKNOWN');self.assertFalse(self.proof['newSourceQualificationIssued'])
        # Genuine read error vs lazy guard on a normal RETURN.
        req=copy.deepcopy(next(x['requirement'] for x in self.r['goals'] if x['id']=='py-no-raise'))
        kind=['eq',['read','outcome','kind'],['lit','RAISE']];message=['eq',['read','outcome','exception','message'],['lit','unsupported LibRaw orientation: 7']]
        rr=self.bases['shadow-orientation']['typedRoster'];req['forbidden']=['and',kind,message]
        self.assertEqual(roster.assess(req,rr)['counts'],{'PASS':7,'BAD':1})
        req['forbidden']=['and',message,kind];r=roster.assess(req,rr)
        self.assertEqual(r['counts'],{'PASS':3,'BAD':1,'UNKNOWN_OBSERVATION':4})
        self.assertEqual({x['reason'] for x in r['classified'] if x['classification']=='UNKNOWN_OBSERVATION'},{'missing or unqualified monitor read'})
        req['forbidden']=['contains',['lit',[]],['array',['read','params','libraw_orientation'],['read','outcome','notAvailable']]]
        self.assertEqual(roster.assess(req,rr)['counts'],{'UNKNOWN_OBSERVATION':8})
    def test_archive_scope_refusals_and_resealed_result(self):
        q=copy.deepcopy(self.r);q['authority']='CURRENT_SOURCE';self.assertRaises(ValueError,a.request_shape,q)
        q=copy.deepcopy(self.r);q['symbolicReceiptSHA']='0'*64;self.assertRaises(ValueError,a.request_shape,q)
        q=copy.deepcopy(self.r);q['goals'][0]['source']['scopeRef']=self.bases['shadow-matrix-unsupported']['scopeRef']
        with self.assertRaisesRegex(ValueError,'ARCHIVED_CALL_GOAL_SOURCE_IDENTITY'):a.derive(q,self.b,self.orig,self.sym,self.pins)
        # Internal bridge relation check refuses mutated row even if proof data
        # self-seals. Neither old tape status nor same source name grants scope.
        b=copy.deepcopy(self.b);r=next(x for x in b['cases'] if x['id']=='paint-mixed-carrier')['relation'];r['rows'].pop()
        with self.assertRaisesRegex(ValueError,'ARCHIVED_CALL_EXACT_BASIS'):a.derive(self.r,b,self.orig,self.sym,self.pins)
        p=copy.deepcopy(self.proof);p['goals'][0]['result']['primaryStatus']='SAT';p['seal']=digest({k:v for k,v in p.items() if k!='seal'})
        with patch.object(a,'issue',return_value=self.proof):
            with self.assertRaisesRegex(ValueError,'ARCHIVED_CALL_PROOF_REPLAY'):a.check(self.r,p)
        with self.assertRaises(ValueError):a.load_doc('-',100)

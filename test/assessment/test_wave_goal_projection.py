"""Archive replay and route-mock checks only; no new static source qualification.
Run via unittest or script --issue-archive-fixtures to regenerate known examples.
Actual public assess/verify independently invokes fixed native static owner once.
"""
import copy,json,sys,unittest,tempfile
from pathlib import Path
from unittest.mock import patch
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT))
from src.feedback.runtime import canonical,digest,sha,ROOT as UPSTREAM
from src.assessment import raw_wave_pair as source,wave_chain_roster as native
from src.assessment.wave_goal_projection import certificate as owner,core
BASE=ROOT/'experiments/assessment-wave-projection'
SOURCE_RECEIPT=UPSTREAM/'experiments/raii-release/receipts/proof.json'
# Isolated exact archived header/test bytes; no dependence on a developer's
# current private Wave checkout in archive-only tests.
FIXTURE=tempfile.TemporaryDirectory(prefix='sbs-wave-projection-archive-')
WORKSPACE=FIXTURE.name
for name,src in ((source.SOURCE,'experiments/state-erasure/archive/original.hpp'),
                 (source.TEST,'experiments/raii-release/archive/playback_session_handoff_test.cpp.txt')):
    dst=Path(WORKSPACE)/name;dst.parent.mkdir(parents=True,exist_ok=True)
    dst.write_bytes((UPSTREAM/src).read_bytes())
SOURCE_SHA='707f67fb2e8bacb1cbfa82e57168480ee7609754f2fb84ec92500cb8690fc2c1'
NAMES=('g1-admitted','g1-all-positive','g1-attempt-slot0','g1-required-slot0','g2-local','g3-repeat')
PROOFS=dict(zip(NAMES,(
 '44e947d44239827ab5e87073ce278d7fe5d9a6dec0cecd73f6c8747ae1fc454a',
 '9760396288034a3036412f5aa3cf05226143fb816a96e4f7e807f622c61681de',
 '1fc726cbf1abe23ba329126d9b54007f68ddb69236140764b0fc5da8648f03b4',
 'b939dfad4425524becd71a6037d2fe69d426164f6bcba3b5e4f93a9d91aa43f1',
 '7f1ab9fd98b737522073c2638f4d3236cc43ff45d2a350d3fdda86ae12538fb8',
 'cf66d2660f937b673d15dcd98e82972b68908dd1894ea1f1d73f434306aabdb3'
)))

def read(p,h=None):
    data=p.read_bytes()
    assert h is None or sha(data)==h
    return source._decode(data)

def frozen_inputs():
    raw=source.snapshot(WORKSPACE);rp,pins=owner.tool_pins()
    b=SOURCE_RECEIPT.read_bytes();assert sha(b)==SOURCE_SHA
    old=source._decode(b)
    proofs={n:read(UPSTREAM/f'experiments/assessment-wave-pair/receipts/{n}-proof.json',h) for n,h in PROOFS.items()}
    c=proofs[NAMES[0]]['qualifierCheck'];q=proofs[NAMES[0]]['request']['qualificationRequest']
    for v in proofs.values():
        assert v['tools']==rp and v['qualificationReceiptRef']['byteSHA']==SOURCE_SHA
        assert v['qualificationReceiptRef']['seal']==old['seal'] and canonical(v['qualifierCheck'])==canonical(c)
        assert canonical(v['request']['qualificationRequest'])==canonical(q)
        assert v['seal']==digest({k:x for k,x in v.items() if k!='seal'})
    source.source_request(q,raw);r=source.bind(q,old)
    return (old,r,c,raw,b),pins,proofs

def requests(proofs):
    q=proofs[NAMES[0]]['request']['qualificationRequest']
    goals=[{'id':n,'projection':owner.BASE,'requirement':v['request']['requirement']} for n,v in proofs.items()]
    base=goals[0]['requirement']
    R=lambda root,*path:['read',root,*path];L=lambda x:['lit',x];EQ=lambda x,y:['eq',x,y];NE=lambda x,y:['ne',x,y]
    def refined(n):
        return {**base,'role':f'Check final literal [A] on before n={n},nonempty retired,requested slot0',
                'slots':[0],'where':['and',EQ(R('before','readers'),L(n)),NE(R('before','retired'),L([]))],
                'forbidden':EQ(R('afterPrefix','final','retired'),L(['A']))}
    goals += [
        {'id':'selected-final-A','projection':owner.LITERAL,'requirement':refined(2)},
        {'id':'cleared-final-A','projection':owner.LITERAL,'requirement':refined(1)},
        {'id':'unsupported-exact-index','projection':owner.BASE,'requirement':{**base,'role':'Exact identity index is outside scalar projection',
                                                                      'where':L(True),'forbidden':EQ(R('afterPrefix','final','retired',1),L('B'))}},
        {'id':'base-A-refusal','projection':owner.BASE,'requirement':refined(2)}
    ]
    return {mode:{'format':owner.FORMAT,'provider':source.PROVIDER,'qualificationRequest':q,
                  'requirements':goals,'evidenceMode':mode.upper()} for mode in ('full','weighted')}

def check_frozen_fields(result,frozen):
    m=frozen['report']['stages'][0]['monitor'];c=frozen['report']['stages'][0]['certificate'];g=frozen['report']['stages'][0]['gapPlan']
    for a,b in (('classified','classifications'),('counts','counts'),('selectedPoints','selectedPoints'),('notSelectedPoints','notSelectedPoints')):
        assert canonical(result[a])==canonical(m[b])
    for k in ('primaryStatus','nonemptyDeclaredDomain','allDeclaredCompletionsQualified','witnessCount','knownBadWitnesses','knownBadPointRefs','qualifiedRequestedCompletionCount'):
        assert canonical(result[k])==canonical(c[k])
    assert len(result['frontier'])==g['unresolvedPointCount']
    if result['primaryStatus']=='UNKNOWN':assert canonical(result['frontier'])==canonical(g['candidatePoints'])

def frozen_examples():
    checked,pins,old=frozen_inputs();qs=requests(old)
    issued={k:owner._derive(v,*checked,pins) for k,v in qs.items()}
    for mode,q in qs.items():
        assert issued[mode]['request']==q
    comparisons=[]
    for i,req in enumerate(qs['full']['requirements']):
        full=issued['full']['requirements'][i];weighted=issued['weighted']['requirements'][i]
        if full['status']=='REFINEMENT_REQUIRED':
            assert weighted==full and full['noMonitorDecision'] is True and 'result' not in full
            continue
        b=native.assess(req['requirement'],checked[1])
        assert canonical(full['result'])==canonical(b)
        w=weighted['result']
        for key in ('primaryStatus','counts','selectedPoints','notSelectedPoints','nonemptyDeclaredDomain','allDeclaredCompletionsQualified','qualifiedRequestedCompletionCount','witnessCount'):
            assert canonical(w[key])==canonical(b[key])
        assert w['unresolvedPointCount']==len(b['frontier']) and 'knownBadWitnesses' not in w
        if i<6:check_frozen_fields(b,old[req['id']])
        comparisons.append({'id':req['id'],'resultRef':digest(b),'pointCount':504,'fullOwnerResultEquals':True,
                            'fullArchivedReportFieldsEqual':i<6,'weightedExactSummaryEqual':True})
    a,b=issued['full']['requirements'][6:8]
    assert a['result']['counts']=={'BAD':30,'PASS':66} and a['readout']['forbidden']['monitorCalls']==2
    assert a['localObservationCertificate']['nonemptyLiteralSourcePointsInspected']==96 and a['localObservationCertificate']['refinedCells']==17
    assert b['result']['counts']=={'PASS':36,'OUTSIDE_ENTERED_DOMAIN':36} and b['readout']['forbidden']['monitorCalls']==1
    assert b['localObservationCertificate']['nonemptyLiteralSourcePointsInspected']==0 and b['localObservationCertificate']['refinedCells']==16
    # Verify public API path with exactly one mock authority call made from
    # independently pinned prior evidence. This tests routing only, not source
    # semantics or a new native static invocation.
    for mode,q in qs.items():
        with patch.object(source,'check_qualification',return_value=checked) as mock:
            result=owner.issue(WORKSPACE,q,SOURCE_RECEIPT)
            assert mock.call_count==1 and canonical(result)==canonical(issued[mode])
        with patch.object(source,'check_qualification',return_value=checked) as mock:
            view=owner.check(WORKSPACE,q,SOURCE_RECEIPT,issued[mode])
            assert view['checked'] is True and mock.call_count==1
    return qs,issued,checked,{'mode':'ARCHIVE_QUALIFIER_RECEIPT_REUSE_AND_ROUTE_MOCK_ONLY',
          'actualStaticChecksInThisRun':0,'publicProtocolCallsPerIssueOrCheckTested':1,'sourceProofSHA':SOURCE_SHA,
          'stage73ProofSHAs':PROOFS,'fullVsOriginalComparisons':comparisons,
          'sixOldPointComparisons':3024,'pointComparisonsIncludingNewLiteralControls':4032,
          'refinementRequiredEntries':2,'actualRuntime':'UNKNOWN','newActualRows':0}

class ProjectionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.qs,cls.issued,cls.checked,cls.out=frozen_examples()
    def test_frozen_full_weighted(self):
        for mode in self.qs:
            self.assertEqual(canonical(read(BASE/f'requests/{mode}.json')),canonical(self.qs[mode]))
            self.assertEqual(canonical(read(BASE/f'receipts/{mode}-proof.json')),canonical(self.issued[mode]))
        self.assertEqual(read(BASE/'receipts/archive-check.json'),self.out)
    def test_exact_monitor_semantics_and_scope(self):
        base=self.qs['full']['requirements'][0]['requirement'];relation=self.checked[1]
        cert=core.certify(relation)
        L=lambda x:['lit',x]
        R=lambda root,*path:['read',root,*path]
        E=lambda a,b:['eq',a,b]
        rr=R('before','readers')
        for name,where,forbidden,extra in (
            ('strict type',E(rr,L(True)),L(False),{}),
            ('ordered unknown first',['and',rr,L(False)],L(False),{}),
            ('ordered false first',['and',L(False),rr],L(False),{}),
            ('slot0 visible',E(R('params','slot'),L(0)),L(False),{}),
            ('reverse empty',E(L([]),R('before','retired')),['ne',L([]),R('afterPrefix','final','retired')],{}),
            ('eager typed array',L(True),['contains',['array',R('outcome','value'),L(0)],L(False)],{}),
            ('nonbool clock',L(True),R('afterPrefix','completedClock'),{}),
            ('target absent no reads',L(True),E(R('afterPrefix','final','retired',1),L('B')),
             {'goal':native.CONTINUE,'additionalCollects':2}),
            ('bad dominates unknown',L(True),L(True),{'goal':native.ATTEMPTS}),
            ('required missing offer',L(True),L(False),{'goal':native.REQUIRED})):
            req={**base,'where':where,'forbidden':forbidden,**extra}
            labels,a=core.calculate(req,cert)
            with self.subTest(name=name):
                self.assertEqual(canonical(core.expand(req,cert,labels)),canonical(native.assess(req,relation)))
                actual=owner.weighted(req,cert,labels,a);expected=native.assess(req,relation)
                self.assertEqual(actual['primaryStatus'],expected['primaryStatus'])
                self.assertEqual(actual['counts'],expected['counts'])
        for expr in (E(R('afterPrefix','journal'),L([])),
                     E(R('afterPrefix','final','retired',1),L('B')),
                     ['and',L(False),E(R('afterPrefix','final','retired',1),L('B'))]):
            with self.assertRaises(core.RefinementRequired):
                core.calculate({**base,'where':L(True),'forbidden':expr},cert)

    def test_tamper_rejected_even_resealed(self):
        orig=self.issued['weighted'];req=self.qs['weighted']
        for name,mutator in (
           ('wrong point weight',lambda x:x['carrierCertificate']['members'][0].__setitem__('weight',0)),
           ('bad readout call count',lambda x:x['requirements'][0]['readout']['selector'].__setitem__('monitorCalls',1)),
           ('old actual runtime',lambda x:x['typedScope'].__setitem__('actualRuntime','KNOWN')),
           ('forged refinement certificate',lambda x:x['requirements'][6]['localObservationCertificate'].__setitem__('refinedCells',16)),
           ('old witness detail invented',lambda x:x['requirements'][0]['result'].__setitem__('knownBadWitnesses',[])),
           ('false unsupported result',lambda x:x['requirements'][-1].__setitem__('result',{'primaryStatus':'SAT'})),
           ('old clock changed',lambda x:x['typedScope'].__setitem__('clock','ANY')),
           ('source qualifier seal changed',lambda x:x['sourceQualificationCheck'].__setitem__('seal','wrong'))):
            x=copy.deepcopy(orig);mutator(x);x['seal']=digest({k:v for k,v in x.items() if k!='seal'})
            with self.subTest(name=name),patch.object(source,'check_qualification',return_value=self.checked) as mock:
                with self.assertRaisesRegex(ValueError,'WAVE_PROJECTION_PROOF_REPLAY'):
                    owner.check(WORKSPACE,req,SOURCE_RECEIPT,x)
                self.assertEqual(mock.call_count,1)
    def test_reject_request_or_drift(self):
        req=self.qs['weighted']
        for mutate in (
           lambda x:x.__setitem__('provider','PYTHON_CURRENT_RAW_CALL'),
           lambda x:x.__setitem__('evidenceMode','AUTO'),
           lambda x:x['requirements'].append(x['requirements'][0]),
           lambda x:x.__setitem__('requirements',[]),
           lambda x:x['requirements'][0].__setitem__('projection','UNDECLARED'),
           lambda x:x['requirements'][0]['requirement'].__setitem__('clock','ARBITRARY_HORIZON')):
            x=copy.deepcopy(req);mutate(x)
            with patch.object(source,'check_qualification',return_value=self.checked) as mock:
                with self.assertRaises(ValueError):owner.issue(WORKSPACE,x,SOURCE_RECEIPT)
                self.assertEqual(mock.call_count,0)
        with patch.object(source,'check_qualification',return_value=self.checked),patch.object(source,'snapshot',return_value=(b'changed',b'changed')):
            with self.assertRaisesRegex(ValueError,'WAVE_PROJECTION_SOURCE_OR_TOOL_DRIFT'):
                owner.issue(WORKSPACE,req,SOURCE_RECEIPT)

if __name__=='__main__':
    if sys.argv[1:]==['--issue-archive-fixtures']:
        q,p,_,report=frozen_examples()
        for mode in q:
            (BASE/f'requests/{mode}.json').write_text(canonical(q[mode])+'\n')
            (BASE/f'receipts/{mode}-proof.json').write_text(canonical(p[mode])+'\n')
        (BASE/'receipts/archive-check.json').write_text(canonical(report)+'\n')
    else:unittest.main()

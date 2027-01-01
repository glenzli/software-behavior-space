"""Fixed cross-language read-order experiment; no source execution/qualification.
Only logical monitor accesses are observed through the unchanged native evaluator.
"""
from pathlib import Path
from collections import Counter
import hashlib,json,re,sys

if not __debug__ or sys.flags.optimize or len(sys.argv)!=1:
    raise ValueError('ROLE_ORDER_FIXED_OFFLINE_ROUTE')
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[1];sys.path.insert(0,str(ROOT))
REL='experiments/cross-language-role-order/'
PIN_SHA='c5f3b3a3d9e13376d95df525e32bed0887ed9dc3823cd6037d05431b48008a66'
EXPECTED_SHA='74cf9cfd6ffebb18d864eaa2a79b962e9f5b5c6fabfa7754c89ee3d353685505'
CALL_PROOF='experiments/assessment-generated-calls/receipts/proof.json'
WAVE_PROOF='experiments/assessment-wave-synthetic/receipts/proof.json'
H=lambda b:hashlib.sha256(b).hexdigest()
J=lambda x:json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()
digest=lambda x:H(J(x))
same=lambda x,y:J(x)==J(y)
LIMIT=8*1024*1024

def bytes(rel,limit=LIMIT):
    assert type(rel)is str and re.fullmatch(r'[A-Za-z0-9_./-]+',rel) and all(x and x not in ('.','..') for x in rel.split('/')),'ROLE_ORDER_RELATIVE_PATH'
    p=ROOT
    for q in rel.split('/'):
        p=p/q;assert not p.is_symlink(),'ROLE_ORDER_SYMLINK'
    assert p.is_file() and p.resolve()==p and p.stat().st_size<=limit,'ROLE_ORDER_FILE_BOUND'
    with p.open('rb') as f:b=f.read(limit+1)
    assert len(b)<=limit,'ROLE_ORDER_FILE_BOUND';return b

pinsRaw=bytes(REL+'READ_PINS.sha256',32768);assert H(pinsRaw)==PIN_SHA,'ROLE_ORDER_PIN_LIST_DRIFT'
pins={};hashes={}
for line in pinsRaw.decode().splitlines():
    m=re.fullmatch(r'([0-9a-f]{64})  ([A-Za-z0-9_./-]+)',line);assert m and m[2] not in pins,'ROLE_ORDER_PIN_FORMAT'
    h,p=m.groups();b=bytes(p);assert H(b)==h,('ROLE_ORDER_PIN_DRIFT',p);pins[p]=b;hashes[p]=h
assert len(pins)==81,'ROLE_ORDER_PIN_COUNT'

# Import only fixed existing owners after pinned source/code/receipt checks.
from src.assessment import archived_generated_calls as calls,roster as cr,wave_chain_roster as wr
from src.assessment.wave_goal_projection import synthetic_readout as wave
from src.feedback import monitor as mon
from unittest.mock import patch

K=['eq',['read','outcome','kind'],['lit','RETURN']]
B=['eq',['read','outcome','value'],['lit',True]]
EXPRESSIONS={'K-first':['and',K,B],'B-first':['and',B,K]}
MISSING='missing or unqualified monitor read'

def read_record(path,value):
    assert path in (['outcome','kind'],['outcome','value']),'ROLE_ORDER_UNEXPECTED_READ'
    return {'path':path,'status':'QUALIFIED','value':value,'valueType':type(value).__name__}

def trace(expr,outcome):
    """Research-only forwarding spy, native evaluator executes every node.
    Does NOT implement boolean combinators, read resolution or typed equality.
    Record only actual logical evaluator reads; rethrow original unresolved.
    """
    entered=[];original=mon._evaluate
    def spy(e,env):
        if e[0]!='read':return original(e,env)
        path=e[1:];assert path in (['outcome','kind'],['outcome','value']),'ROLE_ORDER_UNEXPECTED_READ'
        try:v=original(e,env)
        except mon._Unresolved as error:
            entered.append({'path':path,'status':'MISSING','reason':str(error)});raise
        entered.append(read_record(path,v));return v
    with patch.object(mon,'_evaluate',spy):answer=mon.evaluate(expr,{'outcome':outcome})
    assert mon._evaluate is original,'ROLE_ORDER_SPY_RESTORATION'
    return answer,entered

def label(result):
    truth,reason=result
    return ('UNKNOWN_OBSERVATION' if truth is None else 'BAD' if truth else 'PASS'),reason

def call_req(expr):
    return {'format':'sbs.assessment-completion-requirement/1','goal':cr.GOAL,'clock':cr.CLOCK,'observation':cr.OBS,
            'role':'return-kind and exact boolean true read in requested order','forbidden':expr}

def wave_req(expr):
    return {'format':'sbs.assessment-wave-pair-requirement/1','goal':wr.ADMITTED,'clock':wr.CLOCK,'observation':wr.OBS,
            'role':'return-kind and exact boolean true read in requested order','where':['lit',True],'slots':[0,1],'forbidden':expr,'additionalCollects':0}

def response_call(b):
    rows=[]
    for x in b['typedRoster']['rows']:
        complete=x['status']=='EXACT_CONDITIONAL_COMPLETION'
        assert complete or x['status']=='OPEN'
        z=x['outcome'] if complete else None
        assert x['completedClock']==(1 if complete else None) and (complete or x['outcome'] is None and x['relationRef'] is None and x['journalRef'] is None)
        rows.append({'pointRef':x['pointRef'],'sourceClass':'COMPLETE' if complete else 'OPEN_SOURCE','targetClock':x['completedClock'],
                     'prefixClock':None,'observedOutcome':z,'responseRef':x['relationRef'],'orderedEvidenceRef':x['journalRef'],
                     'firstOpen':None,'sourceReason':None if complete else x['reason']})
    return {'basis':b['sourceCase'],'basisRef':b['seal'],'authority':b['sourceAuthority'],'clock':b['clock'],
            **{k:b[k] for k in ('sourceRef','scopeRef','semanticRef','qualificationRef','actorRef','actionRef')}},rows

def response_wave(b):
    rows=[]
    for c in b['members']:
        for x in c['points']:
            z=None
            if c['targetComplete']:
                v=c['roleValues'];z={'kind':v['kind'],'type':v['type'],'value':v['ret']}
                assert z['kind']=='RETURN' and z['type']=='bool' and type(z['value'])is bool and c['offer'] and c['targetCompletedClock']==2,'ROLE_ORDER_SYNTHETIC_ROLE'
            else:
                assert c['targetCompletedClock'] is None and 'ret' not in c['roleValues'],'ROLE_ORDER_SYNTHETIC_OPEN'
            status='COMPLETE' if c['targetComplete'] else 'OPEN_SOURCE' if c['offer'] else 'OUTSIDE_ENTERED_DOMAIN'
            rows.append({'pointRef':x['pointRef'],'sourceClass':status,'targetClock':c['targetCompletedClock'],
                         'prefixClock':c['knownPrefixClock'],'observedOutcome':z,'responseRef':x.get('conditionalRelationRef'),
                         'orderedEvidenceRef':c['orderedPrimitiveTapeRef'],'firstOpen':c['firstOpen'],
                         'generatedPathRef':x['generatedPathRef'],'sourceReason':None})
    return {'basis':b['view'],'basisRef':b['seal'],'authority':b['sourceAuthority'],'clock':wr.CLOCK,
            **{k:b[k] for k in ('sourceRef','scopeRef','ownerPatternRef','epochPatternRef','viewRef')}},rows

def owner_call(b,expr):
    q=call_req(expr);r=cr.assess(q,b['typedRoster']);rows={z['pointRef']:z for z in r['classified']}
    assert len(rows)==len(r['classified'])==len(b['typedRoster']['rows']),'ROLE_ORDER_CALL_CLASS_COVER'
    return q,r,rows

def owner_wave(b,expr):
    q=wave_req(expr);r=wave.assessment(q,b);rows={p:z for z in r['classes'] for p in z['pointRefs']}
    assert sum(z['weight'] for z in r['classes'])==len(rows)==504,'ROLE_ORDER_WAVE_CLASS_COVER'
    return q,r,rows

def run_basis(b,mode):
    source,rs=response_call(b) if mode=='call' else response_wave(b)
    unique={x['pointRef'] for x in rs};assert len(unique)==len(rs),'ROLE_ORDER_DUPLICATE_POINT'
    responses=sorted(rs,key=lambda z:z['pointRef']);orders=[];ownerEvidence=[];sourceDiagnostics=[]
    for order,expr in EXPRESSIONS.items():
        q,r,owner=owner_call(b,expr) if mode=='call' else owner_wave(b,expr)
        assert set(owner)==unique,'ROLE_ORDER_OWNER_POINT_COVER'
        traces=[];counts=Counter();attempted=Counter();qualified=Counter();missing=Counter();actualDiagnostics=[]
        for z in responses:
            p=z['pointRef'];row=owner[p];complete=z['sourceClass']=='COMPLETE'
            if mode=='call':
                assert row['completedClock']==z['targetClock'] and same(row['outcome'],z['observedOutcome']),'ROLE_ORDER_CALL_CLOCK_OUTCOME'
                if complete:assert row['rowRef']==z['responseRef'] and row['journalRef']==z['orderedEvidenceRef'],'ROLE_ORDER_CALL_RESPONSE_IDENTITY'
            else:
                assert row['targetCompletedClock']==z['targetClock'] and row['knownPrefixClock']==z['prefixClock'] and same(row['firstOpen'],z['firstOpen']) and row['terminalPredicateEvaluated'] is complete,'ROLE_ORDER_WAVE_PHASE'
                if row['classification']=='BAD':assert z['responseRef'] in row['conditionalRelationRefs'],'ROLE_ORDER_WAVE_RESPONSE_IDENTITY'
            if complete:
                result,reads=trace(expr,z['observedOutcome']);classification,reason=label(result)
                assert classification==row['classification'] and reason==row['reason'],'ROLE_ORDER_NATIVE_READOUT_MISMATCH'
            else:
                # Source response not qualified or not offered. No terminal
                # monitor call; preserve exact existing owner diagnostic separately.
                classification=z['sourceClass'];reason=None;reads=[]
                assert classification==row['classification'] and z['targetClock'] is None and z['observedOutcome'] is None,'ROLE_ORDER_UNENTERED_PHASE'
                if mode=='call':assert row['reason']==z['sourceReason'],'ROLE_ORDER_SOURCE_DIAGNOSTIC'
                actualDiagnostics.append({'pointRef':p,'classification':classification,'sourceReason':row['reason'],
                                          'prefixClock':z['prefixClock'],'firstOpen':z['firstOpen']})
            counts[classification]+=1
            for ev in reads:
                k=ev['path'][1];attempted[k]+=1;(qualified if ev['status']=='QUALIFIED' else missing)[k]+=1
            traces.append({'pointRef':p,'classification':classification,'diagnostic':reason,'reads':reads})
        assert same(dict(counts),r['counts']),'ROLE_ORDER_OWNER_COUNTS'
        orders.append({'order':order,'counts':dict(counts),'attempted':dict(attempted),'qualified':dict(qualified),'missing':dict(missing),
                       'pointTraceDigest':digest(traces),'pointTraces':traces})
        ownerEvidence.append({'order':order,'requirementRef':digest(q),'ownerResultRef':digest(r),'primaryStatus':r['primaryStatus'],
                              'exactMemberCount':len(traces),'sourceDiagnosticRef':digest(actualDiagnostics)})
        sourceDiagnostics.append(actualDiagnostics)
    assert same(*sourceDiagnostics),'ROLE_ORDER_SOURCE_REASON_DRIFT'
    return {**source,'responses':responses,'orders':orders},ownerEvidence

def seal_ok(x):return x.get('seal')==digest({k:v for k,v in x.items() if k!='seal'})

def check_basis(actual,expected):
    assert same(actual,expected),'ROLE_ORDER_INDEPENDENT_ORACLE_MISMATCH'

def rejects_basis(actual,expected):
    try:check_basis(actual,expected)
    except AssertionError as error:assert str(error)=='ROLE_ORDER_INDEPENDENT_ORACLE_MISMATCH';return
    raise AssertionError('ROLE_ORDER_NEGATIVE_ACCEPTED')

# One retained mathematical rebuild per authority owner. No current/archive
# source qualifier/parser. Old frozen receipt basis is independent evidence
# for *scope identity*, not an oracle for the new monitor decisions.
oldc=json.loads(pins[CALL_PROOF]);oldw=json.loads(pins[WAVE_PROOF]);assert seal_ok(oldc) and seal_ok(oldw),'ROLE_ORDER_PRIOR_SEAL'
assert oldc['seal']=='0c048e2f162261ff4417385ee638909b8a3a3dfe6eb869e63d144cc65e31f87e' and oldw['seal']=='427117555dadae638ba5df0f891cb775edc4fe8c7d4ca8dfb0024ae6f8267c77','ROLE_ORDER_PRIOR_SCOPE'
bridge,orig,sym,cpins=calls.replay();call_bases=[calls.basis(z,orig,sym) for z in bridge['cases']]
stmt,parent,wbridge,wpins=wave.replay();wave_bases=[wave.basis(v,stmt,parent,wbridge) for v in wave.VIEWS]
assert same(call_bases,oldc['bases']) and same(wave_bases,oldw['bases']),'ROLE_ORDER_EXACT_BASIS_REPLAY'
actual=[];owner=[]
for mode,bs in (('call',call_bases),('wave',wave_bases)):
    for b in bs:
        x,y=run_basis(b,mode);actual.append(x);owner.append({'basis':x['basis'],'basisRef':x['basisRef'],'results':y})
assert len(actual)==8 and sum(len(x['responses']) for x in actual)==len({z['pointRef'] for x in actual for z in x['responses']})==1544,'ROLE_ORDER_COMPLETE_POINT_SCOPE'
# Only now read independent oracle outcomes. Hash checking its immutable bytes
# was prior integrity only; generated observation/trace/results above did not use it.
expectedRaw=pins[REL+'archive/EXPECTED.json'];assert H(expectedRaw)==EXPECTED_SHA,'ROLE_ORDER_ORACLE_PIN'
expected=json.loads(expectedRaw);assert seal_ok(expected) and same(expected['expressions'],EXPRESSIONS) and len(expected['bases'])==len(actual),'ROLE_ORDER_INDEPENDENT_ORACLE_SCOPE'
for x,y in zip(actual,expected['bases']):check_basis(x,y)
statusExpected={'shadow-orientation':['SAT','UNKNOWN'],'shadow-matrix-unsupported':['UNKNOWN','UNKNOWN'],
                'paint-selection':['UNSAT','UNSAT'],'paint-mixed-carrier':['UNSAT','UNSAT'],'paint-dom-unsupported':['UNKNOWN','UNKNOWN'],
                'baseline':['UNSAT','UNSAT'],'variant':['UNSAT','UNSAT'],'variant-clear-withdrawn':['UNSAT','UNSAT']}
assert all([z['primaryStatus'] for z in x['results']]==statusExpected[x['basis']] for x in owner),'ROLE_ORDER_NATIVE_STATUS'

# Negative controls on isolated, *unadmitted* observation/metadata alterations
# only. They never become new source rows or target authority.
py=actual[0];exception=next(x for x in py['responses'] if (x['observedOutcome'] or {}).get('kind')=='RAISE')
origtrace=next(t for t in py['orders'][1]['pointTraces'] if t['pointRef']==exception['pointRef'])
result,reads=trace(EXPRESSIONS['B-first'],{**exception['observedOutcome'],'value':False})
assert label(result)[0]!=origtrace['classification'] and reads!=origtrace['reads'],'ROLE_ORDER_FAKE_RAISE_VALUE_CONTROL'
integer=next(x for x in py['responses'] if type((x['observedOutcome'] or {}).get('value'))is int and x['observedOutcome']['value']==1)
origtrace=next(t for t in py['orders'][0]['pointTraces'] if t['pointRef']==integer['pointRef'])
result,reads=trace(EXPRESSIONS['K-first'],{**integer['observedOutcome'],'value':True})
assert label(result)[0]!=origtrace['classification'] and reads!=origtrace['reads'],'ROLE_ORDER_INT_BOOL_CONTROL'
w=actual[-1];op=next(z for z in w['responses'] if z['sourceClass']=='OPEN_SOURCE')
assert op['targetClock'] is None and op['prefixClock']==1 and op['observedOutcome'] is None and op['responseRef'] is None and op['firstOpen']
# Synthetic cached bool cannot be inserted as completion in expected response ledger.
for replacement in ({**op,'targetClock':2,'observedOutcome':{'kind':'RETURN','type':'bool','value':True}},
                    {**op,'pointRef':py['responses'][0]['pointRef']}):
    mutant={**w,'responses':[replacement if z['pointRef']==op['pointRef'] else z for z in w['responses']]}
    rejects_basis(mutant,expected['bases'][-1])
# Two false Paint returns need not share source/journal response identity.
paint=next(z for z in actual if z['basis']=='paint-selection');fp=[z for z in paint['responses'] if (z['observedOutcome'] or {}).get('value') is False]
assert len(fp)==14 and len({z['responseRef'] for z in fp})==len({z['orderedEvidenceRef'] for z in fp})==14,'ROLE_ORDER_DISTINCT_SOURCE_RESPONSES'
mutant={**paint,'responses':[{**z,'orderedEvidenceRef':fp[1]['orderedEvidenceRef']} if z['pointRef']==fp[0]['pointRef'] else z for z in paint['responses']]}
rejects_basis(mutant,next(z for z in expected['bases'] if z['basis']=='paint-selection'))
assert bytes(REL+'READ_PINS.sha256',32768)==pinsRaw,'ROLE_ORDER_PIN_LIST_DRIFT'
for p,h in hashes.items():assert H(bytes(p))==h,('ROLE_ORDER_FINAL_PIN_DRIFT',p)
body={'format':'sbs.cross-language-role-order-report/1','checked':True,'authority':'FIXED_ARCHIVED_AND_SYNTHETIC_CONDITIONAL_OBSERVATIONS_ONLY',
      'expressions':EXPRESSIONS,'expectedSHA':EXPECTED_SHA,'expectedSeal':expected['seal'],'priorReceipts':{CALL_PROOF:hashes[CALL_PROOF],WAVE_PROOF:hashes[WAVE_PROOF]},
      'views':[{'basis':x['basis'],'basisRef':x['basisRef'],'clock':x['clock'],'responsesRef':digest(x['responses']),
                'orders':[{k:v for k,v in o.items() if k!='pointTraces'} for o in x['orders']]} for x in actual],
      'ownerResults':owner,'pointTraceChecks':sum(len(o['pointTraces']) for x in actual for o in x['orders']),
      'negativeControls':['RAISE invented value changes diagnostic','integer1 coerced to bool changes classification','OPEN fabricated completion changes ledger','cross-scope identity changes ledger','equal-return different-journal substitution changes ledger'],
      'monitorTrace':'native forwarding spy, logical monitor reads only; no application memory or performance claim',
      'archiveSourceVerifierInvocations':0,'currentSourceVerifierInvocations':0,'newSourceQualificationIssued':False,'newActualRows':0,
      'actualRuntime':'UNKNOWN','actualRminus':[],'actualRplus':{'kind':'OPEN','carrierClosed':False},'mayPromoteLive':False}
print(json.dumps({**body,'seal':digest(body)},sort_keys=True,separators=(',',':'),ensure_ascii=False))

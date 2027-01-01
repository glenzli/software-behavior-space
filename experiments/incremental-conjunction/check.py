"""Fixed archive/synthetic incremental ordered conjunction correctness check.
No code-under-analysis, source qualification, application, or performance work.
"""
from pathlib import Path
from collections import Counter
from dataclasses import dataclass
from copy import deepcopy
import hashlib,json,re,sys

if not __debug__ or sys.flags.optimize or len(sys.argv)!=1:raise ValueError('CONJUNCTION_FIXED_OFFLINE_ROUTE')
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[1];sys.path.insert(0,str(ROOT))
REL='experiments/incremental-conjunction/'
PIN_SHA='c7a622a636c6a2f7844603f3bcaef9420aac1c0caf688872060b09abbef0a82a'
EXPECTED_SHA='0e77c71f03a1ac259ab1b1386243c551c5422e8f1f7124654157aa5de57fe561'
CALL_PROOF='experiments/assessment-generated-calls/receipts/proof.json'
WAVE_PROOF='experiments/assessment-wave-synthetic/receipts/proof.json'
PRIOR_LEDGER='experiments/cross-language-role-order/archive/EXPECTED.json'
H=lambda b:hashlib.sha256(b).hexdigest()
J=lambda x:json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()
digest=lambda x:H(J(x))
same=lambda x,y:J(x)==J(y)
LIMIT=8*1024*1024

def bytes(rel,limit=LIMIT):
    assert type(rel)is str and re.fullmatch(r'[A-Za-z0-9_./-]+',rel) and all(x and x not in ('.','..') for x in rel.split('/')),'CONJUNCTION_RELATIVE_PATH'
    p=ROOT
    for n in rel.split('/'):
        p=p/n;assert not p.is_symlink(),'CONJUNCTION_SYMLINK'
    assert p.is_file() and p.resolve()==p and p.stat().st_size<=limit,'CONJUNCTION_FILE_BOUND'
    with p.open('rb') as f:b=f.read(limit+1)
    assert len(b)<=limit,'CONJUNCTION_FILE_BOUND';return b

pinsRaw=bytes(REL+'READ_PINS.sha256',32768);assert H(pinsRaw)==PIN_SHA,'CONJUNCTION_PIN_LIST_DRIFT'
pins={};hashes={}
for line in pinsRaw.decode().splitlines():
    m=re.fullmatch(r'([0-9a-f]{64})  ([A-Za-z0-9_./-]+)',line);assert m and m[2] not in pins,'CONJUNCTION_PIN_FORMAT'
    h,p=m.groups();b=bytes(p);assert H(b)==h,('CONJUNCTION_PIN_DRIFT',p);pins[p]=b;hashes[p]=h
assert len(pins)==90,'CONJUNCTION_PIN_COUNT'

# Existing native owners imported only after exact byte checks. No source checker.
from src.assessment import archived_generated_calls as calls,roster as cr,wave_chain_roster as wr
from src.assessment.wave_goal_projection import synthetic_readout as wave,core
from src.feedback import monitor as mon
from unittest.mock import patch

P_PY=['ne',['read','outcome','value'],['read','params','libraw_orientation']]
Q_PY=['not',['contains',['lit',[[0,1]]],['array',['read','params','libraw_orientation'],['read','outcome','value']]]]
P_TS=['eq',['read','outcome','value'],['lit',True]]
Q_TS=['not',['contains',['lit',['select','lasso','mask']],['read','params','tool']]]
P_W=['eq',['read','outcome','value'],['lit',False]]
Q_W=['ne',['read','outcome','clearExpressionCount'],['lit',0]]
Q_MISSING=['eq',['read','outcome','exception','message'],['lit','absent-on-qualified-normal-return']]
EXPRS={k:{'P':p,'Q':q,'full':['and',p,q]} for k,p,q in (('Python',P_PY,Q_PY),('TypeScript',P_TS,Q_TS),('syntheticWave',P_W,Q_W))}
MISSING='missing or unqualified monitor read'
ALLOWED_READS={('outcome','value'),('params','libraw_orientation'),('params','tool'),('outcome','clearExpressionCount'),('outcome','exception','message')}

def trace(expr,env):
    # Stage87 research-only forwarding spy: native decides all operators and
    # reports first error. No second evaluator and no modification of its files.
    original=mon._evaluate;reads=[]
    def spy(e,ctx):
        if e[0]!='read':return original(e,ctx)
        path=e[1:];assert tuple(path) in ALLOWED_READS,'CONJUNCTION_UNEXPECTED_READ'
        try:v=original(e,ctx)
        except mon._Unresolved as error:
            reads.append({'path':path,'status':'MISSING','reason':str(error)});raise
        reads.append({'path':path,'status':'QUALIFIED','value':v,'valueType':type(v).__name__});return v
    with patch.object(mon,'_evaluate',spy):ans=mon.evaluate(expr,env)
    assert mon._evaluate is original,'CONJUNCTION_SPY_RESTORE';return ans,reads

def label(v):return 'UNKNOWN_OBSERVATION' if v is None else 'BAD' if v else 'PASS'
def phase(entered,truth,diagnostic,reads,skip=None):return {'entered':entered,'truth':truth,'diagnostic':diagnostic,'reads':reads,'skipReason':skip}
def seal_ok(x):return type(x)is dict and x.get('seal')==digest({k:v for k,v in x.items() if k!='seal'})

def requirement(mode,expr):
    if mode=='call':return {'format':'sbs.assessment-completion-requirement/1','goal':cr.GOAL,'clock':cr.CLOCK,'observation':cr.OBS,
                            'role':'independent allowed mapped value or selected tool, ordered constraint','forbidden':expr}
    return {'format':'sbs.assessment-wave-pair-requirement/1','goal':wr.ADMITTED,'clock':wr.CLOCK,'observation':wr.OBS,
            'role':'forbid a completed clear expression followed by false return, ordered constraint','where':['lit',True],
            'slots':[0,1],'forbidden':expr,'additionalCollects':0}

def make_context(b,mode):
    points=[]
    if mode=='call':
        name=b['sourceCase'];language='Python' if name.startswith('shadow') else 'TypeScript';clock=b['clock']
        ids={k:b[k] for k in ('sourceRef','scopeRef','semanticRef','qualificationRef','actorRef','actionRef')}
        for x in b['typedRoster']['rows']:
            complete=x['status']=='EXACT_CONDITIONAL_COMPLETION';assert complete or x['status']=='OPEN'
            z=x['outcome'] if complete else None
            assert x['completedClock']==(1 if complete else None) and (complete or x['outcome'] is None and x['relationRef'] is None and x['journalRef'] is None)
            response={'pointRef':x['pointRef'],'sourceClass':'COMPLETE' if complete else 'OPEN_SOURCE','targetClock':x['completedClock'],
                      'prefixClock':None,'observedOutcome':z,'responseRef':x['relationRef'],'orderedEvidenceRef':x['journalRef'],
                      'firstOpen':None,'sourceReason':None if complete else x['reason']}
            points.append({'pointRef':x['pointRef'],'response':response,'roleObservation':{'params':x['params'],'outcome':z}})
    else:
        name=b['view'];language='syntheticWave';clock=wr.CLOCK;ids={k:b[k] for k in ('sourceRef','scopeRef','ownerPatternRef','epochPatternRef','viewRef')}
        for c in b['members']:
            for x in c['points']:
                z=None;observed=None
                if c['targetComplete']:
                    v=c['roleValues'];z={'kind':v['kind'],'type':v['type'],'value':v['ret'],'clearExpressionCount':v['clear']}
                    assert z['kind']=='RETURN' and z['type']=='bool' and type(z['value'])is bool and type(z['clearExpressionCount'])is int and c['offer'] and c['targetCompletedClock']==2
                    observed={k:z[k] for k in ('kind','type','value')}
                else:assert c['targetCompletedClock'] is None and 'ret' not in c['roleValues'] and 'clear' not in c['roleValues']
                status='COMPLETE' if c['targetComplete'] else 'OPEN_SOURCE' if c['offer'] else 'OUTSIDE_ENTERED_DOMAIN'
                response={'pointRef':x['pointRef'],'sourceClass':status,'targetClock':c['targetCompletedClock'],'prefixClock':c['knownPrefixClock'],
                          'observedOutcome':observed,'responseRef':x.get('conditionalRelationRef'),'orderedEvidenceRef':c['orderedPrimitiveTapeRef'],
                          'firstOpen':c['firstOpen'],'generatedPathRef':x['generatedPathRef'],'sourceReason':None}
                points.append({'pointRef':x['pointRef'],'response':response,'roleObservation':{'params':{'slot':x['slot']},'outcome':z}})
    points=sorted(points,key=lambda z:z['pointRef']);assert len(points)==len({x['pointRef'] for x in points}),'CONJUNCTION_POINT_COVER'
    scope={'basis':name,'basisRef':b['seal'],'language':language,'authority':b['sourceAuthority'],'clock':clock,**ids,
           'observation':cr.OBS if mode=='call' else wr.OBS,'mode':mode}
    return {'basis':b,'scope':scope,'points':points}

def binding(ctx):
    assert seal_ok(ctx['basis']) and ctx['scope']['basisRef']==ctx['basis']['seal'],'CONJUNCTION_CONTEXT_BASIS'
    return {'scope':ctx['scope'],'pointsRef':digest(ctx['points']),'pointRefs':[z['pointRef'] for z in ctx['points']],
            'toolAndArchivePinsRef':digest(hashes)}

def owner(ctx,expr):
    q=requirement(ctx['scope']['mode'],expr);b=ctx['basis']
    if ctx['scope']['mode']=='call':r=cr.assess(q,b['typedRoster']);rows={z['pointRef']:z for z in r['classified']};assert len(rows)==len(r['classified'])
    else:r=wave.assessment(q,b);rows={p:z for z in r['classes'] for p in z['pointRefs']};assert len(rows)==sum(z['weight'] for z in r['classes'])
    assert set(rows)=={z['pointRef'] for z in ctx['points']},'CONJUNCTION_OWNER_COVER';return q,r,rows

def owner_phase(ctx,z,row):
    resp=z['response'];complete=resp['sourceClass']=='COMPLETE'
    if ctx['scope']['mode']=='call':
        assert row['completedClock']==resp['targetClock'] and same(row['outcome'],resp['observedOutcome']),'CONJUNCTION_CALL_PHASE'
        if complete:assert row['rowRef']==resp['responseRef'] and row['journalRef']==resp['orderedEvidenceRef'],'CONJUNCTION_CALL_RESPONSE'
        else:assert row['reason']==resp['sourceReason'],'CONJUNCTION_CALL_SOURCE_REASON'
    else:
        assert row['targetCompletedClock']==resp['targetClock'] and row['knownPrefixClock']==resp['prefixClock'] and same(row['firstOpen'],resp['firstOpen']) and row['terminalPredicateEvaluated'] is complete,'CONJUNCTION_WAVE_PHASE'
        if row['classification']=='BAD':assert resp['responseRef'] in row['conditionalRelationRefs'],'CONJUNCTION_WAVE_RESPONSE'
    if not complete:assert row['classification']==resp['sourceClass'],'CONJUNCTION_NONTERMINAL_CLASS'
    return complete

@dataclass(frozen=True)
class VerifiedPrefix:
    """Internal freshly checked receipt; never accept caller-supplied JSON here."""
    certificate:dict
    verifiedRef:str

def certify_prefix(ctx,P):
    req,result,rows=owner(ctx,P);records=[];sourceDiagnostics=[];T=[]
    for z in ctx['points']:
        row=rows[z['pointRef']];complete=owner_phase(ctx,z,row)
        if complete:
            (v,reason),reads=trace(P,z['roleObservation']);assert label(v)==row['classification'] and reason==row['reason'],'CONJUNCTION_PREFIX_NATIVE'
            rec=phase(True,v,reason,reads)
            if v is True:T.append(z['pointRef'])
        else:
            rec=phase(False,None,None,[],'PHASE_NOT_ENTERED')
            sourceDiagnostics.append({'pointRef':z['pointRef'],'classification':row['classification'],'reason':row['reason']})
        records.append({'pointRef':z['pointRef'],'prefix':rec})
    body={'format':'sbs.fixed-ordered-conjunction-prefix/1','binding':binding(ctx),'P':P,'prefixRequest':req,'prefixRequestRef':digest(req),
          'nativeOwnerResultRef':digest(result),'nativePrimaryStatus':result['primaryStatus'],'nativeCounts':result['counts'],
          'enteredT':T,'records':records,'sourceDiagnostics':sourceDiagnostics,'actualRuntime':'UNKNOWN','newActualRows':0}
    certificate={**body,'seal':digest(body)};return VerifiedPrefix(certificate,digest(certificate))

def validate_append(handle,ctx,full):
    assert isinstance(handle,VerifiedPrefix) and seal_ok(handle.certificate) and digest(handle.certificate)==handle.verifiedRef,'CONJUNCTION_PREFIX_HANDLE'
    cert=handle.certificate
    assert same(cert['binding'],binding(ctx)),'CONJUNCTION_PREFIX_BINDING'
    assert type(full)is list and len(full)==3 and full[0]=='and' and same(full[1],cert['P']) and same(cert['prefixRequest'],requirement(ctx['scope']['mode'],full[1])), 'CONJUNCTION_NOT_EXACT_APPEND'
    # Validate the entire new demand before consulting T_P, even if it is
    # empty. Preserve existing Wave conservative role syntax/admission.
    req=requirement(ctx['scope']['mode'],full)
    if ctx['scope']['mode']=='call':cr.requirement(req)
    else:
        wr.requirement(req);_,deps,_=core.compile_monitor(full,'forbidden')
        for c in ctx['basis']['members']:
            if c['targetComplete']:
                for d in deps:
                    if d not in c['roleValues']:raise core.RefinementRequired('forbidden',d)
    assert cert['prefixRequestRef']==digest(cert['prefixRequest']) and [z['pointRef'] for z in cert['records']]==cert['binding']['pointRefs'],'CONJUNCTION_PREFIX_MEMBER_COVER'
    assert cert['enteredT']==[x['pointRef'] for x in cert['records'] if x['prefix']['entered'] and x['prefix']['truth'] is True],'CONJUNCTION_PREFIX_T_COVER'
    return req

def continue_prefix(handle,ctx,full):
    req=validate_append(handle,ctx,full);Q=full[2];records=handle.certificate['records'];ledger=[];reached=[]
    for z,r in zip(ctx['points'],records):
        assert z['pointRef']==r['pointRef'],'CONJUNCTION_PREFIX_MEMBER_ALIGNMENT';pref=r['prefix'];resp=z['response']
        if not pref['entered']:
            assert resp['sourceClass']!='COMPLETE' and pref['reads']==[] and pref['truth'] is None,'CONJUNCTION_PREFIX_PHASE'
            tail=phase(False,None,None,[],'PHASE_NOT_ENTERED');combined={'classification':resp['sourceClass'],'diagnostic':None,'reads':[]}
        elif pref['truth'] is True:
            assert resp['sourceClass']=='COMPLETE','CONJUNCTION_REACHED_NOT_COMPLETE';reached.append(z['pointRef'])
            (v,reason),reads=trace(Q,z['roleObservation']);tail=phase(True,v,reason,reads)
            combined={'classification':label(v),'diagnostic':reason,'reads':pref['reads']+reads}
        else:
            tail=phase(False,None,None,[],'PREFIX_UNKNOWN' if pref['truth'] is None else 'PREFIX_FALSE')
            combined={'classification':label(pref['truth']),'diagnostic':pref['diagnostic'],'reads':pref['reads']}
        ledger.append({**z,'prefix':pref,'tail':tail,'combined':combined})
    assert reached==handle.certificate['enteredT'],'CONJUNCTION_REACHED_T_ONLY'
    return req,ledger

def independent_full(ctx,full,ledger):
    req,result,rows=owner(ctx,full);diagnostics=[]
    for z in ledger:
        row=rows[z['pointRef']];complete=owner_phase(ctx,z,row);q=z['combined']
        if complete:
            (v,why),reads=trace(full,z['roleObservation'])
            assert label(v)==row['classification']==q['classification'] and why==row['reason']==q['diagnostic'] and same(reads,q['reads']),'CONJUNCTION_INDEPENDENT_NATIVE_FULL'
        else:
            assert row['classification']==q['classification'] and q['reads']==[] and q['diagnostic'] is None,'CONJUNCTION_FULL_NONTERMINAL'
            diagnostics.append({'pointRef':z['pointRef'],'classification':row['classification'],'reason':row['reason']})
    assert same(result['counts'],dict(Counter(z['combined']['classification'] for z in ledger))),'CONJUNCTION_FULL_COUNTS'
    return req,result,diagnostics

def summarize(ledger):
    pc=Counter(label(z['prefix']['truth']) if z['prefix']['entered'] else z['response']['sourceClass'] for z in ledger)
    tc=Counter(('T' if z['tail']['truth'] is True else 'F' if z['tail']['truth'] is False else 'U') if z['tail']['entered'] else z['tail']['skipReason'] for z in ledger)
    fc=Counter(z['combined']['classification'] for z in ledger)
    return {'prefixCounts':dict(pc),'tailCounts':dict(tc),'combinedCounts':dict(fc),'prefixReadAttempts':sum(len(z['prefix']['reads']) for z in ledger),
            'tailReadAttempts':sum(len(z['tail']['reads']) for z in ledger),'pointLedgerDigest':digest(ledger)}

def run(ctx,handle,full):
    req,ledger=continue_prefix(handle,ctx,full);q,result,diagnostics=independent_full(ctx,full,ledger)
    assert same(req,q) and same(diagnostics,handle.certificate['sourceDiagnostics']),'CONJUNCTION_UNENTERED_REASON_DRIFT'
    s=ctx['scope'];summary=summarize(ledger)
    body={'basis':s['basis'],'basisRef':s['basisRef'],'language':s['language'],'authority':s['authority'],'clock':s['clock'],'summary':summary,'pointLedger':ledger}
    ext={'format':'sbs.fixed-ordered-conjunction-extension/1','prefixSeal':handle.certificate['seal'],'binding':binding(ctx),'fullRequirementRef':digest(req),
         'Q':full[2],'enteredT':handle.certificate['enteredT'],'tailLedgerRef':digest([{'pointRef':z['pointRef'],'tail':z['tail']} for z in ledger]),
         'combinedLedgerRef':summary['pointLedgerDigest'],'combinedNativeOwnerResultRef':digest(result),'combinedPrimaryStatus':result['primaryStatus'],
         'combinedCounts':result['counts'],'actualRuntime':'UNKNOWN','newActualRows':0}
    return body,{**ext,'seal':digest(ext)},result['primaryStatus']

# Rebuild fixed proof bases, exactly one pure mathematics replay each. Prior
# Stage87 ledger is used only to bind source/member/response identities, not a
# result oracle for the new independent conjunction.
oldc=json.loads(pins[CALL_PROOF]);oldw=json.loads(pins[WAVE_PROOF]);oldledger=json.loads(pins[PRIOR_LEDGER]);assert seal_ok(oldc) and seal_ok(oldw) and seal_ok(oldledger),'CONJUNCTION_PRIOR_SEAL'
bridge,orig,sym,_=calls.replay();cb=[calls.basis(z,orig,sym) for z in bridge['cases']]
stmt,parent,wbridge,_=wave.replay();wb=[wave.basis(v,stmt,parent,wbridge) for v in wave.VIEWS]
assert same(cb,oldc['bases']) and same(wb,oldw['bases']),'CONJUNCTION_EXACT_BASIS_REPLAY'
contexts=[make_context(b,'call') for b in cb]+[make_context(b,'wave') for b in wb]
assert len(contexts)==8 and sum(len(c['points']) for c in contexts)==len({z['pointRef'] for c in contexts for z in c['points']})==1544,'CONJUNCTION_DECLARED_ROSTER'
for c,prior in zip(contexts,oldledger['bases']):
    assert c['scope']['basisRef']==prior['basisRef'] and same([z['response'] for z in c['points']],prior['responses']),'CONJUNCTION_PRIOR_RESPONSE_IDENTITY'
actual=[];prefixes=[];extensions=[];statuses=[];byName={}
for ctx in contexts:
    expr=EXPRS[ctx['scope']['language']];handle=certify_prefix(ctx,expr['P']);b,ext,status=run(ctx,handle,expr['full'])
    actual.append(b);prefixes.append(handle.certificate);extensions.append(ext);statuses.append(status);byName[ctx['scope']['basis']]=(ctx,handle)

# Extra reached-U control reuses the already verified *same* Python prefix;
# it does not re-issue P or alter source authority. P_U and P_F stop unchanged.
ctx,hpy=byName['shadow-orientation'];b,ext,missingStatus=run(ctx,hpy,['and',P_PY,Q_MISSING])
missingRecords=[{k:z[k] for k in ('pointRef','tail','combined')} for z in b['pointLedger']]
missingControl={'basis':'shadow-orientation','basisRef':ctx['scope']['basisRef'],'Q':Q_MISSING,'records':missingRecords,
                'counts':b['summary']['combinedCounts'],'primaryStatus':missingStatus,'recordDigest':digest(missingRecords)}

# The expected artifact is not used until all native/incremental decisions and
# direct complete traces (including separate missing-tail control) exist.
expectedRaw=pins[REL+'archive/EXPECTED.json'];assert H(expectedRaw)==EXPECTED_SHA,'CONJUNCTION_ORACLE_PIN'
exp=json.loads(expectedRaw);assert seal_ok(exp) and same(exp['expressions'],EXPRS) and same(exp['bases'],actual) and same(exp['newTailMissingControl'],missingControl),'CONJUNCTION_INDEPENDENT_ORACLE_MISMATCH'
for z in exp['pins'].values():
    assert hashes[z['path']]==z['sha256'],'CONJUNCTION_ORACLE_SOURCE_PIN'
    if 'seal' in z:assert json.loads(pins[z['path']])['seal']==z['seal'],'CONJUNCTION_ORACLE_SOURCE_SEAL'
assert statuses==['UNSAT','UNKNOWN','UNSAT','UNKNOWN','UNKNOWN','SAT','UNSAT','UNKNOWN'],'CONJUNCTION_EXPECTED_NATIVE_STATUS'

# Independent illustrative mathematics only: same input/marginal counts do not
# imply same joint fine-response intersection (not source evidence or new evaluator).
control=exp['jointIdentityControl'];A=control['A'];B=control['B']
def joint(x):
    p={z['response'] for z in x if z['P']};q={z['response'] for z in x if z['Q']};return [len(p),len(q)],len(p&q)
ma,ja=joint(A);mb,jb=joint(B);assert ma==mb==control['sameMarginals'] and ja==control['expectedJointTruthA']==1 and jb==control['expectedJointTruthB']==0,'CONJUNCTION_FINE_IDENTITY_CONTROL'

# Negative controls must stop before any native tail call. Internal-only
# mutated handles/context objects are never admitted or serialized as proofs.
def reject(handle,ctx,full):
    with patch.object(sys.modules[__name__],'trace',side_effect=AssertionError('CONJUNCTION_REJECT_ENTERED_TAIL')):
        try:continue_prefix(handle,ctx,full)
        except (AssertionError,ValueError) as e:
            if str(e)=='CONJUNCTION_REJECT_ENTERED_TAIL':raise
            return
    raise AssertionError('CONJUNCTION_BAD_APPEND_ACCEPTED')
ctx,hcache=byName['variant'];withheld,_=byName['variant-clear-withdrawn'];assert ctx['scope']['sourceRef']==withheld['scope']['sourceRef'] and ctx['scope']['scopeRef']==withheld['scope']['scopeRef'] and ctx['scope']['viewRef']!=withheld['scope']['viewRef']
reject(hcache,withheld,EXPRS['syntheticWave']['full'])
ctx,hpy=byName['shadow-orientation'];reject(hpy,ctx,['and',['ne',P_PY[2],P_PY[1]],Q_PY])
for key in ('authority','scopeRef'):
    bad={**ctx,'scope':{**ctx['scope'],key:'NOT_THE_ORIGINAL_SCOPE'}};reject(hpy,bad,EXPRS['Python']['full'])
bad=deepcopy(ctx);bad['points'][0]['response']['responseRef']='0'*64;reject(hpy,bad,EXPRS['Python']['full'])
bad=deepcopy(ctx);bad['points'].pop();reject(hpy,bad,EXPRS['Python']['full'])
forged=deepcopy(hpy.certificate);forged['records'][0]['prefix']['truth']=True if forged['records'][0]['prefix']['truth'] is not True else False;forged['seal']=digest({k:v for k,v in forged.items() if k!='seal'})
reject(VerifiedPrefix(forged,hpy.verifiedRef),ctx,EXPRS['Python']['full'])
ctx,hmatrix=byName['shadow-matrix-unsupported'];assert not hmatrix.certificate['enteredT'];reject(hmatrix,ctx,['and',P_PY,['eq',['read','before','unsupported'],['lit',True]]])
assert bytes(REL+'READ_PINS.sha256',32768)==pinsRaw,'CONJUNCTION_PIN_LIST_DRIFT'
for p,h in hashes.items():assert H(bytes(p))==h,('CONJUNCTION_FINAL_PIN_DRIFT',p)
body={'format':'sbs.fixed-incremental-ordered-conjunction-report/1','checked':True,'authority':'FIXED_ARCHIVED_AND_SYNTHETIC_CONDITIONAL_ONLY',
      'expectedSHA':EXPECTED_SHA,'expectedSeal':exp['seal'],'expressions':EXPRS,'priorReceipts':{p:hashes[p] for p in (CALL_PROOF,WAVE_PROOF,PRIOR_LEDGER)},
      'prefixCertificates':prefixes,'extensions':extensions,'views':[{'basis':b['basis'],'basisRef':b['basisRef'],'language':b['language'],
        'authority':b['authority'],'clock':b['clock'],'summary':b['summary'],'primaryStatus':st} for b,st in zip(actual,statuses)],
      'newTailMissingControl':{**missingControl,'extension':ext,'records':missingRecords},'fineResponseIdentityControl':{'sameMarginals':ma,'jointTruthA':ja,'jointTruthB':jb},
      'pointLedgerChecks':sum(len(x['pointLedger']) for x in actual),'extraTailMissingChecks':len(missingRecords),
      'negativeControls':['cached to withdrawn same source/scope but changed view','prefix operand reorder','changed authority/scope','changed response identity','dropped member','resealed altered prefix','invalid full grammar even when prefix T empty'],
      'archiveSourceVerifierInvocations':0,'currentSourceVerifierInvocations':0,'newSourceQualificationIssued':False,'newActualRows':0,
      'actualRuntime':'UNKNOWN','actualRminus':[],'actualRplus':{'kind':'OPEN','carrierClosed':False},'mayPromoteLive':False}
out=J({**body,'seal':digest(body)});assert len(out)+1<=4*1024*1024,'CONJUNCTION_RECEIPT_BOUND';print(out.decode())

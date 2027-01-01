"""Goal readout of fixed Stage82 synthetic normalized statements, never source execution."""
from collections import Counter,defaultdict
from pathlib import Path
import json,subprocess
from ...feedback.runtime import ROOT,canonical,digest,sha
from ...feedback.monitor import evaluate
from ...obligation.machine import need
from .. import wave_chain_roster as native
from . import core,generated_terms as gt
from scripts.evaluate import unique

FORMAT='sbs.synthetic-statement-goal-request/1'
PROOF='sbs.synthetic-statement-goal-proof/1'
AUTH='FIXED_SYNTHETIC_NORMALIZED_STATEMENT_PROOF_ONLY_NOT_SOURCE_QUALIFICATION'
PARENT='experiments/raii-release/receipts/proof.json'
G='experiments/ssa-statement/receipts/proof.json'
CHECK='experiments/ssa-statement/receipts/check.json'
BRIDGE='scripts/ssa_statement_readout_basis.mjs'
LIMIT=8_388_608
REQUEST_LIMIT=262_144
VIEWS=('baseline','variant','variant-clear-withdrawn')
OWN=('src/assessment/wave_goal_projection/synthetic_readout.py',BRIDGE,'scripts/ssa_statement_readout.py')
FIXED={
 'experiments/observation-certificates/python-vertical-slice/theory/SHA256SUMS':'6afa7934b6605b31c57475669bf39153e47744c1aa57ebc684dee7bfaa6df0a5',
 'experiments/observation-certificates/python-vertical-slice/theory/pins.py':'2e077edcbf8d9f2302e3fd37b42ab627edd121bad3a90d115836135722be3372',
 'experiments/observation-certificates/python-vertical-slice/theory/registry.py':'a01f0362c9982648b9cdef99b13090606eab0af6f7d42c87f8ebb2404cdde741',
 'experiments/raii-release/receipts/proof.json':'707f67fb2e8bacb1cbfa82e57168480ee7609754f2fb84ec92500cb8690fc2c1',
 'experiments/ssa-statement/archive/FIXTURES.json':'304168992942f9919e5c82af8bb76a63f7aa615639a9ab6febad2c59e3f7c2fb',
 'experiments/ssa-statement/archive/ORACLE.json':'f4278ad663f9a33cabf2e55d312fb35691134885ffacd90edea8ea98647219d4',
 'experiments/ssa-statement/archive/SUBSET.md':'9d05a87e184034dde426faf6b33e4dc14dbd23a5d63aa52d57366439088efb32',
 'experiments/ssa-statement/receipts/check.json':'d8f7753a34ba9c6a5f721010ac60fb71906814f5217fc3387d5057f07d86b064',
 'experiments/ssa-statement/receipts/proof.json':'7f8932f45ed2230546940227dc9f75f6b16af4c833bd83863f179134a193d134',
 'experiments/wave-primitive-effect/receipts/proof.json':'2b5c4d2efacce7ba17bce762a45f5af946d5b07f1becd0b788faa407ef012d3e',
 'scripts/evaluate.py':'aae729bb933b4723fb1a361092d8c99d68798624869c17a640fe7d630cbd0727',
 'scripts/ssa_statement_effect.mjs':'fc931dfd04f29b2e617bacbb8301a65d8bac6dcacd91a5d209b2244580cf42c6',
 'src/assessment/__init__.py':'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
 'src/assessment/wave_chain_roster.py':'6466e42178b14d2baaee5f7dcb19f11ced73dd6c7dc207783cffd5376582a638',
 'src/assessment/wave_goal_projection/__init__.py':'ea94bbe8e4f4d1815049ad313072cf5130ff133ccbddb17f1fdcbc9919879a5c',
 'src/assessment/wave_goal_projection/core.py':'1aa1e08adc68aa5bd1dc68252c35cca809a6220c3ab49ea8da6788b8a76f94cc',
 'src/assessment/wave_goal_projection/generated_terms.py':'c0f1457f9d5a07fe7f3eed30f6501ced07cd117ca78cb0c340ae3757782aacac',
 'src/feedback/__init__.py':'059215aa1c61d232425e9ccd4b34b5640a523320d45d04cccf49a6d67b1db5f1',
 'src/feedback/monitor.py':'ac763722f4f174e20f053c9e573d0e6dbc7b97c082aef0e62c1df82bfabc1ff4',
 'src/feedback/runtime.py':'6ebf85f70c3b16df2cd40b2a7059ba7c05a412b85ea19e7a4a03efc00a9a4d27',
 'src/obligation/__init__.py':'b036ab0626eb719c1fcf3da342bfe59a5ef1aca7779c399f103d74f7f95ca1d8',
 'src/obligation/machine.py':'509cb547ca5281ca3bda3315533ccd0f3929f9365d9c0ca85541ab1092a855e8',
 'src/primitive_effect/statement_certificate.mjs':'564de2af5a33b61674969bb5968e0957ec14e3d289a5c17485ab48c2802884dc',
 'src/primitive_effect/statements.mjs':'3d02aa3112349b9c2e277c358155238cecd9b5629c2c4f19720014c2a69457a7',
 'src/primitive_effect/tape.mjs':'2bb23451f9549bd8fd75f70f068c9448f6eb2eb33c1e2b74608306d3559bfec7',
 'src/qualified_cut/admission.mjs':'c6047cfbe870872c1b6d304313508a853f24bab76eefcd940e6b23611748bb8c',
 'src/transfer/challenge.mjs':'106f3ec7da43b766a65e3ff928ec9668c5abbb781c5648454cc2914920229719',
}

def same(a,b):return canonical(a)==canonical(b)
def bounded(path,limit,allow_empty=False):
    p=Path(path);need(p.is_file() and not p.is_symlink() and (0 if allow_empty else 1)<=p.stat().st_size<=limit,'SYNTHETIC_INPUT_BOUND')
    with p.open('rb') as f:b=f.read(limit+1)
    need((0 if allow_empty else 1)<=len(b)<=limit,'SYNTHETIC_INPUT_BOUND');return b

def decode(b):
    def reject(_):raise ValueError('SYNTHETIC_NON_INTEGER')
    return json.loads(b.decode('utf-8'),object_pairs_hook=unique,parse_float=reject,parse_constant=reject)

def load_doc(path,limit):
    need(path!='-','SYNTHETIC_INPUT_FILE_REQUIRED');b=bounded(path,limit);d=decode(b)
    need(bounded(path,limit)==b,'SYNTHETIC_INPUT_DRIFT');return b,d

def fixed(n):
    p=ROOT/n;need(not any(x.is_symlink() for x in (p,*p.parents) if x.is_relative_to(ROOT)),'SYNTHETIC_FIXED_PATH')
    b=bounded(p,LIMIT,True);need(sha(b)==FIXED[n],'SYNTHETIC_FIXED_DRIFT');return b

def tools():
    return {**{n:sha(fixed(n)) for n in FIXED},**{n:sha(bounded(ROOT/n,131072)) for n in OWN}}

def seal_ok(x):return type(x)is dict and x.get('seal')==digest({k:v for k,v in x.items() if k!='seal'})

def request_shape(r):
    need(type(r)is dict and set(r)=={'format','authority','statementProofSHA','views','requirements'} and r['format']==FORMAT
         and r['authority']==AUTH and r['statementProofSHA']==FIXED[G] and type(r['views'])is list and r['views']==list(VIEWS)
         and type(r['requirements'])is list and 1<=len(r['requirements'])<=12,'SYNTHETIC_REQUEST')
    ids=set();refs=set()
    for q in r['requirements']:
        need(type(q)is dict and set(q)=={'id','requirement'} and type(q['id'])is str and 0<len(q['id'])<=128 and q['id'] not in ids,'SYNTHETIC_REQUIREMENT')
        ref=digest(native.requirement(q['requirement']));need(ref not in refs,'SYNTHETIC_DUPLICATE_REQUIREMENT');ids.add(q['id']);refs.add(ref)
    return r

def replay():
    pins=tools();p=decode(fixed(G));parent=decode(fixed(PARENT));expected=decode(fixed(CHECK))
    need(seal_ok(p) and seal_ok(parent) and p['admission']=='FIXED_SYNTHETIC_NORMALIZED_TYPED_STATEMENT_MATH_TEST_ONLY'
         and p['sourceASTQualification']=='ABSENT_SYNTHETIC_NORMALIZED_FIXTURE_ONLY' and p['newSourceQualificationIssued'] is False
         and p['newActualRows']==0 and p['actualRminus']==[] and p['actualRplus']=={'kind':'OPEN','carrierClosed':False}
         and p['actualRuntime']=='UNKNOWN' and p['mayPromoteLive'] is False,'SYNTHETIC_PRIOR_SCOPE')
    run=subprocess.run(['node','--max-old-space-size=128',str(ROOT/BRIDGE)],cwd=ROOT,capture_output=True,check=False,timeout=20)
    need(run.returncode==0 and 0<len(run.stdout)<=262144,'SYNTHETIC_BASIS_REPLAY');b=decode(run.stdout)
    need(seal_ok(b) and b['format']=='sbs.synthetic-statement-readout-basis-check/1' and b['priorProofSHA']==FIXED[G]
         and same(b['priorCheck'],expected) and expected['checked'] is True and expected['seal']==p['seal']
         and b['currentSourceVerifierInvocations']==0 and b['actualRuntime']=='UNKNOWN' and b['newActualRows']==0,
         'SYNTHETIC_BASIS_SCOPE')
    need(pins==tools(),'SYNTHETIC_REPLAY_DRIFT');return p,parent,b,pins

def facts_for(s,i):
    n=s['readers'];slots=s['slots'];vec=s['retired']
    need(type(n)is int and n in (0,1,2) and type(i)is int and i in (0,1) and type(slots)is list and len(slots)==2
         and all(type(z)is str and z in ('X','N','A','B') for z in slots) and n==sum(z!='X' for z in slots)
         and type(vec)is list and all(type(z)is str and z in ('A','B') for z in vec),'SYNTHETIC_CARRIER_FACTS')
    k=(n==1,bool(vec),slots[i]!='X',i);f=gt.facts(k);need(f['n']==n,'SYNTHETIC_CARRIER_COUNT');return k,f

def read_roles(d,k,f):
    # Reset guard comes from the generated synthetic fixture, not the old roster.
    offer=all(gt.bit(gt.read(t,f)) for t in d['reset']['guard']);need(offer is k[2],'SYNTHETIC_GENERATED_OFFER')
    before=d['reset']['pre'];terms={'n':before['readerCount'],'b':['not',['isEmpty',before['retiredVector']]],'i':['var','slot']}
    env={n:gt.read(t,f) for n,t in terms.items()};need(env=={'n':f['n'],'b':f['b'],'i':k[3]},'SYNTHETIC_BEFORE_ROLES')
    path=None;complete=False
    if offer:
        paths=[z for z in d['paths'] if all(gt.bit(gt.read(t,f)) for t in z['guards'])]
        need(len(paths)==1,'SYNTHETIC_PATH_COVER');path=paths[0]
        complete=path['status']=='COMPLETE_SYNTHETIC_CONDITIONAL_RESPONSE'
        need(complete or path['status']=='OPEN','SYNTHETIC_PATH_STATUS')
        if complete:
            r=path['roleMap']
            need(same(r['nBefore'],terms['n']) and same(r['bBefore'],terms['b']) and same(r['nMiddle'],r['nFinal'])
                 and same(r['bBefore'],r['bMiddle']) and same(r['VBefore'],r['VMiddle']) and same(r['returnBool'],path['outcome'])
                 and path['trace'][-1]['primitive']=='NormalReturn' and path['trace'][-1]['type']=='bool'
                 and path['collectClock']==1 and path['methodClock']==d['reset']['completedClock']+path['collectClock'],'SYNTHETIC_ROLE_FRAME_EXIT')
            terms.update(m=r['nMiddle'],ret=r['returnBool'],clear=r['clearExpressionCount'],clock=r['methodClock'],finalB=r['bFinal'],
                         kind=['lit','RETURN'],type=['lit','bool'])
            env={n:gt.read(t,f) for n,t in terms.items()}
            need(type(env['ret']) is bool and type(env['finalB']) is bool and type(env['clear']) is int and type(env['clock'])is int
                 and env['clock']==path['methodClock'] and env['clear']==path['clearExpressionCount'],'SYNTHETIC_TERMINAL_ROLES')
        else:
            need(path['methodClock'] is None and path['outcome'] is None and path['post'] is None
                 and path['collectClock'] is None and path['knownConditionalResetClock']==1 and path['frontier']
                 and 'roleMap' not in path,'SYNTHETIC_OPEN_ROLE_WITHHOLD')
    return {'offer':offer,'terminalComplete':complete,'path':path,'terms':terms,'env':env}

def basis(name,p,parent,bridge):
    withdrawal=name=='variant-clear-withdrawn'
    d=bridge['withdrawn'] if withdrawal else p['derived'][name]
    original=p['derived']['variant' if withdrawal else name]
    need(all(d[k]==original[k] for k in ('sourceRef','scopeRef','ownerPatternRef','epochPatternRef')) and
         d['sourceASTQualification']=='ABSENT_SYNTHETIC_NORMALIZED_FIXTURE_ONLY' and d['sourceQualificationIssued'] is False
         and d['actualRuntime']=='UNKNOWN' and d['newActualRows']==0 and d['mayPromoteLive'] is False
         and d['reset']['completedClock']==1 and d['reset']['authority']=='DECLARED_SYNTHETIC_NORMAL_ENCLOSING_RESET_CONTRACT_ONLY'
         and d['withdrawnSites']==([bridge['withdrawnSite']['site']] if withdrawal else []),'SYNTHETIC_DERIVATION_SCOPE')
    identity={k:d[k] for k in ('sourceRef','scopeRef','ownerPatternRef','epochPatternRef')}
    viewRef=digest({'authority':AUTH,'statementSeal':p['seal'],**identity,'view':name,'withdrawnSites':d['withdrawnSites']})
    # In a withdrawn view the old input template subject is retained only as an input identity;
    # earlier complete response rows/relations are NOT reused or consulted.
    completeRows=None if withdrawal else {x['pointRef']:x for x in p['syntheticRows'][name]}
    oldCount=Counter();cells={};seen=set();inputSeen=set()
    for originalState in parent['relation']['carrier']:
        s=originalState['state'];stateRef=digest({'syntheticScopeRef':d['scopeRef'],'state':s})
        need(stateRef not in inputSeen,'SYNTHETIC_STATE_DUPLICATE');inputSeen.add(stateRef)
        for i in (0,1):
            k,f=facts_for(s,i)
            if k not in cells:
                cells[k]={**read_roles(d,k,f),'points':[]}
            c=cells[k];path=c['path'];pathRef=None if path is None else digest(path)
            inputPoint={**identity,'beforeStateRef':stateRef,'params':{'slot':i},
                        'authority':'SYNTHETIC_CONDITIONAL_TEMPLATE_POINT_NOT_ACTUAL_OCCURRENCE'}
            oldPointRef=digest(inputPoint);pointRef=digest({'viewRef':viewRef,'inputTemplatePointRef':oldPointRef}) if withdrawal else oldPointRef
            need(pointRef not in seen,'SYNTHETIC_POINT_DUPLICATE');seen.add(pointRef)
            row={'pointRef':pointRef,'beforeStateRef':stateRef,'slot':i,'viewRef':viewRef,'generatedPathRef':pathRef}
            if withdrawal:row['inputTemplatePointRef']=oldPointRef
            if completeRows is not None:
                z=completeRows.pop(pointRef,None);need(z is not None and all(z[q]==inputPoint[q] for q in inputPoint)
                      and z['offer'] is c['offer'] and z['status']==('COMPLETE_SYNTHETIC_CONDITIONAL_TEMPLATE' if c['terminalComplete'] else 'OPEN_UNOFFERED_SYNTHETIC_TEMPLATE'),
                      'SYNTHETIC_PRIOR_POINT_BINDING')
                if c['terminalComplete']:
                    v=c['env'];need(z['generatedPathRef']==pathRef and z['outcome']=={'kind':v['kind'],'type':v['type'],'value':v['ret']}
                         and z['methodClock']==v['clock'] and z['clearExpressionCount']==v['clear']
                         and z['generatedRoleValues']['nBefore']==v['n'] and z['generatedRoleValues']['nMiddle']==v['m']
                         and z['generatedRoleValues']['nFinal']==v['m'] and z['generatedRoleValues']['bBefore'] is v['b']
                         and z['generatedRoleValues']['bMiddle'] is v['b'] and z['generatedRoleValues']['bFinal'] is v['finalB'],
                         'SYNTHETIC_PRIOR_TERM_CALIBRATION')
                    row['conditionalRelationRef']=z['relationRef']
                else:need(z['methodClock'] is None and z['outcome'] is None and not z['conditionalRows'],'SYNTHETIC_PRIOR_OPEN')
            elif c['terminalComplete']:
                # Fresh symbolic response in this view; no old concrete post refs or witnesses.
                row['conditionalRelationRef']=digest({'viewRef':viewRef,'pointRef':pointRef,'generatedPathRef':pathRef,
                                                    'roleBindings':c['terms'],'clock':c['env']['clock'],'conditionalOnly':True})
            c['points'].append(row)
            oldCount['complete' if c['terminalComplete'] else 'offeredOpen' if c['offer'] else 'unoffered']+=1
    need(len(cells)==16 and len(inputSeen)==252 and len(seen)==504 and (completeRows is None or not completeRows),'SYNTHETIC_ROSTER_COVER')
    need(oldCount==({'complete':248,'offeredOpen':104,'unoffered':152} if withdrawal else {'complete':352,'unoffered':152}),'SYNTHETIC_PHASE_COUNTS')
    rows=[]
    for k,c in sorted(cells.items()):
        path=c['path']
        rows.append({'key':list(k),'offer':c['offer'],'targetComplete':c['terminalComplete'],'weight':len(c['points']),
                     'roleTerms':c['terms'],'roleValues':c['env'],'points':c['points'],
                     'knownPrefixClock':1 if c['offer'] and not c['terminalComplete'] else None,
                     'targetCompletedClock':c['env']['clock'] if c['terminalComplete'] else None,
                     'firstOpen':path['frontier'] if path is not None and not c['terminalComplete'] else None,
                     'orderedPrimitiveTapeRef':digest(path['primitiveEvents']) if path is not None else None})
    body={'format':'sbs.synthetic-statement-readout-basis/1',**identity,'viewRef':viewRef,'view':name,'sourceAuthority':AUTH,
          'statementProofSeal':p['seal'],'withdrawnSites':d['withdrawnSites'],'phaseCounts':dict(oldCount),
          'members':rows,'newActualRows':0,'actualRuntime':'UNKNOWN','sourceASTQualification':'ABSENT_SYNTHETIC_NORMALIZED_FIXTURE_ONLY'}
    return {**body,'seal':digest(body)}

# This readout owns no source semantics: use the existing predicate syntax and evaluator,
# over qualified term-role values; old fixture-marker/release claims are not available.
def group(rows,expr,phase):
    tr,deps,reads=core.compile_monitor(expr,phase)
    for role in deps:
        if any(role not in c['roleValues'] for c in rows):raise core.RefinementRequired(phase,role)
    groups=defaultdict(list)
    for c in rows:groups[canonical([c['roleValues'][d] for d in deps])].append(c)
    out={};audit=[]
    for samecells in groups.values():
        args={d:samecells[0]['roleValues'][d] for d in deps};res=evaluate(tr,{'params':args})
        for c in samecells:out[tuple(c['key'])]=res
        audit.append({'arguments':args,'cells':[c['key'] for c in samecells],'value':res[0],'reason':res[1]})
    return out,{'phase':phase,'rewrittenMonitor':tr,'qualifiedReads':reads,'argumentClasses':audit}

def assessment(q,b):
    native.requirement(q);rows=b['members'];allkeys={tuple(c['key']) for c in rows};selected=[c for c in rows if c['key'][3] in q['slots']]
    where,whereAudit=group(selected,q['where'],'where')
    terminal=[c for c in selected if where[tuple(c['key'])][0] is True and c['targetComplete'] and q['goal']!=native.CONTINUE]
    if terminal:forbidden,forbiddenAudit=group(terminal,q['forbidden'],'forbidden')
    else:forbidden,forbiddenAudit={}, {'phase':'forbidden','notEvaluated':'NO_ENTERED_QUALIFIED_TARGET_COMPLETION'}
    counts=Counter();classified=[];bad=[];gaps=[];knownComplete=0;active=set();goal=q['goal']
    for c in rows:
        k=tuple(c['key']);take,reason=where.get(k,(False,None));clock=None;prefix=None;frontier=None;decision=False
        v=c['roleValues']
        if take is False:label='NOT_SELECTED'
        elif take is None:label='UNKNOWN_SELECTION'
        elif not c['offer']:
            label={native.ADMITTED:'OUTSIDE_ENTERED_DOMAIN',native.CONTINUE:'OUTSIDE_ENTERED_DOMAIN',
                   native.REQUIRED:'MISSING_REQUIRED_OFFER',native.ATTEMPTS:'OPEN_SOURCE'}[goal]
            reason='declared synthetic engaged reset guard false; underlying response OPEN'
            if label=='OPEN_SOURCE':frontier={'kind':'UNQUALIFIED_SYNTHETIC_UNOFFERED_RESET'}
        elif not c['targetComplete']:
            label='OPEN_SOURCE';prefix=c['knownPrefixClock'];frontier=c['firstOpen'];reason='qualified synthetic prefix only; requested pair response OPEN'
            need(prefix==1 and frontier and c['targetCompletedClock'] is None,'SYNTHETIC_FIRST_OPEN')
        elif goal==native.CONTINUE:
            need(type(v['ret']) is bool,'SYNTHETIC_SUCCESS_FILTER_TYPE');prefix=c['targetCompletedClock']
            label='OPEN_CONTINUATION' if v['ret'] else 'OUTSIDE_SUCCESS_FILTER'
            if v['ret']:frontier={'kind':'UNQUALIFIED_SYNTHETIC_REPEATED_COLLECT_SEAM','nextOrdinal':3,'remainingCollects':q['additionalCollects']}
            reason='synthetic pair complete; no fresh collect-entry qualification' if v['ret'] else None
        else:
            f,reason=forbidden[k];clock=c['targetCompletedClock'];decision=True
            label='UNKNOWN_OBSERVATION' if f is None else 'BAD' if f else 'PASS';knownComplete+=c['weight']
        ids=[z['pointRef'] for z in c['points']];need(len(ids)==c['weight'] and not active.intersection(ids),'SYNTHETIC_CLASS_COVER')
        active.update(ids);counts[label]+=c['weight']
        item={'cellKey':c['key'],'classification':label,'reason':reason,'pointRefs':ids,'weight':c['weight'],
              'targetCompletedClock':clock,'knownPrefixClock':prefix,'firstOpen':frontier,'terminalPredicateEvaluated':decision}
        if label=='BAD':
            item['witnessKind']='SYNTHETIC_CONDITIONAL_TARGET_WITNESS_NOT_SOURCE_OR_RUNTIME'
            item['conditionalRelationRefs']=[z['conditionalRelationRef'] for z in c['points']];bad.extend(ids)
        elif label=='MISSING_REQUIRED_OFFER':
            item['witnessKind']='SYNTHETIC_DECLARED_MISSING_OFFER_NOT_COMPLETED_WITNESS';bad.extend(ids)
        elif label in ('UNKNOWN_SELECTION','OPEN_SOURCE','OPEN_CONTINUATION','UNKNOWN_OBSERVATION'):gaps.append({'cell':c['key'],'class':label,'pointRefs':ids})
        classified.append(item)
    need(len(active)==sum(counts.values())==504 and len(allkeys)==len(classified),'SYNTHETIC_REQUIREMENT_COVER')
    n=504-counts['NOT_SELECTED'];domain=n-counts['UNKNOWN_SELECTION']-counts['OUTSIDE_ENTERED_DOMAIN']-counts['OUTSIDE_SUCCESS_FILTER']
    status='UNSAT' if bad else 'UNKNOWN' if gaps or domain<=0 else 'SAT'
    return {'primaryStatus':status,'counts':dict(counts),'selectedPoints':n,'notSelectedPoints':counts['NOT_SELECTED'],
            'nonemptyDeclaredDomain':domain>0,'allDeclaredCompletionsQualified':domain>0 and not counts['UNKNOWN_SELECTION'] and knownComplete==domain,
            'qualifiedRequestedCompletionCount':knownComplete,'syntheticBadPointRefs':sorted(bad),'frontier':gaps,'classes':classified,
            'where':whereAudit,'forbidden':forbiddenAudit,'actualRuntime':'UNKNOWN','actualProbeExecuted':False}

def derive(request,p,parent,bridge,pins):
    request_shape(request);bs=[basis(v,p,parent,bridge) for v in VIEWS];seen=set();results=[]
    for b in bs:
        ids={x['pointRef'] for c in b['members'] for x in c['points']};need(len(ids)==504 and not seen&ids,'SYNTHETIC_CROSS_VIEW_POINT_IDENTITY');seen|=ids
        entries=[]
        for q in request['requirements']:
            req=q['requirement'];ident={'id':q['id'],'requirementRef':digest(req)}
            try:entries.append({**ident,'status':'SYNTHETIC_CONDITIONAL_READOUT','result':assessment(req,b)})
            except core.RefinementRequired as e:
                entries.append({**ident,'status':'REFINEMENT_REQUIRED','phase':e.phase,'unqualifiedRead':list(e.path) if type(e.path)is tuple else e.path,'noMonitorDecision':True})
        results.append({'view':b['view'],'basisRef':b['seal'],'requirements':entries})
    body={'format':PROOF,'request':request,'requestRef':digest(request),'authority':AUTH,'tools':pins,'statementSeal':p['seal'],
          'bridge':bridge,'bases':bs,'results':results,'newSourceQualificationIssued':False,'newActualRows':0,'actualRuntime':'UNKNOWN',
          'actualRminus':[],'actualRplus':{'kind':'OPEN','carrierClosed':False},'actualProbeExecuted':False,'mayPromoteLive':False,
          'currentSourceVerifierInvocations':0}
    out={**body,'seal':digest(body)};need(len(canonical(out).encode('utf-8'))+1<=LIMIT,'SYNTHETIC_PROOF_LIMIT');return out

def issue(request):
    request_shape(request);digest0=digest(request);p,parent,b,pins=replay();result=derive(request,p,parent,b,pins)
    need(digest0==digest(request) and pins==tools(),'SYNTHETIC_ISSUE_DRIFT');return result

def summary(p):
    rs=[]
    for v,b in zip(p['results'],p['bases']):
        entries=[]
        for q in v['requirements']:
            i={k:q[k] for k in ('id','requirementRef','status')}
            if q['status']=='REFINEMENT_REQUIRED':i.update({k:q[k] for k in ('phase','unqualifiedRead','noMonitorDecision')})
            else:i.update(primaryStatus=q['result']['primaryStatus'],counts=q['result']['counts'],resultRef=digest(q['result']))
            entries.append(i)
        rs.append({'view':v['view'],'basisRef':v['basisRef'],'phaseCounts':b['phaseCounts'],'requirements':entries})
    return {'format':'sbs.synthetic-statement-goal-report/1','checked':True,'seal':p['seal'],'requestRef':p['requestRef'],'authority':AUTH,
            'views':rs,'newSourceQualificationIssued':False,'newActualRows':0,'actualRuntime':'UNKNOWN','mayPromoteLive':False,'currentSourceVerifierInvocations':0}

def check(request,candidate):
    need(seal_ok(candidate) and candidate['format']==PROOF and same(candidate['request'],request),'SYNTHETIC_PROOF_SCOPE')
    expected=issue(request);need(same(candidate,expected),'SYNTHETIC_PROOF_REPLAY');return summary(expected)

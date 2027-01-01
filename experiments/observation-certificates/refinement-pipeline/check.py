#!/usr/bin/env python3
"""Narrow reusable finite relation + CEGAR/minimum-projection checker.
Accepted source-bound archives only; no Git, source/app execution or production coverage claim."""
import json,hashlib,copy,itertools,sys
from pathlib import Path
HERE=Path(__file__).resolve().parent
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
PINS={
 'paint-composition/check.mjs':'01cc8c56ba96f3ec57e09388c924c4d7a612c0faa87cb8b15aeea0c17dd19342',
 'paint-composition/results.json':'34099ed0a4c1bffd1a894eb4d52804bb76b1e8c00cae1c92054bd8c360b92c37',
 'obligation-closure/check.mjs':'35469fe02941f8dda767094d34bc7b8405038b72d11635d0fe2da43501ad3026',
 'obligation-closure/results.json':'4e3caaf2dc596f6fcea54504330e49890d669ef3aedf100bb2406fb5792c4001',
 'storybook-causal/evidence.json':'63a061563e7af7ba73a1211d55dc977e4121bea4e666505c0473e946944e6d68',
 'storybook-effect-contract/results.json':'c40d71575e8a272c0c7a39054c3e4ff16acba272a8f30c8620cb0ccf7d0213bf',
 'stale-prefix-calculus/results.json':'aac5c69f96997a319aa7d15c072709b9ebfa21619f001c88cd00d9db6f69906f',
}
PAINT='6f740969ae0c6188e6845a9d62995f7890981669';STORY='9e3353d39418f1577248dfe74d986099ebd4e16f'
PAINT_PRE=['immutable-logical-capture-and-unchanged-retained-payload','authentic-prepared-move','ordinary-unlocked-unique-ID-words',
           'no-hidden-effects-or-reentry-through-requested-commit','abort-is-declared-alternative-not-implemented-fix']
STORY_PRE=['await-and-verify-completed-normally','finally-local-deferred-falsy','ordinary-sync-data-semantics','no-unmodeled-reentry']
TYPES={'bool','int','symbol','word','maybe_word','eventset'}
def need(p,msg):
    if not p:raise ValueError(msg)
def keys(x,*names):need(set(x)==set(names),'schema fields')
def sha(x):return hashlib.sha256(x).hexdigest()
def canon(v):return json.dumps(v,sort_keys=True,separators=(',',':'),ensure_ascii=False)
def seal(v):return sha(canon(v).encode())
def normalize(t,v):
    need(t in TYPES,'unknown type')
    if t=='bool':need(type(v) is bool,'bool required');return v
    if t=='int':need(type(v) is int,'int required');return v
    if t=='symbol':need(isinstance(v,str),'symbol required');return v
    if t=='maybe_word' and v is None:return None
    need(isinstance(v,(list,tuple)) and all(isinstance(x,str) for x in v),'word/eventset required')
    if t=='eventset':need(len(set(v))==len(v),'duplicate event tag');return tuple(sorted(v))
    return tuple(v)
def compatible(t,u):return t==u or {t,u}=={'word','maybe_word'}
def eval_expr(e,env,types):
    need(isinstance(e,list) and e and isinstance(e[0],str),'bad expression')
    op=e[0];args=e[1:]
    if op=='get':
        need(len(args)==1 and args[0] in types,'unknown field')
        return types[args[0]],normalize(types[args[0]],env[args[0]])
    if op=='lit':
        need(len(args)==2,'literal arity');return args[0],normalize(args[0],args[1])
    # Eager evaluation of a pure, total expression dialect; no hidden callback.
    tv=[eval_expr(a,env,types) for a in args];tt=[t for t,_ in tv];v=[x for _,x in tv]
    if op=='eq':
        need(len(v)==2 and compatible(*tt),'equality type/arity');return 'bool',v[0]==v[1]
    if op in ('and','or'):
        need(bool(v) and all(t=='bool' for t in tt),'logical types/arity');return 'bool',(all(v) if op=='and' else any(v))
    if op=='not':
        need(tt==['bool'],'not type/arity');return 'bool',not v[0]
    if op=='if':
        need(len(v)==3 and tt[0]=='bool' and compatible(tt[1],tt[2]),'if type/arity')
        t='maybe_word' if {'word','maybe_word'}<=set(tt[1:]) else tt[1]
        return t,v[1] if v[0] else v[2]
    if op=='contains':
        need(len(v)==2 and tt[0] in ('word','eventset') and tt[1]=='symbol','contains types');return 'bool',v[1] in v[0]
    if op=='len':
        need(tt==['word'],'len type/arity');return 'int',len(v[0])
    if op=='members':
        need(tt==['word'],'members type/arity');return 'word',tuple(sorted(set(v[0])))
    if op=='union':
        need(tt==['eventset','eventset'],'union type/arity');return 'eventset',tuple(sorted(set(v[0])|set(v[1])))
    if op=='moveAbove':
        need(tt==['word','symbol','symbol'],'moveAbove types')
        word,src,target=v
        need(len(set(word))==len(word),'ordinary unique-ID word required')
        if src==target or src not in word or target not in word:return 'maybe_word',None
        w=[x for x in word if x!=src];w.insert(w.index(target)+1,src)
        return 'maybe_word',tuple(w)
    raise ValueError('unsupported expression op '+op)

def archives(m):
    need(m['artifact_pins']==PINS,'wrong pinned evidence')
    loaded={}
    for f,h in PINS.items():
        b=(ARCH/f).read_bytes();need(sha(b)==h,'archive pin mismatch '+f);loaded[f]=b
    p=json.loads(loaded['paint-composition/results.json']);s=json.loads(loaded['obligation-closure/results.json'])
    c=json.loads(loaded['storybook-causal/evidence.json']);e=json.loads(loaded['storybook-effect-contract/results.json'])
    r=json.loads(loaded['stale-prefix-calculus/results.json'])
    need(p['revision']==PAINT and s['revision']==c['revision']==STORY,'source revision mismatch')
    need(r['source_bindings']=={'Paint':PAINT,'Storybook':STORY},'cross-effect proof scope mismatch')
    need(p['ast']['sourceFunctions']['reorderLayers']['sha256']=='0669867c0c26eb6d00235f6f5df97f01c9a1b2e9e51dfd3b5d0273e879b1e828','reorder slice')
    need(p['ast']['sourceFunctions']['edit']['sha256']=='8cf1c7b8ce1fadb37bf1c9ae84ae76bbd3293a04405eea92e0e60c107f89d088','edit slice')
    row=p['boundaryWitnesses']['reentryAfterFreshnessCheck']
    need(row['preRootReferencePassed'] and row['subscribedCallbackReentered'] and
        [z['ids'] for z in row['publishedStates']]==[['a','b'],['a','b','c'],['b','a']],'Paint actual prefix/cut')
    need(s['ast']['directReturn']['sliceSha']=='54ffce05081ce9610113e1a5abb132fa48034ba2ccd7e7738e2576a00c19ae31','Storybook continuation slice')
    need(s['graphResults']['T-all-await-interleavings']['status']=='UNKNOWN','no-reentry not proved globally')
    need(s['ast']['directReturn']['exactNativeReferenceAfterGuard']=='N===expected ? captured_state : N','reference transducer mismatch')
    need(e['verdicts']['Q5']['verdict']=='UNKNOWN' and e['verdicts']['Q4']['durable_effect']=='UNKNOWN','native prefix evidence promotion')
    need(e['verdicts']['Q4']['observed']==c['switched_after_mock_transport_resolve'],'request/error lower mismatch')
    return {'paint':p,'story':s,'causal':c,'effect':e,'cross_effect':r}

def raw_rows(model):
    if model['domain_generator']=='paint-words-length0to3-from-abcd':
        # Explicit finite abstract relation domain, not asserted production reachability.
        # Current tree consists only of unique, ordinary, unlocked roots, retained payloads unchanged.
        for n in range(4):
            for word in itertools.permutations('abcd',n):
                for same in ([False,True] if word==('a','b') else [False]):
                    for preview,foreign,meta in itertools.product((False,True),repeat=3):
                        yield {'captureWord':('a','b'),'oldPlan':('b','a'),'currentWord':word,
                               'earlyRefSame':True,'lateRefSame':same,'previewCommitted':preview,'foreignCommitted':foreign,'metadataBit':meta}
    elif model['domain_generator']=='storybook-consistent-reference-equality-types':
        for es,ne,ns in itertools.product((False,True),repeat=3):
            if es and ne!=ns or not es and ne and ns:continue
            for local,raw,meta in itertools.product((False,True),repeat=3):
                yield {'eqES':es,'eqNE':ne,'eqNS':ns,'localEqS':local,'initialKindRaw':raw,'metadataBit':meta}
    else:raise ValueError('unsupported domain generator')
def validate_model(name,m):
    keys(m,'source_revision','scope','cut','domain_generator','premises','base_types','derived','outcome_types','actions','eligible_observations')
    if name=='paint':
        need(m['source_revision']==PAINT and m['scope']=='declared finite ordinary unique-ID words; not production coverage','Paint scope/revision mismatch')
        need(m['cut']=='after-preview-and-callbacks-before-requested-application' and m['premises']==PAINT_PRE,'Paint cut/premise mismatch')
    elif name=='storybook':
        need(m['source_revision']==STORY and m['scope']=='conditional frozen normal no-deferred continuation equality types; not production coverage','Storybook scope/revision mismatch')
        need(m['cut']=='before-nativeState-guard-with-normal-ack-and-falsy-deferred' and m['premises']==STORY_PRE,'Storybook cut/premise mismatch')
    else:raise ValueError('unknown model')
    need(all(t in TYPES for t in [*m['base_types'].values(),*m['outcome_types'].values()]),'bad type')
    need(all(type(v) is int and v>0 for v in m['eligible_observations'].values()),'invalid field cost')
    need(len({x['name'] for x in m['actions']})==len(m['actions']),'duplicate action')
def instantiate(name,m):
    validate_model(name,m);rows=[];typ=None
    for i,raw in enumerate(raw_rows(m)):
        types=dict(m['base_types']);need(set(raw)==set(types),'base fields mismatch')
        x={k:normalize(types[k],v) for k,v in raw.items()}
        if name=='paint':
            _,plan=eval_expr(['moveAbove',['get','captureWord'],['lit','symbol','a'],['lit','symbol','b']],x,types)
            need(plan==x['oldPlan'],'captured source move relation mismatch')
        for d in m['derived']:
            keys(d,'field','type','expr');need(d['field'] not in types,'duplicate derived field')
            t,v=eval_expr(d['expr'],x,types);need(t==d['type'],'derived field type mismatch')
            types[d['field']]=t;x[d['field']]=normalize(t,v)
        need(set(m['eligible_observations'])<=set(types),'undefined observation')
        need(typ is None or typ==types,'row-dependent type schema');typ=types
        evidence=None
        if name=='paint' and x['currentWord']==('a','b','c') and x['previewCommitted'] and x['foreignCommitted'] and not x['metadataBit']:
            evidence='paint-composition/reentryAfterFreshnessCheck: old-apply lower only'
        if name=='storybook' and not x['eqES'] and x['localEqS'] and x['initialKindRaw'] and not x['metadataBit']:
            evidence='obligation-closure/dynamicGuardOriginalFixture'
        rows.append({'id':f'{name}-{i:03d}','values':x,'evidence':evidence})
    need(bool(rows),'empty domain')
    return rows,typ

def lower_outcomes(m,action,x,typ):
    records=[]
    for clause in action['outcomes']:
        keys(clause,'when','fields')
        need(set(clause['fields'])==set(m['outcome_types']),'outcome fields mismatch')
        t,enabled=eval_expr(clause['when'],x,typ);need(t=='bool','non-boolean action guard')
        if not enabled:continue
        o={}
        for k,expr in clause['fields'].items():
            t,v=eval_expr(expr,x,typ);need(t==m['outcome_types'][k],'outcome type mismatch');o[k]=v
        records.append(o)
    return records

def verify_source_lowering(name,m,rows,typ):
    # Independent accepted source-summary semantics, NOT target requirement or verdict.
    # Reject an altered outcome or projection adapter despite a valid JSON schema.
    checked=0
    for row in rows:
        x=row['values']
        if name=='paint':
            w=x['currentWord'];prefix=tuple(sorted((['preview_commit'] if x['previewCommitted'] else [])+
                                                   (['foreign_commit'] if x['foreignCommitted'] else [])))
            # Word identity oracle: stable removal and reinsertion at current b's port.
            fresh=None
            if 'a' in w and 'b' in w:
                z=tuple(k for k in w if k!='a')
                i=z.index('b')+1;fresh=z[:i]+('a',)+z[i:]
            values={'hasA':'a' in w,'hasB':'b' in w,'layerCount':len(w),'memberMask':tuple(sorted(w)),
                    'freshWord':fresh,'compatible':x['oldPlan']==fresh,'prefix':prefix}
            expected={'apply-old':{'terminal':'normal','postWord':x['oldPlan'],'events':tuple(sorted(prefix+('requested_commit',)))},
                      'abort':{'terminal':'rejected','postWord':w,'events':prefix}}
        else:
            # Choose concrete canonical representatives for equality classes;
            # execute the source assignment independently of the expression DSL.
            E=0;S=0 if x['eqES'] else 1;N=E if x['eqNE'] else S if x['eqNS'] else 2
            need((N==E)==x['eqNE'] and (N==S)==x['eqNS'],'inconsistent equality type')
            clear=False
            if N==E:
                N=S;clear=x['localEqS']
            ret=N==S
            values={'postNativeEqS':ret,'clearGuard':clear,'eitherIdentity':x['eqNE'] or x['eqNS']}
            expected={a:{'returned':ret,'clearedAssignment':clear,'predictionReturn':r,'predictionClear':c,'events':('write_request',)}
                      for a,r,c in [('continue-keep',False,False),('continue-clear',False,True),('return-keep',True,False),('return-clear',True,True)]}
        need(all(x[k]==v for k,v in values.items()),'source-bound derived observation/transition mismatch')
        need(set(expected)=={a['name'] for a in m['actions']},'source-bound action set mismatch')
        for a in m['actions']:
            need(lower_outcomes(m,a,x,typ)==[expected[a['name']]],'source-bound suffix relation mismatch')
            checked+=1
    return checked

def compile_relation(q,m,rows,typ):
    keys(q,'id','model','initial_observation','admitted_observations','requirement','actions')
    need(len(set(q['actions']))==len(q['actions']) and q['actions'],'invalid action set')
    defs={x['name']:x for x in m['actions']}
    need(set(q['actions'])<=set(defs),'unknown action')
    need(set(q['initial_observation'])<=set(q['admitted_observations'])<=set(m['eligible_observations']),'inadmissible projection')
    need(len(set(q['admitted_observations']))==len(q['admitted_observations']) and len(set(q['initial_observation']))==len(q['initial_observation']),'duplicate field')
    out_types={**typ,**{'o.'+k:t for k,t in m['outcome_types'].items()}}
    compiled=[];n_out=0
    for row in rows:
        x=row['values'];allowed=[];outcomes={};bad={}
        for a in q['actions']:
            records=[]
            for o in lower_outcomes(m,defs[a],x,typ):
                t,g=eval_expr(q['requirement'],{**x,**{'o.'+k:v for k,v in o.items()}},out_types)
                need(t=='bool','non-boolean requirement')
                records.append({'outcome':o,'satisfies_requirement':g});n_out+=1
            outcomes[a]=records
            if records and all(v['satisfies_requirement'] for v in records):allowed.append(a)
            else:bad[a]=next((v for v in records if not v['satisfies_requirement']),{'unavailable':True})
        compiled.append({'id':row['id'],'values':x,'evidence':row['evidence'],'allowed':sorted(allowed),'bad':bad,'outcomes':outcomes})
    return compiled,n_out

def obs(row,fields):
    return tuple(row['values'][x] for x in fields)
def intersection(rows,actions):
    z=set(actions)
    for r in rows:z&=set(r['allowed'])
    return z
def partition(rows,fields):
    d={}
    for r in rows:d.setdefault(obs(r,fields),[]).append(r)
    return d
def adequacy(rows,fields,actions):
    p=partition(rows,fields);bad=[];policy={}
    for o,f in p.items():
        a=intersection(f,actions)
        if not a:bad.append((o,f))
        else:policy[canon(o)]=sorted(a)[0]
    # Canon order even for nested tuple-valued fields and ints.
    bad.sort(key=lambda z:canon(z[0]))
    return not bad,p,bad,policy
def minimal_core(fiber,actions,fields):
    need(not intersection(fiber,actions),'core claimant is compatible')
    # Tighten a pair core's distinguishing mask when cheap enough: choose a pair
    # with a small set of differing admitted fields, reducing incidental correlations.
    # Pair search is optional and bounded; fallback handles genuine multi-way cores.
    if len(fiber)<=400 and all(r['allowed'] for r in fiber):
        best=None;best_score=None
        for a,b in itertools.combinations(fiber,2):
            if set(a['allowed'])&set(b['allowed']):continue
            D={f for f in fields if a['values'][f]!=b['values'][f]}
            score=(len(D),not bool(a.get('evidence') or b.get('evidence')),a['id'],b['id'])
            if best_score is None or score<best_score:best_score=score;best=[a,b]
        if best is not None:return best
    rows=list(sorted(fiber,key=lambda r:(r.get('evidence') is not None,r['id'])))
    i=0
    while i<len(rows):
        sub=rows[:i]+rows[i+1:]
        if sub and not intersection(sub,actions):rows=sub
        else:i+=1
    need(rows and not intersection(rows,actions),'core invalid')
    need(all(intersection(rows[:i]+rows[i+1:],actions) for i in range(len(rows))),'core not deletion-minimal')
    return rows
def distinguishers(core,fields):
    return {x for x in fields if len({r['values'][x] for r in core})>1}
def compact_witness(row):
    return {'id':row['id'],'values':row['values'],'evidence':row.get('evidence'),'allowed':row['allowed'],
            'disallowed_action_witnesses':row['bad']}
def subsets(fields):
    f=sorted(fields)
    for n in range(len(f)+1):
        for S in itertools.combinations(f,n):yield S
def cost(S,weights):return sum(weights[x] for x in S)
def minimum_hitter(fields,weights,cores):
    candidates=[S for S in subsets(fields) if all(set(S)&c for c in cores)]
    return min(candidates,key=lambda S:(cost(S,weights),len(S),S)) if candidates else None
def cegar(rows,q,m):
    fields=q['admitted_observations'];weight=m['eligible_observations'];actions=q['actions']
    all_fields=tuple(sorted(fields))
    empty=[r for r in rows if not r['allowed']]
    full={'row_count':len(rows),'all_admitted_field_count':len(fields),'all_admitted_field_cost':cost(fields,weight),
          'all_admitted_fibers':len(partition(rows,all_fields))}
    if empty:
        r=sorted(empty,key=lambda r:(not bool(r.get('evidence')),r['id']))[0]
        return {'status':'ACTION_SET_INFEASIBLE_IN_DECLARED_MODEL','witness':compact_witness(r),'empty_row_count':len(empty),
                'minimum_observation':None,'full':full,'interpretation':'no action in declared dictionary satisfies requirement here; projection refinement cannot repair'}
    current=tuple(sorted(q['initial_observation']));cores=[];trace=[];seen_failed=set()
    while True:
        need(current not in seen_failed,'refinement search loop')
        ok,p,bad,policy=adequacy(rows,current,actions)
        if ok:
            # Even if initial was adequate, optimize globally via accumulated necessary constraints.
            minimum=minimum_hitter(fields,weight,cores)
            if minimum!=current and (cost(minimum,weight),len(minimum),minimum)<(cost(current,weight),len(current),current):
                trace.append({'observation':current,'passed':True,'optimization':'try cheaper necessary-constraint solution'})
                current=minimum;continue
            trace.append({'observation':current,'passed':True,'fiber_count':len(p),'policy':policy})
            break
        seen_failed.add(current)
        obstruction=minimal_core(bad[0][1],actions,fields);D=distinguishers(obstruction,fields)
        trace.append({'observation':current,'passed':False,'fiber':bad[0][0],
                      'core':[compact_witness(r) for r in obstruction],
                      'distinguishing_fields':sorted(D),'necessity':'any adequate projection must include at least one of these fields'})
        if not D:
            return {'status':'ADMITTED_OBSERVATIONS_INSUFFICIENT','trace':trace,'minimum_observation':None,'full':full,
                    'interpretation':'no admitted field distinguishes this incompatible core; adding an unadmitted observation may help'}
        need(not set(current)&D,'candidate cannot distinguish its own fiber')
        cores.append(D);current=minimum_hitter(fields,weight,cores);need(current is not None,'nonempty constraints unsat unexpectedly')
    # Independent exhaustive small candidate search to verify computed global minimum
    # and identify ties, not required by the CEGAR certificate proof.
    minimum_cost=cost(current,weight);ties=[];total=0
    for q0 in subsets(fields):
        total+=1
        if cost(q0,weight)>minimum_cost:continue
        if adequacy(rows,q0,actions)[0]:
            need(cost(q0,weight)>=minimum_cost,'CEGAR not minimum')
            if cost(q0,weight)==minimum_cost:ties.append(list(q0))
    return {'status':'MINIMUM_CONDITIONAL_MODEL_PROJECTION','trace':trace,
            'minimum_observation':list(current),'minimum_cost':minimum_cost,'minimum_fibers':len(partition(rows,current)),
            'all_cost_minimum_ties':ties,'independent_subset_candidates':total,'necessary_constraints':[sorted(c) for c in cores],
            'final_policy':adequacy(rows,current,actions)[3],'full':full}
def verify_cegar(cert,rows,q,m):
    fields=q['admitted_observations'];actions=q['actions'];weights=m['eligible_observations'];by={r['id']:r for r in rows}
    expected_full={'row_count':len(rows),'all_admitted_field_count':len(fields),'all_admitted_field_cost':cost(fields,weights),
                   'all_admitted_fibers':len(partition(rows,tuple(sorted(fields))))}
    need(cert['full']==expected_full,'wrong declared full-domain projection metrics')
    if cert['status']=='ACTION_SET_INFEASIBLE_IN_DECLARED_MODEL':
        r=by[cert['witness']['id']];need(not r['allowed'] and canon(compact_witness(r))==canon(cert['witness']),'forged infeasible witness')
        return
    constraints=[]
    for step in cert['trace']:
        obs_fields=tuple(step['observation'])
        need(set(obs_fields)<=set(fields) and len(obs_fields)==len(set(obs_fields)),'unadmitted candidate observation')
        if not step['passed']:
            core=[by[x['id']] for x in step['core']]
            need([canon(compact_witness(r)) for r in core]==[canon(x) for x in step['core']],'forged core witness')
            need(len({obs(r,obs_fields) for r in core})==1 and not intersection(core,actions),'invalid core')
            need(all(intersection(core[:i]+core[i+1:],actions) for i in range(len(core))),'not deletion-minimal')
            D=distinguishers(core,fields);need(D==set(step['distinguishing_fields']),'forged distinguishing fields')
            constraints.append(D)
    if cert['status']=='ADMITTED_OBSERVATIONS_INSUFFICIENT':
        need(any(not c for c in constraints),'missing indistinguishable core');return
    need(cert['status']=='MINIMUM_CONDITIONAL_MODEL_PROJECTION','unknown cert type')
    q0=tuple(cert['minimum_observation']);need(set(q0)<=set(fields) and len(q0)==len(set(q0)),'unadmitted minimum projection')
    ok,p,bad,policy=adequacy(rows,q0,actions)
    need(ok and policy==cert['final_policy'],'invalid policy')
    need(cert['minimum_fibers']==len(p),'wrong projection fiber count')
    need(cost(q0,weights)==cert['minimum_cost'],'wrong cost')
    need({frozenset(c) for c in constraints}=={frozenset(c) for c in cert['necessary_constraints']},'wrong constraint list')
    lower=minimum_hitter(fields,weights,constraints)
    need(lower is not None and cost(lower,weights)==cost(q0,weights),'unproved global minimum')
    # All adequate observations must satisfy every derived constraint; validated
    # final projection attains the resulting lower bound. No full subset replay needed here.
def verify_query_result(result,q,m,rows):
    need(result['descriptor_sha256']==seal({'model':m,'query':q,'pins':PINS}),'descriptor mismatch')
    need(result['relation_sha256']==seal(rows),'relation digest mismatch')
    verify_cegar(result['certificate'],rows,q,m)
def cross_evidence(ev,rows_by):
    p=ev['paint']['boundaryWitnesses']['reentryAfterFreshnessCheck']
    paints=rows_by['paint-preserve-and-serve']
    matching=[r for r in paints if r['evidence']]
    need(len(matching)==1,'ambiguous Paint lower alignment');rp=matching[0]
    old=rp['outcomes']['apply-old'][0]
    need(old['outcome']['postWord']==tuple(p['publishedStates'][-1]['ids']) and not old['satisfies_requirement'],'actual stale loss not reflected')
    for r in rows_by['storybook-joint-derived']:
        if not r['evidence']:continue
        x=r['values'];z=[z for z in ev['story']['dynamicGuardOriginalFixture'] if z['nEqE']==x['eqNE'] and z['nEqS']==x['eqNS']]
        need(len(z)==1,'Storybook lower alignment')
        actual=r['outcomes']['return-keep'][0]['outcome']
        need(actual['returned']==(z[0]['exit']=='return_submitted') and actual['clearedAssignment']==(z[0]['versionKind'] is None),'identity model disagrees with source fixture')
    # Evaluate typed prefix property on one same-attempt existing request-before-error trace.
    q=ev['effect']['verdicts']['Q4'];nodes=q['witness_projection']['occurrence_nodes']
    tag=tuple(sorted({'write_request' for n in nodes if n['kind']=='invoke_request'}))
    terminal=q['observed']['exit'];need(tag==('write_request',) and terminal=='PROJECT_WORKSPACE_CHANGED','prefix fixture mismatch')
    t,g=eval_expr(['if',['eq',['get','terminal'],['lit','symbol','PROJECT_WORKSPACE_CHANGED']],
           ['not',['contains',['get','prefix'],['lit','symbol','write_request']]],['lit','bool',True]],
           {'terminal':terminal,'prefix':tag},{'terminal':'symbol','prefix':'eventset'})
    need(t=='bool' and not g and q['witness_projection']['native_effect_identity'] is None,'prefix/identity check')
    return {'paint_actual_old_apply_alignment':rp['id'],'paint_scope':'controlled reentry lower for old-apply path only; abort branch hypothetical',
            'storybook_reference_fixture_rows':sum(bool(r['evidence']) for r in rows_by['storybook-joint-derived']),
            'storybook_request_prefix_requirement':g,'storybook_request_scope':'controlled fixture',
            'storybook_native_durable_requirement':'UNKNOWN; no same-scope durable receipt; existing effect certificate unchanged',
            'changed_cut_excluded':ev['stale']['negative_controls']['changed_effect_cut']}

def run(m):
    keys(m,'schema','artifact_pins','models','queries');need(m['schema']=='sbs-finite-residual-refinement-v1','schema')
    ev=archives(m);ev['stale']=ev['cross_effect']
    need(set(m['models'])=={'paint','storybook'},'model set')
    inst={name:instantiate(name,md) for name,md in m['models'].items()}
    adapter_checks={name:verify_source_lowering(name,md,*inst[name]) for name,md in m['models'].items()}
    results={};rows_by={}
    for q in m['queries']:
        need(q['id'] not in results,'duplicate query id')
        md=m['models'][q['model']];rows,typ=inst[q['model']]
        compiled,n_out=compile_relation(q,md,rows,typ);rows_by[q['id']]=compiled
        cert=cegar(compiled,q,md);verify_cegar(cert,compiled,q,md)
        hist={}
        for r in compiled:
            k=','.join(r['allowed']) or 'EMPTY';hist[k]=hist.get(k,0)+1
        results[q['id']]={'descriptor_sha256':seal({'model':md,'query':q,'pins':PINS}),
            'relation_sha256':seal(compiled),'typed_rows':len(rows),'suffix_outcomes_checked':n_out,'allowed_histogram':hist,
            'certificate':cert,'scope':md['scope']}
        verify_query_result(results[q['id']],q,md,compiled)
    return results,rows_by,cross_evidence(ev,rows_by),adapter_checks
def independent_negative_tests(m,results,rows_by):
    neg={}
    def reject(name,f):
        try:f()
        except ValueError as e:neg[name]=str(e)
        else:raise AssertionError('accepted bad proof '+name)
    q=m['queries'][0];md=m['models']['paint'];rows=rows_by[q['id']]
    forged=copy.deepcopy(results[q['id']]['certificate'])
    step=next(z for z in forged['trace'] if not z['passed'])
    step['distinguishing_fields']=[]
    reject('forged_core_distinguishers',lambda:verify_cegar(forged,rows,q,md))
    forged=copy.deepcopy(results[q['id']]['certificate']);forged['minimum_cost']-=1
    reject('false_minimum_cost',lambda:verify_cegar(forged,rows,q,md))
    forged=copy.deepcopy(results[q['id']]['certificate']);forged['minimum_observation']=[]
    reject('remove_guard_fields',lambda:verify_cegar(forged,rows,q,md))
    rawq=next(z for z in m['queries'] if z['id']=='paint-preserve-and-serve-raw')
    forged=copy.deepcopy(results[rawq['id']]['certificate']);forged['minimum_observation']=['memberMask']
    reject('unadmitted_observation',lambda:verify_cegar(forged,rows_by[rawq['id']],rawq,md))
    # Stale policy proof from weaker requirement cannot certify stronger even if
    # someone relabels its descriptor; independently compiled allowed sets differ.
    q2=next(z for z in m['queries'] if z['id']=='paint-atomic-error')
    reject('stale_proof_changed_requirement',lambda:verify_cegar(results[q['id']]['certificate'],rows_by[q2['id']],q2,md))
    # Scope and premise mutation must fail before any proof production.
    s=copy.deepcopy(m['models']['storybook']);s['cut']='after-recovery-including-deferred'
    reject('changed_effect_cut',lambda:validate_model('storybook',s))
    p=copy.deepcopy(md);p['premises'].remove('no-hidden-effects-or-reentry-through-requested-commit')
    reject('unproved_no_reentry',lambda:validate_model('paint',p))
    reject('typed_nonboolean_guard',lambda:eval_expr(['and',['lit','int',1]],{},{}))
    reject('unknown_effect_operator',lambda:eval_expr(['callArbitraryExternal'],{},{}))
    # Generic triple conflict: pairwise compatible but three-way intersection empty.
    # No field distinguishes all three -> observation insufficient, not singleton impossibility.
    rows0=[{'id':'r0','values':{'q':False},'allowed':['a','b'],'bad':{'c':{'outcome':'bad'}},'evidence':None},
           {'id':'r1','values':{'q':False},'allowed':['b','c'],'bad':{'a':{'outcome':'bad'}},'evidence':None},
           {'id':'r2','values':{'q':False},'allowed':['a','c'],'bad':{'b':{'outcome':'bad'}},'evidence':None}]
    z={'admitted_observations':['q'],'initial_observation':[],'actions':['a','b','c']}
    t=cegar(rows0,z,{'eligible_observations':{'q':1}})
    verify_cegar(t,rows0,z,{'eligible_observations':{'q':1}})
    need(t['status']=='ADMITTED_OBSERVATIONS_INSUFFICIENT' and len(t['trace'][0]['core'])==3,'pairwise-only core bug')
    neg['three_way_core']='three rows required; all pairs compatible, admitted field constant'
    p=copy.deepcopy(md)
    next(d for d in p['derived'] if d['field']=='hasA')['expr']=['get','compatible'] # forward binding absent
    reject('forged_projection_binding',lambda:instantiate('paint',p))
    p=copy.deepcopy(md)
    next(d for d in p['derived'] if d['field']=='hasA')['expr']=['lit','bool',True]
    rs,ty=instantiate('paint',p)
    reject('forged_source_projection_semantics',lambda:verify_source_lowering('paint',p,rs,ty))
    s=copy.deepcopy(m['models']['storybook'])
    next(d for d in s['derived'] if d['field']=='postNativeEqS')['expr']=['get','eqNE']
    rs,ty=instantiate('storybook',s)
    reject('forged_source_suffix',lambda:verify_source_lowering('storybook',s,rs,ty))
    qa={'admitted_observations':['eqNE'],'initial_observation':['eqNE'],'actions':['a','b']}
    ra=[{'id':'x','values':{'eqNE':False},'allowed':['a'],'bad':{},'evidence':None},
        {'id':'y','values':{'eqNE':True},'allowed':['b'],'bad':{},'evidence':None}]
    ca=cegar(ra,qa,{'eligible_observations':{'eqNE':1}})
    verify_cegar(ca,ra,qa,{'eligible_observations':{'eqNE':1}})
    need(ca['minimum_observation']==['eqNE'],'already adequate initial optimization regression')
    neg['already_adequate_initial']='global minimization handles revisit of adequate candidate'
    # Multiple outcomes matter: direct finite relation with an added bad nondeterministic
    # suffix cannot be called safe merely because one good outcome exists.
    p=copy.deepcopy(md);ac=next(x for x in p['actions'] if x['name']=='apply-old')
    ac['outcomes'].append({'when':['lit','bool',True],'fields':{'terminal':['lit','symbol','normal'],'postWord':['lit','word',['a','b']],
                 'events':['union',['get','prefix'],['lit','eventset',['requested_commit']]]}})
    rs,ty=instantiate('paint',p);rs2,_=compile_relation(q,p,rs,ty)
    n=[r for r in rs2 if r['values']['compatible']]
    need(n and all('apply-old' not in r['allowed'] for r in n),'existential instead of universal suffix')
    neg['one_good_one_bad_suffix']='apply-old excluded despite good outcome'
    return neg

def main():
    m=json.loads((HERE/'manifest.json').read_text());r,rows_by,cross,adapter_checks=run(m)
    neg=independent_negative_tests(m,r,rows_by)
    out={'manifest_sha256':sha((HERE/'manifest.json').read_bytes()),'archive_pins':PINS,'query_results':r,'cross_source_evidence':cross,'independent_source_lowering_outcomes_checked':adapter_checks,
         'negative_tests':neg,'limits':'exact finite declared relation/projection cost only; source-bound controlled witness alignment, no general production reachability, no runtime speedup or source re-extraction claim'}
    print(json.dumps(out,ensure_ascii=False,sort_keys=True,indent=2))
if __name__=='__main__':main()

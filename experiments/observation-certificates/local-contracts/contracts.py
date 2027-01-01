"""Finite product assume-guarantee/frame calculus on semantic locations."""
from itertools import product
from collections import defaultdict
from hashlib import sha256
import json

def atom(x):return json.dumps(x,sort_keys=True,separators=(',',':'),allow_nan=False)
def digest(x):return sha256(atom(x).encode()).hexdigest()
def need(v,m):
    if not v:raise ValueError(m)
def key(v):return atom(v)
def assignments(D,vs):
    for row in product(*(D[v] for v in vs)):yield dict(zip(vs,row))
def factor_satisfies(f,x):return tuple(key(x[v]) for v in f['vars']) in {tuple(key(y) for y in r) for r in f['allowed']}
def row_for(a,x):
    t=tuple(key(x[v]) for v in a['reads'])
    return next(r for r in a['rows'] if tuple(map(key,r['pre']))==t)
def effect_targets(e):return set(e['set'])|set(e['havoc'])
def project_effect(e,vs):
    return {'set':{v:e['set'][v] for v in vs if v in e['set']},'havoc':sorted(set(vs)&set(e['havoc']))}
def projected_action(a,vs):
    # Keep complete pre-read contract; only post effects on target support
    # matter to preservation of this target, not the full transition.
    out=[]
    for r in a['rows']:
        q={'pre':r['pre']}
        for name in ('lo','hi'):
            e={atom(project_effect(z,vs)):project_effect(z,vs) for z in r[name]}
            q[name]=[e[k] for k in sorted(e)]
        out.append(q)
    return {'id':a['id'],'reads':a['reads'],'rows':out}
def on_target(e,outcomes,vs):return e in [project_effect(z,vs) for z in outcomes]
def writes(a):return {v for r in a['rows'] for e in r['hi'] for v in effect_targets(e)}
def post_on(e,x,fs,D):
    p={v:(e['set'][v] if v in e['set'] else x[v]) for v in fs}
    hv=sorted(set(fs)&set(e['havoc']))
    for z in assignments(D,hv):yield {**p,**z}
def validate(m):
    need(set(m)=={'scope','domains','alias_binding','factors','actions','initial_good'},'model grammar')
    need(isinstance(m['scope'],dict) and m['scope'],'scope binding')
    D=m['domains'];S=set(D)
    for v,d in D.items():need(isinstance(v,str) and isinstance(d,list) and d and len({key(x) for x in d})==len(d),'finite cell domain')
    need(set(m['alias_binding'].values())<=S,'alias to unknown semantic location')
    choices={v:{key(x) for x in d} for v,d in D.items()}
    F=m['factors'];A=m['actions'];need(len({f['id'] for f in F})==len(F) and len({a['id'] for a in A})==len(A),'duplicate records')
    for f in F:
        vs=f['vars'];need(set(f)=={'id','vars','allowed'} and len(set(vs))==len(vs) and set(vs)<=S,'factor grammar')
        need(all(len(r)==len(vs) and all(key(t) in choices[v] for t,v in zip(r,vs)) for r in f['allowed']),'factor row types')
        need(len({tuple(map(key,r)) for r in f['allowed']})==len(f['allowed']),'duplicate factor tuples')
    for a in A:
        need(set(a)=={'id','reads','rows','effect_scope'},'action grammar')
        R=a['reads'];need(len(set(R))==len(R) and set(R)<=S,'read domain')
        expected={tuple(key(x) for x in p) for p in product(*(D[v] for v in R))}
        actual=set()
        for r in a['rows']:
            need(set(r)=={'pre','lo','hi'},'row grammar');p=tuple(map(key,r['pre']));need(p in expected and p not in actual,'action input coverage');actual.add(p)
            for e in r['lo']+r['hi']:
                need(set(e)=={'set','havoc'} and set(e['set'])<=S and len(set(e['havoc']))==len(e['havoc']) and set(e['havoc'])<=S and not set(e['set'])&set(e['havoc']),'effect shape')
                need(all(key(t) in choices[v] for v,t in e['set'].items()),'write domain')
            # Conservative syntactic lower inclusion. A richer semantic bridge
            # could certify additional equal effect expressions; not assumed.
            need(all(not e['havoc'] and e in r['hi'] for e in r['lo']),'lower effect inclusion or unsupported symbolic witness')
        need(actual==expected,'missing row is not absent action')
    x=m['initial_good']
    need(set(x)==S and all(key(t) in choices[v] for v,t in x.items()) and all(factor_satisfies(f,x) for f in F),'initial invariant witness')
    return digest(m)

def adj(m):
    ix=defaultdict(set)
    for f in m['factors']:
        for v in f['vars']:ix[v].add(f['id'])
    return {a['id']:sorted(set().union(*(ix[v] for v in writes(a)))) for a in m['actions']}

def factor_map(m):return {f['id']:f for f in m['factors']}
def action_map(m):return {a['id']:a for a in m['actions']}
def scope_of(a,f,rely,F):return sorted(set(a['reads'])|set(f['vars'])|set().union(*(set(F[i]['vars']) for i in rely)))
def local_bad(m,a,f,rely):
    """Enumerate only selected scope; return first upper bad example or closure."""
    F=factor_map(m);D=m['domains'];V=scope_of(a,f,rely,F);considered=0;checked=0
    pa=projected_action(a,f['vars'])
    if any(len(D[v])>65536 for v in V):raise ValueError('local domain beyond admitted reference engine')
    size=1
    for v in V:size*=len(D[v])
    if size>100_000:return None,{'assignments':0,'upper_postchecks':0,'local_scope':V,'exhausted':True}
    for x in assignments(D,V):
        considered+=1
        if not factor_satisfies(f,x) or not all(factor_satisfies(F[i],x) for i in rely):continue
        for e in row_for(pa,x)['hi']:
            for y in post_on(e,x,f['vars'],D):
                checked+=1
                if checked>100_000:return None,{'assignments':considered,'upper_postchecks':checked,'local_scope':V,'exhausted':True}
                if not factor_satisfies(f,y):
                    return {'pre':x,'post_factor':y,'effect':project_effect(e,f['vars'])},{'assignments':considered,'upper_postchecks':checked,'local_scope':V,'exhausted':False}
    return None,{'assignments':considered,'upper_postchecks':checked,'local_scope':V,'exhausted':False}

def join(F,K,fixed,budget=10000):
    """Constraint join over selected factors; returns one compatible extension.
    None = exhaustive failure; 'budget' = unknown. No existential witness is
    inferred from unsolved CSP. Uses factor tables, not unrelated cell products."""
    K=list(K);tries=0
    def rec(todo,x):
        nonlocal tries;tries+=1
        if tries>budget:raise RuntimeError('join budget')
        if not todo:return dict(x)
        ranked=[]
        for i in todo:
            f=F[i];fits=[]
            for r in f['allowed']:
                if all(v not in x or key(x[v])==key(t) for v,t in zip(f['vars'],r)):fits.append(r)
            if not fits:return None
            ranked.append((len(fits),i,fits))
        _,i,rows=min(ranked,key=lambda t:(t[0],t[1]));f=F[i]
        for r in rows:
            z=rec([j for j in todo if j!=i],{**x,**dict(zip(f['vars'],r))})
            if z is not None:return z
        return None
    try:return rec(K,dict(fixed))
    except RuntimeError:return 'budget'

def relevant_component(F,fields):
    R=set(fields);K=set()
    while True:
        more={i for i,f in F.items() if i not in K and set(f['vars'])&R}
        if not more:return sorted(K)
        K|=more
        for i in more:R.update(F[i]['vars'])

def dependency(m,a,f,rely):
    F=factor_map(m);D=m['domains'];scope=scope_of(a,f,rely,F)
    return digest({'a':projected_action(a,f['vars']),'f':f,'rely':[F[i] for i in sorted(rely)],'domains':{v:D[v] for v in scope}})
def lower_violation(a,f,x,D):
    for e in row_for(a,x)['lo']:
        for y in post_on(e,x,f['vars'],D):
            if not factor_satisfies(f,y):return {'effect':project_effect(e,f['vars']),'post_factor':y}
    return None

def lower_search(m,a,f):
    # Do not confuse the first uncertain upper bad with absence of some
    # other concrete lower witness. Look for one separately, within caps.
    F=factor_map(m);D=m['domains'];V=scope_of(a,f,[],F);n=0
    for x in assignments(D,V):
        n+=1
        if n>10_000:return None
        if not factor_satisfies(f,x):continue
        lv=lower_violation(a,f,x,D)
        if lv is None:continue
        ext=join(F,relevant_component(F,x),x)
        if ext is not None and ext!='budget':
            X={**m['initial_good'],**ext}
            need(all(factor_satisfies(g,X) for g in F.values()),'lower extension invalid')
            return {'complete_pre':X,'possible_bad':{'pre':x,**lv},'actual_lower_bad':lv}
    return None

def core_is_empty(F,C,fixed):
    # Independent certificate-core replay using explicit relational joins.
    # This is not the producer's depth-first smallest-factor extension search.
    rows=[dict(fixed)];cost=0
    for id in C:
        f=F[id];new=[]
        for x in rows:
            for r in f['allowed']:
                cost+=1;need(cost<=100_000,'core verification resource cap')
                y=dict(zip(f['vars'],r))
                if all(v not in x or key(x[v])==key(z) for v,z in y.items()):new.append({**x,**y})
        rows=new
        if not rows:return True
    return not rows

def solve_pair(m,a,f):
    F=factor_map(m);D=m['domains'];rels=set();history=[]
    work={'assignments':0,'upper_postchecks':0}
    for step in range(len(F)+1):
        R=sorted(rels);bad,stats=local_bad(m,a,f,R)
        for k in work:work[k]+=stats[k]
        if stats['exhausted']:
            return {'status':'UNKNOWN_LOCAL_BUDGET','rely':R,'dependency':dependency(m,a,f,R),'history':history,'work':work}
        if bad is None:
            return {'status':'PROVED_LOCAL','rely':R,'dependency':dependency(m,a,f,R),'history':history,'statistics':stats,'work':work}
        fixed=bad['pre'];K=relevant_component(F,fixed);ext=join(F,K,fixed)
        if ext=='budget':return {'status':'UNKNOWN_JOIN_BUDGET','rely':R,'dependency':dependency(m,a,f,R),'history':history,'work':work}
        if ext is not None:
            x={**m['initial_good'],**ext}
            need(all(factor_satisfies(h,x) for h in F.values()),'component extension failed')
            lv=lower_violation(a,f,x,D)
            w={'complete_pre':x,'possible_bad':bad,'actual_lower_bad':lv}
            if lv is None:
                other=lower_search(m,a,f)
                if other is not None:w=other
            return {'status':'REFUTED_INDUCTIVENESS_LOWER' if w['actual_lower_bad'] else 'UNKNOWN_UPPER_INTERFERENCE',
                    'rely':R,'dependency':dependency(m,a,f,R),'history':history,'work':work,'witness':w}
        # Spurious local bad tuple: select a deletion-minimal factor core of
        # incompatible extension. A component not touching the tuple is
        # satisfiable by initial_good and cannot be the reason.
        C=K.copy()
        for i in K:
            test=[j for j in C if j!=i]
            if join(F,test,fixed) is None:C=test
        extra=set(C)-{f['id']}-rels
        need(extra,'bad tuple admitted by already-used rely, yet join failed')
        history.append({'submodel_bad':bad,'incompatible_factor_core':C,'imported':sorted(extra)})
        rels|=extra
    raise ValueError('refinement did not terminate')

def solve(m):
    k=validate(m);F=factor_map(m);A=action_map(m);D=adj(m)
    qs={a:{fid:solve_pair(m,A[a],F[fid]) for fid in ids} for a,ids in D.items()}
    statuses=[z['status'] for pairs in qs.values() for z in pairs.values()]
    st=('REFUTED_INDUCTIVENESS_LOWER' if 'REFUTED_INDUCTIVENESS_LOWER' in statuses else
        'PROVED_INDUCTIVE' if all(s=='PROVED_LOCAL' for s in statuses) else 'UNKNOWN')
    return {'binding':k,'status':st,'obligations':qs,'statistics':{'semantic_cells':len(m['domains']),'factors':len(F),'actions':len(A),
             'possible_action_factor_pairs':len(F)*len(A),'nonframe_pairs':len(statuses),
             'frame_pairs':len(F)*len(A)-len(statuses),
             'local_assignments_considered':sum(z['work']['assignments'] for p in qs.values() for z in p.values()),
             'upper_postchecks':sum(z['work']['upper_postchecks'] for p in qs.values() for z in p.values()),
             'rely_imports':sum(len(z['rely']) for p in qs.values() for z in p.values())}}

def replay_pair(m,a,f,c):
    """Independent local proof checker, not reuse of optimization/assumption search."""
    R=c['rely'];F=factor_map(m);D=m['domains']
    need(len(R)==len(set(R)) and set(R)<=set(F)-{f['id']} and c['dependency']==dependency(m,a,f,R),'dependency drift')
    # Verify refinement notes: every imported factor was forced by a proven
    # impossible whole-invariant extension, not by guessing a hidden precondition.
    imported=set()
    for h in c['history']:
        x=h['submodel_bad']['pre'];C=h['incompatible_factor_core']
        need(set(x)==set(scope_of(a,f,sorted(imported),F)) and all(key(v) in {key(t) for t in D[k]} for k,v in x.items()),'local witness typing')
        need(factor_satisfies(f,x) and all(factor_satisfies(F[i],x) for i in imported),'precondition not admitted')
        ef=h['submodel_bad']['effect'];y=h['submodel_bad']['post_factor']
        need(on_target(ef,row_for(a,x)['hi'],f['vars']) and y in list(post_on(ef,x,f['vars'],D)) and not factor_satisfies(f,y),'not a bad local outcome')
        need(set(C)<=set(F) and core_is_empty(F,C,x),'core not incompatible')
        extra=set(C)-{f['id']}-imported
        need(extra and extra==set(h['imported']),'wrong rely refinement')
        imported|=extra
    need(imported==set(R),'unjustified premise import')
    V=scope_of(a,f,R,F)
    if c['status']=='PROVED_LOCAL':
        # Enumerate table rows compatible with predicate factor joins. Independent
        # approach: iterate pure local assignments, interpret only exact effect
        # descriptors relevant to target with direct cell update.
        checked=0;n=0;pa=projected_action(a,f['vars'])
        for x in assignments(D,V):
            n+=1
            if not factor_satisfies(f,x) or not all(factor_satisfies(F[i],x) for i in R):continue
            for e in row_for(pa,x)['hi']:
                hv=sorted(set(f['vars'])&set(e['havoc']))
                for u in product(*(D[v] for v in hv)):
                    ov=dict(zip(hv,u))
                    after=[key(ov[v] if v in ov else e['set'][v] if v in e['set'] else x[v]) for v in f['vars']]
                    need(after in [list(map(key,r)) for r in f['allowed']],'local preservation false')
                    checked+=1
        need(c['statistics']=={'assignments':n,'upper_postchecks':checked,'local_scope':V,'exhausted':False},'reported proof coverage')
    elif c['status'] in ('REFUTED_INDUCTIVENESS_LOWER','UNKNOWN_UPPER_INTERFERENCE'):
        w=c['witness'];x=w['complete_pre']
        need(set(x)==set(D) and all(key(v) in {key(t) for t in D[k]} for k,v in x.items()),'concrete witness domain')
        need(all(factor_satisfies(h,x) for h in F.values()),'invariant-state witness not global')
        b=w['possible_bad'];ef=b['effect'];y=b['post_factor']
        need(all(key(x[k])==key(v) for k,v in b['pre'].items()) and on_target(ef,row_for(a,x)['hi'],f['vars']) and y in list(post_on(ef,x,f['vars'],D)) and not factor_satisfies(f,y),'not upper bad')
        lv=w['actual_lower_bad']
        if c['status']=='REFUTED_INDUCTIVENESS_LOWER':
            need(lv is not None and on_target(lv['effect'],row_for(a,x)['lo'],f['vars']) and lv['post_factor'] in list(post_on(lv['effect'],x,f['vars'],D)) and not factor_satisfies(f,lv['post_factor']),'not real lower bad')
        else:need(lv is None,'unknown should not claim lower')
    else:need(c['status'] in ('UNKNOWN_LOCAL_BUDGET','UNKNOWN_JOIN_BUDGET'),'unsupported verdict')

def verify(m,c):
    need(c['binding']==validate(m),'binding drift')
    F=factor_map(m);A=action_map(m)
    # All omitted pairs must be frame: reconstruct possible written locations
    # from every upper effect (wildcards included), not from logical field names.
    need(set(c['obligations'])==set(A),'missing action contract')
    statuses=[];nonframe=0
    for a in A.values():
        effective={f['id'] for f in F.values() if set(f['vars'])&writes(a)}
        ps=c['obligations'][a['id']];need(set(ps)==effective,'omitted interference obligation')
        nonframe+=len(ps)
        for i,z in ps.items():replay_pair(m,a,F[i],z);statuses.append(z['status'])
    st='REFUTED_INDUCTIVENESS_LOWER' if 'REFUTED_INDUCTIVENESS_LOWER' in statuses else 'PROVED_INDUCTIVE' if all(z=='PROVED_LOCAL' for z in statuses) else 'UNKNOWN'
    need(c['status']==st,'assume-guarantee closure not established')
    need(c['statistics']['nonframe_pairs']==nonframe and c['statistics']['frame_pairs']==len(F)*len(A)-nonframe,'frame pair accounting')
    if 'local_assignments_considered' in c['statistics']:
        stats=c['statistics'];p=[v for o in c['obligations'].values() for v in o.values()]
        need(stats=={'semantic_cells':len(m['domains']),'factors':len(F),'actions':len(A),
           'possible_action_factor_pairs':len(F)*len(A),'nonframe_pairs':nonframe,'frame_pairs':len(F)*len(A)-nonframe,
           'local_assignments_considered':sum(v['work']['assignments'] for v in p),
           'upper_postchecks':sum(v['work']['upper_postchecks'] for v in p),
           'rely_imports':sum(len(v['rely']) for v in p)},'accounting drift')
    return True

def evaluability(m,c):
    """Largest simultaneously inductive *subset of available certified factors*.
    Does not assert other factors unprovable or reachable bugs."""
    verify(m,c);F=factor_map(m)
    obligations={i:[] for i in F}
    for a,ps in c['obligations'].items():
        for i,v in ps.items():obligations[i].append((a,v))
    locally={i for i,q in obligations.items() if all(z['status']=='PROVED_LOCAL' for _,z in q)}
    K=set(locally);rounds=[]
    while True:
        fail={i:sorted({j for _,z in obligations[i] for j in z['rely'] if j not in K}) for i in K}
        drop={i:r for i,r in fail.items() if r}
        if not drop:break
        rounds.append(drop);K-=set(drop)
    out={}
    for i in sorted(F):
        q=obligations[i];bad=[a for a,z in q if z['status']=='REFUTED_INDUCTIVENESS_LOWER']
        unknown=[{'action':a,'kind':z['status'],'witness':z.get('witness')} for a,z in q if z['status'].startswith('UNKNOWN')]
        if i in K:status='JOINTLY_INDUCTIVE_WITHIN_CERTIFIED_SUBSET'
        elif i in locally:status='LOCALLY_PROVED_BUT_RELY_UNCLOSED'
        elif bad:status='INDUCTIVENESS_REFUTED_BY_LOWER'
        else:status='UNKNOWN'
        out[i]={'status':status,'lower_refutation_actions':bad,'unresolved_action_obligations':unknown,
                'relies_on_unclosed_factors':sorted({j for _,z in q if z['status']=='PROVED_LOCAL' for j in z['rely'] if j not in K})}
    # Separate independently checkable induction: for every i in K all
    # affected action obligations are locally proved under relies in K,
    # while omitted pairs are frame. Thus K itself needs no failed factor.
    need(all(all(z['status']=='PROVED_LOCAL' and set(z['rely'])<=K for _,z in obligations[i]) for i in K),'subset closure')
    return {'joint_inductive_factor_ids':sorted(K),'removed_dependency_rounds':rounds,'by_factor':out,
            'scope':'greatest closed subset relative to these available local certificates; initial must satisfy this subset; no conclusion about actual reachability of other factors, no scalar quality score'}

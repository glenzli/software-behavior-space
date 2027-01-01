"""Generic finite typed relation query kernel. No application names or source assumptions here."""
import itertools,json,hashlib
class Unknown(ValueError):pass
def need(v,m):
    if not v:raise ValueError(m)
def keys(x,*ks):need(isinstance(x,dict) and set(x)==set(ks),'schema fields')
def canonical(x):return json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False)
def digest(x):return hashlib.sha256(canonical(x).encode()).hexdigest()
def tkind(s):
    need(isinstance(s,dict) and 'kind' in s,'type descriptor')
    k=s['kind']
    if k=='bool':keys(s,'kind')
    elif k=='int':
        keys(s,'kind','min','max');need(type(s['min']) is int and type(s['max']) is int and s['min']<=s['max'],'int bounds')
    elif k=='enum':
        keys(s,'kind','values');need(isinstance(s['values'],list) and s['values'] and all(isinstance(x,str) for x in s['values']) and len(set(s['values']))==len(s['values']),'enum values')
    elif k in ('word','maybe_word'):
        keys(s,'kind','alphabet','max_len','unique');need(isinstance(s['alphabet'],list) and all(isinstance(x,str) for x in s['alphabet']) and len(set(s['alphabet']))==len(s['alphabet']) and type(s['max_len']) is int and s['max_len']>=0 and type(s['unique']) is bool,'word domain')
    elif k=='eventset':
        keys(s,'kind','universe');need(isinstance(s['universe'],list) and all(isinstance(x,str) for x in s['universe']) and len(set(s['universe']))==len(s['universe']),'event universe')
    else:raise ValueError('unsupported runtime type '+str(k))
    return k
def norm(s,v):
    k=tkind(s)
    if k=='bool':need(type(v) is bool,'boolean type');return v
    if k=='int':need(type(v) is int and s['min']<=v<=s['max'],'int domain');return v
    if k=='enum':need(isinstance(v,str) and v in s['values'],'enum domain');return v
    if k=='maybe_word' and v is None:return None
    need(isinstance(v,(list,tuple)) and all(isinstance(x,str) for x in v),'word/eventset type')
    if k=='eventset':
        need(len(v)==len(set(v)) and set(v)<=set(s['universe']),'eventset domain');return tuple(sorted(v))
    need(len(v)<=s['max_len'] and set(v)<=set(s['alphabet']) and (not s['unique'] or len(v)==len(set(v))),'word domain')
    return tuple(v)
def record(types,values):
    need(isinstance(values,dict) and set(values)==set(types),'record fields')
    return {k:norm(t,values[k]) for k,t in types.items()}
def validate_relation(r,registered=False):
    keys(r,'meta','input_types','outcome_types','actions','rows')
    m=r['meta'];keys(m,'id','origin','coverage','scope','cut','provenance')
    need(all(isinstance(m[k],str) and m[k] for k in ('id','origin','scope','cut')),'relation identity')
    need(m['coverage'] in ('exact-on-declared-domain','partial','unknown'),'coverage kind')
    if registered:need(m['origin']=='registered-source-summary','source adapter origin')
    else:
        need(m['origin']=='supplied-finite-model' and m['scope']=='supplied finite model only','unverified source or production claim')
        need(m['provenance']=={},'supplied model cannot assert source provenance')
    need(isinstance(m['provenance'],dict),'provenance schema')
    for types in (r['input_types'],r['outcome_types']):
        need(isinstance(types,dict) and types and all(isinstance(k,str) and k and not k.startswith('o.') for k in types),'field names')
        for t in types.values():tkind(t)
    actions=r['actions']
    need(isinstance(actions,list) and actions and all(isinstance(a,str) and a for a in actions) and len(set(actions))==len(actions),'action names')
    need(isinstance(r['rows'],list),'row list')
    if m['coverage']=='exact-on-declared-domain':need(bool(r['rows']),'empty exact relation domain')
    ids=set();rows=[]
    for row in r['rows']:
        keys(row,'id','input','suffixes','evidence')
        rid=row['id'];need(isinstance(rid,str) and rid and rid not in ids,'duplicate/invalid row ID');ids.add(rid)
        need(row['evidence'] is None or (registered and isinstance(row['evidence'],str)),'unverified evidence')
        x=record(r['input_types'],row['input'])
        suff=row['suffixes'];need(isinstance(suff,dict) and set(suff)==set(actions),'missing or extra action relation')
        need(all(isinstance(v,list) for v in suff.values()),'suffix list')
        rows.append({'id':rid,'input':x,'suffixes':{a:[record(r['outcome_types'],o) for o in oo] for a,oo in suff.items()},
                     'evidence':row['evidence']})
    return {**r,'rows':rows}

# Typed pure requirement DSL; namespaces input fields and o.* outcome fields.
def basic(s):return 'symbol' if s['kind']=='enum' else s['kind']
def compatible(t,u):return t==u or {t,u}=={'word','maybe_word'}
def literal(t,v):
    if t=='bool':need(type(v) is bool,'bool literal');return v
    if t=='int':need(type(v) is int,'int literal');return v
    if t=='symbol':need(isinstance(v,str),'symbol literal');return v
    if t=='maybe_word' and v is None:return None
    need(t in ('word','maybe_word','eventset') and isinstance(v,list) and all(isinstance(x,str) for x in v),'collection literal')
    if t=='eventset':need(len(v)==len(set(v)),'eventset literal duplicates');return tuple(sorted(v))
    return tuple(v)
def compile_expr(e,types):
    need(isinstance(e,list) and e and isinstance(e[0],str),'bad expression')
    op=e[0];args=e[1:]
    if op=='get':
        need(len(args)==1 and isinstance(args[0],str) and args[0] in types,'unknown field')
        return basic(types[args[0]]),lambda env:env[args[0]]
    if op=='lit':
        need(len(args)==2,'literal arity');v=literal(*args);return args[0],lambda env:v
    compiled=[compile_expr(a,types) for a in args];tt=[t for t,_ in compiled];ff=[f for _,f in compiled]
    if op=='eq':
        need(len(tt)==2 and compatible(*tt),'eq type/arity');return 'bool',lambda env:ff[0](env)==ff[1](env)
    if op in ('and','or'):
        need(tt and all(t=='bool' for t in tt),'logic type/arity')
        return 'bool',lambda env:(all if op=='and' else any)(f(env) for f in ff)
    if op=='not':
        need(tt==['bool'],'not type/arity');return 'bool',lambda env:not ff[0](env)
    if op=='if':
        need(len(tt)==3 and tt[0]=='bool' and compatible(tt[1],tt[2]),'if type/arity')
        t='maybe_word' if {'word','maybe_word'}<=set(tt[1:]) else tt[1]
        return t,lambda env:ff[1](env) if ff[0](env) else ff[2](env)
    if op=='contains':
        need(len(tt)==2 and tt[0] in ('word','eventset') and tt[1]=='symbol','contains types');return 'bool',lambda env:ff[1](env) in ff[0](env)
    if op=='len':
        need(tt==['word'],'len type/arity');return 'int',lambda env:len(ff[0](env))
    raise ValueError('unsupported requirement operator '+op)

def validate_query(r,q):
    keys(q,'id','relation_id','expected_scope','expected_cut','require_nonempty','actions','requirement','initial_observations','costs')
    need(q['relation_id']==r['meta']['id'],'wrong relation ID')
    if q['expected_scope']!=r['meta']['scope'] or q['expected_cut']!=r['meta']['cut']:raise Unknown('scope/cut mismatch; fresh adapter required')
    need(type(q['require_nonempty']) is bool,'nonempty policy must be explicit')
    need(isinstance(q['actions'],list) and q['actions'] and len(set(q['actions']))==len(q['actions']) and set(q['actions'])<=set(r['actions']),'query actions')
    need(isinstance(q['costs'],dict) and set(q['costs'])<=set(r['input_types']) and all(type(v) is int and v>0 for v in q['costs'].values()),'admitted observation costs')
    need(isinstance(q['initial_observations'],list) and len(set(q['initial_observations']))==len(q['initial_observations']) and set(q['initial_observations'])<=set(q['costs']),'initial projection')
    types={**r['input_types'],**{'o.'+k:t for k,t in r['outcome_types'].items()}}
    t,fn=compile_expr(q['requirement'],types);need(t=='bool','requirement not boolean')
    if r['meta']['coverage']!='exact-on-declared-domain':raise Unknown('relation coverage not exact; exact minimum unavailable')
    return fn

def form_allowed(r,q,fn):
    out=[];n_out=0
    for row in r['rows']:
        allowed=[];bad={}
        for a in q['actions']:
            suffixes=row['suffixes'][a];n_out+=len(suffixes)
            if not suffixes and q['require_nonempty']:bad[a]={'unavailable':True};continue
            x=row['input'];failure=next((o for o in suffixes if not fn({**x,**{'o.'+k:v for k,v in o.items()}})),None)
            if failure is None:allowed.append(a)
            else:bad[a]={'bad_outcome':failure}
        out.append({'id':row['id'],'input':row['input'],'allowed':sorted(allowed),'bad':bad,'evidence':row['evidence']})
    return out,n_out

def observed(row,F):return tuple(row['input'][f] for f in F)
def partition(rows,F):
    d={}
    for r in rows:d.setdefault(observed(r,F),[]).append(r)
    return d
def intersection(rows,A):
    z=set(A)
    for r in rows:z&=set(r['allowed'])
    return z
def adequacy(rows,F,A):
    p=partition(rows,F);bad=[];policy={}
    for v,f in p.items():
        c=intersection(f,A)
        if c:policy[canonical(v)]=sorted(c)[0]
        else:bad.append((v,f))
    bad.sort(key=lambda x:canonical(x[0]))
    return p,bad,policy
def difference(core,F):return {f for f in F if len({r['input'][f] for r in core})>1}
def core_of(rows,A,F):
    need(not intersection(rows,A),'compatible fiber')
    # Tight pair core on small fibers (optional), general greedy intersection
    # reduction retains at most |A| disqualifying rows then deletion-minimizes.
    if len(rows)<=400 and all(r['allowed'] for r in rows):
        best=None;score=None
        for a,b in itertools.combinations(rows,2):
            if set(a['allowed'])&set(b['allowed']):continue
            d=difference([a,b],F);s=(len(d),not bool(a['evidence'] or b['evidence']),a['id'],b['id'])
            if score is None or s<score:best=[a,b];score=s
        if best is not None:return best
    left=set(A);chosen=[]
    for r in rows:
        nxt=left&set(r['allowed'])
        if nxt!=left:chosen.append(r);left=nxt
        if not left:break
    need(chosen and not left,'core extraction failure')
    i=0
    while i<len(chosen):
        sub=chosen[:i]+chosen[i+1:]
        if sub and not intersection(sub,A):chosen=sub
        else:i+=1
    return chosen
def reduce_constraints(C):
    a=sorted({frozenset(c) for c in C},key=lambda c:(len(c),tuple(sorted(c))))
    return [c for i,c in enumerate(a) if not any(d<=c for d in a[:i])]
def cost(F,W):return sum(W[x] for x in F)
def packing(unhit,W):
    used=set();ans=[]
    for c in sorted(unhit,key=lambda c:(-min(W[x] for x in c),len(c),tuple(sorted(c)))):
        if not used&c:ans.append(c);used|=c
    return ans
def solve_hitting(C,W):
    C=reduce_constraints(C);need(all(c and c<=set(W) for c in C),'impossible hitting constraints')
    chosen=set()
    # construct deterministic feasible upper witness
    while True:
        unc=[c for c in C if not c&chosen]
        if not unc:break
        c=min(unc,key=lambda c:(len(c),tuple(sorted(c))))
        chosen.add(min(c,key=lambda f:(W[f],f)))
    best=chosen;B=cost(best,W);stats={'search_nodes':0,'search_pruned':0}
    def rec(S):
        nonlocal best,B
        stats['search_nodes']+=1
        unc=[c for c in C if not c&S];lower=cost(S,W)+sum(min(W[f] for f in c) for c in packing(unc,W))
        if lower>=B:stats['search_pruned']+=1;return
        if not unc:best=set(S);B=cost(S,W);return
        c=min(unc,key=lambda c:(len(c),tuple(sorted(c))))
        for f in sorted(c,key=lambda f:(W[f],f)):rec(S|{f})
    rec(set())
    # Proof tree certifies no feasible solution has cost < B.
    def proof(S):
        unc=[c for c in C if not c&S];P=packing(unc,W)
        if cost(S,W)+sum(min(W[f] for f in c) for c in P)>=B:
            return {'prune_packing':[sorted(c) for c in P]}
        need(bool(unc),'found cheaper solution while certifying bound')
        c=min(unc,key=lambda c:(len(c),tuple(sorted(c))))
        return {'branch':sorted(c),'children':{f:proof(S|{f}) for f in sorted(c)}}
    return {'selected':sorted(best),'cost':B,'lower_tree':proof(set()),'stats':stats}
def verify_hitting(C,W,h):
    keys(h,'selected','cost','lower_tree','stats')
    C=reduce_constraints(C);S=set(h['selected'])
    need(len(S)==len(h['selected']) and S<=set(W) and all(c&S for c in C) and cost(S,W)==h['cost'],'invalid hitting witness')
    nodes=0
    def visit(t,chosen):
        nonlocal nodes;nodes+=1
        if set(t)=={'prune_packing'}:
            P=[frozenset(c) for c in t['prune_packing']];used=set()
            for c in P:
                need(c in C and not c&chosen and not c&used,'invalid lower packing');used|=c
            need(cost(chosen,W)+sum(min(W[f] for f in c) for c in P)>=h['cost'],'insufficient lower bound')
        else:
            keys(t,'branch','children');c=frozenset(t['branch'])
            need(c in C and not c&chosen and set(t['children'])==set(c),'invalid exhaustive branch')
            for f in sorted(c):visit(t['children'][f],chosen|{f})
    visit(h['lower_tree'],set())
    return nodes

def cegar(rows,q):
    A=q['actions'];W=q['costs'];F=tuple(sorted(W))
    empties=[r for r in rows if not r['allowed']]
    full={'rows':len(rows),'admitted_field_cost':cost(F,W),'admitted_fibers':len(partition(rows,F))}
    if empties:
        r=min(empties,key=lambda r:(not bool(r['evidence']),r['id']))
        return {'status':'NO_ACTION_IN_DECLARED_ROW','witness':r,'empty_rows':len(empties),'full':full}
    current=tuple(sorted(q['initial_observations']));trace=[];C=[];failed=set();solves=0;visited=0
    while True:
        need(current not in failed,'refinement loop')
        p,bad,policy=adequacy(rows,current,A)
        if not bad:
            h=solve_hitting(C,W);visited+=h['stats']['search_nodes'];solves+=1
            # If starting observation was adequate but overcost, seek a cheaper one.
            if h['cost']<cost(current,W):
                trace.append({'fields':list(current),'adequate':True,'seek_cheaper':True})
                current=tuple(h['selected']);continue
            need(h['cost']==cost(current,W),'candidate not hitting-optimal')
            # Current validated policy may tie another minimum hitting solution;
            # validate its witness against same lower bound.
            h['selected']=list(current)
            n=verify_hitting(C,W,h)
            return {'status':'MINIMUM_IN_DECLARED_MODEL','trace':trace,'constraints':[sorted(c) for c in C],
                    'selected':list(current),'cost':cost(current,W),'fibers':len(p),'policy':policy,'hitting_certificate':h,
                    'proof_nodes':n,'solver_calls':solves,'search_nodes_total':visited,'full':full}
        failed.add(current);ob=core_of(bad[0][1],A,F);D=difference(ob,F)
        trace.append({'fields':list(current),'adequate':False,'observation':bad[0][0],
                     'core':ob,'distinguishers':sorted(D)})
        if not D:return {'status':'ADMITTED_OBSERVATIONS_INSUFFICIENT','trace':trace,'full':full}
        need(not set(current)&D,'bad core outside fiber')
        C.append(D);h=solve_hitting(C,W);solves+=1;visited+=h['stats']['search_nodes'];current=tuple(h['selected'])
def verify_cegar(cert,rows,q):
    A=q['actions'];W=q['costs'];F=tuple(sorted(W));by={r['id']:r for r in rows}
    need(cert['full']=={'rows':len(rows),'admitted_field_cost':cost(F,W),'admitted_fibers':len(partition(rows,F))},'bad full metrics')
    if cert['status']=='NO_ACTION_IN_DECLARED_ROW':
        w=cert['witness'];need(w['id'] in by and canonical(w)==canonical(by[w['id']]) and not by[w['id']]['allowed'],'invalid empty allowed witness');return
    learned=[]
    for step in cert['trace']:
        S=tuple(step['fields']);need(set(S)<=set(F) and len(set(S))==len(S),'unadmitted fields')
        if step['adequate']:
            need(not adequacy(rows,S,A)[1],'false adequate step');continue
        c=[by[r['id']] for r in step['core']]
        need([canonical(r) for r in c]==[canonical(r) for r in step['core']],'forged core')
        need(c and len({observed(r,S) for r in c})==1 and not intersection(c,A),'invalid fiber core')
        need(all(intersection(c[:i]+c[i+1:],A) for i in range(len(c))),'non-minimal core')
        D=difference(c,F);need(D==set(step['distinguishers']),'wrong distinguishing fields');learned.append(D)
    if cert['status']=='ADMITTED_OBSERVATIONS_INSUFFICIENT':
        need(any(not c for c in learned),'missing indistinguishable core');return
    need(cert['status']=='MINIMUM_IN_DECLARED_MODEL','unknown certificate kind')
    S=tuple(cert['selected']);need(set(S)<=set(F) and len(set(S))==len(S),'unadmitted minimum projection')
    p,bad,policy=adequacy(rows,S,A)
    need(not bad and policy==cert['policy'] and len(p)==cert['fibers'] and cost(S,W)==cert['cost'],'invalid projection policy')
    need([sorted(c) for c in learned]==cert['constraints'],'wrong proof constraints')
    h=cert['hitting_certificate'];need(h['selected']==list(S) and h['cost']==cert['cost'],'hitting witness/project mismatch')
    need(verify_hitting(learned,W,h)==cert['proof_nodes'],'invalid proof node count')

def query(r,q):
    fn=validate_query(r,q);rows,n=form_allowed(r,q,fn);cert=cegar(rows,q);verify_cegar(cert,rows,q)
    return {'status':cert['status'],'relation_digest':digest(r),'query_digest':digest(q),'allowed_digest':digest(rows),
            'rows':len(rows),'outcomes':n,'certificate':cert},rows
def replay(result,r,q):
    need(result['relation_digest']==digest(r) and result['query_digest']==digest(q),'stale proof binding')
    rows,n=form_allowed(r,q,validate_query(r,q))
    need(result['allowed_digest']==digest(rows) and result['rows']==len(rows) and result['outcomes']==n,'allowed relation digest mismatch')
    verify_cegar(result['certificate'],rows,q)
def small_oracle(rows,q):
    F=sorted(q['costs']);need(len(F)<=12,'small oracle cap')
    feasible=[];n=0
    for k in range(len(F)+1):
        for S in itertools.combinations(F,k):
            n+=1
            if not adequacy(rows,S,q['actions'])[1]:feasible.append((cost(S,q['costs']),list(S)))
    if not feasible:return {'subsets':n,'minimum':None,'ties':[]}
    B=min(c for c,_ in feasible)
    return {'subsets':n,'minimum':B,'ties':[S for c,S in feasible if c==B]}

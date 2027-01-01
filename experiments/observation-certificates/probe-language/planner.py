"""Language-valued robust probe planning on qualified finite hypothesis families."""
from pathlib import Path
import hashlib,sys,itertools,collections,functools,json
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
PIN='7b89336712a665ac42793e67ee3c206e9c62c6ab497d5f65bc4d3e36f91083e7'
matches=[p.parent for p in ARCH.glob('*/SHA256SUMS') if hashlib.sha256(p.read_bytes()).hexdigest()==PIN]
BASE=matches[0] if len(matches)==1 else Path('/tmp/sbs-version-transport.wnyhhfjL')
if hashlib.sha256((BASE/'SHA256SUMS').read_bytes()).hexdigest()!=PIN:raise ValueError('prior version archive drift')
for line in (BASE/'SHA256SUMS').read_text().splitlines():
    h,f=line.split()
    if hashlib.sha256((BASE/f).read_bytes()).hexdigest()!=h:raise ValueError('prior artifact '+f)
sys.path.insert(0,str(BASE))
import transport as T
from transport import need,digest,atom,automaton,indexed,init,advance,canon,compile_component,prev
M=T.M

def profiles(m,signatures):
    """Signature weights count distinct fixed scenario/words, not paths or
    probabilities. Upper OR and lower AND across candidate possibilities."""
    msk=(1<<m)-1;L=[0]*(1<<m);U=[0]*(1<<m);total=0
    for (lo,hi),w in signatures.items():
        need(0<=lo<=msk and 0<=hi<=msk and lo&~hi==0 and type(w)is int and w>=0,'invalid language signature')
        L[lo]+=w;U[hi]+=w;total+=w
    # zeta sums over lower-mask supersets and upper-mask subsets.
    for i in range(m):
        b=1<<i
        for s in range(1<<m):
            if s&b:U[s]+=U[s^b]
            else:L[s]+=L[s|b]
    ans={}
    for K in range(1,1<<m):
        good=U[msk^K];bad=L[K];unknown=total-good-bad
        need(unknown>=0,'bad profile')
        ans[K]={'safe':good,'entailed_bad':bad,'unknown':unknown}
    return ans,total

def direct_profile(sig,K):
    s=b=u=0
    for (lo,hi),w in sig.items():
        if not hi&K:s+=w
        elif lo&K==K:b+=w
        else:u+=w
    return {'safe':s,'entailed_bad':b,'unknown':u}

def validate_probes(m,probes):
    mask=(1<<m)-1
    for p in probes:
        need(type(p['cost'])is int and p['cost']>0 and bool(p['responses']),'probe scope/cost')
        need(all(0<=v<=mask and v for v in p['responses'].values()) and __import__('functools').reduce(int.__or__,p['responses'].values(),0)==mask,
             'response coverage absent or unadmitted')
    need(len({p['id'] for p in probes})==len(probes),'duplicate probe')
def successors(K,p):
    return [(r,K&X) for r,X in sorted(p['responses'].items()) if K&X]
def solve(m,sig,probes,B,mode='adaptive'):
    validate_probes(m,probes);profile,total=profiles(m,sig)
    calls=0
    @functools.lru_cache(None)
    def v(K,b):
        nonlocal calls;calls+=1
        keep=(profile[K]['unknown'],0,'')  # value, actual worst spent budget, deterministic tiebreak
        for p in probes:
            if p['cost']>b:continue
            S=successors(K,p)
            vals=[v(x,b-p['cost']) for _,x in S]
            score=(max(q[0] for q in vals),p['cost']+max(q[1] for q in vals),p['id'])
            if score<keep:keep=score
        return keep
    @functools.lru_cache(None)
    def greedy(K,b):
        base=profile[K]['unknown'];opts=[]
        for p in probes:
            if p['cost']<=b:
                S=successors(K,p);worst=max(profile[x]['unknown'] for _,x in S)
                opts.append((worst,p['cost'],p['id']))
        if not opts or min(opts)[0]>=base:return base,0,''
        _,cost,id=min(opts);p=next(p for p in probes if p['id']==id)
        V=[greedy(x,b-cost) for _,x in successors(K,p)]
        return max(z[0] for z in V),cost+max(z[1] for z in V),id
    @functools.lru_cache(None)
    def countgreedy(K,b):
        opts=[]
        for p in probes:
            if p['cost']<=b:
                S=successors(K,p);opts.append((max(x.bit_count() for _,x in S),p['cost'],p['id']))
        if not opts or min(opts)[0]>=K.bit_count():return profile[K]['unknown'],0,''
        _,cost,id=min(opts);p=next(p for p in probes if p['id']==id)
        V=[countgreedy(x,b-cost) for _,x in successors(K,p)]
        return max(z[0] for z in V),cost+max(z[1] for z in V),id
    fun={'adaptive':v,'greedy':greedy,'candidate-greedy':countgreedy}[mode]
    def tree(K,b):
        value,c,id=fun(K,b);q={'K':K,'budget':b,'worst_unknown':value,'worst_used_budget':c}
        if not id:return q
        p=next(x for x in probes if x['id']==id);q['probe']=id;q['responses']={r:tree(x,b-p['cost']) for r,x in successors(K,p)};return q
    K=(1<<m)-1;t=tree(K,B)
    return {'method':mode,'budget':B,'total':total,'initial':profile[K],'value':fun(K,B)[0],
            'plan':t,'states':calls if mode=='adaptive' else None}

def verify_tree(m,sig,probes,t):
    P={p['id']:p for p in probes}
    def check(n):
        K=n['K'];b=n['budget'];u=direct_profile(sig,K)['unknown']
        if 'probe' not in n:
            need(n['worst_unknown']==u and n['worst_used_budget']==0,'tree leaf');return u,0
        p=P[n['probe']];need(p['cost']<=b,'tree budget')
        S=dict(successors(K,p));need(set(n['responses'])==set(S),'missing feasible responses')
        c=[]
        for r,z in n['responses'].items():
            need(z['K']==S[r] and z['budget']==b-p['cost'],'incorrect candidate update')
            c.append(check(z))
        v=max(x[0] for x in c);w=p['cost']+max(x[1] for x in c)
        need((v,w)==(n['worst_unknown'],n['worst_used_budget']),'tree bounds')
        return v,w
    return check(t)

def blind(m,sig,probes,B,order=None):
    """Fixed enumeration prefix without choosing based on response;
    conservative independent compatibility of sequential outcomes."""
    p={x['id']:x for x in probes};L=sorted(p) if order is None else order
    K={(1<<m)-1};spent=0;chosen=[]
    for id in L:
        x=p[id]
        if spent+x['cost']>B:break
        spent+=x['cost'];chosen.append(id);K={y for k in K for _,y in successors(k,x)}
    return {'probes':chosen,'spent':spent,'worst_unknown':max(direct_profile(sig,k)['unknown'] for k in K),'leaves':len(K)}

def nonadaptive(m,sig,probes,B):
    """Exact best fixed subset under adversarial sequential compatibility;
    order immaterial for intersections, where responses may overlap."""
    K=(1<<m)-1;profiles0,_=profiles(m,sig);best=(profiles0[K]['unknown'],0,())
    for n in range(1,len(probes)+1):
        for S in itertools.combinations(probes,n):
            cost=sum(p['cost'] for p in S)
            if cost>B:continue
            leaves={K}
            for p in S:leaves={x for k in leaves for _,x in successors(k,p)}
            z=(max(profiles0[k]['unknown'] for k in leaves),cost,tuple(p['id'] for p in S))
            if z<best:best=z
    return {'worst_unknown':best[0],'cost':best[1],'probes':list(best[2])}

def independent_game(m,sig,probes,B):
    # Different exact minimax characterization: for a target uncertainty
    # threshold ask whether the budget suffices for every response. Use
    # no optimal-value recurrence or zeta table.
    @functools.lru_cache(None)
    def win(K,b,t):
        if direct_profile(sig,K)['unknown']<=t:return True
        return any(p['cost']<=b and all(win(K&x,b-p['cost'],t) for x in p['responses'].values() if K&x) for p in probes)
    vals=sorted({direct_profile(sig,K)['unknown'] for K in range(1,1<<m)})
    K=(1<<m)-1
    return next(t for t in vals if win(K,B,t))

def language_signatures(raw,N,compress=True,prefix=()):
    """Common word-language partition for candidate model family, each
    hypothesis may itself have partial upper/lower evidence."""
    names=list(raw);C={h:compile_component(raw[h]) if compress else T.raw_compile(raw[h]) for h in names}
    P=('lower','upper');adj={h:{p:indexed(C[h][p]) for p in P} for h in names}
    scen=set(raw[names[0]]['scenarios']);A=raw[names[0]]['upper']['actions']
    need(all(set(raw[h]['scenarios'])==scen and raw[h]['upper']['actions']==A for h in names),'candidate universe mismatch')
    D={};peak=0;trans=0
    for s in sorted(scen):
        q=tuple(tuple(init(C[h]['scenarios'][s][j],C[h][p]['bad']) for j,p in enumerate(P)) for h in names)
        bits=tuple(tuple(bool(x[j][1]) for j in (0,1)) for x in q)
        z=q,bits;D[z]=D.get(z,0)+1
    need(len(prefix)<=N and set(prefix)<=set(A),'prefix cylinder domain')
    H=[]
    for n in range(N+1):
        hist=collections.Counter();peak=max(peak,len(D))
        for (q,b),w in D.items():
            l=sum(1<<i for i,x in enumerate(b) if x[0]);u=sum(1<<i for i,x in enumerate(b) if x[1]);need(l&~u==0,'lower not upper');hist[(l,u)]+=w
        H.append(dict(hist))
        if n==N:break
        Z={}
        for (q,b),w in D.items():
            for a in ([prefix[n]] if n<len(prefix) else A):
                x=tuple(tuple(advance(q[i][j],a,adj[h][p],C[h][p]['bad']) for j,p in enumerate(P)) for i,h in enumerate(names))
                z=tuple(tuple(b[i][j] or bool(x[i][j][1]) for j in (0,1)) for i in range(len(names)))
                key=x,z;Z[key]=Z.get(key,0)+w;trans+=1
        D=Z
    return H,{'candidate_names':names,'model_bindings':{h:digest(raw[h]) for h in names},'alphabet':A,
              'reachable_monitor_peak':peak,'monitor_transitions':trans,'horizon':N,'scenarios':len(scen)}
def full_resolution_hitting(m,sig,probes):
    """Exact nonadaptive complete resolution in exact deterministic candidate
    truth languages; each conflict pair must have a separating test."""
    need(all(l==u for l,u in sig),'intrinsic candidate interval unknown')
    clauses=[]
    for i,j in itertools.combinations(range(m),2):
        if not any(((u>>i)&1)!=((u>>j)&1) for l,u in sig if sig[(l,u)]):continue
        C={p['id'] for p in probes if not any(v>>i&1 and v>>j&1 for v in p['responses'].values())};clauses.append(C)
    X=M.R.transversals(clauses);cost={p['id']:p['cost'] for p in probes}
    return {'conflicting_pairs':len(clauses),'minimal_subsets':[sorted(x) for x in X],'min_cost':min((sum(cost[i] for i in s) for s in X),default=None)}

def witness_game(m,sig,probes,B,cylinders):
    """Observed lower bad prefix adds its exact cylinder to the entailed-bad
    language. These admitted cylinders are pairwise disjoint (one root,
    prefix-free); overlap would need trie union, not simple addition."""
    validate_probes(m,probes);base,total=profiles(m,sig)
    names=sorted(cylinders);P={k:profiles(m,cylinders[k])[0] for k in names}
    @functools.lru_cache(None)
    def unknown(K,W):
        u=base[K]['unknown']
        for j,k in enumerate(names):
            if W>>j&1:
                need(all(P[k][1<<i]['safe']==0 for i in range(m) if K>>i&1),'observed bad cylinder contradicted retained upper hypothesis')
                u-=P[k][K]['unknown']
        need(u>=0,'cylinders overlap/incorrect evidence');return u
    @functools.lru_cache(None)
    def V(K,W,b):
        q=(unknown(K,W),0,'')
        for p in probes:
            if p['cost']>b:continue
            vals=[]
            for r,X in successors(K,p):
                w=W
                if r=='bad' and p['id'] in names:w|=1<<names.index(p['id'])
                vals.append(V(X,w,b-p['cost']))
            z=(max(x[0] for x in vals),p['cost']+max(x[1] for x in vals),p['id'])
            if z<q:q=z
        return q
    full=(1<<m)-1;one={}
    for p in probes:
        if p['id'] not in names:continue
        one[p['id']]={}
        for r,K in successors(full,p):
            W=(1<<names.index(p['id'])) if r=='bad' else 0
            one[p['id']][r]={'retained_candidates':K,'before_witness_unknown':base[K]['unknown'],
                           'after_witness_unknown':unknown(K,W),'new_word_lower_evidence':base[K]['unknown']-unknown(K,W)}
    # Independent threshold feasibility proof using direct signature sums.
    @functools.lru_cache(None)
    def win(K,W,b,t):
        u=direct_profile(sig,K)['unknown']-sum(direct_profile(cylinders[k],K)['unknown'] for j,k in enumerate(names) if W>>j&1)
        if u<=t:return True
        for p in probes:
            if p['cost']>b:continue
            possible=[]
            for r,X in successors(K,p):
                z=W|((1<<names.index(p['id'])) if r=='bad' and p['id'] in names else 0)
                possible.append(win(X,z,b-p['cost'],t))
            if all(possible):return True
        return False
    value=V(full,0,B)[0]
    need(win(full,0,B,value) and (value==0 or not win(full,0,B,value-1)),'independent witness game threshold')
    return {'budget':B,'value':value,'one_probe_response_gains':one,'independent_threshold_verified':True,
            'scope':'lower actual witnessed prefix must be source/frame-qualified and prefix replay independent of future attempted suffix; not all-runs bad; no safe sample promotes universal proof',
            'states':V.cache_info().currsize}

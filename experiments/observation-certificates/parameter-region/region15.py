"""Exact Pareto reach certificates in a fixed, qualified finite relation."""
from pathlib import Path
import hashlib,sys,collections,itertools,copy
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
PIN='b4a1dc041983778bef2dfb8b908ba0fcb30372569d97fd8b0eb066b136b9dfd1'
matches=[p.parent for p in ARCH.glob('*/SHA256SUMS') if hashlib.sha256(p.read_bytes()).hexdigest()==PIN]
BASE=matches[0] if len(matches)==1 else Path('/tmp/sbs-uncertain-observation.17h2wzSc')
if hashlib.sha256((BASE/'SHA256SUMS').read_bytes()).hexdigest()!=PIN:raise ValueError('prior observation pin')
for line in (BASE/'SHA256SUMS').read_text().splitlines():
    h,f=line.split()
    if hashlib.sha256((BASE/f).read_bytes()).hexdigest()!=h:raise ValueError('prior file drift '+f)
sys.path.insert(0,str(BASE))
import cases14 as C
from uncertain import need,digest

def le(a,b):return len(a)==len(b) and all(x<=y for x,y in zip(a,b))
def mul(a,b,modes):return tuple(x+y if m=='sum' else max(x,y) for x,y,m in zip(a,b,modes))
def mins(L):
    Z=[]
    for x in sorted(set(map(tuple,L)),key=lambda x:(sum(x),x)):
        if not any(le(y,x) for y in Z):Z.append(x)
    return sorted(Z)
def maxs(L):
    Z=[]
    for x in sorted(set(map(tuple,L)),reverse=True):
        if not any(le(x,y) for y in Z):Z.append(x)
    return sorted(Z)
def add(A,B):return mins(list(A)+list(B))
def product(A,B,modes):return mins(mul(a,b,modes) for a in A for b in B)
def V(m,x):
    z=tuple(x);need(len(z)==len(m['modes']) and all(type(v)is int and v>=0 for v in z),'invalid resource');return z
def validate(m):
    n=len(m['parameters']);need(n==len(m['modes']) and len(set(m['parameters']))==n and n>0 and set(m['modes'])<={'sum','max'},'resource schema')
    S=set(m['states']);need(S and len(S)==len(m['states']),'state identities')
    for kind in ('initial','bad','edges'):
        L,H=m[kind]['lo'],m[kind]['hi'];need(set(L)<=set(H) and all(L[i]==H[i] for i in L),'polarity mismatch '+kind)
        for k,v in H.items():
            if kind=='edges':need(v['source'] in S and v['target'] in S,'edge endpoint');V(m,v['demand'])
            else:need(k in S,'endpoint absent');V(m,v)
    return m

def blank(S,params,modes,scope):
    return {'states':sorted(S),'parameters':params,'modes':modes,'scope':scope,
           'initial':{'lo':{},'hi':{}},'bad':{'lo':{},'hi':{}},'edges':{'lo':{},'hi':{}}}
def put(m,kind,k,v,lo=True):
    need(k not in m[kind]['hi'],'duplicate record')
    m[kind]['hi'][k]=v
    if lo:m[kind]['lo'][k]=v
def insert(D,v,w):
    if any(le(x,v) for x in D):return False
    for x in list(D):
        if le(v,x):del D[x]
    D[v]=w
    return True

def solve_one(m,mode):
    """No cap or horizon expansion. Nonnegative cycles cannot improve a label."""
    F={s:{} for s in m['states']};Q=collections.deque();G=collections.defaultdict(list);checks=attempts=prop=0
    for k,e in sorted(m['edges'][mode].items()):G[e['source']].append((k,e))
    for s,v in sorted(m['initial'][mode].items()):
        v=tuple(v);F[s][v]=[s,[]];Q.append((s,v))
    while Q:
        s,v=Q.popleft()
        if v not in F[s]:continue
        prop+=1;root,path=F[s][v]
        for k,e in G[s]:
            attempts+=1;t=e['target'];w=mul(v,e['demand'],m['modes'])
            if insert(F[t],w,[root,path+[k]]):Q.append((t,w))
    B={}
    for s,d in sorted(m['bad'][mode].items()):
        for v,(root,path) in sorted(F[s].items()):
            insert(B,mul(v,d,m['modes']),[root,path,s])
    def items(D):
        return [{'demand':list(v),'root':w[0],'edges':w[1]} for v,w in sorted(D.items())]
    return {'frontier':{s:items(D) for s,D in F.items() if D},
            'bad_frontier':[{'demand':list(v),'root':w[0],'edges':w[1],'terminal':w[2]} for v,w in sorted(B.items())],
            'initial_frontier':[list(x) for x in mins(m['initial'][mode].values())],
            'stats':{'popped_live_labels':prop,'edge_label_extensions':attempts,'stored_labels':sum(map(len,F.values())),
                     'reached_states':sum(bool(D) for D in F.values()),'bad_labels':len(B)}}

def verify_one(m,mode,o):
    """Independent local proof check, not a rerun of label discovery."""
    F={s:{} for s in m['states']};need(set(o['frontier'])<=set(F),'certificate state domain')
    cfg=m['edges'][mode];I=m['initial'][mode];T=m['bad'][mode];modes=m['modes'];pairs=0
    def path(w):
        s=w['root'];need(s in I,'unqualified root');v=list(I[s]);seen={s}
        for k in w['edges']:
            need(k in cfg,'unqualified edge');e=cfg[k];need(e['source']==s,'broken path seam');s=e['target']
            need(s not in seen,'non-simple frontier witness');seen.add(s)
            for j,q in enumerate(e['demand']):v[j]=v[j]+q if modes[j]=='sum' else max(v[j],q)
        return s,v
    for s,A in o['frontier'].items():
        for w in A:
            t,v=path(w);need(t==s and v==w['demand'],'wrong reach witness')
            z=V(m,v);need(z not in F[s],'duplicate reach vector');F[s][z]=True
        Z=list(F[s]);need(all(not le(x,y) for x in Z for y in Z if x!=y),'not antichain')
    def covered(A,v):return any(le(x,v) for x in A)
    for s,v in I.items():need(covered(F[s],v),'initial not covered');pairs+=1
    for k,e in cfg.items():
        for x in F[e['source']]:
            need(covered(F[e['target']],mul(x,e['demand'],modes)),'upper closure not inductive');pairs+=1
    B=set()
    for w in o['bad_frontier']:
        t,v=path(w);need(t==w['terminal'] and t in T,'unsupported bad terminal')
        d=mul(v,T[t],modes);need(d==V(m,w['demand']) and d not in B,'bad witness mismatch');B.add(d)
    need(all(not le(x,y) for x in B for y in B if x!=y),'bad antichain')
    for s,v in T.items():
        for x in F[s]:need(covered(B,mul(x,v,modes)),'bad frontier incomplete');pairs+=1
    need(o['initial_frontier']==[list(x) for x in mins(I.values())],'initial front mismatch')
    return pairs

def solve(m):
    validate(m);c={'model':digest(m),'modes':m['modes'],'parameters':m['parameters']}
    for mode in ('lo','hi'):c[mode]=solve_one(m,mode)
    c['proof_checks']={mode:verify_one(m,mode,c[mode]) for mode in ('lo','hi')}
    need(all(any(le(x['demand'],y['demand']) for x in c['hi']['bad_frontier']) for y in c['lo']['bad_frontier']),'lower bad outside upper')
    return c
def check(m,c):
    validate(m);need(c['model']==digest(m) and c['modes']==m['modes'] and c['parameters']==m['parameters'],'stale certificate')
    for mode in ('lo','hi'):verify_one(m,mode,c[mode])
    return True

def front(c,mode,kind='bad'):
    if kind=='initial':return list(map(tuple,c[mode]['initial_frontier']))
    return [tuple(w['demand']) for w in c[mode]['bad_frontier']]
def dominates(F,p):return any(le(v,p) for v in F)
def classify(c,p):
    need(len(p)==len(c['modes']) and all(type(x)is int and x>=0 for x in p),'parameter point')
    if not dominates(front(c,'hi','initial'),p):return 'NO_ADMITTED_UPPER_ROOT'
    if dominates(front(c,'lo'),p):return 'KNOWN_BAD'
    if dominates(front(c,'hi'),p):return 'UNKNOWN'
    return 'CERTIFIED_SAFE'
def max_complement(F,cap):
    """Maxima of complement of upward closure of F in [0,cap]."""
    A=[tuple(cap)]
    for x in mins(F):
        R=[]
        for y in A:
            if not le(x,y):R.append(y)
            else:
                for i,t in enumerate(x):
                    if t:
                        z=list(y);z[i]=t-1;R.append(tuple(z))
        A=maxs(R)
    need(all(not le(x,y) for x in A for y in A if x!=y),'nonmaximal complement frontier')
    return A
def box_profile(c,cap):
    I=front(c,'hi','initial');L=front(c,'lo');U=front(c,'hi')
    p={'cap':list(cap),'minimal_possible_bad':[list(x) for x in U if le(x,cap)],
       'minimal_known_bad':[list(x) for x in L if le(x,cap)],
       'maximal_certified_safe':[list(x) for x in max_complement(U,cap) if dominates(I,x)],
       'maximal_not_known_bad':[list(x) for x in max_complement(L,cap) if dominates(I,x)],
       'minimal_unknown':[list(x) for x in U if le(x,cap) and not dominates(L,x)],
       'initial_possible_minima':[list(x) for x in I if le(x,cap)],
       'lower_initial_minima':[list(x) for x in front(c,'lo','initial') if le(x,cap)]}
    return p

def unbounded_profile(c):
    # None represents +infinity in the serialized boundary, not a missing
    # observation. Requirement-domain restrictions remain separate.
    I=front(c,'hi','initial');U=front(c,'hi');L=front(c,'lo')
    cap=tuple(float('inf') for _ in c['modes'])
    def encode(F):
        return [[None if x==float('inf') else x for x in p] for p in F if dominates(I,p)]
    return {'null_means_unbounded':True,
       'maximal_certified_safe':encode(max_complement(U,cap)),
       'maximal_not_known_bad':encode(max_complement(L,cap)),
       'minimum_possible_bad':U,'minimum_known_bad':L,
       'conditional_scope_minimum':I}

def raw(m,p,mode):
    """Budget-product reachability oracle, no Pareto pruning."""
    G=collections.defaultdict(list);visited=set();todo=collections.deque();modes=m['modes'];n=0
    def fit(q):return all(q[i]<=p[i] for i in range(len(p)))
    for e in m['edges'][mode].values():G[e['source']].append(e)
    for s,v in m['initial'][mode].items():
        if fit(v):todo.append((s,tuple(v)))
    exists=bool(todo);T=m['bad'][mode];bad=False
    while todo:
        s,v=todo.popleft()
        if (s,v) in visited:continue
        visited.add((s,v))
        def combine(w):return tuple(v[i]+w[i] if modes[i]=='sum' else max(v[i],w[i]) for i in range(len(p)))
        if s in T and fit(combine(T[s])):bad=True
        for e in G[s]:
            n+=1;w=combine(e['demand'])
            if fit(w):todo.append((e['target'],w))
    return exists,bad,n,len(visited)
def audit_grid(m,c,cap):
    P=box_profile(c,cap);G=unbounded_profile(c);counts=collections.Counter();work=seen=0;points=0
    for p in itertools.product(*(range(x+1) for x in cap)):
        i,u,w,k=raw(m,p,'hi');j,l,z,r=raw(m,p,'lo');work+=w+z;seen+=k+r;points+=1
        status='NO_ADMITTED_UPPER_ROOT' if not i else 'KNOWN_BAD' if l else 'UNKNOWN' if u else 'CERTIFIED_SAFE'
        need(status==classify(c,p),'budget product disagrees')
        safe=any(le(p,x) for x in P['maximal_certified_safe']) and i
        unknown=any(le(x,p) for x in P['minimal_unknown']) and any(le(p,x) for x in P['maximal_not_known_bad'])
        need(safe==(status=='CERTIFIED_SAFE') and unknown==(status=='UNKNOWN'),'box boundary disagreement')
        unbounded=any(all(y is None or x<=y for x,y in zip(p,v)) for v in G['maximal_certified_safe']) and i
        need(unbounded==safe,'symbolic unbounded frontier disagrees')
        counts[status]+=1
    return {**P,'points':points,'counts':dict(sorted(counts.items())),'oracle_edge_extensions':work,'oracle_visited_budget_states':seen}

def horizon_read(c,p,dimension=0):
    """Earliest H given all other fixed budgets; None is absent even unbounded H."""
    def cut(mode):
        S=[x[dimension] for x in front(c,mode) if all(x[i]<=p[i] for i in range(len(p)) if i!=dimension)]
        return min(S,default=None)
    return {'earliest_possible':cut('hi'),'earliest_known':cut('lo')}
def relabel_tax(c,k,cap):
    # No change of graph or costs: merely re-read some certified grid slice.
    return box_profile(c,cap)

def allpairs(m,mode,entry,exit):
    """Qualified endpoint path transfer over graph (zero costs for entry and exit)."""
    x=copy.deepcopy(m);x['initial']={'lo':{},'hi':{}};x['bad']={'lo':{},'hi':{}}
    zero=[0]*len(m['modes']);put(x,'initial',entry,zero);put(x,'bad',exit,zero)
    return front(solve(x),mode)
def compose_transfer(A,B,modes):
    """Relation product retaining exact seam ID. Values are antichains."""
    C=collections.defaultdict(list)
    for (s,x),a in A.items():
        for (y,t),b in B.items():
            if x==y:C[s,t]=add(C[s,t],product(a,b,modes))
    return dict(C)

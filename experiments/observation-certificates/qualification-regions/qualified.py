"""Guarded finite source-qualification completion sets and conditional proof plans."""
from pathlib import Path
import hashlib,sys,collections,itertools,copy
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
PIN='10fe050a2f356888bf4a9d0e830d9f9aa5bf69fec9d00b57d01301be8558bcf9'
ms=[p.parent for p in ARCH.glob('*/SHA256SUMS') if hashlib.sha256(p.read_bytes()).hexdigest()==PIN]
BASE=ms[0] if len(ms)==1 else Path('/tmp/sbs-parameter-region.gDPddknZ')
if hashlib.sha256((BASE/'SHA256SUMS').read_bytes()).hexdigest()!=PIN:raise ValueError('prior parameter pin')
for line in (BASE/'SHA256SUMS').read_text().splitlines():
    h,f=line.split()
    if hashlib.sha256((BASE/f).read_bytes()).hexdigest()!=h:raise ValueError('prior file drift '+f)
sys.path.insert(0,str(BASE))
import cases15 as C
from region15 import need,digest
def blank(S,W,scope):
    return {'states':sorted(S),'worlds':dict(sorted(W.items())),'scope':scope,'initial':{'lo':{},'hi':{}},'bad':{'lo':{},'hi':{}},'edges':{'lo':{},'hi':{}}}
def bits(m,W):
    W=set(W);return sum(1<<i for i,w in enumerate(m['worlds']) if w in W)
def allmask(m):return (1<<len(m['worlds']))-1
def names(m,x):return [w for i,w in enumerate(m['worlds']) if x>>i&1]
def maskwhere(m,p):return sum(1<<i for i,w in enumerate(m['worlds']) if p(w,m['worlds'][w]))
def add(m,kind,k,hi,lo=None,edge=None):
    lo=hi if lo is None else lo;need(lo&~hi==0,'polarity support')
    if kind=='edges':
        a,b,label=edge
        for u,v in [('hi',hi),('lo',lo)]:
            if v:m[kind][u][k]={'from':a,'to':b,'label':label,'mask':v}
    else:
        if hi:m[kind]['hi'][k]=hi
        if lo:m[kind]['lo'][k]=lo
def check_model(m):
    S=set(m['states']);W=m['worlds'];M=allmask(m);need(S and W and list(W)==sorted(W) and len(S)==len(m['states']),'model domain/order')
    for k in ('initial','bad','edges'):
        L=m[k]['lo'];U=m[k]['hi'];need(set(L)<=set(U),'polarity identity')
        for i,e in U.items():
            if k=='edges':
                need(e['from'] in S and e['to'] in S and type(e['mask']) is int and 0<e['mask']<=M,'edge domain')
                if i in L:need({f:e[f] for f in ('from','to','label')}=={f:L[i][f] for f in ('from','to','label')} and 0<L[i]['mask']<=M and L[i]['mask']&~e['mask']==0,'lower edge mismatch')
            else:
                need(i in S and type(e)is int and 0<e<=M,'state mask domain')
                if i in L:need(0<L[i]<=M and L[i]&~e==0,'lower state mismatch')
    return m
def reduce_bad(m,mode,R):
    z=0
    for s,k in m['bad'][mode].items():z|=R.get(s,0)&k
    return z
def reach(m,mode,H):
    """BFS once over guarded relation, bit-parallel over declared completions."""
    G=collections.defaultdict(list)
    for k,e in sorted(m['edges'][mode].items()):G[e['from']].append((k,e))
    F=dict(m['initial'][mode]);R=dict(F);A=[dict(sorted(F.items()))];bad=[reduce_bad(m,mode,R)];work=0
    while F and (H is None or len(A)<=H):
        D=collections.defaultdict(int)
        for s,v in F.items():
            for _,e in G[s]:
                work+=1
                t=e['to'];D[t]|=v&e['mask']&~R.get(t,0)
        F={s:v for s,v in D.items() if v}
        if not F:break
        for s,v in F.items():R[s]=R.get(s,0)|v
        A.append(dict(sorted(F.items())));bad.append(reduce_bad(m,mode,R))
    root=0
    for v in m['initial'][mode].values():root|=v
    return {'layers':A,'reached':dict(sorted(R.items())),'bad_cumulative':bad,'root_mask':root,
            'candidate_bad':bad[-1],'stats':{'edge_mask_extensions':work,'state_world_pairs':sum(v.bit_count() for v in R.values()),'layers':len(A)}}
def verify_reach(m,mode,H,c):
    """Local exact layer checker using cumulative sets, not worklist discovery."""
    A=c['layers'];need(A and A[0]==m['initial'][mode],'initial layer mismatch')
    R=dict(A[0]);B=[reduce_bad(m,mode,R)];checks=0
    def expand(R):
        N=dict(R)
        for e in m['edges'][mode].values():
            t=e['to'];v=e['mask']&R.get(e['from'],0)
            if v:N[t]=N.get(t,0)|v
        return N
    for a in A[1:]:
        N=expand(R);D={s:v&~R.get(s,0) for s,v in N.items() if v&~R.get(s,0)}
        need(D and D==a,'wrong guarded delta');R=N;B.append(reduce_bad(m,mode,R));checks+=len(m['edges'][mode])
    if H is not None:need(len(A)-1<=H,'exceeded H')
    if H is None or len(A)-1<H:
        need(expand(R)==R,'unclosed completed certificate');checks+=len(m['edges'][mode])
    need(R==c['reached'] and B==c['bad_cumulative'] and B[-1]==c['candidate_bad'],'bad readout mismatch')
    root=0
    for v in m['initial'][mode].values():root|=v
    need(root==c['root_mask'],'root readout mismatch')
    return checks
def solve(m,H=None):
    check_model(m);need(H is None or (type(H)is int and H>=0),'horizon')
    c={'model':digest(m),'H':H}
    for mode in ('lo','hi'):c[mode]=reach(m,mode,H)
    c['proof_checks']={mode:verify_reach(m,mode,H,c[mode]) for mode in ('lo','hi')}
    need(not c['lo']['candidate_bad']&~c['hi']['candidate_bad'],'lower witness outside upper')
    return c
def check(m,c):
    check_model(m);need(c['model']==digest(m),'stale guarded relation')
    for mode in ('lo','hi'):verify_reach(m,mode,c['H'],c[mode])
    return True
def raw(m,w,mode,H):
    """Independent per-world unweighted queue and predecessor path."""
    bit=bits(m,[w]);I=m['initial'][mode];T=m['bad'][mode]
    G=collections.defaultdict(list);work=0
    for k,e in m['edges'][mode].items():
        if e['mask']&bit:G[e['from']].append((k,e['to']))
    Q=collections.deque((s,[]) for s,v in sorted(I.items()) if v&bit);exists=bool(Q);D={};first=None;witness=None
    while Q:
        s,P=Q.popleft()
        if s in D:continue
        D[s]=len(P)
        if T.get(s,0)&bit and first is None:first=len(P);witness=P
        if H is None or len(P)<H:
            for k,t in G[s]:work+=1;Q.append((t,P+[k]))
    return exists,first,D,witness,work
def audit(m,c):
    work=worlds=pairs=0
    for mode in ('lo','hi'):
        for w in m['worlds']:
            bit=bits(m,[w]);i,b,D,P,n=raw(m,w,mode,c['H']);work+=n;worlds+=1;pairs+=len(D)
            o=c[mode];E={s:j for j,A in enumerate(o['layers']) for s,v in A.items() if v&bit}
            first=next((j for j,v in enumerate(o['bad_cumulative']) if v&bit),None)
            need(i==bool(o['root_mask']&bit) and b==first and D==E,'per-world BFS mismatch')
    return {'world_polarities':worlds,'edge_extensions':work,'reachable_state_world_pairs':pairs}
def readout(c,K):
    """The actual completion is unknown. Never conflate candidate witness and
    evidence of a bad path in the selected actual completion."""
    U=c['hi']['candidate_bad'];L=c['lo']['candidate_bad'];I=c['hi']['root_mask']
    if not K:return 'INCONSISTENT_QUALIFICATION'
    if K&~I:return 'MISSING_ADMITTED_ROOT' # avoid vacuity of any candidate
    if not K&U:return 'CERTIFIED_SAFE'
    if not K&~L:return 'CERTIFIED_BAD_PATH_EXISTS' # may be different per world
    return 'UNRESOLVED'
def packs(m,P):
    need(all(type(v['cost']) is int and v['cost']>0 and type(v['mask']) is int and 0<v['mask']<=allmask(m) and set(v.get('requires',()))<=set(P) for v in P.values()),'qualification package')
    def close(S,chain=()):
        ans=set()
        for k in S:
            need(k not in chain,'cyclic prerequisite')
            ans.add(k);ans|=close(P[k].get('requires',()),chain+(k,))
        return ans
    return {k:frozenset(close([k])) for k in P}
def package(m,mask,cost,kind,requires=(),desc=''):
    return {'mask':mask,'cost':cost,'kind':kind,'requires':list(requires),'meaning':desc}
def restrict(K,P,S):
    for k in S:K&=P[k]['mask']
    return K
def minimal_plans(m,c,P,K,seed):
    """Conditional on successful qualification results consistent with the
    declared safe seed; no fact is acquired by computing these plans."""
    need(seed in m['worlds'],'seed');bit=bits(m,[seed]);need(K&bit and readout(c,bit)=='CERTIFIED_SAFE','safe seed required')
    Cl=packs(m,P);available={k for k,C0 in Cl.items() if all(P[j]['mask']&bit for j in C0)}
    # A bad rootless completion must be eliminated too; no vacuous proof.
    U=K&(c['hi']['candidate_bad']|~c['hi']['root_mask'])
    # Coalesce valuation clauses for identical package incidence; discard
    # supersets of narrower clauses (hitting narrower implies hitting wider).
    clauses={}
    for w in names(m,U):
        b=bits(m,[w]);cl=frozenset(k for k in available if not (P[k]['mask']&b))
        clauses.setdefault(cl,w)
    core={cl:w for cl,w in clauses.items() if not any(other<cl for other in clauses)}
    if frozenset() in core:
        return {'solutions':[],'obstruction_world':core[frozenset()],'available':sorted(available),'clauses':[{'packages':[],'world':core[frozenset()]}],'expanded':0,'oracle_subsets':0}
    solution=[];seen=set();expanded=0
    ordered=sorted(core,key=lambda x:(len(x),sorted(x)))
    def search(S):
        nonlocal expanded
        if S in seen or any(x<=S for x in solution):return
        seen.add(S);expanded+=1
        unsat=next((cl for cl in ordered if not cl&S),None)
        if unsat is None:
            solution[:]=[x for x in solution if not S<x];solution.append(S);return
        for k in sorted(unsat):
            search(S|Cl[k])
    search(frozenset())
    def cost(S):return sum(P[k]['cost'] for k in S)
    cert=[]
    for S in sorted(solution,key=lambda x:(cost(x),sorted(x))):
        R=restrict(K,P,S);need(readout(c,R)=='CERTIFIED_SAFE' and R&bit,'conditional plan not safe')
        drops={}
        for k in S:
            T=S-{k}
            if any(not Cl[j]<=T for j in T):continue
            z=restrict(K,P,T)&U;need(z,'nonminimal closed plan')
            drops[k]=names(m,z)[0]
        cert.append({'packages':sorted(S),'cost':cost(S),'remaining_worlds':names(m,R),'minimality_drop_witness':dict(sorted(drops.items()))})
    return {'solutions':cert,'available':sorted(available),
       'clauses':[{'packages':sorted(x),'world':core[x]} for x in ordered],'expanded':expanded,'oracle_subsets':None}
def oracle_plans(m,c,P,K,seed,o):
    # Enumerate all package subsets independently, deriving prerequisite
    # closure and seed feasibility directly, not trusting planner availability.
    A=sorted(P);good=[];n=0;b=bits(m,[seed]);possible=set()
    for t in range(len(A)+1):
        for Q in itertools.combinations(A,t):
            S=frozenset(Q);n+=1
            if any(not set(P[j].get('requires',()))<=S for j in S):continue
            if any(not b&P[j]['mask'] for j in S):continue
            possible.update(S)
            R=restrict(K,P,S)
            U=c['hi']['candidate_bad'];I=c['hi']['root_mask']
            if R&b and not R&U and not R&~I and not any(T<S for T in good):good.append(S)
    need(possible==set(o['available']),'independent available packages')
    need(set(good)=={frozenset(s['packages']) for s in o['solutions']},'closed-subset oracle')
    return n
def budget_frontier(m,c,P,K,seed,B):
    """Successful-outcome conditional plan frontier; set inclusion of
    outstanding bad completion classes, not frequency/probability."""
    Cl=packs(m,P);bit=bits(m,[seed]);A=sorted(k for k,C0 in Cl.items() if all(P[j]['mask']&bit for j in C0))
    U=K&(c['hi']['candidate_bad']|~c['hi']['root_mask']);D={};n=0
    for k in range(len(A)+1):
        for q in itertools.combinations(A,k):
            S=set(q);cost=sum(P[i]['cost'] for i in S)
            if cost>B or any(not Cl[i]<=S for i in S):continue
            n+=1;z=restrict(K,P,S)&U;val=(cost,q)
            if z not in D or val<D[z]:D[z]=val
    keep=[z for z in D if not any(x!=z and x&~z==0 and D[x][0]<=D[z][0] for x in D)]
    return {'budget':B,'checked_closed_plans':n,'frontier':[{'unresolved_bad_worlds':names(m,z),'cost':D[z][0],'packages':list(D[z][1])} for z in sorted(keep,key=lambda x:(D[x][0],x))],
            'scope':'conditional on package success with declared outcomes; inconclusive result can leave all candidates unchanged'}
def greedy(m,c,P,K,seed):
    Cl=packs(m,P);S=set();bit=bits(m,[seed]);U=K&(c['hi']['candidate_bad']|~c['hi']['root_mask'])
    while restrict(K,P,S)&U:
        cur=restrict(K,P,S)&U;A=[]
        for k,C0 in Cl.items():
            T=S|C0
            if T==S or not restrict(K,P,T)&bit:continue
            y=restrict(K,P,T)&U;gain=(cur&~y).bit_count()
            if gain:A.append((gain,sum(P[j]['cost'] for j in T-S),k,T))
        if not A:break
        # Max ratio, exact rational comparison.
        from fractions import Fraction
        _,_,_,S=max(A,key=lambda x:(Fraction(x[0],x[1]),-x[1],x[2]))
    return {'packages':sorted(S),'cost':sum(P[k]['cost'] for k in S),'remaining_bad':names(m,restrict(K,P,S)&U)}

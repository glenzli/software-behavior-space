"""Finite partial-relation safety supervisors, executable action contracts."""
from pathlib import Path
import hashlib,sys,collections,itertools,copy,json
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
PIN='3c832272af906f72432116798d395a973049fa8f6a8bc0ba89dafa6810b63f63'
ms=[p.parent for p in ARCH.glob('*/SHA256SUMS') if hashlib.sha256(p.read_bytes()).hexdigest()==PIN]
BASE=ms[0] if len(ms)==1 else Path('/tmp/sbs-qualification-regions.QggHnoyz')
if hashlib.sha256((BASE/'SHA256SUMS').read_bytes()).hexdigest()!=PIN:raise ValueError('prior qualification pin')
for line in (BASE/'SHA256SUMS').read_text().splitlines():
    h,f=line.split()
    if hashlib.sha256((BASE/f).read_bytes()).hexdigest()!=h:raise ValueError('prior file drift '+f)
sys.path.insert(0,str(BASE))
import cases16 as C
from qualified import need,digest

def blank(S,ctl,env,scope):
    return {'states':sorted(S),'ctl':sorted(ctl),'env':sorted(env),'scope':scope,'initial':{'lo':[],'hi':[]},'bad':{'lo':[],'hi':[]},
       'edges':{'lo':{},'hi':{}},'groups':{},'goals':{},'available':None}
def add(m,k,s,a,t,lo=True):
    e={'from':s,'action':a,'to':t};need(k not in m['edges']['hi'],'duplicate edge')
    m['edges']['hi'][k]=e
    if lo:m['edges']['lo'][k]=e
def validate(m):
    S=set(m['states']);C=set(m['ctl']);U=set(m['env']);A=C|U;need(S and not C&U and len(S)==len(m['states']),'model states/actions')
    for k in ('initial','bad'):
        need(set(m[k]['lo'])<=set(m[k]['hi'])<=S,'polarity '+k)
    for k,e in m['edges']['hi'].items():need(e['from'] in S and e['to'] in S and e['action'] in A,'edge domain')
    need(all(k in m['edges']['hi'] and e==m['edges']['hi'][k] for k,e in m['edges']['lo'].items()),'edge polarity')
    need(set(m['groups'])<=S and all(G and set(G)<=A for gs in m['groups'].values() for G in gs),'availability groups')
    need(all(set(T)<=S for T in m['goals'].values()),'goal domain')
    if m['available'] is not None:
        possible={(e['from'],e['action']) for e in m['edges']['hi'].values()}
        need(set(m['available'])<=S and all((s,a) in possible for s,V in m['available'].items() for a in V),'availability certificate outside upper domain')
    return m
def compile_model(m):
    validate(m);G={k:collections.defaultdict(set) for k in ('lo','hi')}
    for mode in G:
        for e in m['edges'][mode].values():G[mode][e['from'],e['action']].add(e['to'])
    V=({s:set(m['available'].get(s,[])) for s in m['states']} if m['available'] is not None else
       {s:{a for x,a in G['lo'] if x==s} for s in m['states']})
    return G,V
def allowed(m,G,s,X):
    return {a for a in m['ctl'] if G['hi'].get((s,a)) and G['hi'][s,a]<=X}
def coaccess(m,G,X,P):
    # Lower existential feasibility, not inevitable progress.
    rev=collections.defaultdict(set)
    for (s,a),T in G['lo'].items():
        if s in X and (a in m['env'] or a in P[s]):
            for t in T&X:rev[t].add(s)
    R={}
    for k,V in m['goals'].items():
        Q=collections.deque(sorted(set(V)&X));Y=set(Q)
        while Q:
            for s in rev[Q.popleft()]:
                if s not in Y:Y.add(s);Q.append(s)
        R[k]=Y
    return R
def step(m,G,V,X):
    P={s:allowed(m,G,s,X) for s in X};R=coaccess(m,G,X,P);D={}
    for s in sorted(X):
        why=[]
        if s in m['bad']['hi']:why.append({'bad':True})
        for a in m['env']:
            t=G['hi'].get((s,a),set())-X
            if t:why.append({'uncontrollable':a,'outside':sorted(t)})
        for j,A in enumerate(m['groups'].get(s,[])):
            if not (set(A)&V[s]&(P[s]|set(m['env']))):why.append({'unfulfilled_group':j})
        for k,T in R.items():
            if s not in T:why.append({'no_lower_goal_path':k})
        if why:D[s]=why
    return X-set(D),D
def solve(m):
    G,V=compile_model(m);X=set(m['states']);L=[sorted(X)];D=[]
    while True:
        Y,d=step(m,G,V,X)
        if Y==X:break
        X=Y;L.append(sorted(X));D.append(d)
    P={s:sorted(allowed(m,G,s,X)) for s in sorted(X)}
    c={'model':digest(m),'layers':L,'removed':D,'winning':sorted(X),'allow':P,
       'excluded_upper_initial':sorted(set(m['initial']['hi'])-X),'admitted_lower_initial':sorted(set(m['initial']['lo'])&X),
       'stats':{'strict_removal_rounds':len(D),'winning_states':len(X),'enabled_control_pairs':sum(map(len,P.values()))}}
    verify(m,c)
    return c
def direct_reachable(m,s,X,P,mode):
    seen={s};todo=[s]
    while todo:
        u=todo.pop()
        for e in m['edges'][mode].values():
            if e['from']==u and (e['action'] in m['env'] or e['action'] in P.get(u,set())):
                t=e['to']
                if t in X and t not in seen:seen.add(t);todo.append(t)
    return seen
def independent_step(m,X):
    G,V=compile_model(m);P={s:allowed(m,G,s,X) for s in X};Y=set()
    for s in X:
        if s in m['bad']['hi']:continue
        if any(e['from']==s and e['action'] in m['env'] and e['to'] not in X for e in m['edges']['hi'].values()):continue
        if any(not set(A)&V[s]&(P[s]|set(m['env'])) for A in m['groups'].get(s,[])):continue
        if m['goals']:
            Z=direct_reachable(m,s,X,P,'lo')
            if not all(Z&set(T) for T in m['goals'].values()):continue
        Y.add(s)
    return Y,P
def verify(m,c):
    validate(m);need(c['model']==digest(m) and c['layers'][0]==m['states'],'stale model/initial layer')
    X=set(m['states']);G,V=compile_model(m)
    for i,T in enumerate(c['layers'][1:]):
        Y,P=independent_step(m,X);need(Y==set(T) and Y<X,'wrong greatest-fixpoint layer')
        _,D=step(m,G,V,X);need(D==c['removed'][i],'wrong removal witness')
        X=Y
    Y,P=independent_step(m,X);need(X==Y==set(c['winning']) and {s:sorted(A) for s,A in sorted(P.items())}==c['allow'],'non-maximal or unsound policy')
    need(c['excluded_upper_initial']==sorted(set(m['initial']['hi'])-X) and c['admitted_lower_initial']==sorted(set(m['initial']['lo'])&X),'initial qualification mismatch')
    return True
def finite(m,H):
    need(not m['goals'] and H>=0,'finite safety only, separate coaccess')
    G,V=compile_model(m);X=set(m['states'])-set(m['bad']['hi']);L=[sorted(X)];pol=[{}]
    for h in range(1,H+1):
        Y=set();P={}
        # W_h subset W_{h-1}; use previous kernel and require current state safe.
        for s in X:
            A=allowed(m,G,s,X)
            if any(G['hi'].get((s,a),set())-X for a in m['env']):continue
            if any(not set(B)&V[s]&(A|set(m['env'])) for B in m['groups'].get(s,[])):continue
            Y.add(s);P[s]=sorted(A)
        L.append(sorted(Y));pol.append(dict(sorted(P.items())));X=Y
    return {'H':H,'layers':L,'allow_by_remaining_horizon':pol,'excluded_initial':sorted(set(m['initial']['hi'])-X)}
def all_sets(A):
    return (set(x) for i in range(len(A)+1) for x in itertools.combinations(sorted(A),i))
def check_policy(m,X,P):
    """Direct contract semantics; used by exhaustive oracle."""
    G,V=compile_model(m)
    if X&set(m['bad']['hi']):return False
    for s in X:
        for e in m['edges']['hi'].values():
            if e['from']==s and (e['action'] in m['env'] or e['action'] in P[s]) and e['to'] not in X:return False
        if any(not set(A)&V[s]&(P[s]|set(m['env'])) for A in m['groups'].get(s,[])):return False
        if m['goals'] and not all(direct_reachable(m,s,X,P,'lo')&set(T) for T in m['goals'].values()):return False
    return True
def exhaustive(m,c):
    G,V=compile_model(m);n=f=0;W=set();Pmax=collections.defaultdict(set)
    for X in all_sets(m['states']):
        S=sorted(X);choices=[list(all_sets([a for a in m['ctl'] if G['hi'].get((s,a))])) for s in S]
        for C in itertools.product(*choices):
            P=dict(zip(S,C));n+=1
            if not check_policy(m,X,P):continue
            f+=1;W|=X
            for s,A in P.items():Pmax[s]|=A
    need(W==set(c['winning']) and {s:sorted(Pmax[s]) for s in sorted(W)}==c['allow'],'exhaustive maximum supervisor mismatch')
    return {'policies_and_regions':n,'feasible':f}
def finite_oracle(m,H,f):
    G,V=compile_model(m);W=set(m['states'])-set(m['bad']['hi']);n=0
    for h in range(1,H+1):
        N=set();Pmax={}
        for s in set(m['states'])-set(m['bad']['hi']):
            A=[a for a in m['ctl'] if G['hi'].get((s,a))]
            for B in all_sets(A):
                n+=1
                if any(e['from']==s and (e['action'] in m['env'] or e['action'] in B) and e['to'] not in W for e in m['edges']['hi'].values()):continue
                if any(not set(T)&V[s]&(B|set(m['env'])) for T in m['groups'].get(s,[])):continue
                N.add(s);Pmax.setdefault(s,set()).update(B)
        W=N;need(W==set(f['layers'][h]) and {s:sorted(x) for s,x in Pmax.items()}==f['allow_by_remaining_horizon'][h],'finite oracle mismatch')
    return n
def reachable(m,I,P,mode='hi'):
    G,V=compile_model(m);Q=collections.deque(sorted(I));R=set(I)
    while Q:
        s=Q.popleft()
        for a in set(m['env'])|set(P.get(s,[])):
            for t in G[mode].get((s,a),()):
                if t not in R:R.add(t);Q.append(t)
    return R
def static(m):
    G,V=compile_model(m);valid=[]
    for A in all_sets(m['ctl']):
        P={s:A for s in m['states']};X=reachable(m,m['initial']['hi'],P)
        if check_policy(m,X,P):valid.append(A)
    return [sorted(A) for A in valid if not any(A<B for B in valid)]
def word_counts(m,I,P,N):
    G,V=compile_model(m);D={s:1 for s in I};R=[sum(D.values())]
    for h in range(N):
        A=collections.Counter()
        for s,n in D.items():
            for a in set(m['env'])|set(P.get(s,[])):
                T=G['hi'].get((s,a),set());need(len(T)<=1,'word count requires deterministic next state')
                for t in T:A[t]+=n
        D=A;R.append(sum(A.values()))
    return R
def quotient(m,alpha):
    """May upper join; *uniform* lower endpoint lifting and availability."""
    G,V=compile_model(m);need(set(alpha)==set(m['states']),'abstraction total');F=collections.defaultdict(set)
    for s,q in alpha.items():F[q].add(s)
    M=blank(F,m['ctl'],m['env'],{'source_model':digest(m),'scope':'explicit action-preserving quotient; all may edges projected; lower edges require every represented state to realize same target block'})
    for k in ('initial','bad'):
        M[k]['hi']=sorted({alpha[s] for s in m[k]['hi']})
        # lower bad existential alone is not used by synthesis; conservative all-member bad
        M[k]['lo']=sorted(q for q,S in F.items() if (S&set(m[k]['lo']) if k=='initial' else S<=set(m[k]['lo'])))
    AV={}
    for q,S in F.items():
        AV[q]=sorted(a for a in m['ctl']+m['env'] if all(a in V[s] for s in S))
        for a in m['ctl']+m['env']:
            U={alpha[t] for s in S for t in G['hi'].get((s,a),())}
            for p in sorted(U):
                L=all(any(alpha[t]==p for t in G['lo'].get((s,a),())) for s in S)
                add(M,json.dumps([q,a,p]),q,a,p,L)
    M['available']=AV
    # Explicit demand projection: collect groups from all members, uniform
    # action availability is intentionally a sufficient stronger demand.
    M['groups']={q:[list(x) for x in sorted({tuple(A) for s in S for A in m['groups'].get(s,[])})] for q,S in F.items()}
    M['goals']={k:sorted(q for q,S in F.items() if S<=set(T)) for k,T in m['goals'].items()}
    return M
def lift_check(m,M,alpha,c):
    GG,V=compile_model(m);H,W=compile_model(M);X={s for s,q in alpha.items() if q in c['winning']};P={s:set(c['allow'][alpha[s]]) for s in X}
    need(set(m['env'])<=set(M['env']),'uncontrollable ownership lost')
    need(all(alpha[s] in M['bad']['hi'] for s in m['bad']['hi']),'bad reflection')
    for e in m['edges']['hi'].values():need(alpha[e['to']] in H['hi'].get((alpha[e['from']],e['action']),()),'upper simulation')
    # Lower obligations require extra qualification; quotient constructor
    # checks uniformly-liftable edges and goals. Direct check is additional.
    need(check_policy(m,X,P),'lifted abstract policy not concrete admissible')
    return X,P
def belief(m,I,obs,groups=()):
    """Actions observed as labels; target observation observed; no hidden
    unobserved environment events. Belief graph upper paths only, uniformly
    qualified availability separately; no lower coaccess promotion."""
    G,V=compile_model(m);need(set(obs)==set(m['states']) and set(I)<=set(m['states']),'belief domain')
    def split(S):
        D=collections.defaultdict(set)
        for s in S:D[obs[s]].add(s)
        return [tuple(sorted(x)) for _,x in sorted(D.items())]
    roots=split(I);Q=collections.deque(roots);seen=set(roots);E=[];A={};B=set()
    def id(S):return json.dumps(S,separators=(',',':'))
    while Q:
        S=Q.popleft();sid=id(S)
        if set(S)&set(m['bad']['hi']):B.add(sid)
        A[sid]=sorted(a for a in m['ctl']+m['env'] if all(a in V[s] for s in S))
        for a in m['ctl']+m['env']:
            U={t for s in S for t in G['hi'].get((s,a),())}
            for T in split(U):
                E.append((sid,a,id(T)))
                if T not in seen:seen.add(T);Q.append(T)
    M=blank([id(S) for S in seen],m['ctl'],m['env'],{'source_model':digest(m),'scope':'observed event-label and target observation; reachable upper belief graph; no lower path claimed informationally'})
    M['initial']['hi']=sorted(map(id,roots));M['bad']['hi']=sorted(B);M['available']=A
    for i,(s,a,t) in enumerate(E):add(M,str(i),s,a,t,False)
    M['groups']={s:[list(x) for x in groups] for s in M['states']}
    return M

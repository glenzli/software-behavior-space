"""Finite compositional may/must abstraction and safety/strong-progress certificates."""
from collections import deque,defaultdict
from hashlib import sha256
import json

def need(v,m):
    if not v:raise ValueError(m)
def atom(x):return json.dumps(x,sort_keys=True,separators=(',',':'),allow_nan=False)
def digest(x):return sha256(atom(x).encode()).hexdigest()

def validate(m,p):
    need(set(m)=={'scope','states','initial','bad','goal','diverge','edges'} and isinstance(m['scope'],dict) and m['scope'],'model grammar')
    S=set(m['states']);need(S and all(isinstance(s,str) for s in S),'states')
    need(isinstance(p,dict) and set(p)==S and all(isinstance(b,str) and b for b in p.values()),'total partition')
    for name in ('initial','bad','goal','diverge'):
        d=m[name];need(set(d)=={'lo','hi'} and set(d['lo'])<=set(d['hi'])<=S,'invalid '+name+' bounds')
        need(all(len(d[k])==len(set(d[k])) for k in ('lo','hi')),'duplicate evidence')
    E=m['edges'];need(set(E)=={'lo','hi'} and set(E['lo'])==set(E['hi'])==S,'edge rows explicit')
    for s in S:
        a=E['lo'][s];b=E['hi'][s]
        need(set(a)<=set(b)<=S and len(set(a))==len(a) and len(set(b))==len(b),'invalid edge bounds')
    return digest({'model':m,'partition':p})

def graph(m,p):
    validate(m,p);blocks=defaultdict(set)
    for s,b in p.items():blocks[b].add(s)
    hi={b:set() for b in blocks};lo={};prog={b:set() for b in blocks}
    G=set(m['goal']['lo'])
    for b,B in blocks.items():
        lower=[{p[t] for t in m['edges']['lo'][s]} for s in B]
        lo[b]=set.intersection(*lower)
        hi[b]={p[t] for s in B for t in m['edges']['hi'][s]}
        prog[b]={p[t] for s in B-G for t in m['edges']['hi'][s]}
    return blocks,hi,lo,prog

def reachable(E,roots):
    prev={s:None for s in sorted(roots)};dq=deque(prev)
    while dq:
        u=dq.popleft()
        for v in sorted(E[u]):
            if v not in prev:prev[v]=u;dq.append(v)
    return prev

def path(par,v):
    z=[]
    while v is not None:z.append(v);v=par[v]
    return z[::-1]

def cycle(E,R):
    # Iterative DFS; return a closed path v,...,v in induced graph.
    active={};finished=set()
    for start in sorted(R):
        if start in finished:continue
        stack=[(start,iter(sorted(set(E[start])&R)))];active[start]=0
        while stack:
            u,it=stack[-1]
            try:v=next(it)
            except StopIteration:
                finished.add(u);active.pop(u);stack.pop();continue
            if v in active:return [s for s,_ in stack[active[v]:]]+[v]
            if v not in finished:active[v]=len(stack);stack.append((v,iter(sorted(set(E[v])&R))))
    return None

def potential(E,reach,terminal):
    # On reachable induced graph, rank equals longest nonterminal remaining path.
    R=set(reach)-set(terminal);parents=defaultdict(set);out={}
    ranks={b:0 for b in set(reach)&set(terminal)}
    for b in R:
        out[b]=len(set(E[b])&R)
        for v in set(E[b])&R:parents[v].add(b)
    q=deque(sorted(b for b in R if not out[b]))
    while q:
        b=q.popleft()
        ranks[b]=1+max((ranks[t] for t in E[b]),default=0)
        for u in sorted(parents[b]):
            out[u]-=1
            if out[u]==0:q.append(u)
    return ranks if set(ranks)==set(reach) else None

def periodic_upper_lift(m,p,pre,cy):
    # Diagnostic for a specific abstract lasso with same entry in cy.
    # It is not a claim that *some other* upper lasso cannot exist.
    need(pre and len(cy)>=2 and pre[-1]==cy[0]==cy[-1],'lasso shape')
    N=set(m['states'])-set(m['goal']['lo']);E=m['edges']['hi']
    def advance(B,block):return {t for s in B for t in E[s] if t in N and p[t]==block}
    starts=set(m['initial']['hi']) & N
    starts={s for s in starts if p[s]==pre[0]}
    for b in pre[1:]:starts=advance(starts,b)
    if not starts:return {'status':'NO_UPPER_PREFIX_LIFT','prefix_end_candidates':0}
    C={s for s in N if p[s]==cy[0]};M={}
    for s in C:
        W={s}
        for b in cy[1:]:W=advance(W,b)
        M[s]=W
    r=reachable(M,starts);c=cycle(M,set(r))
    if not c:
        rank=potential(M,r,set())
        return {'status':'NO_INFINITE_UPPER_LIFT','prefix_end_candidates':len(starts),'one_period_edges':sum(map(len,M.values())),
                'max_complete_periods_upper':max(rank[s]-1 for s in starts)}
    return {'status':'POSSIBLE_INFINITE_UPPER_LIFT','prefix_end_candidates':len(starts),'one_period_edges':sum(map(len,M.values())),
            'macro_prefix':path(r,c[0]),'macro_cycle':c,'note':'upper possibility only; actual witness requires lower evidence'}

def solve(m,p):
    k=validate(m,p);B,may,must,pg=graph(m,p);Glo=set(m['goal']['lo']);Ghi=set(m['goal']['hi']);Bhi=set(m['bad']['hi']);Blo=set(m['bad']['lo'])
    Ihi={p[s] for s in m['initial']['hi']};Ilo={p[s] for s in m['initial']['lo']}
    reach=reachable(may,Ihi)
    badm={b for b,S in B.items() if S&Bhi};badd={b for b,S in B.items() if S<=Blo}
    if not badm&set(reach):
        safe={'status':'PROVED','kind':'may-inductive-invariant','blocks':sorted(reach)}
    else:
        mustreach=reachable(must,Ilo)
        r=sorted(set(mustreach)&badd)
        if r:safe={'status':'REFUTED','kind':'must-lifted-bad-path','path':path(mustreach,r[0])}
        else:
            rl=reachable(m['edges']['lo'],m['initial']['lo']);rr=sorted(Blo&set(rl))
            if rr:safe={'status':'REFUTED','kind':'concrete-lower-bad-path','path':path(rl,rr[0])}
            else:
                b=sorted(badm&set(reach))[0];pa=path(reach,b)
                Q={s for s in m['initial']['hi'] if p[s]==pa[0]}
                for t in pa[1:]:Q={x for s in Q for x in m['edges']['hi'][s] if p[x]==t}
                safe={'status':'UNKNOWN','kind':'possible-may-bad-path','path':pa,'upper_bad_lift_count':len(Q&Bhi)}
    # Strong progress: every maximal declared execution reaches a true goal,
    # finite termination, no fairness. At certainly-goal states stop immediately.
    goals={b for b,S in B.items() if S<=Glo};non_goal={b for b,S in B.items() if not S&Ghi}
    E={b:pg[b] if b not in goals else set() for b in B};pr=reachable(E,Ihi)
    d_may=set(m['diverge']['hi']);d_lo=set(m['diverge']['lo'])
    missing=[b for b in sorted(set(pr)-goals) if any(s not in Glo and (not m['edges']['lo'][s] or s in d_may) for s in B[b])]
    rnk=potential(E,pr,goals)
    if not missing and rnk is not None:
        prog={'status':'PROVED','kind':'must-availability-may-ranking','ranks':rnk}
    else:
        # Uniform must non-goal path/lasso is a constructive existential witness.
        M={b:(set(must[b])&non_goal) for b in non_goal};mr=reachable(M,Ilo&non_goal);special=None
        for b in sorted(mr):
            S=B[b]
            if S<=d_lo:special={'status':'REFUTED','kind':'must-divergence','path':path(mr,b)};break
            if all(not m['edges']['hi'][s] for s in S):special={'status':'REFUTED','kind':'must-blocked','path':path(mr,b)};break
        if not special:
            cyc=cycle(M,set(mr))
            if cyc:special={'status':'REFUTED','kind':'must-lasso','prefix':path(mr,cyc[0]),'cycle':cyc}
        if special:prog=special
        else:
            S=set(m['states'])-Ghi;L={s:set(m['edges']['lo'][s])&S for s in S};lr=reachable(L,set(m['initial']['lo'])&S)
            d=sorted(set(lr)&d_lo);block=sorted(s for s in lr if not m['edges']['hi'][s])
            if d:prog={'status':'REFUTED','kind':'concrete-divergence','path':path(lr,d[0])}
            elif block:prog={'status':'REFUTED','kind':'concrete-blocked','path':path(lr,block[0])}
            else:
                c=cycle(L,set(lr))
                if c:prog={'status':'REFUTED','kind':'concrete-lasso','prefix':path(lr,c[0]),'cycle':c}
                else:
                    prog={'status':'UNKNOWN','kind':'unclosed-universal-progress','missing_availability_or_return_blocks':missing}
                    cy=cycle(E,set(pr)-goals)
                    if cy:
                        pre=path(pr,cy[0]);prog['possible_lasso']={'prefix':pre,'cycle':cy,'upper_lift':periodic_upper_lift(m,p,pre,cy)}
    return {'binding':k,'safety':safe,'progress':prog,'statistics':{'concrete_states':len(p),'blocks':len(B),
        'may_edges':sum(map(len,may.values())),'uniform_must_edges':sum(map(len,must.values()))}}

def check_lasso_diagnostic(m,p,prefix,cy,claimed):
    # Alternative independent diagnostic: explicit finite periodic phase
    # product, then dead-end peeling. Does not form producer's period graph.
    need(prefix and len(cy)>1 and prefix[-1]==cy[0]==cy[-1],'diagnostic path join')
    N=set(m['states'])-set(m['goal']['lo']);E=m['edges']['hi'];k=len(cy)-1
    start={s for s in m['initial']['hi'] if s in N and p[s]==prefix[0]}
    for b in prefix[1:]:
        start={v for v in N if p[v]==b and any(v in E[u] for u in start)}
    if not start:
        need(claimed=={'status':'NO_UPPER_PREFIX_LIFT','prefix_end_candidates':0},'false empty prefix diagnostic');return
    seed={(s,0) for s in start};front=set(seed);nodes=set(seed);Adj={}
    while front:
        state=front.pop();s,j=state;t=(j+1)%k
        out={(v,t) for v in E[s] if v in N and p[v]==cy[t]}
        Adj[state]=out
        front.update(out-nodes);nodes.update(out)
    live=set(nodes);length={}
    while live:
        sinks={u for u in live if not Adj[u]&live}
        if not sinks:break
        for u in sinks:length[u]=max((1+length[v] for v in Adj[u]),default=0)
        live-=sinks
    need(claimed['prefix_end_candidates']==len(start),'wrong prefix diagnostic population')
    count=0
    for s in N:
        if p[s]!=cy[0]:continue
        W={s}
        for j in range(1,k+1):W={v for v in N if p[v]==cy[j] and any(v in E[u] for u in W)}
        count+=len(W)
    need(claimed['one_period_edges']==count,'wrong period relation cardinality')
    if live:
        need(claimed['status']=='POSSIBLE_INFINITE_UPPER_LIFT','possible upper lasso omitted')
        # Check the recorded macro-prefix and closed period-cycle witness too.
        pre=claimed['macro_prefix'];cycle0=claimed['macro_cycle']
        need(pre and pre[0] in start and len(cycle0)>1 and pre[-1]==cycle0[0]==cycle0[-1],'recorded upper macro join')
        for x,y in zip(pre+cycle0[1:],(pre+cycle0[1:])[1:]):
            W={x}
            for j in range(1,k+1):W={v for v in N if p[v]==cy[j] and any(v in E[u] for u in W)}
            need(y in W,'unsupported upper macro-edge')
    else:
        want=max(length[u]//k for u in seed)
        need(claimed['status']=='NO_INFINITE_UPPER_LIFT' and claimed['max_complete_periods_upper']==want,'false periodic upper-rank diagnostic')


def verify(m,p,c):
    """Independent certificate conditions; does NOT run solve or search paths."""
    need(c['binding']==validate(m,p),'binding')
    S=set(m['states']);B={b:{s for s in S if p[s]==b} for b in set(p.values())}
    if 'statistics' in c:
        may_pairs={(p[s],p[t]) for s in S for t in m['edges']['hi'][s]}
        n_must=0
        for b,W in B.items():
            for d in {p[t] for s in W for t in m['edges']['lo'][s]}:
                if all(any(p[t]==d for t in m['edges']['lo'][s]) for s in W):n_must+=1
        need(c['statistics']=={'concrete_states':len(S),'blocks':len(B),'may_edges':len(may_pairs),'uniform_must_edges':n_must},'abstraction statistics')
    def concretepath(P,ngo=False):
        need(P and P[0] in m['initial']['lo'] and all(s in S for s in P),'initial witness')
        if ngo:need(not set(P)&set(m['goal']['hi']),'goal may occur along concrete path')
        need(all(t in m['edges']['lo'][s] for s,t in zip(P,P[1:])),'invalid concrete lower join')
    def blockpath(P,ngo=False):
        need(P and any(p[s]==P[0] for s in m['initial']['lo']) and all(b in B for b in P),'initial block witness')
        if ngo:need(all(not B[b]&set(m['goal']['hi']) for b in P),'non-goal not guaranteed')
        for x,y in zip(P,P[1:]):
            need(all(any(t in B[y] for t in m['edges']['lo'][s]) for s in B[x]),'not a uniform must edge')
    x=c['safety']
    if x['status']=='PROVED':
        need(x['kind']=='may-inductive-invariant','safety proof type');R=set(x['blocks'])
        need(R<=set(B) and all(p[s] in R for s in m['initial']['hi']),'missing initial upper')
        for s in S:
            if p[s] in R:need(s not in m['bad']['hi'] and all(p[t] in R for t in m['edges']['hi'][s]),'may invariant violated')
    elif x['status']=='REFUTED':
        if x['kind']=='concrete-lower-bad-path':
            concretepath(x['path']);need(x['path'][-1] in m['bad']['lo'],'not witnessed bad')
        elif x['kind']=='must-lifted-bad-path':
            blockpath(x['path']);need(B[x['path'][-1]]<=set(m['bad']['lo']),'must terminal bad not all')
        else:raise ValueError('unknown safety refutation')
    else:
        need(x['status']=='UNKNOWN','unexpected safety verdict')
        if x.get('kind')=='possible-may-bad-path':
            P=x['path'];need(P and all(b in B for b in P) and any(p[s]==P[0] for s in m['initial']['hi']),'bad may prefix')
            for i,j in zip(P,P[1:]):need(any(t in B[j] for s in B[i] for t in m['edges']['hi'][s]),'not a may edge')
            need(B[P[-1]]&set(m['bad']['hi']),'no possible bad endpoint')
            Q={s for s in m['initial']['hi'] if p[s]==P[0]}
            for b in P[1:]:Q={v for v in B[b] if any(v in m['edges']['hi'][u] for u in Q)}
            need(x['upper_bad_lift_count']==len(Q&set(m['bad']['hi'])),'wrong lifted bad diagnostic')
    z=c['progress']
    if z['status']=='PROVED':
        need(z['kind']=='must-availability-may-ranking','progress proof type');r=z['ranks']
        need(set(r)<=set(B) and all(type(n) is int and n>=0 for n in r.values()) and all(p[s] in r for s in m['initial']['hi']),'rank domain')
        G=set(m['goal']['lo'])
        for b,n in r.items():
            if B[b]<=G:need(n==0,'goal rank')
            else:
                need(n>0,'false rank zero')
                for s in B[b]-G:
                    need(m['edges']['lo'][s] and s not in m['diverge']['hi'],'availability or return not proved')
                    need(all(p[t] in r and r[p[t]]<n for t in m['edges']['hi'][s]),'may edge nondecreasing')
    elif z['status']=='REFUTED':
        k=z['kind'];ab=k.startswith('must-')
        need(k in ('must-divergence','must-blocked','must-lasso','concrete-divergence','concrete-blocked','concrete-lasso'),'progress refutation type')
        check=blockpath if ab else concretepath
        if k.endswith('lasso'):
            pre=z['prefix'];cy=z['cycle'];need(pre and len(cy)>=2 and pre[-1]==cy[0]==cy[-1],'lasso join')
            check(pre+cy[1:],True)
        else:
            P=z['path'];check(P,True);ss=B[P[-1]] if ab else {P[-1]}
            if k.endswith('divergence'):need(ss<=set(m['diverge']['lo']),'not real divergence')
            else:need(all(not m['edges']['hi'][s] for s in ss),'not proven blocked (missing lower is not absence)')
    else:
        need(z['status']=='UNKNOWN','unexpected progress verdict')
        if z.get('kind')=='unclosed-universal-progress':
            G=set(m['goal']['lo'])
            ep={b:{p[t] for s in B[b]-G for t in m['edges']['hi'][s]} for b in B}
            reachable_blocks={p[s] for s in m['initial']['hi']};front=set(reachable_blocks)
            while front:
                u=front.pop();front.update(ep[u]-reachable_blocks);reachable_blocks.update(ep[u])
            expected={b for b in reachable_blocks if any(not m['edges']['lo'][s] or s in m['diverge']['hi'] for s in B[b]-G)}
            need(set(z['missing_availability_or_return_blocks'])==expected,'incorrect evidence-gap diagnostic')
            if 'possible_lasso' in z:
                v=z['possible_lasso'];pre=v['prefix'];cy=v['cycle']
                need(pre and pre[0] in {p[s] for s in m['initial']['hi']} and cy and all(b in B for b in pre+cy) and all(not B[b]<=G for b in cy),'bad may lasso')
                need(all(t in ep[s] for s,t in zip(pre+cy[1:],(pre+cy[1:])[1:])),'not a possible lasso')
                check_lasso_diagnostic(m,p,pre,cy,v['upper_lift'])
    return True

def refine(m,p):
    old=solve(m,p);verify(m,p,old)
    if all(old[k]['status']!='UNKNOWN' for k in ('safety','progress')):
        return {'initial':old,'final':old,'partition':p,'stop':'all queries decided'}
    S=set(m['states']);R=reachable(m['edges']['hi'],m['initial']['hi']);G=set(m['goal']['lo'])
    PG={s:(set(m['edges']['hi'][s]) if s not in G else set()) for s in S}
    C=reachable(PG,m['initial']['hi']);rank=potential(PG,C,G)
    # If an upper ranking with availability is valid on the entire declared
    # state set, it avoids unnecessarily separating initially unreachable
    # copies of the same rank. Otherwise keep the reachable ranking + a
    # distinct unreachable bucket (unreachable upper cycles are harmless).
    allrank=potential(PG,S,G)
    if allrank is not None and all(s in G or (m['edges']['lo'][s] and s not in m['diverge']['hi']) for s in S):
        rank=allrank
    
    flags=[]
    if old['safety']['status']=='UNKNOWN' and not set(R)&set(m['bad']['hi']):flags.append('reachable-safety-support')
    can_rank=rank is not None and all(s in G or (m['edges']['lo'][s] and s not in m['diverge']['hi']) for s in C)
    if old['progress']['status']=='UNKNOWN' and can_rank:flags.append('upper-prefix-ranking')
    if not flags:return {'initial':old,'final':old,'partition':p,'stop':'no sound positive precision certificate in current upper/lower evidence; collect evidence'}
    def sig(s):
        z=[p[s]]
        if 'reachable-safety-support' in flags:z.append(s in R)
        if 'upper-prefix-ranking' in flags:z.append(rank.get(s,'unreachable-before-goal'))
        return atom(z)
    q={s:sig(s) for s in p}
    new=solve(m,q);verify(m,q,new)
    for f in flags:
        need(new['progress' if f=='upper-prefix-ranking' else 'safety']['status']=='PROVED','refinement certificate failed')
    return {'initial':old,'final':new,'partition':q,'refinement_predicates':flags,'stop':'decided under current evidence' if all(new[k]['status']!='UNKNOWN' for k in ('safety','progress')) else 'remaining evidence gap'}

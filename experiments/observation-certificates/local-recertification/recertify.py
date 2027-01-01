"""Exact local recomputation of source-qualified finite supervisor contracts."""
from pathlib import Path
import hashlib,sys,collections,itertools,copy,heapq
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
PIN='c1ed36c1eefbc55c41ea99fcf34a821ab53774d061c116e8932db78af07ed0d1'
ms=[p.parent for p in ARCH.glob('*/SHA256SUMS') if hashlib.sha256(p.read_bytes()).hexdigest()==PIN]
BASE=ms[0] if len(ms)==1 else Path('/tmp/sbs-permissive-contracts.RzDCOJRx')
if hashlib.sha256((BASE/'SHA256SUMS').read_bytes()).hexdigest()!=PIN:raise ValueError('prior supervisor pin')
for line in (BASE/'SHA256SUMS').read_text().splitlines():
    h,f=line.split()
    if hashlib.sha256((BASE/f).read_bytes()).hexdigest()!=h:raise ValueError('prior file drift '+f)
sys.path.insert(0,str(BASE))
import cases17 as F
import supervisor as S
from supervisor import need,digest
def sem(m):
    G,V=S.compile_model(m);C=set(m['ctl']);E=set(m['env']);r={}
    goalkeys=sorted(m['goals']);by=collections.defaultdict(set)
    for s,a in G['hi']:by[s].add(a)
    for s in m['states']:
        A=by[s]|{a for g in m['groups'].get(s,[]) for a in g}|V[s]
        r[s]={'bad':[s in m['bad'][k] for k in ('lo','hi')],
              'groups':sorted(set(tuple(sorted(set(g))) for g in m['groups'].get(s,[]))),
              'goals':[(k,s in m['goals'][k]) for k in goalkeys],
              'action_semantics':[(a,a in E,sorted(G['hi'].get((s,a),())),sorted(G['lo'].get((s,a),())),a in V[s]) for a in sorted(A)]}
    return r,G,V

def impact(old,new):
    O,_,_=sem(old);N,_,_=sem(new);D={s for s in set(O)|set(N) if O.get(s)!=N.get(s)}
    rev=collections.defaultdict(set)
    for m in (old,new):
        for e in m['edges']['hi'].values():rev[e['to']].add(e['from'])
    A=set(D);Q=collections.deque(sorted(D));seen=0
    while Q:
        for t in sorted(rev[Q.popleft()]):
            seen+=1
            if t not in A:A.add(t);Q.append(t)
    C=set(new['states'])-A
    # Proof of outside forward closure, unchanged semantics, and least
    # predecessor closure of syntactic change sources.
    need(C<=set(old['states']) and all(O[s]==N[s] for s in C),'outside signature')
    for m in (old,new):
        need(all(e['from'] not in C or e['to'] in C for e in m['edges']['hi'].values()),'outside not forward closed')
    need(not set(D)&C,'dirty boundary')
    return {'changed_local_signatures':sorted(D),'structural_dirty_union':sorted(A),'dirty_new':sorted(A&set(new['states'])),
        'retained_outside':sorted(C),'reverse_edge_pairs_scanned':seen,
        'old_initial':old['initial'],'new_initial':new['initial'],
        'model_before':digest(old),'model_after':digest(new)}
def local_kernel(old,new,oldc,I):
    S.verify(old,oldc);need(I==impact(old,new),'impact not verified');A=set(I['dirty_new']);C=set(I['retained_outside'])
    W0=set(oldc['winning'])&C;G,V=S.compile_model(new);X=set(A);L=[sorted(X)];rem=[];counts={'state_round_visits':0,'upper_action_checks':0,'lower_edge_checks':0}
    while True:
        Y=X|W0;P={s:S.allowed(new,G,s,Y) for s in X}
        counts['state_round_visits']+=len(X)
        # Count local labeled action eligibility queries, not runtime.
        counts['upper_action_checks']+=len(X)*(len(new['ctl'])+len(new['env']))
        rev=collections.defaultdict(set);exit_seed=set()
        for s in X:
            for a in set(new['env'])|P[s]:
                for t in G['lo'].get((s,a),()):
                    counts['lower_edge_checks']+=1
                    if t in X:rev[t].add(s)
                    elif t in W0:exit_seed.add(s)
        # All retained outside states coaccess every declared goal by old
        # proof, and remain unchanged and forward closed.
        R={}
        for k,T in new['goals'].items():
            Z=(set(T)&X)|exit_seed;Q=collections.deque(sorted(Z))
            while Q:
                for p in rev[Q.popleft()]:
                    if p not in Z:Z.add(p);Q.append(p)
            R[k]=Z
        D={}
        for s in sorted(X):
            why=[]
            if s in new['bad']['hi']:why.append('upper-bad')
            for a in new['env']:
                if G['hi'].get((s,a),set())-Y:why.append('uncontrollable:'+a)
            for j,B in enumerate(new['groups'].get(s,[])):
                if not set(B)&V[s]&(P[s]|set(new['env'])):why.append('unfulfilled-group:'+str(j))
            for k,Z in R.items():
                if s not in Z:why.append('no-qualified-goal:'+k)
            if why:D[s]=why
        if not D:break
        X-=set(D);L.append(sorted(X));rem.append(D)
    W=X|W0;P={s:oldc['allow'][s] if s in W0 else sorted(S.allowed(new,G,s,W)) for s in sorted(W)}
    return {'impact':I,'old_certificate':digest(oldc),'model':digest(new),'recycled_outside_winning':sorted(W0),
            'dirty_layers':L,'dirty_removal_reasons':rem,'winning':sorted(W),'allow':P,'stats':counts}

def full_cost(m,c):
    # Comparable structural iteration visits for cold previous algorithm.
    G,V=S.compile_model(m);n=sum(map(len,c['layers']));l=0
    for X in map(set,c['layers']):
        P={s:S.allowed(m,G,s,X) for s in X}
        l+=sum(len(G['lo'].get((s,a),())) for s in X for a in set(m['env'])|P[s])
    return {'state_round_visits':n,'upper_action_checks':n*(len(m['ctl'])+len(m['env'])),'lower_edge_checks':l}
def verify_local(old,new,oldc,z):
    I=impact(old,new);need(z['impact']==I and z['model']==digest(new) and z['old_certificate']==digest(oldc),'stale local certificate')
    S.verify(old,oldc);A=set(I['dirty_new']);C=set(I['retained_outside']);W0=set(oldc['winning'])&C
    need(z['recycled_outside_winning']==sorted(W0) and z['dirty_layers'][0]==sorted(A),'local boundary')
    G,V=S.compile_model(new);X=A
    def local_direct(X):
        P={s:S.allowed(new,G,s,X|W0) for s in X};Y=set();reasons={}
        for s in sorted(X):
            why=[]
            if s in new['bad']['hi']:why.append('upper-bad')
            for a in new['env']:
                if G['hi'].get((s,a),set())-(X|W0):why.append('uncontrollable:'+a)
            for j,B in enumerate(new['groups'].get(s,[])):
                if not set(B)&V[s]&(P[s]|set(new['env'])):why.append('unfulfilled-group:'+str(j))
            if new['goals']:
                seen={s};Q=[s];exit=False
                while Q:
                    u=Q.pop()
                    for a in set(new['env'])|P[u]:
                        for t in G['lo'].get((u,a),()):
                            if t in W0:exit=True
                            if t in X and t not in seen:seen.add(t);Q.append(t)
                for k,T in new['goals'].items():
                    if not exit and not seen&set(T):why.append('no-qualified-goal:'+k)
            if why:reasons[s]=why
            else:Y.add(s)
        return Y,P,reasons
    need(len(z['dirty_removal_reasons'])==len(z['dirty_layers'])-1,'removal ledger')
    for i,layer in enumerate(z['dirty_layers'][1:]):
        Y,P,D=local_direct(X)
        need(Y==set(layer) and Y<X and D==z['dirty_removal_reasons'][i],'local descending layer')
        X=Y
    Y,P,D=local_direct(X)
    combined={s:oldc['allow'][s] if s in W0 else sorted(P[s]) for s in sorted(X|W0)}
    need(Y==X and X|W0==set(z['winning']) and combined==z['allow'],'local maximal certificate')
    return True

def rank_event(m,dirty=None,boundary=None):
    """Earliest horizon at which upper safety/required choice cannot be
    guaranteed; None denotes no finite loss. No coaccess goals here."""
    need(not m['goals'],'rank for safety and availability only');G,V=S.compile_model(m)
    A=set(m['states']) if dirty is None else set(dirty);C=set(m['states'])-A;boundary=boundary or {}
    need(set(boundary)==C,'complete fixed boundary rank map')
    rev=collections.defaultdict(set);ga=collections.defaultdict(list);left={};choices={};F={};R={};why={};seen=set();heap=[];serial=0;work=collections.Counter()
    def push(s,r,w):
        nonlocal serial
        serial+=1;heapq.heappush(heap,(r,s,serial,w))
    for (s,a),T in sorted(G['hi'].items()):
        if s in A:
            for t in sorted(T):rev[t].add((s,a));work['reverse_upper_pairs']+=1
    for s in sorted(A):
        if s in m['bad']['hi']:push(s,0,{'kind':'upper-bad'})
        for j,B in enumerate(m['groups'].get(s,[])):
            K={a for a in B if a in V[s] and G['hi'].get((s,a))}
            left[s,j]=set(K);choices[s,j]=set(K)
            if not K:push(s,1,{'kind':'no-qualified-action','group':j})
            for a in sorted(K):ga[s,a].append(j)
    for t in sorted(C&set(rev)):
        if boundary[t] is not None:push(t,boundary[t],{'kind':'recycled-boundary'})
    while heap:
        r,s,_,w=heapq.heappop(heap);work['heap_pops']+=1
        if s in seen:continue
        seen.add(s);work['finite_ranks_processed']+=1
        if s in A:R[s]=r;why[s]=w
        for u,a in sorted(rev[s]):
            work['edge_failure_events']+=1
            if (u,a) in F:continue
            F[u,a]=(r,s);work['first_action_failure']+=1
            if a in m['env']:push(u,r+1,{'kind':'uncontrollable','action':a,'successor':s,'successor_rank':r})
            for j in ga[u,a]:
                left[u,j].discard(a);work['group_action_events']+=1
                if not left[u,j]:
                    W={b:{'successor':F[u,b][1],'rank':F[u,b][0]} for b in sorted(choices[u,j])}
                    push(u,r+1,{'kind':'all-qualified-choices-fail','group':j,'choices':W})
    out={s:R.get(s) for s in A};out.update(boundary)
    verify_rank(m,out,dirty=A)
    verify_reasons(m,out,why,A)
    return {'ranks':dict(sorted(out.items())),'dirty_finite_reasons':dict(sorted(why.items())),'stats':dict(sorted(work.items())),'computed_states':len(A)}

def verify_rank(m,R,dirty=None):
    need(not m['goals'] and set(R)==set(m['states']) and all(r is None or type(r)is int and r>=0 for r in R.values()),'rank domain')
    G,V=S.compile_model(m);Inf=float('inf');v={s:Inf if r is None else r for s,r in R.items()}
    A=set(v) if dirty is None else set(dirty)
    for s in A:
        if s in m['bad']['hi']:want=0
        else:
            f=min((v[t] for a in m['env'] for t in G['hi'].get((s,a),())),default=Inf)
            for B in m['groups'].get(s,[]):
                K=[min((v[t] for t in G['hi'][s,a]),default=Inf) for a in set(B)&V[s] if G['hi'].get((s,a))]
                f=min(f,max(K,default=0))
            want=1+f
        need(v[s]==want,'bad minmax horizon rank at '+s)
    return True

def verify_reasons(m,R,why,A):
    G,V=S.compile_model(m)
    need(set(why)=={s for s in A if R[s] is not None},'finite rank witness domain')
    for s,w in why.items():
        r=R[s];k=w['kind']
        if k=='upper-bad':need(r==0 and s in m['bad']['hi'],'bad anchor')
        elif k=='no-qualified-action':
            B=m['groups'][s][w['group']]
            need(r==1 and not any(G['hi'].get((s,a)) for a in set(B)&V[s]),'missing action anchor')
        elif k=='uncontrollable':
            a=w['action'];t=w['successor']
            need(a in m['env'] and t in G['hi'].get((s,a),()) and w['successor_rank']==R[t]==r-1,'uncontrollable rank reason')
        elif k=='all-qualified-choices-fail':
            B=m['groups'][s][w['group']];K={a for a in set(B)&V[s] if G['hi'].get((s,a))}
            need(K and set(w['choices'])==K,'choice rank domain')
            for a,z in w['choices'].items():
                t=z['successor'];need(t in G['hi'][s,a] and z['rank']==R[t] and R[t] is not None and all(R[q] is None or R[q]>=R[t] for q in G['hi'][s,a]),'choice rank witness')
            need(max(z['rank'] for z in w['choices'].values())==r-1,'choice rank mismatch')
        else:raise ValueError('unknown rank reason')
    return True

def synchronous_rank(m):
    """Direct bounded kernel recurrence, independent of rank events."""
    need(not m['goals'],'finite rank scope');G,V=S.compile_model(m);W=set(m['states'])-set(m['bad']['hi']);R={s:0 for s in set(m['states'])-W};h=0;work=0
    while True:
        h+=1;Y=set()
        for s in W:
            work+=1
            if any(G['hi'].get((s,a),set())-W for a in m['env']):continue
            A={a for a in m['ctl'] if G['hi'].get((s,a)) and G['hi'][s,a]<=W}
            if all(set(B)&V[s]&(A|set(m['env'])) for B in m['groups'].get(s,[])):Y.add(s)
        if Y==W:break
        for s in W-Y:R[s]=h
        W=Y
    R.update({s:None for s in W});return dict(sorted(R.items())), {'state_round_visits':work,'rounds':h}
def local_rank(old,new,oldr,I):
    need(I==impact(old,new),'rank impact stale');verify_rank(old,oldr['ranks'])
    A=set(I['dirty_new']);C=set(I['retained_outside']);B={s:oldr['ranks'][s] for s in C}
    return rank_event(new,A,B)
def contrast(m,n,c,d):
    O=set(c['winning']);N=set(d['winning']);common=set(m['states'])&set(n['states']);A=O&N
    K={'newly_winning':sorted(N-O),'no_longer_winning':sorted(O-N),
       'permission_changes_on_common_retained':{s:{'old':c['allow'][s],'new':d['allow'][s]} for s in sorted(A) if c['allow'][s]!=d['allow'][s]},
       'old_initial_excluded':sorted(set(m['initial']['hi'])-O),'new_initial_excluded':sorted(set(n['initial']['hi'])-N),
       'removed_scope_roots':sorted(set(m['initial']['hi'])-set(n['initial']['hi'])),
       'added_scope_roots':sorted(set(n['initial']['hi'])-set(m['initial']['hi']))}
    def T(m,k):return {(e['from'],e['action'],e['to']) for e in m['edges'][k].values()}
    G,V=S.compile_model(m);H,U=S.compile_model(n)
    K['upper_added']=len(T(n,'hi')-T(m,'hi'));K['upper_removed']=len(T(m,'hi')-T(n,'hi'))
    K['lower_added']=len(T(n,'lo')-T(m,'lo'));K['lower_removed']=len(T(m,'lo')-T(n,'lo'))
    K['ownership_changed_labels']=sorted(set(m['ctl'])^set(n['ctl'])|set(m['env'])^set(n['env']))
    if O<=set(n['states']):
        P={s:(set(c['allow'][s])|set(m['env']))&set(n['ctl']) for s in O}
        K['old_gate_directly_admissible_on_old_domain']=S.check_policy(n,O,P)
    else:K['old_gate_directly_admissible_on_old_domain']=False
    # Conservative direction theorem; availability only when relevant,
    # lower path preservation only when old targets are reused.
    safety_direction=(set(m['states'])==set(n['states']) and set(n['bad']['hi'])<=set(m['bad']['hi']) and T(n,'hi')<=T(m,'hi') and set(n['env'])<=set(m['env']))
    group_direction=all(any(set(A)<=set(B) and (set(A)&V[s])<=U[s] for A in m['groups'].get(s,[])) for s in n['states'] for B in n['groups'].get(s,[])) if common==set(n['states']) else False
    goal_direction=(not n['goals'] or T(m,'lo')<=T(n,'lo') and all(any(set(A)<=set(B) for A in m['goals'].values()) for B in n['goals'].values()))
    K['sufficient_protective_direction']=safety_direction and group_direction and goal_direction
    if K['sufficient_protective_direction']:need(O<=N,'protective direction theorem')
    return K
def transfer_rank(old,new,alpha,oldr,newr):
    """One-step action-preserving simulation, with choice-group lifting."""
    G,V=S.compile_model(old);H,U=S.compile_model(new);need(set(alpha)==set(new['states']) and set(alpha.values())<=set(old['states']),'mapping domain')
    need(set(new['env'])<=set(old['env']) and set(new['ctl'])|set(new['env'])<=set(old['ctl'])|set(old['env']),'ownership transfer')
    need(all(alpha[s] in old['bad']['hi'] for s in new['bad']['hi']),'bad reflection')
    for e in new['edges']['hi'].values():need(alpha[e['to']] in G['hi'].get((alpha[e['from']],e['action']),()),'upper simulation')
    for s in new['states']:
        for B in new['groups'].get(s,[]):
            need(any(set(A)<=set(B) and (set(A)&V[alpha[s]])<=U[s] for A in old['groups'].get(alpha[s],[])),'uniform choice availability')
    # Verify transferred quantitative lower guarantee; not equality.
    inf=float('inf')
    for s,t in alpha.items():
        a,b=oldr[t],newr[s];need((inf if b is None else b)>=(inf if a is None else a),'transferred horizon')
    return {'states':len(alpha),'new_upper_edges':len(new['edges']['hi']),'lower_bound_ranks':{s:oldr[t] for s,t in sorted(alpha.items())}}

"""Coarse design admissible refinement with explicit source/effect bridges."""
from collections import deque
from logic import need,digest

def reach(rows,I):
    Q=deque(sorted(set(I)));parent={x:None for x in Q}
    while Q:
        s=Q.popleft()
        for l,t in rows[s]:
            if t not in parent:parent[t]=(s,l);Q.append(t)
    return parent

def path(par,s):
    out=[]
    while par[s] is not None:
        u,l=par[s];out.append([u,l,s]);s=u
    return {'initial':s,'steps':out[::-1]}

def design_cert(D):
    S=set(D['states']);A=D['edges'];need(set(A)==S and set(D['initial'])<=S and set(D['bad'])<=S and set(D['goal'])<=S,'design types')
    need(all(t in S and l!='tau' for z in A.values() for l,t in z),'design action grammar')
    R=reach(A,D['initial']);need(not set(R)&set(D['bad']),'design invariant')
    ranks=D['rank'];G=set(D['goal'])
    need(set(ranks)==S and all(type(v) is int and v>=0 for v in ranks.values()),'design rank domain')
    for s in R:
        if s in G:need(ranks[s]==0,'design terminal rank')
        else:
            need(ranks[s]>0 and A[s] and all(t in ranks and ranks[t]<ranks[s] for l,t in A[s]),'design progress not proved')
    return {'design_digest':digest(D),'reachable_invariant':sorted(R),'rank':{s:ranks[s] for s in R},'status':'DESIGN_SAFETY_AND_STRONG_PROGRESS_CERTIFIED'}

def validate(D,C,B):
    d=design_cert(D);S=set(C['states']);T=set(D['states'])
    for k in ['initial','bad','goal','diverge']:
        q=C[k];need(set(q['lo'])<=set(q['hi'])<=S,'implementation polarity')
    for k in ['lo','hi']:need(set(C['edges'][k])==S,'missing implementation row')
    for s in S:
        hi={tuple(x) for x in C['edges']['hi'][s]};lo={tuple(x) for x in C['edges']['lo'][s]}
        need(lo<=hi and all(t in S and isinstance(l,str) for l,t in hi),'edge bounds')
    need(set(B['alpha'])==S and all(v is None or v in T for v in B['alpha'].values()),'abstraction map (None unknown)')
    need(set(B['tau_rank'])==S and all(v is None or type(v)is int and v>=0 for v in B['tau_rank'].values()),'tau rank')
    labels={l for es in C['edges']['hi'].values() for l,_ in es}
    need(set(B['effects'])==labels and all(v is None or isinstance(v,str) for v in B['effects'].values()),'effect map completeness (None unknown)')
    return d

def bridge(D,C,B):
    d=validate(D,C,B);a=B['alpha'];ef=B['effects'];r=B['tau_rank'];S=set(C['states'])
    hi=C['edges']['hi'];lo=C['edges']['lo'];Up=reach(hi,C['initial']['hi']);Low=reach(lo,C['initial']['lo']);R=set(Up);Glo=set(C['goal']['lo'])
    obs={k:[] for k in ['initial','behavior_effect','safety_reflection','goal_reflection','availability_return','lex_rank']}
    def gap(k,reason,s,t=None,label=None):
        obs[k].append({'reason':reason,'state':s,**({'target':t,'label':label} if t is not None else {})})
    for s in C['initial']['hi']:
        if a[s] is None:gap('initial','mapping-unqualified',s)
        elif a[s] not in D['initial']:gap('initial','outside-design-initial',s)
    for s in sorted(R):
        for l,t in sorted(hi[s]):
            x,y=a[s],a[t];v=ef[l]
            if x is None or y is None or v is None:gap('behavior_effect','missing-qualified-state-or-effect-map',s,t,l)
            elif v=='tau' and x==y:pass
            elif [v,y] not in D['edges'][x]:gap('behavior_effect','outside-design-allowed-effect-transition',s,t,l)
        if s in C['bad']['hi'] and (a[s] is None or a[s] not in D['bad']):gap('safety_reflection','possible-fine-bad-not-reflected',s)
        if a[s] is None or (a[s] in D['goal'] and s not in Glo):gap('goal_reflection','missing-map-or-design-goal-not-sufficient-for-concrete-goal',s)
    # Strong progress checks only pre-goal prefix reach. GoalLower states
    # can stop; earlier possible goal states are not assumed goals.
    estr={s:hi[s] if s not in Glo else [] for s in S}
    Rp=set(reach(estr,C['initial']['hi']))
    for s in sorted(Rp-Glo):
        if not lo[s] or s in C['diverge']['hi']:gap('availability_return','availability or in-round return not proved',s)
        for l,t in sorted(hi[s]):
            x,y=a[s],a[t];v=ef[l]
            if x is None or y is None or v is None:gap('lex_rank','mapping missing',s,t,l);continue
            if v=='tau':
                ok=x==y and r[s] is not None and r[t] is not None and r[t]<r[s]
            else:ok=D['rank'][y]<D['rank'][x]
            if not ok:gap('lex_rank','no strict design-or-silent rank decrease',s,t,l)
    # Actual nonconformance requires reachable lower state / actual edge.
    witnesses=[]
    for v in obs['initial']:
        if v['reason']=='outside-design-initial' and v['state'] in C['initial']['lo']:
            witnesses.append({'kind':'initial-lower-outside-design','path':path(Low,v['state'])})
    for v in obs['behavior_effect']:
        s=v['state'];z=[v['label'],v['target']]
        if v['reason']=='outside-design-allowed-effect-transition' and s in Low and z in lo[s]:
            witnesses.append({'kind':'lower-effect-outside-design','path':path(Low,s),'edge':[s,*z]});break
    base=not obs['initial'] and not obs['behavior_effect']
    status={'initial_mapping':'PROVED' if not obs['initial'] else 'REFUTED_CONFORMANCE_LOWER' if any(v['kind'].startswith('initial') for v in witnesses) else 'UNKNOWN',
            'behavior_conformance':'PROVED' if base else 'REFUTED_CONFORMANCE_LOWER' if witnesses else 'UNKNOWN',
            'coarse_safety_transfer':'PROVED' if base and not obs['safety_reflection'] else 'UNKNOWN',
            'strong_progress_transfer':'PROVED' if base and not(obs['goal_reflection'] or obs['availability_return'] or obs['lex_rank']) else 'UNKNOWN'}
    rankbound=None
    if status['strong_progress_transfer']=='PROVED':
        M=max((r[s] or 0 for s in Rp),default=0)
        rankbound=max((0 if s in Glo else D['rank'][a[s]]*(M+1)+(r[s] or 0)-M for s in C['initial']['hi']),default=0)
        # Non-goal silent ranks must exist; visible edges decrease first
        # coordinate; using zero for unneeded tau rank is safe if no tau.
    return {'binding':digest({'design':D,'concrete':C,'bridge':B}),'design':d,'status':status,
            'unknown_or_failed_obligation_counts':{k:len(v) for k,v in obs.items()},
            'first_failed_or_unknown':{k:(v[0] if v else None) for k,v in obs.items()},
            'actual_lower_nonconformance_witnesses':witnesses,'macrostep_upper_bound':rankbound}

def verify(D,C,B,p):
    d=validate(D,C,B);need(p['binding']==digest({'design':D,'concrete':C,'bridge':B}) and p['design']==d,'stale design or bridge')
    a=B['alpha'];e=B['effects'];r=B['tau_rank'];G=set(C['goal']['lo'])
    # Independent upper reachability expansion and local proof conditions.
    S=set(C['initial']['hi']);todo=set(S)
    while todo:
        s=todo.pop()
        for _,t in C['edges']['hi'][s]:
            if t not in S:todo.add(t);S.add(t)
    I=all(a[s] is not None and a[s] in D['initial'] for s in C['initial']['hi'])
    def allowed(s,l,t):
        x=a[s];y=a[t];v=e[l]
        return x is not None and y is not None and v is not None and ((v=='tau' and x==y) or [v,y] in D['edges'][x])
    A=I and all(allowed(s,l,t) for s in S for l,t in C['edges']['hi'][s])
    safety=A and all(a[s] in D['bad'] for s in S & set(C['bad']['hi']))
    progress=A and all(a[s] is not None and (a[s] not in D['goal'] or s in G) for s in S)
    T=set(C['initial']['hi']);todo=set(T)
    while todo:
        s=todo.pop()
        if s in G:continue
        for _,t in C['edges']['hi'][s]:
            if t not in T:T.add(t);todo.add(t)
    if progress:
        for s in T-G:
            if not C['edges']['lo'][s] or s in C['diverge']['hi']:progress=False;break
            for l,t in C['edges']['hi'][s]:
                if e[l]=='tau':ok=a[s]==a[t] and r[s] is not None and r[t] is not None and r[s]>r[t]
                else:ok=D['rank'][a[s]]>D['rank'][a[t]]
                if not ok:progress=False;break
            if not progress:break
    st=p['status']
    need((st['initial_mapping']=='PROVED')==I and (st['behavior_conformance']=='PROVED')==A
         and (st['coarse_safety_transfer']=='PROVED')==safety and (st['strong_progress_transfer']=='PROVED')==progress,'invalid transferred evaluation')
    # Recheck actual lower conformance witnesses. Unknown maps do not count as
    # violations: the supplied abstraction cannot pretend to refute design.
    for w in p['actual_lower_nonconformance_witnesses']:
        pa=w['path'];s=pa['initial'];need(s in C['initial']['lo'],'not actual initial witness')
        for u,l,t in pa['steps']:
            need(s==u and [l,t] in C['edges']['lo'][s],'bad concrete join');s=t
        if w['kind']=='initial-lower-outside-design':need(not pa['steps'] and a[s] is not None and a[s] not in D['initial'],'not actual initial mismatch')
        else:
            u,l,t=w['edge'];need(u==s and [l,t] in C['edges']['lo'][s] and a[u] is not None and a[t] is not None and e[l] is not None and not allowed(u,l,t),'not actual conformance violation')
    need((st['behavior_conformance']=='REFUTED_CONFORMANCE_LOWER')==bool(p['actual_lower_nonconformance_witnesses']),'missing lower conformance proof')
    if progress:
        M=max((r[s] or 0 for s in T),default=0)
        rho={s:(0 if s in G else D['rank'][a[s]]*(M+1)+(r[s] or 0)-M) for s in T}
        need(all(rho[s]>0 for s in T-G),'lex rank outside goal')
        need(all(rho[t]<rho[s] for s in T-G for l,t in C['edges']['hi'][s]),'lex rank numeric bound')
        need(p['macrostep_upper_bound']==max((rho[s] for s in C['initial']['hi']),default=0),'incorrect macro bound')
    else:need(p['macrostep_upper_bound'] is None,'unproved bound')
    return True

"""Finite evidence profile frontiers. No scalar risk weighting."""
from functools import lru_cache
from itertools import product
from logic import need,atom,digest

def normalize_masks(xs):
    # maximal masks under inclusion (adversarial unresolved sets)
    S=set(xs);return tuple(sorted(a for a in S if not any(a!=b and a&b==a for b in S)))
def at_least(A,B):
    return all(any(a&b==a for b in B) for a in A)
def antichains(xs):
    # minimal nondominated worst-resolution profiles
    S=sorted(set(xs));return tuple(A for A in S if not any(B!=A and at_least(B,A) for B in S))
def validate(m):
    need(set(m)=={'scope','worlds','obligations','probes','truth'} and isinstance(m['scope'],dict),'profile schema')
    H=m['worlds'];O=m['obligations'];P=m['probes']
    need(H and O and len(set(H))==len(H) and len({o['id'] for o in O})==len(O),'world/obligation identifiers')
    need(len({p['id'] for p in P})==len(P),'probe identities')
    for h,v in m['truth'].items():need(set(v)=={o['id'] for o in O} and all(type(b) is bool for b in v.values()),'truth vector')
    need(set(m['truth'])==set(H),'world domain')
    for p in P:
        need(set(p['responses'])==set(H) and all(isinstance(rs,list) and rs for rs in p['responses'].values()),'missing response set')
        need(type(p['cost']) is int and p['cost']>0,'probe cost')
    return digest(m)

def compile_model(m):
    H=m['worlds'];O=[o['id'] for o in m['obligations']];full=(1<<len(H))-1
    pos={o:sum(1<<i for i,h in enumerate(H) if m['truth'][h][o]) for o in O}
    @lru_cache(None)
    def unknown(K):
        return sum(1<<i for i,o in enumerate(O) if K&pos[o] and K&~pos[o])
    R={}
    for p in m['probes']:
        cells={}
        for i,h in enumerate(H):
            for y in p['responses'][h]:cells[atom(y)]=cells.get(atom(y),0)|(1<<i)
        key=tuple(sorted(set(cells.values())))
        if key not in R or (p['cost'],p['id'])<(R[key]['cost'],R[key]['id']):R[key]=p
    reps={p['id']:(p,key) for key,p in R.items()}
    return H,O,full,unknown,reps

def solve(m,max_budget=2):
    bind=validate(m);H,O,root,U,reps=compile_model(m)
    if len(H)>18 or len(O)>12 or len(reps)>300:
        return {'binding':bind,'status':'UNKNOWN_REFERENCE_LIMIT'}
    def names(q):return [o for i,o in enumerate(O) if q&(1<<i)]
    def render(A):return [names(a) for a in A]
    @lru_cache(None)
    def actions(K):
        # Group exact possible successor-set families ignoring output naming
        # after conditioning; useful on large source point candidates.
        out={}
        for id,(p,R) in reps.items():
            q=tuple(sorted({r&K for r in R if r&K}))
            if K in q:continue
            if q not in out or (p['cost'],id)<out[q]:out[q]=(p['cost'],id)
        return tuple((x[0],x[1],q) for q,x in sorted(out.items()))
    # Worst minimum cost to ensure that EVERY specified obligation is resolved.
    # Target canonicalization discards already known obligations.
    @lru_cache(None)
    def V(K,T0):
        T=T0&U(K)
        if T!=T0:return V(K,T)
        if not T:return (0,None)
        vals=[]
        for fee,id,qs in actions(K):
            cc=[V(Q,T)[0] for Q in qs]
            if None not in cc:vals.append((fee+max(cc),id))
        return min(vals) if vals else (None,None)
    def tree(K,T):
        v,id=V(K,T);need(v is not None,'no strategy')
        if id is None:return {'stop':names(U(K))}
        p=reps[id][0];cells={}
        for i,h in enumerate(H):
            if (K>>i)&1:
                for y in p['responses'][h]:cells[atom(y)]=cells.get(atom(y),0)|(1<<i)
        return {'probe':id,'on':{y:tree(q,T) for y,q in sorted(cells.items())}}
    # Compute all target sets including ones resolved at root. Report exact
    # minimum costs but avoid choosing an arbitrary utility over obligations.
    Tfull=(1<<len(O))-1
    target=[{'target':names(T),'worst_cost':V(root,T)[0]} for T in range(Tfull+1)]
    budget_front={}
    for b in (0,1,2,3,4,8):
        good=[T for T in range(Tfull+1) if (v:=V(root,T)[0]) is not None and v<=b]
        maximal=normalize_masks(good)
        budget_front[str(b)]={'maximal_guaranteed_resolved_sets':[names(z) for z in maximal]}
    # Full one-step frontier in the poset of worst unresolved sets.
    first=[]
    for id,(p,R) in reps.items():
        A=normalize_masks(U(Q) for Q in R);un=0
        for a in A:un|=a
        first.append({'probe':id,'cost':p['cost'],'worst_masks':A,'guaranteed_mask':Tfull&~un})
    # Equivalent profiles grouped; direct dominance with cost.
    grouped={}
    for x in first:grouped.setdefault((x['cost'],x['worst_masks']),[]).append(x['probe'])
    nd=[]
    for (fee,A),ids in grouped.items():
        dominated=any(c<=fee and at_least(B,A) and (c<fee or not at_least(A,B)) for c,B in grouped)
        if not dominated:
            ids.sort();rep=ids[0];u=0
            for a in A:u|=a
            nd.append({'cost':fee,'worst_unresolved_sets':render(A),'guaranteed_resolved':names(Tfull&~u),
                       'strict_progress_any_label':U(root) not in A,'representative_probe':rep,'equivalent_profile_probes':ids})
    nd.sort(key=lambda x:(x['cost'],atom(x['worst_unresolved_sets']),x['representative_probe']))
    # Strong response-information preorder for safe adaptive substitution:
    # p reply cell is contained in a valid q reply cell, and p costs no more.
    dominated_multi=[]
    for qid,(q,Q) in reps.items():
        for pid,(p,P) in reps.items():
            if pid==qid or p['cost']>q['cost']:continue
            if all(any(a&b==a for b in Q) for a in P):
                if p['cost']<q['cost'] or not all(any(a&b==a for b in P) for a in Q):
                    dominated_multi.append({'dominated':qid,'substitutable_by':pid});break
    # General antichain of adverse unresolved sets after adaptive budget.
    # This retains branch-dependent resolved identities instead of requiring
    # a fixed target across all outcomes. Finite exponential output by design.
    work=[0]
    @lru_cache(None)
    def forest(K,b):
        S={(U(K),)}
        for fee,id,qs in actions(K):
            if fee>b:continue
            for combo in product(*(forest(Q,b-fee) for Q in qs)):
                work[0]+=1
                if work[0]>120_000:raise RuntimeError('profile frontier bound')
                S.add(normalize_masks(z for A in combo for z in A))
            if len(S)>12000:raise RuntimeError('profile frontier storage cap')
            S=set(antichains(S))
        return tuple(sorted(S))
    a_front={}
    for b in range(max_budget+1):
        try:a_front[str(b)]={'status':'EXACT_WITHIN_FAMILY','nondominated_adverse_profiles':[render(A) for A in forest(root,b)]}
        except RuntimeError:a_front[str(b)]={'status':'UNKNOWN_FRONTIER_RESOURCE_CAP'}
    allt=V(root,Tfull)[0]
    return {'binding':bind,'status':'FINITE_FAMILY_PROFILE','initial_unknown':names(U(root)),
            'target_costs':target,'guaranteed_set_frontiers':budget_front,
            'full_resolution_cost':allt,'full_resolution_tree':tree(root,Tfull) if allt is not None else None,
            'one_step_antichain_frontier':nd,'safe_adaptive_substitutions':dominated_multi,
            'budget_adverse_profile_frontiers':a_front,'distinct_probe_response_partitions':len(reps),
            'scope':'all labels are within the declared candidate family, no probability or arbitrary weighted score'}

def independent(m,c):
    """Independent finite exact set solver and policy checker, no producer
    bitset routines. Completeness is relative to source candidate family."""
    need(c['binding']==validate(m),'stale profile binding')
    H=set(m['worlds']);O={o['id'] for o in m['obligations']};P={p['id']:p for p in m['probes']};K0=frozenset(H)
    def un(K):return frozenset(o for o in O if len({m['truth'][h][o] for h in K})>1)
    @lru_cache(None)
    def child(K,id):
        d={}
        for h in K:
            for v in P[id]['responses'][h]:d.setdefault(atom(v),set()).add(h)
        return {q:frozenset(x) for q,x in d.items()}
    def partition_id(ch):return tuple(sorted({tuple(sorted(v)) for v in ch.values()}))
    named={}
    for id,p in P.items():
        z=partition_id(child(K0,id))
        if z not in named or (p['cost'],id)<(P[named[z]]['cost'],named[z]):named[z]=id
    @lru_cache(None)
    def opts(K):
        seen={}
        for id in named.values():
            ch=child(K,id)
            if K in ch.values():continue
            t=partition_id(ch);fee=P[id]['cost'];seen[t]=min(seen.get(t,fee),fee)
        return tuple((fee,[frozenset(z) for z in t]) for t,fee in seen.items())
    @lru_cache(None)
    def mincost(K,T):
        need(T<=O,'unknown target obligation')
        if not T&un(K):return 0
        if T&un(K)!=T:return mincost(K,T&un(K))
        possible=[]
        for c,B in opts(K):
            vals=[mincost(X,T) for X in B]
            if None not in vals:possible.append(c+max(vals))
        return min(possible) if possible else None
    def replay(t,K,T):
        if 'stop'in t:
            need(set(t['stop'])==un(K) and not T&un(K),'unresolved target stop');return 0
        ch=child(K,t['probe']);need(set(ch)==set(t['on']) and K not in ch.values(),'incomplete response branch')
        return P[t['probe']]['cost']+max(replay(t['on'][v],B,T) for v,B in ch.items())
    need(set(c['initial_unknown'])==un(K0) and c['distinct_probe_response_partitions']==len(named),'profile identity')
    table={frozenset(z['target']):z['worst_cost'] for z in c['target_costs']}
    alltargets=[frozenset(o) for o in __import__('logic').powerset(O)]
    need(set(table)==set(alltargets) and all(v==mincost(K0,t) for t,v in table.items()),'target budget incorrect')
    for b,fr in c['guaranteed_set_frontiers'].items():
        G={T for T,v in table.items() if v is not None and v<=int(b)}
        good={x for x in G if not any(x<y for y in G)}
        need({frozenset(z) for z in fr['maximal_guaranteed_resolved_sets']}==good,'incomplete guaranteed-set Pareto frontier')
    total=mincost(K0,frozenset(O))
    need(total==c['full_resolution_cost'],'wrong full resolution cost')
    if total is not None:need(replay(c['full_resolution_tree'],K0,frozenset(O))==total,'wrong full-resolution plan')
    else:need(c['full_resolution_tree'] is None,'false complete plan')
    # Independently reconstruct exact root adverse antichains and compare
    # all nondominated options, not only the producer's selected items.
    def maxsets(xs):
        S=set(xs);return frozenset(x for x in S if not any(x<y for y in S))
    def le(A,B):return all(any(x<=y for y in B) for x in A)
    groups={}
    for id in named.values():
        A=maxsets(un(v) for v in child(K0,id).values());groups.setdefault((P[id]['cost'],A),[]).append(id)
    expected={(w,A) for (w,A) in groups if not any(f<=w and le(B,A) and (f<w or not le(A,B)) for f,B in groups)}
    found=set()
    for item in c['one_step_antichain_frontier']:
        A=frozenset(frozenset(x) for x in item['worst_unresolved_sets']);w=item['cost'];k=(w,A)
        need(k in expected and k not in found and item['equivalent_profile_probes']==sorted(groups[k])
             and item['representative_probe']==min(groups[k]) and set(item['guaranteed_resolved'])==O-set().union(*A)
             and item['strict_progress_any_label']==(un(K0) not in A),'first-probe Pareto or guarantee drift')
        found.add(k)
    need(found==expected,'first-probe options omitted')
    # Independently verify response-simulation substitutions (not just unresolved counts).
    for t in c['safe_adaptive_substitutions']:
        p=P[t['substitutable_by']];q=P[t['dominated']]
        need(p['cost']<=q['cost'] and all(any(A<=B for B in child(K0,q['id']).values()) for A in child(K0,p['id']).values()),'bad response simulation')
    def maximal(xs):
        S=set(xs);return frozenset(x for x in S if not any(x<y for y in S))
    def better(A,B):return all(any(a<=b for b in B) for a in A)
    @lru_cache(None)
    def front(K,b):
        ans={frozenset([un(K)])}
        for fee,cs in opts(K):
            if fee>b:continue
            for work in product(*(front(X,b-fee) for X in cs)):
                ans.add(maximal(x for f in work for x in f))
        return frozenset(A for A in ans if not any(B!=A and better(B,A) for B in ans))
    for b,x in c['budget_adverse_profile_frontiers'].items():
        if x['status']!='EXACT_WITHIN_FAMILY':continue
        claimed=frozenset(frozenset(frozenset(x) for x in a) for a in x['nondominated_adverse_profiles'])
        need(claimed==front(K0,int(b)),'adverse profile Pareto frontier incomplete')
    return {'independent_target_subproblems':mincost.cache_info().currsize,'independent_antichain_subproblems':front.cache_info().currsize}

def snapshot(m,K):
    H=set(m['worlds']);need(K and set(K)<=H,'nonempty supported candidate set required')
    out={}
    for o in m['obligations']:
        i=o['id'];yes=sorted(h for h in K if m['truth'][h][i]);no=sorted(h for h in K if not m['truth'][h][i])
        out[i]={'question':o.get('question',i),'qualification':'within declared candidate family only',
                'possible_truth_values':([False] if no else [])+([True] if yes else []),
                'true_support':yes,'false_support':no,
                'state':'UNKNOWN_WITH_CONFLICTING_CANDIDATES' if yes and no else 'TRUE_IN_FAMILY' if yes else 'FALSE_IN_FAMILY'}
    return out

def update(m,K,id,response,qualified):
    before=snapshot(m,K)
    if not qualified:return {'state':'UNQUALIFIED_OBSERVATION_NO_UPDATE','remaining_worlds':sorted(K),'profile':before}
    p=next(p for p in m['probes'] if p['id']==id)
    E={h for h in K if atom(response) in {atom(v) for v in p['responses'][h]}}
    if not E:
        return {'state':'CANDIDATE_FAMILY_OR_EFFECT_QUALIFICATION_FAILED','old_worlds':sorted(K),
                'profile':before,'note':'do not treat empty candidate set as vacuous evaluation'}
    after=snapshot(m,E)
    need(all(set(x['possible_truth_values'])<=set(before[i]['possible_truth_values']) for i,x in after.items()),'truth set evidence not monotone')
    return {'state':'QUALIFIED_CONDITIONAL_EVIDENCE','remaining_worlds':sorted(E),'profile':after}

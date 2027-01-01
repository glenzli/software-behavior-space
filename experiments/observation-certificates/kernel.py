"""Tiny independent certificates: finite decision table and belief game.
No application/source-level completeness claim. Python stdlib only."""
import itertools, json
from functools import lru_cache
from pathlib import Path

def powerset(xs):
    xs=tuple(xs)
    return [frozenset(c) for n in range(len(xs)+1) for c in itertools.combinations(xs,n)]

A=('a','b','c')
S=('1','2','3','4')
D={'1':set('a'),'2':set('ab'),'3':set('b'),'4':set('c')}
F={'left':('0','0','1','0'), 'right':('0','1','1','1'),
   'four':('0','0','0','1'), 'constant':('0','0','0','0')}
cost={'left':1,'right':1,'four':2,'constant':1}
F={f:dict(zip(S,vals)) for f,vals in F.items()}

def admissible(block):
    return set.intersection(set(A),*(D[s] for s in block))

def separates(f,block):
    return len({F[f][s] for s in block})>1

def partition(features):
    blocks={}
    for s in S:
        blocks.setdefault(tuple(F[f][s] for f in sorted(features)),set()).add(s)
    return list(blocks.values())

def full_cores():
    cores=[]
    for b in powerset(S):
        if b and not admissible(b) and all(admissible(b-{s}) for s in b):
            cores.append(b)
    return cores

def feature_certificate():
    cores=[]; rounds=0
    # Lazy core generation: choose min-cost hitting set of known cores, then validate.
    # A complete finite search for this toy replaces a real SAT/ILP optimizer.
    while True:
        rounds+=1
        opts=[x for x in powerset(F) if all(any(separates(f,c) for f in x) for c in cores)]
        x=min(opts,key=lambda x:(sum(cost[f] for f in x),len(x),sorted(x)))
        bad=next((b for b in partition(x) if not admissible(b)),None)
        if bad is None: break
        core=set(bad)
        for s in sorted(bad):
            if not admissible(core-{s}): core.remove(s)
        cores.append(frozenset(core))
    return {'features':sorted(x),'cost':sum(cost[f] for f in x),
            'cores':[sorted(c) for c in cores],
            'policy':[{'states':sorted(b),'action':sorted(admissible(b))[0]} for b in partition(x)],
            'rounds':rounds}

def check_feature(cert):
    # Separate small checker: validates exact coverage, action safety, lower bound.
    x=cert['features']
    assert len(x)==len(set(x)) and set(x)<=set(F)
    assert cert['cost']==sum(cost[f] for f in x)
    got=[]
    for p in cert['policy']:
        b=frozenset(p['states']); assert b and b<=set(S)
        assert p['action'] in A and all(p['action'] in D[s] for s in b)
        got.append(b)
    assert len(got)==len(set(got)) and set(got)=={frozenset(b) for b in partition(x)}
    for core in cert['cores']:
        c=frozenset(core); assert c and c<=set(S)
        # Each action eliminated by at least one actual state in core.
        assert all(any(a not in D[s] for s in c) for a in A)
        assert all(admissible(c-{s}) for s in c) # only because claiming minimal
        assert any(separates(f,c) for f in x)
    # Proof of optimal cost can rely on incomplete cores: if *any* less costly
    # feature set must miss a valid core, no actual policy can cost less.
    for y in powerset(F):
        if sum(cost[f] for f in y)<cert['cost']:
            assert any(not any(separates(f,c) for f in y) for c in cert['cores'])
    return True

def direct_feature():
    # No core search: enumerate observation tuples and every possible action assignment.
    good=[]
    for x in powerset(F):
        keys=sorted({tuple(F[f][s] for f in sorted(x)) for s in S})
        for actions in itertools.product(A,repeat=len(keys)):
            policy=dict(zip(keys,actions))
            if all(policy[tuple(F[f][s] for f in sorted(x))] in D[s] for s in S):
                good.append((sum(cost[f] for f in x),tuple(sorted(x))));break
    return sorted(good)

# Pending commit toy semantics. A=old definitively aborted/fenced, P=old
# still has publish capability and no commit; Q=one durable receipt AND old
# still publish-capable; C=one durable receipt and no prior publish capability,
# D=two or more publishes (unsafe sink), G=confirmed one durable publication.
# P and Q differ exactly by the receipt bit, C and Q are observationally identical.
ST={'A','P','Q','C','D','G'}
OBS={'A':'absent','P':'absent','Q':'present','C':'present','D':'violation','G':'confirmed'}
BASE={
 'probe': {'A':{'A'},'P':{'P','A','C'},'Q':{'Q','C','D'},'C':{'C'}},
 'retry': {'A':{'C'},'P':{'C','Q','D'},'Q':{'D'},'C':{'D'}},
 'confirm': {'C':{'G'}},
}
FENCE={'A':{'A'},'P':{'A','C'},'Q':{'C','D'},'C':{'C'}}
# Different *design*: every writer participates in atomic receipt semantics;
# no bypass action. Q is not a legal state because receipt fences future
# publication capability even if worker still running. D is an unsafe sink
# excluded by this declared protocol's transitions (not a theorem about app).
DEDUP={'A':{'C'},'P':{'C'},'C':{'C'}}
DEDUP_TABLE={'probe':{'A':{'A'},'P':{'P','A','C'},'C':{'C'}},'dedup':DEDUP,'confirm':{'C':{'G'}}}
# Independent event-level concrete semantics: the quotient table above is not
# generated from this function. Each microstate represents count, ability of
# the single prior worker to publish, and visible confirmation. Event traces
# enumerate old abort/commit before and after the selected action, including
# the scheduler choice to leave it pending.
CONCRETE={
 'A':(0,False,False),'P':(0,True,False),
 'Q':(1,True,False),'C':(1,False,False),
 'D':(2,False,False),'G':(1,False,True),
}
def collapse(c):
    n,cap,ack=c
    if n>=2:return 'D'
    return next(s for s,v in CONCRETE.items() if v==c)
def old_events(c,atomic):
    n,cap,ack=c
    yield ('delay',c)
    if cap:
        yield ('old_abort',(n,False,ack))
        yield ('old_publish',(n+int(not atomic or n==0),False,ack))
def micro_transitions(state,action,atomic):
    c=CONCRETE[state]
    if state in ('D','G') or (atomic and state=='Q'):return None
    if action=='confirm' and state!='C':return None
    if action=='retry' and atomic:return None
    if action=='dedup' and not atomic:return None
    out=[]
    for e,prior in old_events(c,atomic):
        n,cap,ack=prior
        if n>=2:
            out.append(((e,'unsafe'), 'D'));continue
        if action=='probe':mid=prior
        elif action=='retry':mid=(n+1,cap,ack)
        elif action=='fence':mid=(n,False,ack)
        elif action=='dedup':mid=(max(n,1),False,ack)
        elif action=='confirm':mid=(n,cap,True)
        else:raise AssertionError(action)
        if mid[0]>=2:
            out.append(((e,action,'unsafe'),'D'));continue
        for f,post in old_events(mid,atomic):
            out.append(((e,action,f),collapse(post)))
    return out
def concrete_table_check(table,mode):
    actions={'plain':{'probe','retry','confirm'},'atomic_fence':{'probe','retry','confirm','fence'},
             'atomic_dedup':{'probe','dedup','confirm'}}[mode]
    assert set(table)==actions, 'declared action set mismatch'
    atomic=mode=='atomic_dedup'
    checks=0;paths=0;witnesses={}
    for action,row in table.items():
        for state in sorted(ST):
            concrete=micro_transitions(state,action,atomic)
            expected=None if concrete is None else {t for _,t in concrete}
            # Check both inclusion directions, including absence of enabled edge.
            assert row.get(state)==expected,(state,action,row.get(state),expected)
            checks+=1
            if concrete:
                paths+=len(concrete)
                for trace,t in concrete:
                    if t=='D':witnesses.setdefault(state+':'+action,list(trace))
    return {'edge_rows_checked':checks,'micro_paths_checked':paths,'unsafe_witnesses':witnesses}
INIT=frozenset({'A','P'})
BAD={'D'}; GOAL={'G'}

def successors(table,b,act):
    if not b or any(s not in table[act] for s in b): return None
    by={}
    for s in b:
        for t in table[act][s]:
            by.setdefault(OBS[t],set()).add(t)
    return {o:frozenset(x) for o,x in by.items()}

def universe(table):
    # full observation-compatible nonempty beliefs, not arbitrary impossible mixes
    states=set().union(*(set(row)|set().union(*row.values()) for row in table.values()))
    return {b for b in powerset(sorted(states)) if b and len({OBS[s] for s in b})==1}

def fixed_point(table):
    U=universe(table)
    ranks={b:0 for b in U if b<=GOAL}
    rules={}
    while True:
        nxt={}
        for b in sorted(U-set(ranks),key=lambda b:tuple(sorted(b))):
            if b&BAD: continue
            for act in sorted(table):
                succ=successors(table,b,act)
                if succ is not None and all(c in ranks for c in succ.values()):
                    nxt[b]=(act,1+max(ranks[c] for c in succ.values()),succ);break
        if not nxt: break
        for b,(act,r,succ) in nxt.items():
            ranks[b]=r; rules[b]=(act,succ)
    winning=INIT in ranks
    if winning:
        needed={INIT};todo=[INIT];records=[]
        while todo:
            b=todo.pop()
            if b<=GOAL:
                records.append({'belief':sorted(b),'rank':0,'terminal':True});continue
            act,succ=rules[b]
            records.append({'belief':sorted(b),'rank':ranks[b],'action':act,'successors':{o:sorted(c) for o,c in succ.items()}})
            for c in succ.values():
                if c not in needed: needed.add(c);todo.append(c)
        return {'verdict':'wins','start':sorted(INIT),'nodes':records}
    # Non-goal trap, includes unsafe sinks. Each universally enabled action
    # has at least one observation successor in trap.
    lose=U-set(ranks)
    return {'verdict':'loses','start':sorted(INIT),'trap':[sorted(b) for b in sorted(lose,key=lambda b:tuple(sorted(b)))]}

def check_game(table,cert):
    U=universe(table)
    assert frozenset(cert['start'])==INIT
    if cert['verdict']=='wins':
        rows={frozenset(p['belief']):p for p in cert['nodes']}
        assert len(rows)==len(cert['nodes']) and INIT in rows and set(rows)<=U
        for b,p in rows.items():
            assert not b&BAD
            r=p['rank']; assert type(r) is int and 0<=r<=len(U)
            if b<=GOAL:
                assert r==0 and p.get('terminal') is True; continue
            assert r>0 and p['action'] in table
            exact=successors(table,b,p['action']);assert exact is not None
            claimed={o:frozenset(c) for o,c in p['successors'].items()}
            # Missing possible observation is never allowed.
            assert claimed==exact
            assert all(c in rows and rows[c]['rank']<r for c in exact.values())
        return True
    assert cert['verdict']=='loses'
    L={frozenset(b) for b in cert['trap']}
    assert INIT in L and L<=U and len(L)==len(cert['trap']) and all(not b<=GOAL for b in L)
    for b in L:
        if b&BAD: continue
        for act in table:
            exact=successors(table,b,act)
            if exact is not None:
                assert any(c in L for c in exact.values())
    return True

def direct_game(table):
    # Independent explicit history-tree semantics: recursively enumerate action
    # choices and every next observed group. Bounded horizon <= # beliefs is
    # complete for finite guaranteed reachability (rank theorem).
    @lru_cache(None)
    def can(states,steps):
        if any(s in BAD for s in states):return False
        if all(s in GOAL for s in states):return True
        if steps==0:return False
        for model in table.values():
            if any(s not in model for s in states):continue
            edges=[(s,t) for s in states for t in model[s]]
            labels={OBS[t] for _,t in edges}
            if all(can(tuple(sorted({t for _,t in edges if OBS[t]==o})),steps-1) for o in labels):
                return True
        return False
    for depth in range(len(universe(table))+1):
        if can(tuple(sorted(INIT)),depth):return depth
    return None

# Separate source interfaces may have identical individual marginals but
# compose differently. Exact witness checker binds one shared identity.
def compose(R,T):
    return {(a,b) for a,i in R for j,b in T if i==j}
def compose_coarse(R,T,q):
    return {(a,b) for a,i in R for j,b in T if q[i]==q[j]}
def check_join_witness(R,T,w):
    a,i,b=w
    assert (a,i) in R and (i,b) in T
    return True
def correlation_test():
    R={(0,0),(1,1)}
    correct={(0,0),(1,1)}
    inverted={(0,1),(1,0)}
    q={0:0,1:0}
    exact=compose(R,correct); coarse=compose_coarse(R,correct,q)
    bad=coarse-exact
    assert exact=={(0,0),(1,1)} and bad=={(0,1),(1,0)}
    assert compose(R,inverted)=={(0,1),(1,0)}
    assert ({i for i,b in correct},{b for i,b in correct})==({i for i,b in inverted},{b for i,b in inverted})
    assert check_join_witness(R,correct,(0,0,0))
    assert check_join_witness(R,inverted,(0,0,1))
    assert rejected(lambda x:check_join_witness(R,correct,x),(0,0,1))
    assert rejected(lambda x:check_join_witness(R,correct,x),(0,1,1))
    return {'exact_correct':sorted(exact),'coarse_spurious':sorted(bad),'exact_inverted':sorted(compose(R,inverted)),
            'identical_interface_marginals':True,'forged_join_witnesses_rejected':2}

def clone(o):return json.loads(json.dumps(o))

def rejected(check, forged):
    try: check(forged)
    except (AssertionError, KeyError, TypeError, ValueError):return True
    raise AssertionError('forged certificate accepted')

def run():
    feat=feature_certificate(); assert check_feature(feat)
    direct=direct_feature();assert direct[0][0]==feat['cost']
    # independent check every known core vs direct truth classification of all subsets
    allcores=full_cores(); assert all(
        (all(any(separates(f,c) for f in x) for c in allcores) ==
          any(set(x)==set(y) for _,y in direct)) for x in powerset(F))
    f_bad=clone(feat);f_bad['policy'][0]['action']='wrong'
    f_core=clone(feat);f_core['cores'][0]=['2']
    f_claim=clone(feat);f_claim['cost']=0
    assert all(rejected(check_feature,v) for v in [f_bad,f_core,f_claim])
    tables={'plain':BASE,'atomic_fence':BASE|{'fence':FENCE},'atomic_dedup':DEDUP_TABLE}
    outcomes={}
    for name,t in tables.items():
        cert=fixed_point(t);assert check_game(t,cert)
        depth=direct_game(t);assert (depth is not None)==(cert['verdict']=='wins')
        if cert['verdict']=='wins':
            start=next(n for n in cert['nodes'] if set(n['belief'])==set(INIT))
            assert start['rank']==depth
        outcomes[name]={'certificate':cert,'direct_minimum_guaranteed_depth':depth,'belief_count':len(universe(t)),
                        'concrete_translation':concrete_table_check(t,name)}
    assert outcomes['plain']['certificate']['verdict']=='loses'
    assert outcomes['atomic_fence']['direct_minimum_guaranteed_depth']==3
    assert outcomes['atomic_dedup']['direct_minimum_guaranteed_depth']==2
    # Reject omitted observation (false universal), forged winning rank, false losing claim.
    c=clone(outcomes['atomic_fence']['certificate']); node=next(n for n in c['nodes'] if set(n['belief'])==set(INIT)); node['successors'].pop('present')
    assert rejected(lambda x:check_game(tables['atomic_fence'],x),c)
    c=clone(outcomes['atomic_dedup']['certificate']); next(n for n in c['nodes'] if set(n['belief'])==set(INIT))['rank']=1
    assert rejected(lambda x:check_game(tables['atomic_dedup'],x),c)
    c=clone(outcomes['plain']['certificate']);assert rejected(lambda x:check_game(tables['atomic_fence'],x),c)
    # Forged table omits concrete late-pending Q; event-level inclusion detects unsoundness.
    badtable={a:{s:set(ts) for s,ts in row.items()} for a,row in BASE.items()};badtable['retry']['P'].discard('Q')
    assert rejected(lambda x:concrete_table_check(x,'plain'),badtable)
    assert rejected(lambda x:concrete_table_check(x,'atomic_fence'),BASE)
    # Explicit native-level (here declared micro-event oracle) unsafe witness.
    assert (('delay','retry','old_publish'),'D') in micro_transitions('P','retry',False)
    assert all(t!='D' for _,t in micro_transitions('P','dedup',True))
    return {'scope':'finite declared model only, no application reachability/completeness claim',
      'one_step':{'certificate':feat,'all_minimal_cores':[sorted(c) for c in allcores],
                  'direct_feasible_feature_sets':[[n,list(x)] for n,x in direct],
                  'compared_feature_sets':len(powerset(F))},
      'belief_game':outcomes,
      'correlation':correlation_test(),'negative_certificate_tests':10,
      'no_runtime_comparison_claim':True}

if __name__=='__main__':
    result=run(); print(json.dumps(result,indent=2))

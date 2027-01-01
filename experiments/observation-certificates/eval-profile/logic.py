"""Mathematical partial profiles on qualified finite semantic universes."""
from itertools import product,combinations
from hashlib import sha256
import json

def need(v,m):
    if not v:raise ValueError(m)
def atom(x):return json.dumps(x,sort_keys=True,separators=(',',':'),allow_nan=False)
def digest(x):return sha256(atom(x).encode()).hexdigest()

def powerset(S):
    q=sorted(S)
    return [frozenset(c) for n in range(len(q)+1) for c in combinations(q,n)]

def truth(H,kind,region):
    if kind=='all-exclude':return not bool(set(H)&set(region))
    if kind=='some-in':return bool(set(H)&set(region))
    raise ValueError('unknown quantifier')

def interval_truth(L,U,kind,B):
    need(set(L)<=set(U),'wrong evidence polarity')
    val=({True} if not set(U)&set(B) else {False} if set(L)&set(B) else {False,True})
    need(kind in ('all-exclude','some-in'),'unknown quantifier')
    return val if kind=='all-exclude' else {not b for b in val}

def compatible(a,b):
    # A context key includes typed source denotation, cut, owner/identity,
    # actual domain interpretation, environment and quantifier semantics.
    return a['context']==b['context'] and a['kind']==b['kind']

def implies(a,b):
    if not compatible(a,b):return 'INCOMPARABLE_WITHOUT_BRIDGE'
    A=set(a['region']);B=set(b['region'])
    # True(a) implies True(b); for false verdict transfer reverse direction.
    return (B<=A) if a['kind']=='all-exclude' else (A<=B)

def partition_lifting(S,coarse,fine):
    if set(coarse)!=set(S) or set(fine)!=set(S):return False
    m={}
    for s in S:
        p=fine[s]
        if p in m and m[p]!=coarse[s]:return False
        m[p]=coarse[s]
    return True
def policy(S,A,q):
    c={}
    for s in S:c.setdefault(q[s],[]).append(s)
    return all(set.intersection(*(set(A[s]) for s in K)) for K in c.values())

def closed_factors(requirements):
    """Typed simultaneous invariant rely; each factor has ANDed step
    obligations, with ORed locally verified alternative premise sets."""
    K=set(requirements);rounds=[]
    for i,obs in requirements.items():
        need(all(all(set(a)<=K for a in opts) for opts in obs),'unbound rely')
    while True:
        bad=sorted(i for i in K if any(not any(set(alt)<=K for alt in choices) for choices in requirements[i]))
        if not bad:return sorted(K),rounds
        K-=set(bad);rounds.append(bad)

def grounded_facts(requirements,primitives):
    # Ordinary derivation of facts (not simultaneous state induction) uses
    # least fixpoint. A cycle of unsupported facts has no proof.
    K=set(primitives)
    while True:
        new=K|{i for i,alts in requirements.items() if any(set(a)<=K for a in alts)}
        if new==K:return sorted(K)
        K=new

def exhaustive():
    S=set(range(4));T=powerset(S);cnt=0;mon=0;impl=0;split=0
    for U in T:
        for L in powerset(U):
            candidates=[frozenset(L|H) for H in powerset(U-L)]
            for B in T:
                for k in ('all-exclude','some-in'):
                    v=interval_truth(L,U,k,B);need(v=={truth(H,k,B) for H in candidates},'interval oracle')
                    cnt+=1
                    for L2 in [L]+[L|{x} for x in U-L]:
                        for U2 in [U]+[U-{x} for x in U-L2]:
                            need(interval_truth(L2,U2,k,B)<=v,'evidence monotonicity');mon+=1
    ctx={'semantic_universe':'fixed explicit trace labels','source':'same','cut':'same'}
    for B,A in product(T,repeat=2):
        for k in ('all-exclude','some-in'):
            a={'context':ctx,'kind':k,'region':A};b={'context':ctx,'kind':k,'region':B}
            need(implies(a,b)==all(not truth(H,k,A) or truth(H,k,B) for H in T),'bad-region implication theorem')
            impl+=1
        # Region union is valid decomposition irrespective of overlap.
        for H in T:
            need(truth(H,'all-exclude',A|B)==(truth(H,'all-exclude',A) and truth(H,'all-exclude',B)),'all decomposition')
            need(truth(H,'some-in',A|B)==(truth(H,'some-in',A) or truth(H,'some-in',B)),'some decomposition')
            split+=1
    # Fine observation strategy theorem: all partitions represented by
    # all label maps on 3 concrete worlds (includes redundant renamings).
    W=[0,1,2];maps=[dict(zip(W,z)) for z in product(range(3),repeat=3)]
    actions=[frozenset(x) for x in powerset(['a','b'])];lift=0
    for c,f in product(maps,repeat=2):
        if not partition_lifting(W,c,f):continue
        for p in product(actions,repeat=3):
            A=dict(zip(W,p));need(not policy(W,A,c) or policy(W,A,f),'fine observation not monotone');lift+=1
    return {'exact_interval_profiles':cnt,'nested_evidence_refinements':mon,'quantifier_implications':impl,'domain_splits':split,'policy_lifting_tests':lift}

def controls():
    X=[0,1];A={0:{'a'},1:{'b'}};q={0:'same',1:'same'}
    need(policy([0],A,q) and policy([1],A,q) and not policy(X,A,q),'global observational collision')
    # Coarse verification of universal requirement need not imply stricter
    # new predicate over a larger observation alphabet.
    Bweak={1};Bstrong={1,2};H={2}
    need(truth(H,'all-exclude',Bweak) and not truth(H,'all-exclude',Bstrong),'strong requirement example')
    a={'context':{'source':'a','cut':'before'},'kind':'all-exclude','region':['0']}
    b={'context':{'source':'a','cut':'after'},'kind':'all-exclude','region':['0']}
    need(implies(a,b)=='INCOMPARABLE_WITHOUT_BRIDGE','cross-cut transfer')
    # Controller observation refinement gives strategy, not automatically
    # same hard read budget when hardware/API prices differ.
    need(policy(X,A,{0:'0',1:'1'}),'fine strategy')
    # In abstract MAY-only samples an exclusion was proved, then proof
    # was withdrawn: old upper domain empty vs expanded domain with unknown.
    need(interval_truth([],[], 'all-exclude',{0})=={True} and interval_truth([],[0],'all-exclude',{0})=={True,False},'evidence withdrawal')
    # Genuine joint-state induction vs ordinary logical proof cycle.
    fixed={'A':[[['B']]],'B':[[['A']]]}
    K,_=closed_factors(fixed);need(K==['A','B'] and grounded_facts({'A':[['B']],'B':[['A']]},[])==[],'ordinary proof cycle')
    d={'A':[[['B'],[]]],'B':[[]]};need(closed_factors(d)[0]==['A'],'an alternate independent proof not used')
    d0={'A':[[['B']]],'B':[[]]};need(closed_factors(d0)[0]==[],'broken rely')
    # Refining one property can shrink the evaluable *closed set*, while
    # prior proof of a different independent property stays valid.
    x={'local1':[[[]]],'local2':[[[]]]};y={'local1':[[]],'local2':[[[]]]}
    need(closed_factors(x)[0]==['local1','local2'] and closed_factors(y)[0]==['local2'],'selective withdrawal')
    return {'domain_split_hidden_membership_not_uniform_policy':True,
            'weak_pass_does_not_imply_strong_pass':True,
            'different_cut_same_names':'INCOMPARABLE_WITHOUT_BRIDGE',
            'fine_information_not_same_budget':{'fine_feasible':True,'forced_fine_read_cost':2,'budget':1,'within_budget':False},
            'withdrawal_can_reopen_unknown':True,'ordinary_fact_cycle_is_not_invariant_induction':True,
            'alternative_independent_proof_survives_rely_loss':True,'selective_proof_withdrawal':True}

def observation_truth(S,G,q):
    need(set(q)==set(S),'incomplete observation map')
    fibers={}
    for s in S:fibers.setdefault(q[s],set()).add(s)
    certain={v for v,W in fibers.items() if W<=set(G)}
    possible={v for v,W in fibers.items() if W&set(G)}
    return {'must_accept':certain,'may_accept':possible,'exactly_observable':certain==possible}

def semantic_bridge(Hold,Hnew,Aold,Anew,f):
    """Controlled exact finite trace-level transfer of universal acceptable sets.
    Source simulation proofs (design.py) can establish the image premise."""
    need(set(f)==set(Hnew),'missing actual map')
    image={f[h] for h in Hnew}
    forward=image<=set(Hold)
    property_reflection=all(h in Anew or f[h] not in Aold for h in Hnew)
    old_safe=set(Hold)<=set(Aold);new_safe=set(Hnew)<=set(Anew)
    transferred=old_safe and forward and property_reflection
    need(not transferred or new_safe,'invalid transfer')
    return {'forward_image_inclusion':forward,'property_reflection':property_reflection,'old_safe':old_safe,
            'new_safe_direct':new_safe,'transferred':transferred}

def granularity_controls():
    # Same observation on equal coarse labels can conceal fine property.
    q={0:'return',1:'return'};s=observation_truth([0,1],{0},q)
    need(not s['exactly_observable'] and s['must_accept']==set() and s['may_accept']=={'return'},'mixed observation fiber')
    # Independent source scopes: pruning an old bad trace can remove all
    # old counterexamples. Forward simulation transfers positives in its
    # direction, not arbitrary lower witnesses in reverse.
    removed=semantic_bridge([0,1],[2],{0},{2},{2:0});need(not removed['old_safe'] and removed['new_safe_direct'] and removed['forward_image_inclusion'],'nonreflected old lower')
    b=semantic_bridge([0],[2],{0},set(),{2:0});need(b['forward_image_inclusion'] and not b['property_reflection'] and not b['transferred'],'fine requirement not preserved')
    c=semantic_bridge([0],[2],{0},{2},{2:0});need(c['transferred'],'valid scope bridge')
    # Same controller action choices of three worlds admit two incomparable
    # sufficient observations. Combined coarse join isn't sufficient.
    A={0:{'a'},1:{'a','b'},2:{'b'}}
    x={0:0,1:0,2:1};y={0:0,1:1,2:1};z={0:0,1:0,2:0}
    need(policy([0,1,2],A,x) and policy([0,1,2],A,y) and not policy([0,1,2],A,z),'least observation falsely exists')
    n=0
    for maps in product(range(2),repeat=4):
        q=dict(enumerate(maps));S=set(q)
        for G in powerset(S):
            a=observation_truth(S,G,q)
            rep={x for x in S if q[x] in a['must_accept']};maybe={x for x in S if q[x] in a['may_accept']}
            need(rep<=G<=maybe and a['exactly_observable']==(rep==G==maybe),'observation polarity')
            n+=1
    return {'same_coarse_return_mixed_fine_effect':{'must_accept':[],'may_accept':['return'],'predicate_observable':False},
            'old_lower_bad_removed_by_new_refinement':removed,
            'forward_alone_not_property_reflection':b,'qualified_positive_transfer':c,
            'two_incomparable_sufficient_one_field_projections':True,'saturation_controls':n}

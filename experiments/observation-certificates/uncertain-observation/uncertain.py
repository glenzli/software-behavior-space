"""Bounds and query-specific observation margins over finite source models."""
from pathlib import Path
import hashlib,sys,itertools,collections,functools
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
PIN='710acd58213fa54268b882a1a980a82f9077d5d127a49e7471a0b939a5c699a8'
matches=[p.parent for p in ARCH.glob('*/SHA256SUMS') if hashlib.sha256(p.read_bytes()).hexdigest()==PIN]
BASE=matches[0] if len(matches)==1 else Path('/tmp/sbs-multi-query.fd7ogO3c')
if hashlib.sha256((BASE/'SHA256SUMS').read_bytes()).hexdigest()!=PIN:raise ValueError('prior multi-query pin')
for line in (BASE/'SHA256SUMS').read_text().splitlines():
    h,f=line.split()
    if hashlib.sha256((BASE/f).read_bytes()).hexdigest()!=h:raise ValueError('prior file drift '+f)
sys.path.insert(0,str(BASE))
import quotients as Q
from quotients import need,digest,atom,query,graph,distance_profile,verify_distance,reverse_distance
R=Q.R;prev=Q.prev

def region(c,U,L,HL):
    """U contains actual hidden state, L known attainable observation-class
    representatives (not identification of the actual hidden state).
    HL: all-state lower evidence is qualified for each member of this set."""
    U=set(U);L=set(L);HL=set(HL);H=c['H'];d=c['distance']
    need(L<=U<=set(d['upper']) and HL<=set(d['lower']),'observation region outside scope')
    if not U:return {'status':'INCONSISTENT_OBSERVATION','upper_count':0,'lower_attainable_count':0}
    p=min(d['upper'][s] for s in U);q=min((d['lower'][s] for s in L&HL),default=H+1)
    need(p<=q,'upper/lower region bounds')
    maxlower=max(d['lower'][s] if s in HL else H+1 for s in U)
    # Site with min known possible witness refutes UNIVERSAL across the
    # region. Max lower bounds the actual hidden point's earliest bad-path
    # existence; it does not imply every nondeterministic trajectory fails.
    return {'status':'QUALIFIED_REGION','upper_count':len(U),'lower_attainable_count':len(L),
       'earliest_upper_possible_bad':p,'earliest_known_candidate_lower_bad':q,'actual_hidden_state_distance_interval':[p,maxlower],
       'certified_all_compatible_safe_through':p-1 if p<=H else H,
       'all_compatible_states_have_lower_bad_by':maxlower if maxlower<=H else None,
       'actual_hidden_unknown_horizon_count':maxlower-p,
       'upper_bad_candidate':min((s for s in U if d['upper'][s]==p),default=None) if p<=H else None,
       'known_attainable_bad_candidate':min((s for s in L&HL if d['lower'][s]==q),default=None) if q<=H else None,
       'readout_pairs':sorted({(d['upper'][s],d['lower'][s] if s in HL else H+1) for s in U}),
       'H_plus_1_sentinel':H+1}

def metric(x,y,kind):
    if kind=='int':
        need(type(x)is int and type(y)is int,'integer metric domain');return abs(x-y)
    if kind=='discrete':return int(atom(x)!=atom(y))
    raise ValueError('undeclared metric')

def discrepancies(features,center,kinds):
    need(set(center)==set(kinds) and all(set(center)<=set(v) for v in features.values()),'metric feature domain')
    keys=sorted(center)
    D={s:tuple(metric(v[k],center[k],kinds[k]) for k in keys) for s,v in features.items()}
    return keys,D

def box(D,r):
    need(all(type(x)is int and x>=0 for x in r),'integer closed radius')
    need(all(len(v)==len(r) for v in D.values()),'radius shape')
    return {s for s,v in D.items() if all(a<=b for a,b in zip(v,r))}

def antichain(vectors):
    out=[]
    for x in sorted(set(map(tuple,vectors)),key=lambda z:(sum(z),z)):
        if not any(all(a<=b for a,b in zip(y,x)) for y in out):out.append(x)
    return out
def boundary(c,features,center,kinds,h,L,HL,target_pair=None):
    keys,D=discrepancies(features,center,kinds);d=c['distance'];H=c['H'];need(0<=h<=H,'horizon domain')
    U=set(features);L=set(L)&U;HL=set(HL)&U
    B={s for s in U if d['upper'][s]<=h};W={s for s in L&HL if d['lower'][s]<=h}
    def front(S):return [list(v) for v in antichain([D[s] for s in S])]
    def rad(S):return min((max(D[s],default=0) for s in S),default=None)
    out={'feature_keys':keys,'metric_kinds':kinds,'observed_center':center,'query_horizon':h,'feasibility_threshold_Linf':rad(U),
         'first_possible_bad_Linf':rad(B),'first_known_candidate_bad_Linf':rad(W),'possible_bad_radius_antichain':front(B),'known_candidate_bad_radius_antichain':front(W),
         'metric_interpretation':'L_infinity of declared coordinate distances (unit integer abs or categorical 0/1); closed integer boxes; no interpolation'}
    if target_pair is not None:
        M={s for s in U if (d['upper'][s],d['lower'][s] if s in HL else H+1)!=tuple(target_pair)}
        out['target_readout_pair']=target_pair;out['first_different_pair_Linf']=rad(M);out['different_pair_radius_antichain']=front(M)
    return out,D

def verify_box(c,D,h,L,HL,f):
    """Independent finite grid check of minimal bad threshold vectors."""
    keys=f['feature_keys'];R=[max((v[i] for v in D.values()),default=0)+1 for i in range(len(keys))];n=0
    for r in itertools.product(*(range(x+1) for x in R)):
        U=box(D,r);p=region(c,U,set(L)&U,HL)
        if not U:continue
        may=any(all(a<=b for a,b in zip(v,r)) for v in f['possible_bad_radius_antichain'])
        lo=any(all(a<=b for a,b in zip(v,r)) for v in f['known_candidate_bad_radius_antichain'])
        need(may==(p['earliest_upper_possible_bad']<=h) and lo==(p['earliest_known_candidate_lower_bad']<=h),'box threshold oracle')
        n+=1
    return n

def observable_choices(c,U,HL,probes,B,L=()):
    """Set-valued measurement response supports. Worst-case minimize the
    unresolved horizon width of the actual hidden state's shortest bad path.
    Width counts integer horizons between lower/upper capped distances."""
    U=frozenset(U);HL=set(HL);L=set(L);H=c['H'];D=c['distance']
    need(L<=U,'lower attainable measurement domain')
    for p in probes:
        need(all(set(v)<=set(p['response_support'][s]) for s,v in p.get('lower_response_support',{}).items()),'lower measurement outside upper')
    need(U and all(p['cost']>0 and set(p['response_support'])==set(U) and all(x for x in p['response_support'].values()) for p in probes),'measurement support/cost')
    def width(K):return max(D['lower'][s] if s in HL else H+1 for s in K)-min(D['upper'][s] for s in K)
    def outcomes(K,p):
        A=collections.defaultdict(set)
        for s in K:
            for y in p['response_support'][s]:A[y].add(s)
        return {k:frozenset(v) for k,v in sorted(A.items())}
    # Structural unknown at the actual point remains even perfect sensing.
    lb=max((D['lower'][s] if s in HL else H+1)-D['upper'][s] for s in U)
    @functools.lru_cache(None)
    def V(K,b):
        out=(width(K),0,'')
        for p in probes:
            if p['cost']>b:continue
            S=outcomes(K,p);z=[V(x,b-p['cost']) for x in S.values()]
            v=(max(x[0] for x in z),p['cost']+max(x[1] for x in z),p['id'])
            if v<out:out=v
        return out
    def plan(K,b):
        w,cost,id=V(K,b);o={'candidate_count':len(K),'worst_width':w,'worst_cost':cost,'scope_hash':digest(sorted(K))}
        if not id:return o
        p=next(p for p in probes if p['id']==id);o['probe']=id
        o['responses']={r:plan(x,b-p['cost']) for r,x in outcomes(K,p).items()};return o
    # Independent threshold game recurrence using direct candidate set
    # evaluation; tests attainability of a given integer width.
    @functools.lru_cache(None)
    def win(K,b,t):
        if width(K)<=t:return True
        return any(p['cost']<=b and all(win(x,b-p['cost'],t) for x in outcomes(K,p).values()) for p in probes)
    value=V(U,B)[0];need(value>=lb and win(U,B,value) and (value==0 or not win(U,B,value-1)),'budget threshold oracle')
    # Worst guaranteed safety horizon cannot improve over all possible
    # measurements; report exact outcome regions for decision support.
    one={}
    for p in probes:
        A=outcomes(U,p);one[p['id']]={'worst_width':max(width(x) for x in A.values()),'outcomes':{r:region(c,x,{s for s in x&L if r in p.get('lower_response_support',{}).get(s,[])},HL) for r,x in A.items()},
          'worst_earliest_upper':min(min(D['upper'][s] for s in x) for x in A.values())}
        need(one[p['id']]['worst_earliest_upper']==min(D['upper'][s] for s in U),'measuring cannot eliminate real possible state')
    return {'budget':B,'initial_width':width(U),'best_worst_width':value,'irreducible_structural_width_lower':lb,
       'strategy':plan(U,B),'one_measurement':one,'decision_states':V.cache_info().currsize}

def separations(c,U,HL,probes):
    """Exact nonadaptive resolution for fixed joint PRODUCT outcome support.
    For each pair with distinct exact capped distance readout, selected
    fields must have at least one disjoint response support."""
    U=sorted(U);d=c['distance'];H=c['H'];HL=set(HL)
    if any(s not in HL or d['lower'][s]!=d['upper'][s] for s in U):
        return {'status':'STRUCTURAL_UNKNOWN_CANNOT_RESOLVE_BY_STATE_OBSERVATION'}
    clauses=set()
    for s,t in itertools.combinations(U,2):
        if d['upper'][s]==d['upper'][t]:continue
        q=frozenset(p['id'] for p in probes if set(p['response_support'][s]).isdisjoint(p['response_support'][t]));clauses.add(q)
    M=R.transversals(clauses)
    return {'status':'EXACT' if M else 'NO_RESOLUTION_IN_ADMITTED_PRODUCT_MEASUREMENT_LIBRARY',
            'minimal_observer_sets':[sorted(x) for x in M],'distinct_pair_clauses':[sorted(x) for x in R.mins(clauses)]}

def image(g,U,k,at_most=True):
    """Project stale last-known state set through qualified model transitions,
    exact or bounded number of represented steps; no interpolated dynamics."""
    E=collections.defaultdict(set)
    for s,a,t in g['edges']:E[s].add(t)
    q=set(U);z=set(U)
    for _ in range(k):
        q={t for s in q for t in E[s]};z|=q
    return z if at_most else q

def witness(q,c,s,p):
    if s is None:return None
    d=c['distance'][p];H=c['H'];x=s;W=[s];A=[]
    if d[s]==H+1:return None
    for _ in range(d[s]):
        e=next((v for v in q[p]['edges'] if v[0]==x and d[v[2]]==d[x]-1),None)
        need(e is not None,'no constructive decreasing witness');A.append(e[1]);x=e[2];W.append(x)
    need(x in q[p]['bad'],'witness did not hit bad')
    return {'polarity':p,'states':W,'actions':A,'scope':'candidate model path; not identification of actual hidden state'}

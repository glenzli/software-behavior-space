"""Distinct-word thresholds over an explicitly qualified finite label relation."""
from itertools import product
from collections import Counter,deque
from math import factorial
from dataclasses import dataclass
from ..feedback.runtime import digest,canonical
from ..obligation.machine import need
from ..monitor_histogram import support
from . import power

MAX_K=3
MAX_EXPANSIONS=50000


def _partition(xs):
    ids={};return tuple(ids.setdefault(x,len(ids)) for x in xs)


def _product(g,r,history=False,allowed_states=None):
    ids,edges,_=support.prepare(g);states=g['states'];actions=g['actions']
    # Keep BLOCKED/UNKNOWN explicit in attempted transfer; no dropped branch.
    targets={ids[s]:{a:[i for i in range(len(states)) if edges[s][a]&(1<<i)] for a in actions} for s in states}
    need(len(g['initial'])**r<=power.MAX_WIDTH,'TRANSFER_PRODUCT_BUDGET')
    init=list(product((ids[s] for s in g['initial']),repeat=r))
    start=[(u,_partition(u)) if history else u for u in init]
    seen=set(start);queue=deque(sorted(start));relation={};exp=0
    while queue:
        p=queue.popleft();u,part=p if history else (p,None);row=Counter()
        for a in actions:
            for v in product(*(targets[q][a] for q in u)):
                exp+=1;need(exp<=MAX_EXPANSIONS,'TRANSFER_EXPANSION_BUDGET')
                dest=(v,_partition(zip(part,v))) if history else v
                row[dest]=1 if history else row[dest]+1
                if dest not in seen:
                    need(len(seen)<power.MAX_WIDTH,'TRANSFER_PRODUCT_BUDGET')
                    seen.add(dest);queue.append(dest)
        relation[p]=row
    # First-moment can optionally retain a complete already-covered carrier;
    # source-aligned repairs must not compare different discovered carriers.
    nodes=sorted(seen) if allowed_states is None else allowed_states
    need(nodes==sorted(set(nodes)) and set(nodes)==seen,'TRANSFER_CARRIER_BINDING')
    places={s:i for i,s in enumerate(nodes)}
    base=[{places[t]:v for t,v in relation[s].items()} for s in nodes]
    initial={places[s]:1 for s in start}
    scope={'graphRef':digest(g),'arity':r,'kind':'PARTITION_HISTORY_BOOLEAN' if history else 'SYNCHRONIZED_LABEL_MOMENT',
           'carrier':[[list(u),list(p)] for u,p in nodes] if history else [list(u) for u in nodes],
           'initial':sorted(initial.items()),'alphabet':actions,'mode':g['mode']}
    return base,scope,initial,nodes


def _mask(g,F):
    need(type(F) is int and 0<=F<(1<<len(g['types'])),'TRANSFER_TERMINAL_MASK')
    # Unknown is an explicit outcome. A good terminal query cannot silently
    # count it as verified. The caller can separately request possible-mask
    # using a declared type predicate; no safety is inferred.
    return {i for i,s in enumerate(g['states']) if F&(1<<g['terminal'][s])}


def _term(g,nodes,F,history=False):
    allowed=_mask(g,F)
    if history:return {i for i,(u,p) in enumerate(nodes) if len(set(p))==len(u) and set(u)<=allowed}
    return {i for i,v in enumerate(nodes) if set(v)<=allowed}


def _evaluate(g,H,r,cap,F,receipt=None,history=False):
    base,scope,initial,nodes=_product(g,r,history)
    proof=power.build(base,scope,cap,H) if receipt is None else receipt
    verified=power.verify(base,scope,cap,H,proof)
    v,work=power.endpoint(verified,scope,initial,H,cap)
    final=_term(g,nodes,F,history)
    value=min(cap,sum(v.get(i,0) for i in final))
    return value,proof,verified,{**verified.work,**work,'carrierStates':len(nodes)}


@dataclass
class CheckedAmbiguity:
    """In-process validated endpoint set, not a standalone proof token."""
    graphRef:str
    H:int
    K:int
    nodes:list
    endpoints:dict
    proof:dict
    work:dict


def ambiguity(g,H,K,proof=None):
    need(type(K) is int and 1<=K<=MAX_K,'TRANSFER_QUERY_BUDGET')
    base,scope,initial,nodes=_product(g,K+1,True)
    p=power.build(base,scope,1,H) if proof is None else proof
    verified=power.verify(base,scope,1,H,p)
    ends,w=power.endpoint(verified,scope,initial,H,1)
    return CheckedAmbiguity(digest(g),H,K,nodes,ends,p,{**verified.work,**w,'carrierStates':len(nodes)})


def cap_holds(g,H,K,mask,checked):
    need(isinstance(checked,CheckedAmbiguity) and checked.graphRef==digest(g)
         and checked.H==H and checked.K==K,'TRANSFER_AMBIGUITY_REUSE_SCOPE')
    targets=_term(g,checked.nodes,mask,True)
    return not any(i in targets for i in checked.endpoints)


def _choose(M):
    K=len(M);st=[[0]*(K+1) for _ in range(K+1)];st[0][0]=1;S=[0]
    for r in range(1,K+1):
        for j in range(1,r+1):st[r][j]=st[r-1][j-1]+j*st[r-1][j]
        rem=M[r-1]-sum(st[r][j]*factorial(j)*S[j] for j in range(1,r))
        need(rem>=0 and rem%factorial(r)==0,'TRANSFER_MOMENT_INTEGRAL')
        S.append(rem//factorial(r))
    return S[1:]


def _proof(g,H,K,T,cap_mask,accept_mask,predicate_kind,submitted=None,capture=False,qualified=None):
    support.prepare(g)
    need(type(K) is int and 1<=K<=MAX_K and type(T) is int and 1<=T and T.bit_length()<=96,'TRANSFER_QUERY_BUDGET')
    power.limits(K*(T-1)+1,H)
    _mask(g,cap_mask);_mask(g,accept_mask)
    need(accept_mask&cap_mask==accept_mask,'TRANSFER_CAP_NOT_COVERING_PREDICATE')
    need(predicate_kind in ('KNOWN_TERMINAL_EXISTENCE','POSSIBLE_TERMINAL_EXISTENCE'),'TRANSFER_PREDICATE_KIND')
    blocked=g['blocked'];unknown=g['unknown']
    need(blocked is None or not accept_mask&(1<<g['terminal'][blocked]),'TRANSFER_BLOCKED_NOT_SUCCESS')
    need(predicate_kind=='POSSIBLE_TERMINAL_EXISTENCE' or unknown is None or not accept_mask&(1<<g['terminal'][unknown]),
         'TRANSFER_UNKNOWN_NOT_SUCCESS')
    bindings={'graphRef':digest(g),'H':H,'K':K,'T':T,'capMask':cap_mask,'acceptMask':accept_mask,
              'predicateKind':predicate_kind,'countedUnit':'DISTINCT_FIXED_LENGTH_LABEL_WORDS',
              'liveRuntime':'UNKNOWN','mayPromoteLive':False}
    if submitted is not None:
        need(type(submitted) is dict and set(submitted)=={'bindings','ambiguity','transfers','result'}
             and canonical(submitted['bindings'])==canonical(bindings),'TRANSFER_QUERY_BINDING')
    amb=submitted['ambiguity'] if submitted is not None else None
    qual=ambiguity(g,H,K,amb) if qualified is None else qualified
    good=cap_holds(g,H,K,cap_mask,qual)
    if amb is not None:need(canonical(amb)==canonical(qual.proof),'TRANSFER_AMBIGUITY_PROOF_MISMATCH')
    amb=qual.proof;first=None
    result={'ambiguityWork':qual.work,'ambiguityProved':good,'scope':'EXACT_HORIZON_AND_CAP_MASK'}
    # Violated candidate is not an assertion of impossibility. A different
    # cap might work. No threshold certificate issued on this path.
    if not good:
        result.update(decision='UNKNOWN',reason='AMBIGUITY_CAP_REFUTED')
        out={'bindings':bindings,'ambiguity':amb,'transfers':[],'result':result}
    else:
        transfers=[];known=[];costs=[];expected=submitted['transfers'] if submitted is not None else None
        if expected is not None:need(type(expected) is list and 1<=len(expected)<=K,'TRANSFER_MOMENT_LENGTH')
        cap=K*(T-1)+1
        P,p,first,w=_evaluate(g,H,1,cap,accept_mask,expected[0] if expected is not None else None)
        transfers.append(p);known.append(P);costs.append(w)
        result.update(P_or_cap=P,pathCap=cap)
        if P==cap:result.update(decision='YES',reason='PATH_MULTIPLICITY_LOWER_BOUND')
        elif P<T:result.update(decision='NO',reason='PATH_COUNT_UPPER_BOUND')
        else:
            for r in range(2,K+1):
                lim=K**(r-1)*P+1
                if expected is not None:need(len(expected)>=r,'TRANSFER_MOMENT_LENGTH')
                m,p,_,w=_evaluate(g,H,r,lim,accept_mask,expected[r-1] if expected is not None else None)
                need(m<lim,'TRANSFER_MOMENT_UNEXPECTED_SATURATION')
                known.append(m);transfers.append(p);costs.append(w)
            S=_choose(known);N=sum(v if i%2==0 else -v for i,v in enumerate(S))
            need(0<=N<=P,'TRANSFER_DISTINCT_COUNT_INVALID')
            result.update(decision='YES' if N>=T else 'NO',reason='EXACT_BOUNDED_AMBIGUITY',
                          moments=known,binomialMoments=S,exactDistinct=N)
        result['momentWork']=costs
        out={'bindings':bindings,'ambiguity':amb,'transfers':transfers,'result':result}
    if submitted is not None:need(canonical(out)==canonical(submitted),'TRANSFER_RESULT_MISMATCH')
    return (out,first,qual) if capture else out


def issue(g,H,K,T,cap_mask,accept_mask,predicate_kind='KNOWN_TERMINAL_EXISTENCE'):
    return _proof(g,H,K,T,cap_mask,accept_mask,predicate_kind)


def check(g,H,K,T,cap_mask,accept_mask,receipt,predicate_kind='KNOWN_TERMINAL_EXISTENCE'):
    return _proof(g,H,K,T,cap_mask,accept_mask,predicate_kind,receipt)['result']

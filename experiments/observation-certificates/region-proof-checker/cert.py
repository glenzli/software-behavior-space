"""Independent normalized-region distance proof checker; no solver/BFS.
This is a private interface prototype, not source lowering or production code.
Infinity is JSON null. Fine rows have fixed admitted ordered actions;
missing source edges must have been normalized to typed unknown upstream.
"""
import hashlib,json
T=('bad','unknown')
def digest(x):return hashlib.sha256(json.dumps(x,sort_keys=True,separators=(',',':')).encode()).hexdigest()
def need(b,m):
    if not b:raise ValueError(m)
def token(e,q):
    if e['kind']=='pass':return ('pass',q[e['to']])
    return (e['kind'],0)
def cap(x):
    need(x is None or (type(x) is int and x>=1),'rank type')
    return float('inf') if x is None else x
def ncheck(graph):
    need(set(graph)=={'identity','actions','rows'},'normalized schema')
    a=graph['actions'];rows=graph['rows'];n=len(rows)
    need(isinstance(graph['identity'],str) and graph['identity'] and a and len(set(a))==len(a) and n>0,'domain')
    for i,row in enumerate(rows):
        need(len(row)==len(a),'missing normalized edge')
        for e in row:
            need(type(e) is dict and e.get('kind') in ('pass','bad','unknown'),'typed edge')
            if e['kind']=='pass':need(set(e)=={'kind','to'} and type(e['to']) is int and 0<=e['to']<n,'destination')
            else:need(set(e)=={'kind'},'terminal no successor')
    return n
def partition(graph,q):
    n=ncheck(graph)
    need(len(q)==n and all(type(k) is int and k>=0 for k in q),'partition')
    s=set(q);need(s==set(range(len(s))),'nonempty onto blocks')
    return len(s)
def profiles(graph,q):
    m=partition(graph,q)
    # Full exact multiset of distinct token profiles retained for
    # incremental antichain maintenance; canonical ordering.
    p=[{} for _ in range(m)]
    for i,r in enumerate(graph['rows']):
        v=tuple(sorted(set(token(e,q) for e in r)))
        p[q[i]][v]=p[q[i]].get(v,0)+1
    return p
def summary(graph,q):
    ps=profiles(graph,q);out=[]
    for block,p in enumerate(ps):
        subsets={v:frozenset(v) for v in p}
        minimal=[v for v in sorted(p) if not any(subsets[w]<subsets[v] for w in p)]
        union=sorted(set(t for v in p for t in v))
        need(minimal and union,'nonempty exact profile summary')
        out.append({'block':block,'population':sum(p.values()),'may':[list(t) for t in union],
                    'minimal_profiles':[[list(t) for t in v] for v in minimal],
                    'profile_counts':[{'tokens':[list(t) for t in v],'count':p[v]} for v in sorted(p)]})
    return {'schema':'SBS.DistanceProfileSummary.1','normalized_graph_sha256':digest(graph),'partition_sha256':digest(q),'blocks':out}
def check_summary(graph,q,claimed):
    # Untrusted receipt: derive exact token profiles from source-qualified
    # normalized fine graph, no shortest path algorithm.
    need(claimed==summary(graph,q),'summary source/profile mismatch')
    return digest(claimed)
def check_ranks(s,ranks):
    """Only valid for independently qualified/identity-bound summary.
    Validates lower and upper potential constraints, not solver output hash.
    Could permit safe over/under summaries; use exact canonical one here.
    """
    need(set(ranks)==set(T),'two terminal rank tables')
    m=len(s['blocks'])
    for t in T:
        r=ranks[t];need(set(r)=={'lower','upper'} and len(r['lower'])==len(r['upper'])==m,'complete rank table')
        L=list(map(cap,r['lower']));U=list(map(cap,r['upper']))
        need(all(x<=y for x,y in zip(L,U)),'inconsistent interval')
        for c,block in enumerate(s['blocks']):
            # Lower: all possible outgoing tokens, independently qualified
            # exact may union (a superset could also suffice).
            for kind,k in block['may']:
                if kind==t:need(L[c]<=1,f'lower direct terminal {t}:{c}')
                elif kind=='pass':need(L[c]<=1+L[k],f'lower continuation {t}:{c}->{k}')
            # Upper: every inclusion-minimal profile intersects good tokens.
            # Every actual row's token set contains one such profile.
            minimal=block['minimal_profiles'];need(minimal and block['population']>0,'nonempty coverage')
            if U[c]==float('inf'):continue
            for p in minimal:
                need(any((kind==t) or (kind=='pass' and U[k]+1<=U[c]) for kind,k in p),f'upper no descent {t}:{c}')
    return {'authority':'EXACT_DISTANCE_PAIR' if all(ranks[t]['lower']==ranks[t]['upper'] for t in T) else 'BOUNDED_DISTANCE_PAIR',
            'rank_sha256':digest(ranks),'summary_sha256':digest(s)}
def check_certificate(graph,q,s,ranks):
    sh=check_summary(graph,q,s)
    result=check_ranks(s,ranks);need(sh==result['summary_sha256'],'summary binding')
    return result
def first_actions(graph,q,ranks):
    # Fine IDs/order/provenance remain upstream. Compute exact canonical
    # first actions only when ranks close; no graph search.
    need(all(ranks[t]['lower']==ranks[t]['upper'] for t in T),'exact ranks required')
    out=[]
    for i,row in enumerate(graph['rows']):
        c=q[i];a={}
        for t in T:
            D=ranks[t]['lower'];d=D[c]
            if d is None:a[t]=None;continue
            match=[j for j,e in enumerate(row) if (e['kind']==t and d==1) or (e['kind']=='pass' and D[q[e['to']]] is not None and D[q[e['to']]]+1==d)]
            need(match,'missing canonical witness')
            a[t]=graph['actions'][match[0]]
        out.append(a)
    return out
def changed_profiles(old,new,q):
    # Used only with same exact vertex mapping and action order, source
    # qualification/version linkage supplied by caller. Fine normalized
    # graph check must already have been performed for changed source.
    need(len(old['rows'])==len(new['rows'])==len(q) and old['actions']==new['actions'],'scope change requires fresh certificate')
    ncheck(old);ncheck(new)
    changes=[]
    for i,(a,b) in enumerate(zip(old['rows'],new['rows'])):
        oldp=sorted(set(token(e,q) for e in a));newp=sorted(set(token(e,q) for e in b))
        if oldp!=newp:
            changes.append({'row':i,'block':q[i],'removed':sorted(set(oldp)-set(newp)),'added':sorted(set(newp)-set(oldp))})
    return changes
def updated_rank_obligations(old,new,q,ranks,old_summary):
    # Demonstration of the local mathematical obligations under fixed q
    # and fixed ranks. Assumes old proof accepted (checked here for test),
    # checks every changed profile precisely; unchanged profiles retain
    # their prior proof. This test discovers deltas by full comparison;
    # real source adapter could supply independently qualified deltas.
    check_certificate(old,q,old_summary,ranks)
    changes=changed_profiles(old,new,q)
    failures=[];lower=0;upper=0
    for ch in changes:
        c=ch['block'];i=ch['row']
        profile=set(token(e,q) for e in new['rows'][i])
        for t in T:
            L=list(map(cap,ranks[t]['lower']));U=list(map(cap,ranks[t]['upper']))
            # Removed tokens cannot break lower potential; only new tokens.
            for kind,k in ch['added']:
                if kind==t:
                    lower+=1
                    if not L[c]<=1:failures.append({'row':i,'type':'lower','terminal':t,'token':[kind,k]})
                elif kind=='pass':
                    lower+=1
                    if not L[c]<=1+L[k]:failures.append({'row':i,'type':'lower','terminal':t,'token':[kind,k]})
            # Finite upper: new row profile must still have good descent.
            if U[c]!=float('inf'):
                upper+=1
                if not any(kind==t or (kind=='pass' and U[k]+1<=U[c]) for kind,k in profile):
                    failures.append({'row':i,'type':'upper','terminal':t})
    return {'old_rank_reusable':not failures,'changed_profiles':changes,'lower_new_constraints':lower,'upper_affected_rows':upper,'failed':failures}

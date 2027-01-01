"""Private finite-prefix proof contract prototype, not current region schema.
Explicit stop/admitted mask/remaining budget, source event monitor tags
separate from execution outcome. No graph search or source execution.
"""
from cert import need
T=('bad','unknown')
EVENT='sticky'
def classify_step(step):
    """Qualified ordered event prefix. No inference of post-state from
    monitoring tag; outside this declared synthetic event monitor, a
    different requirement may produce a different terminal tag."""
    for e in step['journal']:
        if e['kind']=='unqualified-prefix':return {'kind':'unknown'}
        need(e['kind']=='call' and set(e)=={'kind','name','outcome'},'journal event schema')
        if e['name']==EVENT and e['outcome']=='ok':return {'kind':'bad'}
    outcome=step['outcome']
    if outcome in ('normal-live','caught-exception-live'):
        if not step.get('qualified_post'):return {'kind':'unknown'}
        need(type(step.get('target')) is str,'qualified live successor')
        return {'kind':'pass','target':step['target']}
    if outcome=='known-stop':
        need('target' not in step,'stop cannot return live successor')
        return {'kind':'stop'}
    need(outcome=='unknown','source outcome')
    return {'kind':'unknown'}
def normalize_layers(graph):
    # Canonical action order and explicit admit list by node.
    order=graph['actions'];need(order and len(set(order))==len(order),'action order')
    rows=graph['rows'];keys=[(r['state'],r['remaining']) for r in rows]
    need(len(keys)==len(set(keys)) and keys,'unique layered nodes')
    index={k:i for i,k in enumerate(keys)}
    normalized=[]
    for row in rows:
        state,r=row['state'],row['remaining'];need(type(r) is int and 0<=r<=graph['maxDepth'],'depth domain')
        admit=row['admitted'];need(len(set(admit))==len(admit) and all(a in order for a in admit),'admissibility')
        need(admit==[a for a in order if a in set(admit)],'canonical admitted ordering')
        if r==0:need(not admit and not row['evidence'],'depth zero has no action')
        edges={}
        for x in row['evidence']:
            a=x['action'];need(a in admit and a not in edges,'unadmitted or duplicate edge')
            e=x['edge'];need(e['kind'] in ('pass','bad','unknown','stop'),'edge type')
            if e['kind']=='pass':
                need(r>0 and set(e)=={'kind','target'},'pass depth/type')
                need((e['target'],r-1) in index,'live successor missing layer')
                q={'kind':'pass','to':index[(e['target'],r-1)]}
            else:
                need(set(e)=={'kind'},'terminal has no successor');q={'kind':e['kind']}
            edges[a]=q
        # Missing evidence for an *admitted* action is epistemic unknown.
        # Nonadmitted actions have no edge, unlike existing region schema.
        normalized.append([(a,edges.get(a,{'kind':'unknown'})) for a in admit])
    return keys,normalized
def validate(graph,ranks,first):
    keys,rows=normalize_layers(graph)
    need(set(ranks)==set(first)==set(T),'two independent terminals')
    n=len(rows)
    for t in T:
        D=ranks[t];F=first[t];need(len(D)==len(F)==n,'total per-start rank')
        for i,(_,r) in enumerate(keys):
            d=D[i];need(d is None or type(d) is int and 1<=d<=r,'rank must fit per-start remaining depth')
            if r==0:need(d is None and F[i] is None,'no future event at depth zero')
        cap=lambda v:float('inf') if v is None else v
        for i,row in enumerate(rows):
            d=cap(D[i]);cost=[]
            for a,e in row:
                z=1 if e['kind']==t else 1+cap(D[e['to']]) if e['kind']=='pass' else float('inf')
                need(d<=z,'lower potential false')
                cost.append((a,z))
            choice=next((a for a,z in cost if z==d and z!=float('inf')),None)
            if d!=float('inf'):need(choice is not None,'finite rank lacks descending witness')
            need(F[i]==choice,'canonical first witness')
    return keys
def report(graph,ranks,first,state,r,h,initial='clear'):
    keys=validate(graph,ranks,first);i=keys.index((state,r))
    need(initial in ('clear','bad-now','unknown-now') and type(h) is int and h>=0,'initial/horizon')
    if initial=='bad-now':return {'status':'INITIAL_VIOLATION','distance':0}
    if initial=='unknown-now':return {'status':'INITIAL_UNQUALIFIED','distance':0}
    b,u=ranks['bad'][i],ranks['unknown'][i]
    if h>r:
        # No exact verdict for larger horizon from prefix-only qualification.
        out={'status':'OUT_OF_SCOPE','qualified_remaining':r}
        if b is not None:out['known_bad_witness_in_qualified_prefix']=b
        elif u is not None:out['typed_unknown_in_qualified_prefix']=u
        else:out['safe_through_qualified_prefix_only']=r
        return out
    if b is not None and b<=h:return {'status':'bad','distance':b,'first':first['bad'][i]}
    if u is not None and u<=h:return {'status':'unknown','distance':u,'first':first['unknown'][i]}
    return {'status':'safe','qualified_horizon':h}

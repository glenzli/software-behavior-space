"""Signed deterministic labelled-word delta, not nondeterministic path counts."""
from ..obligation.machine import need
from ..environment.check import _arena
from ..feedback.runtime import digest,canonical


def automaton(model,masks):
    initial,_,actions,rows,_=_arena(model)
    need(type(masks) is dict and masks.keys()==rows.keys(),'WORD_MASK_COVERAGE')
    edges={}
    for s,allowed in masks.items():
        need(type(allowed) is list and len(allowed)==len(set(allowed)) and set(allowed)<=set(actions),'WORD_MASK_LABELS')
        edges[s]={}
        for a in allowed:
            edge=rows[s][a]
            need(edge['kind']=='pass','WORD_NOT_QUALIFIED_PASS')
            edges[s][a]=edge['to']
    return {'initial':initial,'actions':actions,'edges':edges}


def validate(a):
    need(type(a) is dict and set(a)=={'initial','actions','edges'},'WORD_AUTOMATON_FORMAT')
    actions,edges=a['actions'],a['edges']
    need(type(actions) is list and 0<len(actions)<=16 and all(type(x) is str and x for x in actions)
         and len(set(actions))==len(actions) and type(edges) is dict and 0<len(edges)<=64
         and all(type(s) is str and s for s in edges) and type(a['initial']) is str and a['initial'] in edges,'WORD_AUTOMATON_SCOPE')
    for s,row in edges.items():
        need(type(row) is dict and set(row)<=set(actions),'WORD_AUTOMATON_LABELS')
        need(all(type(target) is str and target in edges for target in row.values()),'WORD_NOT_DETERMINISTIC_TARGET')
    return edges


def _edges(a):return {(s,label,t) for s,row in a['edges'].items() for label,t in row.items()}


def delta(old,new,H):
    """Use old forward/backward counts, update new suffixes at dirty states.

    First changed label occurrence gives a set cardinality only for pure
    insertion. With mixed edits the signed delta is net cardinality, not
    added/removed word-set size, even if matrix entries cancel.
    """
    a,b=validate(old),validate(new)
    need(type(H) is int and 0<=H<=100,'WORD_DELTA_HORIZON')
    need(old['initial']==new['initial'] and old['actions']==new['actions'] and a.keys()==b.keys(),'WORD_DELTA_SCOPE')
    states=sorted(a);from_old,from_new=_edges(old),_edges(new)
    signed=[(s,l,t,-1) for s,l,t in sorted(from_old-from_new)]+[(s,l,t,1) for s,l,t in sorted(from_new-from_old)]
    dirty_sources={s for s,l,t,v in signed};prev_a={s:set() for s in states};prev_b={s:set() for s in states}
    for s in states:
        for t in a[s].values():prev_a[t].add(s)
        for t in b[s].values():prev_b[t].add(s)
    # Dense values over the fixed carrier, but forward only over enabled labels.
    prefix=[{s:int(s==old['initial']) for s in states}]
    suffix=[dict.fromkeys(states,1)];fresh_suffix=[dict.fromkeys(states,1)]
    layers=[];old_forward=old_backward=new_backward=new_reused=0
    for k in range(1,H+1):
        f=dict.fromkeys(states,0)
        for s in states:
            for t in a[s].values():f[t]+=prefix[-1][s];old_forward+=1
        prefix.append(f)
        old_s={s:sum(suffix[-1][t] for t in a[s].values()) for s in states}
        old_backward+=sum(map(len,a.values()))
        prior_delta={s for s in states if suffix[-1][s]!=fresh_suffix[-1][s]}
        dirty=dirty_sources|{p for t in prior_delta for p in prev_a[t]|prev_b[t]}
        new_s=dict(old_s)
        for s in dirty:new_s[s]=sum(fresh_suffix[-1][t] for t in b[s].values());new_backward+=len(b[s])
        new_reused+=len(states)-len(dirty)
        suffix.append(old_s);fresh_suffix.append(new_s)
        layers.append({'remaining':k,'dirtyStates':sorted(dirty),'changedValues':sorted(s for s in states if old_s[s]!=new_s[s]),
                       'recomputed':len(dirty),'reused':len(states)-len(dirty)})
    contributions=[]
    for t in range(H):
        terms=[{'from':s,'label':l,'to':v,'sign':sign,'prefix':prefix[t][s],'suffix':fresh_suffix[H-1-t][v],
                'contribution':sign*prefix[t][s]*fresh_suffix[H-1-t][v]} for s,l,v,sign in signed]
        contributions.append({'zeroBasedPrefixLength':t,'terms':terms,'sum':sum(term['contribution'] for term in terms)})
    root=old['initial'];old_count=sum(prefix[-1].values());new_count=fresh_suffix[-1][root];net=sum(x['sum'] for x in contributions)
    need(old_count==suffix[-1][root] and new_count-old_count==net,'WORD_TELESCOPING_MISMATCH')
    inserted_only=from_old<=from_new
    return {'H':H,'oldRef':digest(old),'newRef':digest(new),'oldCount':old_count,'newCount':new_count,'netDelta':net,
            'insertionOnly':inserted_only,'addedDistinctWords':net if inserted_only else None,
            'removedDistinctWords':0 if inserted_only else None,'signedLabelEdges':[list(e) for e in signed],
            'terms':contributions,'oldPrefix':prefix,'oldSuffix':suffix,'newSuffix':fresh_suffix,'suffixImpact':layers,
            'work':{'oldForwardLabelTerms':old_forward,'oldBackwardLabelTerms':old_backward,
                    'newBackwardLabelTerms':new_backward,'newRecomputedStateCells':sum(x['recomputed'] for x in layers),
                    'newReusedStateCells':new_reused,'signedDeltaTerms':H*len(signed)}}


def verify(old,new,H,receipt):
    """Check stored forward/suffix tables, impact partition, signed terms.

    This checker doesn't call delta() or independently enumerate words.
    Only dirty new suffix cells are evaluated against new outgoing labels.
    All old cells are checked; a receipt's unqualified cache is not authority.
    """
    a,b=validate(old),validate(new)
    need(type(H) is int and 0<=H<=100 and old['initial']==new['initial'] and old['actions']==new['actions'] and a.keys()==b.keys(),
         'WORD_DELTA_SCOPE')
    fields={'H','oldRef','newRef','oldCount','newCount','netDelta','insertionOnly','addedDistinctWords','removedDistinctWords',
            'signedLabelEdges','terms','oldPrefix','oldSuffix','newSuffix','suffixImpact','work'}
    need(type(receipt) is dict and set(receipt)==fields and type(receipt['H']) is int and receipt['H']==H and receipt['oldRef']==digest(old)
         and receipt['newRef']==digest(new),'WORD_DELTA_BINDING')
    states=sorted(a);root=old['initial'];ea,eb=_edges(old),_edges(new)
    signed=[(s,l,t,-1) for s,l,t in sorted(ea-eb)]+[(s,l,t,1) for s,l,t in sorted(eb-ea)]
    need(canonical(receipt['signedLabelEdges'])==canonical([list(e) for e in signed]),'WORD_SIGNED_LABEL_DIFF')
    p,u,v=(receipt[k] for k in ('oldPrefix','oldSuffix','newSuffix'))
    for table in (p,u,v):
        need(type(table) is list and len(table)==H+1 and all(type(row) is dict and set(row)==set(states)
             and all(type(n) is int and n>=0 for n in row.values()) for row in table),'WORD_COUNT_TABLE')
    need(p[0]=={s:int(s==root) for s in states} and u[0]==v[0]==dict.fromkeys(states,1),'WORD_COUNT_INITIAL')
    incoming={s:[] for s in states};pre={s:set() for s in states}
    for s,l,t in sorted(ea):incoming[t].append(s);pre[t].add(s)
    for s,l,t in sorted(eb):pre[t].add(s)
    changed_sources={s for s,l,t,d in signed};new_work=recomputed=reused=0
    need(type(receipt['suffixImpact']) is list and len(receipt['suffixImpact'])==H,'WORD_IMPACT_LENGTH')
    for k in range(1,H+1):
        for s in states:
            need(p[k][s]==sum(p[k-1][t] for t in incoming[s]) and u[k][s]==sum(u[k-1][t] for t in a[s].values()),
                 'WORD_OLD_COUNT_RECURRENCE')
        prev={s for s in states if u[k-1][s]!=v[k-1][s]}
        dirty=changed_sources|{s for t in prev for s in pre[t]}
        for s in states:
            if s in dirty:
                need(v[k][s]==sum(v[k-1][t] for t in b[s].values()),'WORD_NEW_COUNT_RECURRENCE');new_work+=len(b[s]);recomputed+=1
            else:
                need(v[k][s]==u[k][s],'WORD_UNSAFE_SUFFIX_REUSE');reused+=1
        expected={'remaining':k,'dirtyStates':sorted(dirty),'changedValues':sorted(s for s in states if u[k][s]!=v[k][s]),
                  'recomputed':len(dirty),'reused':len(states)-len(dirty)}
        need(canonical(receipt['suffixImpact'][k-1])==canonical(expected),'WORD_IMPACT_PARTITION')
    need(type(receipt['terms']) is list and len(receipt['terms'])==H,'WORD_DELTA_TERMS_LENGTH')
    net=0
    for k,item in enumerate(receipt['terms']):
        need(type(item) is dict and set(item)=={'zeroBasedPrefixLength','terms','sum'} and type(item['zeroBasedPrefixLength']) is int and item['zeroBasedPrefixLength']==k
             and type(item['terms']) is list and len(item['terms'])==len(signed),'WORD_DELTA_TERM_DOMAIN')
        subtotal=0
        for e,term in zip(signed,item['terms']):
            s,l,t,sign=e;x=p[k][s];y=v[H-1-k][t];amount=sign*x*y
            need(canonical(term)==canonical({'from':s,'label':l,'to':t,'sign':sign,'prefix':x,'suffix':y,'contribution':amount}),'WORD_DELTA_TERM')
            subtotal+=amount
        need(type(item['sum']) is int and item['sum']==subtotal,'WORD_DELTA_TERM_SUM');net+=subtotal
    oc=sum(p[-1].values());nc=v[-1][root];insertion=ea<=eb
    need(oc==u[-1][root] and nc-oc==net and all(type(receipt[z]) is int for z in ('oldCount','newCount','netDelta')) and receipt['oldCount']==oc and receipt['newCount']==nc and receipt['netDelta']==net,
         'WORD_DELTA_TOTAL')
    need(receipt['insertionOnly'] is insertion and canonical(receipt['addedDistinctWords'])==canonical(net if insertion else None)
         and canonical(receipt['removedDistinctWords'])==canonical(0 if insertion else None),'WORD_LANGUAGE_INCLUSION')
    need(canonical(receipt['work'])==canonical({'oldForwardLabelTerms':H*len(ea),'oldBackwardLabelTerms':H*len(ea),'newBackwardLabelTerms':new_work,
         'newRecomputedStateCells':recomputed,'newReusedStateCells':reused,'signedDeltaTerms':H*len(signed)}),'WORD_WORK_COUNTS')
    return True

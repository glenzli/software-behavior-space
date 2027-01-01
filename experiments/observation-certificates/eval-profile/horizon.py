"""Prefix safety horizon intervals from opposite reachable-witness polarities."""
from collections import deque
from logic import need,digest

def dist(E,I,B):
    todo=deque(sorted(I));prev={s:None for s in todo};d={s:0 for s in todo}
    first=None
    while todo:
        s=todo.popleft()
        if s in B and first is None:first=s
        for t in E[s]:
            if t not in prev:prev[t]=s;d[t]=d[s]+1;todo.append(t)
    if first is None:return None,[],d
    s=first;p=[]
    while s is not None:p.append(s);s=prev[s]
    return d[first],p[::-1],d

def solve(m):
    S=set(m['states']);I=m['initial'];B=m['bad'];E=m['edges']
    need(set(I['lo'])<=set(I['hi'])<=S and set(B['lo'])<=set(B['hi'])<=S,'region bounds')
    need(set(E['lo'])==set(E['hi'])==S and all(set(E['lo'][s])<=set(E['hi'][s])<=S for s in S),'transition bounds')
    dp,P,ur=dist(E['hi'],I['hi'],set(B['hi']));dm,L,lr=dist(E['lo'],I['lo'],set(B['lo']))
    need(dm is None or dp is not None and dp<=dm,'inconsistent horizon')
    return {'binding':digest(m),'shortest_possible_upper_bad':dp,'upper_candidate_path':P,
            'shortest_witnessed_lower_bad':dm,'lower_witness_path':L,
            'certified_all_sequences_safe_through_depth': 'unbounded-prefix-safety' if dp is None else dp-1,
            'upper_distance_certificate':ur,'lower_distance_certificate':lr,
            'unknown_horizons':None if dp is None or dp==dm else [dp,'unbounded' if dm is None else dm-1]}

def verify(m,c):
    need(c['binding']==digest(m),'stale horizon')
    for mode,p,d,b in [('hi',c['upper_candidate_path'],c['shortest_possible_upper_bad'],c['upper_distance_certificate']),
                       ('lo',c['lower_witness_path'],c['shortest_witnessed_lower_bad'],c['lower_distance_certificate'])]:
        I=set(m['initial'][mode]);B=set(m['bad'][mode]);E=m['edges'][mode];S=set(m['states'])
        # Independent shortest distance certificate: ranks are distance labels,
        # roots 0, every positive label has predecessor one smaller, all
        # outgoing edges reach a labeled node no later than parent+1.
        need(set(b)<=S and all(type(x)is int and x>=0 for x in b.values()) and {s for s,n in b.items() if n==0}==I,'distance initial/support')
        pred={s:[] for s in b}
        for s,n in b.items():
            for t in E[s]:
                need(t in b and b[t]<=n+1,'distance missing earlier reachable edge');pred[t].append(s)
        need(all(n==0 or any(b[t]==n-1 for t in pred[s]) for s,n in b.items()),'distance lacks lower construction')
        known=[n for s,n in b.items() if s in B];want=min(known) if known else None
        need(d==want,'incorrect possible/witness shortest length')
        if d is not None:
            need(len(p)==d+1 and p[0] in I and p[-1] in B and all(t in E[s] for s,t in zip(p,p[1:])),'joined prefix witness')
        else:need(p==[],'invented impossible path')
    dp=c['shortest_possible_upper_bad'];dl=c['shortest_witnessed_lower_bad']
    need(c['certified_all_sequences_safe_through_depth']==('unbounded-prefix-safety' if dp is None else dp-1),'bad safety horizon')
    need(c['unknown_horizons']==(None if dp is None or dp==dl else [dp,'unbounded' if dl is None else dl-1]),'bad unknown interval')
    return True

def bounded_story(N,unknown=True,virtual_fault=False):
    from cases import read
    prior=read('local-contracts/results.json');z=prior['cases']['story-original']
    need(set(z['evaluability']['joint_inductive_factor_ids'])=={'guard-held','native-reference-held','deferred-above-floor'},'source frame not closed')
    # New stated protocol horizon, not evidence real source changes after N.
    # Two known callbacks d3,d4 each preserve the exact frozen frame at every
    # pre-step. Beyond bound, an unqualified external writer is upper-only.
    S={};E={};I=['0:0'];B=[]
    last=N+1 if unknown or virtual_fault else N
    for t in range(last+1):
        for d in (0,3,4):
            s=f'{t}:{d}';S[s]={'step':t,'deferred_revision':d,'guard_and_ref_held':True};E[s]=[]
            if t<N:E[s]=[f'{t+1}:{max(d,k)}' for k in (3,4)]
    E={s:sorted(set(v)) for s,v in E.items()};H={s:list(v) for s,v in E.items()}
    if unknown or virtual_fault:
        S['bad']={'step':N+1,'guard_and_ref_held':False};B=['bad'];E['bad']=[];H['bad']=[]
        for d in (0,3,4):
            s=f'{N}:{d}';H[s]=[f'{N+1}:{d}','bad']
            if virtual_fault:E[s]=['bad'] # declared controlled fault, not observed App
    return {'scope':{'case':'storybook-guarded-prefix-'+str(N)+('-controlled-bad' if virtual_fault else '-unqualified-tail' if unknown else '-closed-finite'),
                   'source_model_digest':z['source_model_digest'],'condition':'first N calls only known matched-workspace publishing true callback, fixed owner plain data/revisions; no other effects',
                   'tail':'controlled known violating effect' if virtual_fault else 'unqualified writer may act after N' if unknown else 'driver explicitly stops',
                   'distinct_declared_callback_words_length_N':2**N,
                   'not_production_claim':True},
            'states':S,'initial':{'lo':I,'hi':I},'bad':{'lo':B if virtual_fault else [],'hi':B},'edges':{'lo':E,'hi':H}}

def unbounded_story():
    from cases import read
    z=read('local-contracts/results.json')['cases']['story-original']
    need({'guard-held','native-reference-held'}<=set(z['evaluability']['joint_inductive_factor_ids']),'source frame')
    S={str(d):{'deferred':d} for d in (0,3,4)}
    E={s:sorted({str(max(int(s),k)) for k in (3,4)}) for s in S}
    return {'scope':{'case':'storybook-unbounded-guarded-known-callbacks','source_model_digest':z['source_model_digest'],
            'condition':'all callbacks remain within proven same-owner publishing guarded frame, no other effect',
            'meaning':'safety for all finite prefixes, not all actual app actions or termination'},
            'states':S,'initial':{'lo':['0'],'hi':['0']},'bad':{'lo':[],'hi':[]},'edges':{'lo':E,'hi':E}}

def controls():
    return {'prefix-20':bounded_story(20),'prefix-100':bounded_story(100),
            'prefix-20-known-controlled-fault':bounded_story(20,virtual_fault=True),
            'all-admitted-source-frame-prefixes':unbounded_story()}

def paint_horizons():
    from design_cases import prior
    src=prior();out={}
    import refinement
    for wrong in (False,True):
        x,p=src.paint(wrong)
        # Direct underlying declared graph.
        y={k:x[k] for k in ('states','initial','bad','edges')};y['scope']={'case':x['scope']['case'],'source_scope':x['scope']}
        out['paint-concrete-'+('stale' if wrong else 'correct')]=y
        for name,Q in [('coarse',p),('refined',refinement.refine(x,p)['partition'])]:
            B,may,must,_=refinement.graph(x,Q)
            R={'scope':{'case':x['scope']['case']+'-'+name,'meaning':'may distances provide safety lower horizon; uniform must paths lift actual bad witnesses'},
               'states':{b:{} for b in B},'initial':{'hi':sorted({Q[s] for s in x['initial']['hi']}),'lo':sorted({Q[s] for s in x['initial']['lo']})},
               'bad':{'hi':sorted(b for b,v in B.items() if v&set(x['bad']['hi'])),'lo':sorted(b for b,v in B.items() if v<=set(x['bad']['lo']))},
               'edges':{'hi':{b:sorted(t) for b,t in may.items()},'lo':{b:sorted(t) for b,t in must.items()}}}
            out['paint-'+name+'-'+('stale' if wrong else 'correct')]=R
    return out

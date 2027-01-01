"""Composition rules for local sufficient-region evidence; source qualification separate."""
from pathlib import Path
import hashlib,sys,itertools,copy,collections
BASE=Path.home()/'lab/code-formalization/experiments/observation-certificates/sufficient-region'
if not (BASE/'SHA256SUMS').exists():BASE=Path('/tmp/sbs-sufficient-region.xHjmIlpp')
PIN='f1367a43574e0e4ffa0585d718848139f6da69ddbd460caea55df532d081a571'
if hashlib.sha256((BASE/'SHA256SUMS').read_bytes()).hexdigest()!=PIN:raise ValueError('prior support archive changed')
for line in (BASE/'SHA256SUMS').read_text().splitlines():
    h,f=line.split()
    if hashlib.sha256((BASE/f).read_bytes()).hexdigest()!=h:raise ValueError('prior file changed:'+f)
sys.path.insert(0,str(BASE))
import region as R
import cases as prev
from region import need,digest,atom

def union_front(fronts):
    """All inclusion-minimal unions of one local choice from each family."""
    A=[frozenset()]
    for f in fronts:A=R.mins([x|set(y) for x,y in itertools.product(A,f)])
    return [sorted(x) for x in A]
def qualify_components(M,C):
    for k,m in M.items():R.check(m,C[k])
def independent(M,C):
    qualify_components(M,C);need(len({C[k]['horizon'] for k in M})==1,'independent unbudgeted product same horizon')
    # Prefix tags create disjoint selections and semantic observation domains.
    fronts=[[[k+'::'+f for f in x] for x in C[k]['minimal_pairs']] for k in M]
    S={k:len(m['states']) for k,m in M.items()}
    num=__import__('math').prod(S.values())
    edges={mode:sum(len(m['edges'][mode])*num//S[k] for k,m in M.items()) for mode in ('lo','hi')}
    return {'condition':'exact independent interleaving product; each step affects one local semantic state, all other states frame; global initial Cartesian product, bad union, independent assumptions and lifted anchors',
            'component_bindings':{k:digest(m) for k,m in M.items()},'local_horizon':next(iter(C.values()))['horizon'],
            'symbolic_states':num,'symbolic_edges':edges,'local_state_sum':sum(S.values()),
            'local_edge_sum':{mode:sum(len(m['edges'][mode]) for m in M.values()) for mode in ('lo','hi')},
            'minimal_pairs':union_front(fronts),'full_product_constructed':False}

def make_product(M,cap=None,idle=False):
    """Explicit oracle only on small declared models. State IDs are tuples
    encoded to JSON; globally lifted edges map to a unique local edge."""
    keys=list(M);S={k:list(m['states']) for k,m in M.items()};F={};A={}
    for k,m in M.items():
        F.update({k+'::'+f:dict(v) for f,v in m['features'].items()})
        A.update({k+'::'+a:{'meaning':v['meaning'],'reject_initial':[],'reject_edges':[]} for a,v in m['assumptions'].items()})
    G=prev.blank({'case':'explicit-independent-product','cap':cap is not None,'idle':idle,'components':{k:digest(m) for k,m in M.items()}},{k:v['cost'] for k,v in F.items()});G['assumptions']=A
    proj={};maps={}
    def jid(x):return atom(list(x))
    for x in itertools.product(*(S[k] for k in keys)):
        s=jid(x);p=dict(zip(keys,x));proj[s]=p
        base=[M[k]['states'][p[k]]['base'] for k in keys]
        feat={k+'::'+f:v for k in keys for f,v in M[k]['states'][p[k]]['features'].items()}
        prev.add_state(G,s,base,feat)
        for mode in ('lo','hi'):
            if all(p[k] in M[k]['initial'][mode] for k in keys):G['initial'][mode].append(s)
            if any(p[k] in M[k]['bad'][mode] for k in keys):G['bad'][mode].append(s)
        if s in G['initial']['hi']:
            for k,m in M.items():
                for a,v in m['assumptions'].items():
                    if p[k] in v['reject_initial']:A[k+'::'+a]['reject_initial'].append(s)
    adj={k:collections.defaultdict(list) for k in M}
    for k,m in M.items():
        for i,e in m['edges']['hi'].items():adj[k][e['from']].append((i,e))
    for s,p in proj.items():
        if idle:
            i=s+'|idle';prev.add_edge(G,i,s,s,'idle');maps[i]={k:[] for k in keys}
        for q,k in enumerate(keys):
            m=M[k]
            for i,e in adj[k][p[k]]:
                if cap and not cap(k,p,i,e):continue
                t=jid([p[l] if l!=k else e['to'] for l in keys]);j=s+'|'+k+'|'+i
                prev.add_edge(G,j,s,t,k+':'+str(e.get('label')),i in m['edges']['lo'])
                maps[j]={l:([i] if l==k else []) for l in keys}
                for a,v in m['assumptions'].items():
                    if i in v['reject_edges']:A[k+'::'+a]['reject_edges'].append(j)
    # Lift every local anchor holding other components at a known root.
    anchor=tuple(M[k]['anchors'][0]['initial'] for k in keys)
    for q,k in enumerate(keys):
        for p in M[k]['anchors']:
            x=list(anchor);x[q]=p['initial'];s=jid(x);start=s;es=[]
            for i in p['edges']:
                j=s+'|'+k+'|'+i
                need(j in G['edges']['lo'],'schedule erased required source anchor')
                es.append(j);s=G['edges']['lo'][j]['to']
            G['anchors'].append({'initial':start,'edges':es})
    for v in A.values():
        v['reject_initial'].sort();v['reject_edges'].sort()
    return G,proj,maps

def providers(G,proj,M,choice):
    """Exact minimal global observation sets that refine each requested
    local projection partition on the full supplied state universe."""
    F,A,forbid=R.validate(G);need(not A,'provider experiment only observations')
    groups=collections.defaultdict(list)
    for s,v in G['states'].items():groups[atom(v['base'])].append(s)
    clauses=set();witness={}
    def target(s):
        return tuple(R.projected(m,set(choice[k])&set(m['features']),proj[s][k]) for k,m in M.items())
    z={s:target(s) for s in G['states']}
    for g in groups.values():
        for a,b in itertools.combinations(g,2):
            if z[a]==z[b]:continue
            c=frozenset(f for f in F if atom(G['states'][a]['features'][f])!=atom(G['states'][b]['features'][f]))
            clauses.add(c);witness.setdefault(c,[a,b])
    clauses=R.mins(clauses)
    front=[sorted(x) for x in R.transversals(clauses)]
    # Independent saturation check and all subset oracle in this tiny grammar.
    L=sorted(F);good=[]
    for i in range(1<<len(L)):
        x={L[j] for j in range(len(L)) if i>>j&1};p={};ok=True
        for s in G['states']:
            q=R.projected(G,x,s)
            if q in p and p[q]!=z[s]:ok=False;break
            p[q]=z[s]
        if ok:good.append(x)
    need(front==[sorted(x) for x in R.mins(good)],'provider oracle disagreement')
    return {'local_choice':choice,'clauses':[{'features':sorted(c),'pair':witness[c]} for c in clauses],'provider_front':front}

def bridge(G,proj,maps,M,selected,horizons,N,global_choice=(),reflection_scope="all-states",count_contract=None):
    """Sufficient path projection verifier on an explicit global upper graph.
    Check initial and bad reflection, projected action paths and their budget.
    Uses local quotient states, not supposed exact frame for observed stutter.
    """
    need(type(N)is int and N>=0 and set(proj)==set(G['states']),'global scope/projection')
    _,ga=R.selection(G,set(global_choice));i,E=R.domain(G,ga,'hi')
    L={};fail=[];obs_stutter=0;exact_stutter=0
    for k,m in M.items():
        F,A=R.selection(m,set(selected[k]));I,e=R.domain(m,A,'hi')
        need(R.direct_verify(m,selected[k],horizons[k]),'local support lacks declared horizon proof')
        h={s:R.projected(m,F,s) for s in m['states']}
        L[k]={'h':h,'initial':{h[s] for s in I},'bad':{h[s] for s in m['bad']['hi']},'edges':e}
    def h(k,s):
        p=proj[s].get(k)
        return L[k]['h'].get(p) if p is not None else None
    for s in sorted(i):
        for k in M:
            if h(k,s) not in L[k]['initial']:fail.append({'kind':'initial','state':s,'module':k})
    need(reflection_scope in ('all-states','reachable-upper'),'reflection scope')
    if reflection_scope=='all-states':
        for s in sorted(G['bad']['hi']):
            if not any(h(k,s) in L[k]['bad'] for k in M):fail.append({'kind':'unreflected-global-bad','state':s,'scope':'all-states'})
    reach=set(i);seen=set();es=set();depth={}
    adj=collections.defaultdict(list)
    for x,e in E.items():adj[e['from']].append(x)
    for q in range(N+1):
        for s in sorted(reach):
            depth.setdefault(s,q)
            if reflection_scope=='reachable-upper' and s in G['bad']['hi'] and not any(h(k,s) in L[k]['bad'] for k in M):fail.append({'kind':'unreflected-global-bad','state':s,'depth':q})
        if q==N:break
        z={x for s in reach for x in adj[s]};es|=z
        fresh={E[x]['to'] for x in z}-seen;seen|=reach
        # Continue cumulative reachability; break only when no new states.
        t={E[x]['to'] for x in z}|reach
        if t<=reach:break
        reach=t
    weights={k:{} for k in M}
    for x in sorted(es):
        e=E[x];s,t=e['from'],e['to'];mp=maps.get(x,{})
        for k in M:
            seq=mp.get(k);a,b=h(k,s),h(k,t)
            if a is None or b is None or seq is None:
                fail.append({'kind':'missing-action-or-state-projection','edge':x,'module':k});continue
            if count_contract is not None and count_contract.get(x,{}).get(k)!=len(seq):
                fail.append({'kind':'action-count-contract-mismatch','edge':x,'module':k,'declared_count':count_contract.get(x,{}).get(k),'mapped_count':len(seq)})
                continue
            z=a;valid=True
            for y in seq:
                v=L[k]['edges'].get(y)
                if v is None or L[k]['h'][v['from']]!=z:
                    valid=False;break
                z=L[k]['h'][v['to']]
            if not valid or z!=b:
                fail.append({'kind':'unadmitted-projected-step-or-frame','edge':x,'module':k,'sequence':seq,'global_lower':x in G['edges']['lo']})
                continue
            weights[k][x]=len(seq)
            if not seq:
                if proj[s][k]==proj[t][k]:exact_stutter+=1
                else:obs_stutter+=1
    maxima={};budgetfail=[]
    # Max projected path length (not sum of individual possible-path
    # maxima); dynamic program along actual upper graph for ≤N steps.
    for k in M:
        if not es<=set(weights[k]):maxima[k]=None;continue
        D={s:0 for s in i};mx=0;first=None
        for q in range(1,N+1):
            T={}
            for s,v in D.items():
                for x in adj[s]:
                    if x not in es:continue
                    t=E[x]['to'];T[t]=max(T.get(t,-1),v+weights[k][x])
            D=T
            if not D:break
            r=max(D.values());mx=max(mx,r)
            if first is None and r>horizons[k]:first=q
        maxima[k]=mx
        if first is not None:budgetfail.append({'kind':'local-horizon-exhaustion','module':k,'first_global_depth':first,'max_local_steps':mx,'local_horizon':horizons[k]})
    fail+=budgetfail
    return {'global_binding':digest(G),'projection_binding':digest([proj,maps]),'local_bindings':{k:digest(m) for k,m in M.items()},
            'global_horizon':N,'reflection_scope':reflection_scope,'count_contract_binding':digest(count_contract) if count_contract is not None else None,'selected':selected,'local_horizons':horizons,'global_selection':sorted(global_choice),
            'reachable_upper_states_through_horizon':len(reach),'admitted_upper_edges_examined':len(es),
            'exact_stutter_obligations':exact_stutter,'observational_stutter_obligations':obs_stutter,
            'max_projected_steps':maxima,'failures':fail,'status':'CERTIFIED_COMPOSITION' if not fail else 'UNKNOWN_COMPOSITION'}

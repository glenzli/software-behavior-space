"""Source-qualified fixtures and declared resource semantics."""
from region15 import *
F8=C.F8;prev=C.prev

def converted(G,params,modes,scope,initial,demand,terminal):
    m=blank(G['states'],params,modes,scope)
    for s in G['initial']['hi']:
        v=initial(s)
        if v is not None:put(m,'initial',s,list(v),s in G['initial']['lo'])
    for i,e in G['edges']['hi'].items():
        v=demand(i,e)
        if v is not None:put(m,'edges',i,{'source':e['from'],'target':e['to'],'demand':list(v)},i in G['edges']['lo'])
    for s in G['bad']['hi']:
        v=terminal(s)
        if v is not None:put(m,'bad',s,list(v),s in G['bad']['lo'])
    return m
def paint(wrong):
    G=prev.paint(wrong);F={s:v['features'] for s,v in G['states'].items()}
    def init(s):
        v=F[s];n=int(v['hasA'])+int(v['hasB']);return (0,2-n,v['layerCount']-n,0)
    def e(_,v):
        # Only actual selected apply suffix executes the captured apply.
        return (1,0,0,int(G['states'][v['from']]['base'][0]=='suffix' and G['states'][v['from']]['base'][1]=='apply-old'))
    return converted(G,['H','missing-captured-IDs','extra-current-IDs','apply-budget'],['sum','max','max','sum'],
        {'prior_model':digest(G),'source':G['scope'],'meaning':'frozen input membership deviation, not observation uncertainty; admitted upper root caps missing/extra; step budget is logical choice and suffix, apply count on suffix; actual fixed policy vs controlled always apply; prior independent preserve-and-serve predicate'},
        init,e,lambda s:(0,0,0,0))
def paint_frame(mode):
    _,G,_,_=F8.paint_frame(mode)
    return converted(G,['H','foreign-edit-budget','strictness'],['sum','sum','max'],
        {'source':G['scope'],'prior_model':digest(G),'meaning':'captured permit fixed source witness; 0 strictness only forbids losing C, 1 additionally forbids stale retained permit; correction is controlled proposal, not installed'},
        lambda s:(0,0,0),lambda k,e:(1,int(k=='foreign'),0),
        lambda s:(0,0,1) if s=='edited-stale' else (0,0,0))
def story_progress():
    x=prev.prev();G,_=x.story('redo');m=blank(G['states'],['H','history-length-upper','cursor-strictness'],['sum','max','max'],
      {'source':G['scope'],'prior_model':digest(G),'meaning':'declared design threshold: prohibit physical cursor index > 3-r, r=0..3; expected normal progress crossing a tighter threshold is not a software defect; starts at fixed cursor0; finite length<=4 including repeats, no reentry'})
    for s in G['initial']['hi']:put(m,'initial',s,[0,G['states'][s]['length'],0],s in G['initial']['lo'])
    for s,V in G['edges']['hi'].items():
        for j,t in enumerate(V):
            put(m,'edges',s+'->'+str(j),{'source':s,'target':t,'demand':[1,0,0]},t in G['edges']['lo'][s])
    for s,v in G['states'].items():
        if v['index']>0:put(m,'bad',s,[0,0,4-v['index']])
    return m
def story_unknown(N):
    G=prev.story_guard(N)
    return converted(G,['H','external-effect-budget','high-delivery-budget'],['sum','sum','sum'],
       {'source':G['scope'],'prior_model':digest(G),'meaning':'first N qualified guarded calls; one hypothetical upper-only external writer at N; d4 high delivery count separate; excluding x requires environment proof, not lack of tests'},
       lambda s:(0,0,0),
       lambda k,e:(1,int(e['label']=='external-unqualified'),int(e['label']=='known-delivery' and k.endswith('deliver4'))),
       lambda s:(0,0,0))
def rust(mode):
    _,G,_,_=F8.rust_global(mode)
    def ed(k,e):
        pending=e['to'][-2:].count('1')
        return (1,pending,int(e['label']=='A-apply'),int(e['label']=='B-apply'))
    return converted(G,['H','simultaneous-pending-permits','A-apply-budget','B-apply-budget'],['sum','max','sum','sum'],
       {'source':G['scope'],'prior_model':digest(G),'meaning':'source-owned method composition under controlled wrapper; max pending counts after each event (initial0); target at least one owner retains flags; no claim about real thread concurrency or installed guard'},
       lambda s:(0,0,0,0),ed,lambda s:(0,0,0,0))
def rust_product():
    # Independent interleaving of qualified source-derived equal-flag slices.
    M,G,P,E=F8.rust_global('unrestricted');modes=['sum']*3
    params=['H','A-clear-budget','B-clear-budget'];L={}
    for who,G0 in M.items():
        # Local target lost activity (not local record validity) for conjunction.
        G0=copy.deepcopy(G0)
        for h in ('lo','hi'):G0['bad'][h]=[s for s in G0['states'] if s[1]=='0']
        L[who]=converted(G0,params,modes,{'source':G0['scope'],'meaning':'local lost activity'},
            lambda s:(0,0,0),lambda k,e:(1,int(who=='A' and e['label']=='0'),int(who=='B' and e['label']=='0')),lambda s:(0,0,0))
    Q=converted(G,params,modes,{'source':G['scope'],'meaning':'freely interleaved pure owned updates; global bad iff both local activities lost'},
        lambda s:(0,0,0),lambda k,e:(1,int(e['label']=='A-clear'),int(e['label']=='B-clear')),lambda s:(0,0,0))
    return L,Q

def seam():
    m=blank(['s','x','y','b'],['H','cost'],['sum','sum'],{'controlled':'split shared boundary, competing identities'})
    put(m,'initial','s',[0,0]);put(m,'bad','b',[0,0])
    for k,s,t,w in [('left-x','s','x',0),('left-y','s','y',2),('right-x','x','b',2),('right-y','y','b',0)]:
        put(m,'edges',k,{'source':s,'target':t,'demand':[1,w]})
    return m

def deleted_route():
    m=blank(['s','b'],['H','cost'],['sum','sum'],{'controlled':'removing an edge can uncover formerly dominated witness'})
    put(m,'initial','s',[0,0]);put(m,'bad','b',[0,0])
    for k,v in [('cheap',1),('expensive',2)]:put(m,'edges',k,{'source':'s','target':'b','demand':[1,v]})
    n=copy.deepcopy(m)
    for mode in ('lo','hi'):del n['edges'][mode]['cheap']
    return m,n

def tradeoff(n):
    S=[str(i) for i in range(n+1)]
    m=blank(S,['H']+[f'resource{i}{c}' for i in range(n) for c in ('a','b')],['sum']*(2*n+1),{'controlled':'exponential exact Pareto width from binary choices, no app claim'})
    Z=[0]*(2*n+1);put(m,'initial','0',Z);put(m,'bad',str(n),Z)
    for i in range(n):
        for j in range(2):
            w=Z.copy();w[0]=1;w[1+2*i+j]=1
            put(m,'edges',f'{i}:{j}',{'source':str(i),'target':str(i+1),'demand':w})
    return m

def nonmonotone():
    # Requirement is endpoint parity under EXACTLY n actions, not prefix safety.
    # n=1 bad, n=2 safe, n=3 bad; exact-end eligibility is nonnested.
    m=blank(['even','odd'],['H'],['sum'],{'controlled':'exact endpoint differs from all prefixes'})
    put(m,'initial','even',[0]);put(m,'bad','odd',[0])
    for i,j in [('even','odd'),('odd','even')]:put(m,'edges',i,{'source':i,'target':j,'demand':[1]})
    return m

def random_case(seed):
    import random
    r=random.Random(seed);S=[str(i) for i in range(r.randint(2,5))]
    m=blank(S,['H','resource','mode-cap'],['sum','sum','max'],{'controlled':'seeded finite cyclic partial graph','seed':seed})
    for s in S:
        if s=='0' or r.random()<.25:put(m,'initial',s,[0,r.randint(0,2),r.randint(0,2)],r.random()<.7)
        if r.random()<.45:put(m,'bad',s,[0,r.randint(0,2),r.randint(0,2)],r.random()<.6)
    for j in range(r.randint(2,12)):
        put(m,'edges',str(j),{'source':r.choice(S),'target':r.choice(S),'demand':[1,r.randint(0,2),r.randint(0,2)]},r.random()<.7)
    return m

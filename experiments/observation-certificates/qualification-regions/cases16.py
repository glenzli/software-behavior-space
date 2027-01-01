"""Source-derived guarded relations. Qualification choices are proposed, not acquired."""
from qualified import *
prev=C.prev;F8=C.F8
def binary_worlds(fields):
    return {''.join(str(x) for x in a):dict(zip(fields,map(bool,a))) for a in itertools.product((0,1),repeat=len(fields))}
def paint():
    _,G,_,_=F8.paint_frame('stale')
    m=blank(G['states'],binary_worlds(['callback-admitted','captured-apply-admitted']),
      {'case':'historical Paint reentry loss, environment admission alternatives','source':G['scope'],'prior':digest(G),
       'boundary':'exact archived callback capture→foreign→captured apply loss; masks are proposed environment scopes, not actual source exclusion evidence; direct ordinary apply preserved under all options'})
    A=allmask(m)
    for s in G['initial']['hi']:add(m,'initial',s,A)
    add(m,'bad','lost',A)
    for k,e in G['edges']['hi'].items():
        q=A
        if k=='foreign':q=maskwhere(m,lambda w,z:z['callback-admitted'])
        if k=='apply-captured':q=maskwhere(m,lambda w,z:z['captured-apply-admitted'])
        add(m,'edges',k,q,edge=(e['from'],e['to'],e['label']))
    P={'exclude-reentrant-callback':package(m,maskwhere(m,lambda w,z:not z['callback-admitted']),1,'environment-scope-contract',desc='only when caller environment prohibits this qualified callback'),
       'exclude-captured-apply-after-callback':package(m,maskwhere(m,lambda w,z:not z['captured-apply-admitted']),1,'environment-scope-contract',desc='only when admitted scheduler forbids old captured application after callback')}
    return m,P
def story():
    G=prev.story_guard(20);K=set(G['states'])-{'bad'};q=['guard','reference','floor']
    M=blank(K|{'bad-'+k for k in q}|{'external-good'},binary_worlds(['admit','guard','reference','floor']),
        {'case':'Storybook guarded source and hypothetical unknown writer qualification alternatives','source':G['scope'],'prior':digest(G),
         'boundary':'source-known first20 d3/d4 callbacks and closed factors; external writer at step21 remains upper-only, controlled conservative split by guard/reference/floor preservation conditions; good sink abstracts any good outcome and stops. No evidence that external writer occurs or any real frame proof for x.'})
    A=allmask(M)
    for s in G['initial']['hi']:add(M,'initial',s,A)
    for k in q:add(M,'bad','bad-'+k,A,0) # no actual failure witness for upper-only writer
    for k,e in G['edges']['hi'].items():
        s,t=e['from'],e['to']
        if e['label']=='external-unqualified':
            admit=maskwhere(M,lambda w,z:z['admit'])
            add(M,'edges',k+':good',admit,0,edge=(s,'external-good','external-upper-only'))
            for f in q:
                qf=maskwhere(M,lambda w,z:z['admit'] and not z[f])
                add(M,'edges',k+':'+f,qf,0,edge=(s,'bad-'+f,'external-upper-only'))
        else:add(M,'edges',k,A,edge=(s,t,e['label']))
    P={'exclude-external':package(M,maskwhere(M,lambda w,z:not z['admit']),1,'environment-scope-contract',desc='prove/declare x not admitted; no inference from safe executions'),
       'bind-caller':package(M,A,1,'prerequisite',desc='qualify actual effect/owner binding before packed frame theorem'),
       'packed-frame':package(M,maskwhere(M,lambda w,z:all(z[f] for f in q)),3,'source-proof-obligation',('bind-caller',),desc='hypothetical proof of all three x preservation properties after caller binding')}
    for f in q:
        P['prove-'+f]=package(M,maskwhere(M,lambda w,z:z[f]),2,'source-proof-obligation',desc='hypothetical actual x preservation theorem for '+f)
    return M,P
def story_factor(m,f):
    o=copy.deepcopy(m);o['scope']={**o['scope'],'requirement':'preserve '+f}
    for k in ('lo','hi'):o['bad'][k]={s:v for s,v in o['bad'][k].items() if s=='bad-'+f}
    return o
def rust():
    V={};S=set()
    for mode in ('stale-prepare','recheck','atomic-invalidate'):
        _,G,_,_=F8.rust_global(mode);V[mode]=G;S.update(G['states'])
    m=blank(S,{k:{'protocol':k} for k in V},
      {'case':'unknown fixed protocol among three controlled wrappers over qualified owned Rust method','parents':{k:digest(v) for k,v in V.items()},'source':V['stale-prepare']['scope'],
       'boundary':'wrappers are controlled alternatives, not app-installed modes. One latent implementation identity must remain fixed for entire path; every transition comes from that exact wrapper at same owner state.'})
    roots=collections.defaultdict(int);bad=collections.defaultdict(int);E=collections.defaultdict(int)
    for w,G in V.items():
        z=bits(m,[w])
        for s in G['initial']['lo']:roots[s]|=z
        for s in G['bad']['lo']:bad[s]|=z
        for e in G['edges']['lo'].values():E[e['from'],e['to'],e['label']]|=z
    for s,v in roots.items():add(m,'initial',s,v)
    for s,v in bad.items():add(m,'bad',s,v)
    for i,(v,q) in enumerate(sorted(E.items())):add(m,'edges',str(i),q,edge=v)
    P={k:package(m,bits(m,W),cost,'source-proof-obligation',desc='hypothetical actual implementation classification, no acquired source evidence')
       for k,W,cost in [('prove-recheck',['recheck'],2),('prove-invalidation',['atomic-invalidate'],2),('prove-no-stale',['recheck','atomic-invalidate'],1)]}
    return m,P
def forget_guards(m,K):
    # Keep only candidate modes, then erase the shared latent guard,
    # giving upper union and no lower witness.
    z=blank(m['states'],{'merged':{}},{'controlled':'unqualified route union erases persistent implementation identity'})
    for k in ('initial','bad'):
        for s,v in m[k]['hi'].items():
            if v&K:add(z,k,s,1,0)
    for i,e in m['edges']['hi'].items():
        if e['mask']&K:add(z,'edges',i,1,0,edge=(e['from'],e['to'],e['label']))
    return z
def greedy_case():
    W={str(i):{'fault':i} for i in range(7)};m=blank(['s','b'],W,{'controlled':'six distinct possible extra effects and one safe world; proof packages assert genuine exclusion only if successfully qualified'})
    A=allmask(m);add(m,'initial','s',A);add(m,'bad','b',A,0)
    for i in range(1,7):add(m,'edges',str(i),bits(m,[str(i)]),0,edge=('s','b','effect'+str(i)))
    P={k:package(m,A&~bits(m,[str(i) for i in F]),1,'source-proof-obligation',desc='hypothetically closes these effects')
       for k,F in [('P',[1,2,3,4]),('Q',[1,2,5]),('R',[3,4,6])]}
    return m,P
def exponential(n):
    m=blank(['s','b'],{str(i):{'fault':i} for i in range(n+1)},{'controlled':'one unknown effect per bad world, two interchangeable proof packages per effect'})
    A=allmask(m);add(m,'initial','s',A);add(m,'bad','b',A,0);P={}
    for i in range(1,n+1):
        B=bits(m,[str(i)]);add(m,'edges',str(i),B,0,edge=('s','b','effect'+str(i)))
        for c in ('a','b'):P[f'{i}{c}']=package(m,A&~B,1,'source-proof-obligation')
    return m,P
def inconsistent_case():
    m,P=greedy_case();A=allmask(m)
    # Cannot exclude bad world 6 with available source obligations.
    del P['R'];return m,P
def random_case(seed):
    import random
    r=random.Random(seed);S=[str(i) for i in range(r.randint(3,6))];W=[str(i) for i in range(r.randint(3,7))]
    m=blank(S,{w:{} for w in W},{'controlled':'finite random guarded graph','seed':seed});A=allmask(m)
    add(m,'initial','0',A)
    # World0 protected by construction, other worlds may be known bad,
    # upper-only or safe; lower masks chosen subsets of upper.
    for k,s in enumerate(S[1:]):
        q=r.randint(0,A)&~1
        add(m,'bad',s,q,q&r.randint(0,A))
    for i in range(r.randint(4,15)):
        u=r.choice(S);v=r.choice(S);q=r.randint(0,A)
        add(m,'edges',str(i),q,q&r.randint(0,A),edge=(u,v,'a'))
    P={}
    for i in range(r.randint(2,7)):
        q=r.randint(0,A)|1
        req=[k for k in P if r.random()<.18]
        P[str(i)]=package(m,q,r.randint(1,4),'source-proof-obligation',req)
    return m,P

def rootless_case():
    M=blank(['s','b'],{'normal':{},'bad':{},'rootless':{}},{'controlled':'nonempty qualification candidate does not imply admissible initial scenario'})
    A=allmask(M);good=bits(M,['normal']);bad=bits(M,['bad']);none=bits(M,['rootless'])
    add(M,'initial','s',good|bad);add(M,'bad','b',bad);add(M,'edges','bad-effect',bad,edge=('s','b','fail'))
    P={'exclude-bad-effect':package(M,good|none,1,'source-proof-obligation'), 'qualify-admitted-root':package(M,good|bad,1,'environment-scope-contract')}
    return M,P

from transport import *
import cases9 as C9
import fixtures8 as F8

def story_old(strong=False):
    m=prev.story();S=m['states'];B=m['bad']
    if strong:
        # Stronger observed requirement: no clone-observed event on throw,
        # from accepted source first-call evidence, not a new production bug.
        b=[s for s,v in S.items() if v['features']['last-result']=='throw1'];B={'lo':b,'hi':b}
    def a(p):
        E=[(x['from'],'r',x['to']) for x in m['edges'][p].values()]+[(s,'i',s) for s in S]
        return automaton(S,['r','i'],B[p],E)
    return {'scope':{'case':'Storybook fixed four-entry source prefix','source_binding':digest(m),
                     'requirement':'no clone-observed event on throw' if strong else 'physical top absent at observed prefix',
                     'source':'archived isolated helper first-call outcomes; idle synthetic frame, all source identity fixed'},
            'lower':a('lo'),'upper':a('hi'),'scenarios':{s:{'lower':[s],'upper':[s]} for s in m['initial']['lo']}}

def macro(old,nondet=False,prefix_aware=False):
    # Completed-chunk macro only. Prefix-aware variant explicitly halts the
    # session with bad=true if final required r blocked at top; separate
    # action transducer permits a qualified partial completion.
    phi={'redo-1':[['r']],'redo-alias':[['r']],'double':[['r','r']],'bookkeeping':[[]]}
    if nondet:phi['variable']=[['r'],['r','r']]
    def build(p):
        o=old[p];d=indexed(o);E=[]
        for s in o['states']:
            for a,W in phi.items():
                for w in W:
                    for (t,b),P in chunk(o,d,s,w).items():E.append((s,a,t))
        return automaton(o['states'],list(phi),o['bad'],E)
    new={'scope':{'case':'controlled Storybook completed macros'+('-variable-expansion' if nondet else ''),
                  'macro_semantics':'new state edge represents a fully completed old chunk; no observation of interrupted internal effects; not real app macro'},
         'lower':build('lower'),'upper':build('upper'),'scenarios':old['scenarios']}
    return new,phi

def story_versions(nondet=False):
    o=story_old();n,phi=macro(o,nondet);f={s:s for s in n['scenarios']};return o,n,f,phi,mapper_identity(o,n)

def paint_versions(kind):
    if kind=='coarse-refine':o=C9.paint(True,False);n=C9.paint(False,False)
    elif kind=='fixed-to-stale':o=C9.paint(False,False);n=C9.paint(False,True)
    elif kind=='stale-to-fixed':o=C9.paint(False,True);n=C9.paint(False,False)
    else:raise ValueError('bad paint version')
    # Coarse/refined upper IDs differ. Build explicit semantic map from
    # source row/phase states; lower remains identical. Policy versions
    # share the same source row/cut but do not share action availability.
    if kind=='coarse-refine':
        g=prev.paint();rr={'upper':sorted({(R.projected(g,{'compatible-derived'},s),R.projected(g,set(),s)) for s in g['states']}),
                           'lower':[[s,s] for s in n['lower']['states']]}
    else:rr=mapper_identity(o,n)
    # Explicit tuples -> lists for canonical cross-replay.
    return o,n,{s:s for s in n['scenarios']},{'step':[['step']]},{p:[list(x) for x in r] for p,r in rr.items()}

def as_rust(mode):
    mm,g,P,E=F8.rust_global(mode)
    def a(p):
        return automaton(g['states'],sorted({e['label'] for e in g['edges'][p].values()}),g['bad'][p],[(e['from'],e['label'],e['to']) for e in g['edges'][p].values()])
    return {'scope':{**g['scope'],'prior_model':digest(g),'controlled_wrapper':True},
        'lower':a('lo'),'upper':a('hi'),'scenarios':{s:{'lower':[s],'upper':[s]} for s in g['initial']['lo']}}

def rust_versions(mode):
    old=as_rust('atomic');new=as_rust(mode);phi={}
    for a in new['upper']['actions']:
        owner,x=a.split('-')
        phi[a]=[[]] if x=='prepare' else [[owner+'-clear']] if x=='apply' else [[a]]
    rr={p:[[s,s[:-2]+'00'] for s in new[p]['states']] for p in ('lower','upper')}
    return old,new,{s:s[:-2]+'00' for s in new['scenarios']},phi,rr

def rust_fix():
    o=as_rust('stale-prepare');n=as_rust('recheck');return o,n,{s:s for s in n['scenarios']},{a:[[a]] for a in n['upper']['actions']},mapper_identity(o,n)

def stronger_property():
    o=story_old();n=story_old(True)
    return o,n,{s:s for s in n['scenarios']},{a:[[a]] for a in n['upper']['actions']},mapper_identity(o,n)

def silent_bad():
    o={'scope':{'case':'controlled original all-good'},'scenarios':{'s':{'lower':['s'],'upper':['s']}}}
    n={'scope':{'case':'controlled silent step adds new unobserved property failure'},'scenarios':{'s':{'lower':['a'],'upper':['a']}}}
    for p in ('lower','upper'):
        o[p]=automaton(['s'],['tick'],[],[('s','tick','s')])
        n[p]=automaton(['a','b'],['hidden'],['b'],[('a','hidden','b'),('b','hidden','b')])
    return o,n,{'s':'s'},{'hidden':[[]]},{p:[['a','s'],['b','s']] for p in ('lower','upper')}

def arbitrary_macro(old,phi):
    def a(p):
        o=old[p];d=indexed(o);E=[]
        for s in o['states']:
            for x,W in phi.items():
                for w in W:
                    for (t,b),P in chunk(o,d,s,w).items():E.append((s,x,t))
        return automaton(o['states'],list(phi),o['bad'],E)
    return {'scope':{'case':'seeded exact completed macro relation'},'lower':a('lower'),'upper':a('upper'),'scenarios':old['scenarios']}
def rust_inv_slice(mode='atomic-invalidate'):
    o,n,f,phi,r=rust_versions(mode)
    # Permit A implies peer B active, and vice versa. Activity members of
    # the actual two-record pure source wrapper state, not app fields.
    def holds(s):return (s[-2]!='1' or s[3]=='1') and (s[-1]!='1' or s[1]=='1')
    K={p:[s for s in n[p]['states'] if holds(s)] for p in ('lower','upper')}
    z=inductive_slice(n,K);rr={p:[x for x in r[p] if x[0] in K[p]] for p in r}
    return o,z,f,phi,rr

def paint_compatible_slice():
    o,n,f,phi,r=paint_versions('fixed-to-stale')
    g=prev.paint();S=[s for s,v in g['states'].items() if v['features']['compatible-derived']]
    K={'lower':S,'upper':sorted({R.projected(g,{'compatible-derived'},s) for s in S})}
    sc=[s for s in n['scenarios'] if s in S];z=inductive_slice(n,K,sc)
    return o,z,{s:f[s] for s in sc},phi,{p:[x for x in r[p] if x[0] in K[p]] for p in r}

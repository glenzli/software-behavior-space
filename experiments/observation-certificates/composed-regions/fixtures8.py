"""Source-bound instances and explicitly controlled module boundaries."""
import itertools,json,copy,hashlib
from compose import *
from pathlib import Path
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
def restrict(m,keep,features=None,anchors=None):
    z=copy.deepcopy(m);keep=set(keep);z['states']={s:v for s,v in z['states'].items() if s in keep}
    for mode in ('lo','hi'):
        for r in ('initial','bad'):z[r][mode]=[s for s in z[r][mode] if s in keep]
        z['edges'][mode]={i:e for i,e in z['edges'][mode].items() if e['from'] in keep and e['to'] in keep}
    for a in z['assumptions'].values():
        a['reject_initial']=[s for s in a['reject_initial'] if s in z['initial']['hi']]
        a['reject_edges']=[i for i in a['reject_edges'] if i in z['edges']['hi']]
    if features is not None:
        z['features']={f:z['features'][f] for f in features}
        for v in z['states'].values():v['features']={f:v['features'][f] for f in features}
    z['anchors']=anchors if anchors is not None else [p for p in z['anchors'] if p['initial'] in keep and set(p['edges'])<=set(z['edges']['lo'])]
    z['scope']={**z['scope'],'explicit_subdomain':sorted(keep),'reduced_optional_features':features}
    R.validate(z);return z

def source_small():
    P=prev.paint(strict=True);S=prev.story()
    # Frozen row representatives across compatibility. Keep exact complete
    # row-local transitions; no statement extrapolating these two rows.
    pids=[p['initial'].split(':')[0] for p in P['anchors']]
    P=restrict(P,[s for s in P['states'] if s.split(':')[0] in pids],['compatible-derived','layerCount','hasA','hasB'])
    S=restrict(S,[s for s in S['states'] if s.startswith('distinct:')],['gt0','gt1','remaining'])
    return {'P':P,'S':S}

def tiny_module(k,shared=False):
    m=prev.blank({'case':'controlled-observation-provider-'+k},{'private':2,'joint-projection':3} if shared else {'private':2})
    for s,b,x in [('start','start',0),('good','mid',0),('decoy','mid',1),('done','ok',0),('bad','bad',0)]:
        feat={'private':x}
        if shared:feat['joint-projection']=x
        prev.add_state(m,s,[b],feat,s=='start',s=='bad')
    prev.add_edge(m,'enter','start','good');prev.add_edge(m,'safe','good','done');prev.add_edge(m,'alien','decoy','bad')
    m['anchors']=[{'initial':'start','edges':['enter','safe']}]
    return m

def shared_provider():
    M={k:tiny_module(k,True) for k in ['L','R']}
    G,P,E=make_product(M)
    # Global baseline still factors. A packed measurement gives both local
    # projected bits. Cost 3 is a declared measurement model, not throughput.
    G['features']={'L-private':{'cost':2},'R-private':{'cost':2},'packed':{'cost':3}}
    for s,v in G['states'].items():
        a,b=v['features']['L::private'],v['features']['R::private'];v['features']={'L-private':a,'R-private':b,'packed':[a,b]}
    return M,G,P,E

def rust_local():
    src,paths=prev.rust_paths()
    def build():
        # Individual model source validity: presence=false implies flags
        # cleared. For coupling example restrict both old flags equal, a
        # closed slice of source transforms (both copied/cleared together).
        m=prev.blank({'case':'one owned record, equal flags slice','source':src['source_identity'],'IR':src['ir_sha256'],
                      'scope':'pure owned method; actual source complete paths; both flags equal by declared initial/frame'}, {'active':1,'present':1})
        for p,a in itertools.product((False,True),repeat=2):
            s=f'{int(p)}{int(a)}';prev.add_state(m,s,[not p and a],{'active':a,'present':p},p and a,not p and a)
        for p,a in itertools.product((False,True),repeat=2):
            s=f'{int(p)}{int(a)}';old={'present':p,'enabled':a,'bypassed':a}
            for req in (False,True):
                q=paths[req];z={k:(old[v[1]] if v[0]=='old' else v[1]) for k,v in q.items() if k in old}
                need(z['enabled']==z['bypassed'],'equal frame')
                t=f'{int(z["present"])}{int(z["enabled"])}';prev.add_edge(m,s+':'+str(int(req)),s,t,str(int(req)))
        m['anchors']=[{'initial':'11','edges':['11:1']},{'initial':'11','edges':['11:0']}]
        return m
    return {'A':build(),'B':build()}

def rust_global(mode):
    M=rust_local()
    # Independent sources + new coordination driver. Global requirement at
    # least one owner keeps both active flags; not the individual validity law.
    # Permit semantics explicitly controlled, no app behavior claim.
    G=prev.blank({'case':'rust-cross-owner-coordination-'+mode,'source_components':{k:digest(m) for k,m in M.items()},
       'scope':'controlled wrapper over two source exact pure methods; global contract retain at least one active; no actual installed guard'}, {'A-active':1,'B-active':1,'permitA':1,'permitB':1})
    P={};E={}
    def id(a,b,u,v):return a+b+str(int(u))+str(int(v))
    split=mode in ('stale-prepare','recheck','atomic-invalidate')
    flags=[False,True] if split else [False]
    for a,b,u,v in itertools.product(M['A']['states'],M['B']['states'],flags,flags):
        s=id(a,b,u,v);P[s]={'A':a,'B':b};aa=a[1]=='1';bb=b[1]=='1'
        prev.add_state(G,s,[aa or bb],{'A-active':aa,'B-active':bb,'permitA':u,'permitB':v},a==b=='11' and not u and not v,not(aa or bb))
    def add(s,t,label,mp):
        k=s+'|'+label;prev.add_edge(G,k,s,t,label);E[k]=mp;return k
    for s,p in P.items():
        a,b=p['A'],p['B'];u=s[-2]=='1';v=s[-1]=='1'
        aa=a[1]=='1';bb=b[1]=='1'
        for owner in ('A','B'):
            x=a if owner=='A' else b;other=bb if owner=='A' else aa;permit=u if owner=='A' else v
            def effect(req,clear=False):
                z=M[owner]['edges']['lo'][x+':'+str(int(req))]['to'];y=(z,b) if owner=='A' else (a,z)
                t=(False,v) if clear and owner=='A' else (u,False) if clear else (u,v)
                if clear and mode=='atomic-invalidate' and z[1]=='0':t=(False,False)
                return id(*y,*t)
            mp={k:([x+':1'] if k==owner else []) for k in M}
            add(s,effect(True),owner+'-true',mp)
            if split:
                if other and not permit:add(s,id(a,b,True if owner=='A' else u,True if owner=='B' else v),owner+'-prepare',{k:[] for k in M})
                allow=permit and (other if mode=='recheck' else True)
                if allow:add(s,effect(False,True),owner+'-apply',{k:([x+':0'] if k==owner else []) for k in M})
            elif other or mode=='unrestricted':
                add(s,effect(False),owner+'-clear',{k:([x+':0'] if k==owner else []) for k in M})
    G['anchors']=[{'initial':'111100','edges':[]}]
    if split:
        G['anchors'] += [{'initial':'111100','edges':['111100|A-prepare','111110|A-apply']},
                        {'initial':'111100','edges':['111100|B-prepare','111101|B-apply']}]
    else:
        G['anchors'] += [{'initial':'111100','edges':['111100|A-clear']},{'initial':'111100','edges':['111100|B-clear']}]
    return M,G,P,E

def paint_frame(mode):
    pin='34099ed0a4c1bffd1a894eb4d52804bb76b1e8c00cae1c92054bd8c360b92c37'
    b=(ARCH/'paint-composition/results.json').read_bytes();need(hashlib.sha256(b).hexdigest()==pin,'Paint source witness drift')
    a=json.loads(b);w=a['boundaryWitnesses']['reentryAfterFreshnessCheck']
    need(w['preRootReferencePassed'] and w['subscribedCallbackReentered'] and w['interveningLayerCAbsentAfterCapturedMove'] and [v['ids'] for v in w['publishedStates']]==[['a','b'],['a','b','c'],['b','a']],'Paint exact archived witness')
    # Guard module isolated contract and explicit independent desired behavior.
    # Source guard witness establishes only same-cut identity branch; adding
    # environment invalidation is a new proposed contract.
    m=prev.blank({'case':'Paint capture/apply local contract','source_revision':a['revision'],'source_pin':pin,
        'contract':'same frozen word during retained permit; local apply only while permit valid; optional modeled invalidation is proposed'}, {'word':3,'permit':1,'foreign':1})
    def state(s,phase,word,permit,foreign,initial=False,bad=False):
        prev.add_state(m,s,[phase,bad],{'word':word,'permit':permit,'foreign':foreign},initial,bad)
    state('idle','idle','ab',False,False,True)
    state('captured','cap','ab',True,False)
    state('edited-stale','cap','abc',True,True,bad=True)
    state('edited-invalid','cap','abc',False,True)
    state('done','done','ba',False,False)
    state('lost','done','ba',False,True,bad=True)
    prev.add_edge(m,'capture','idle','captured');prev.add_edge(m,'apply','captured','done')
    if mode=='corrected':prev.add_edge(m,'invalidate-on-edit','captured','edited-invalid')
    m['anchors']=[{'initial':'idle','edges':['capture','apply']}]
    # Listener module tracks only own event occurrence, not Paint permit.
    h=prev.blank({'case':'callback event frame-only','scope':'declared local event occurred; no guarantee of Paint capture state'}, {})
    prev.add_state(h,'pre',['pre'],{},True);prev.add_state(h,'post',['post'],{})
    prev.add_edge(h,'foreign-edit','pre','post');h['anchors']=[{'initial':'pre','edges':['foreign-edit']}]
    M={'capture':m,'listener':h};G=prev.blank({'case':'Paint actual reentry prefix' if mode=='stale' else 'controlled invalidation correction','pin':pin,
        'claim':'capture permit current and foreign C retained; corrected invalidation is not installed source'}, {'word':3,'permit':1,'foreign':1})
    P={};E={}
    for s,v in m['states'].items():
        P[s]={'capture':s,'listener':'post' if v['features']['foreign'] else 'pre'}
        prev.add_state(G,s,v['base'],dict(v['features']),s=='idle',s in m['bad']['lo'])
    def e(i,s,t,mp):prev.add_edge(G,i,s,t,i);E[i]=mp
    e('capture','idle','captured',{'capture':['capture'],'listener':[]})
    e('apply-direct','captured','done',{'capture':['apply'],'listener':[]})
    if mode=='stale':
        e('foreign','captured','edited-stale',{'capture':[],'listener':['foreign-edit']})
        e('apply-captured','edited-stale','lost',{'capture':['apply'],'listener':[]})
    else:e('foreign','captured','edited-invalid',{'capture':['invalidate-on-edit'],'listener':['foreign-edit']})
    G['anchors']=[{'initial':'idle','edges':['capture','apply-direct']},{'initial':'idle','edges':['capture','foreign']}]
    return M,G,P,E
def rust_coupling(M,G,P,E,mode):
    """Independently specified compact coordination relation over active
    bits/permits. Not a new application fact. Map the actual source steps in
    the wrapper to this locally checkable third module."""
    split=mode in ('stale-prepare','recheck','atomic-invalidate')
    flags=[False,True] if split else [False]
    Q=prev.blank({'case':'targeted coupling monitor '+mode,'scope':'two source owned functions projected to activity only; coordination is explicit controlled wrapper'}, {'A-active':1,'B-active':1,'permitA':1,'permitB':1})
    def id(a,b,u,v):return ''.join(str(int(z)) for z in [a,b,u,v])
    for a,b,u,v in itertools.product((False,True),(False,True),flags,flags):
        s=id(a,b,u,v);prev.add_state(Q,s,[a or b],{'A-active':a,'B-active':b,'permitA':u,'permitB':v},a and b and not u and not v,not(a or b))
    for s in Q['states']:
        a,b,u,v=(c=='1' for c in s)
        for owner in ('A','B'):
            other=b if owner=='A' else a;permit=u if owner=='A' else v
            def add(t,lab):prev.add_edge(Q,s+'|'+lab,s,t,lab)
            add(s,owner+'-true')
            if split:
                if other and not permit:add(id(a,b,True if owner=='A' else u,True if owner=='B' else v),owner+'-prepare')
                if permit and (other if mode=='recheck' else True):
                    t=(False,b,False,v) if owner=='A' else (a,False,u,False)
                    if mode=='atomic-invalidate':t=(*t[:2],False,False)
                    add(id(*t),owner+'-apply')
            elif other or mode=='unrestricted':
                add(id(False,b,u,v) if owner=='A' else id(a,False,u,v),owner+'-clear')
    Q['anchors']=[{'initial':'1100','edges':[]}]
    MM={**M,'coupling':Q};PP=copy.deepcopy(P);EE=copy.deepcopy(E)
    for s,z in PP.items():z['coupling']=id(z['A'][1]=='1',z['B'][1]=='1',s[-2]=='1',s[-1]=='1')
    for e,v in G['edges']['hi'].items():
        src=PP[v['from']]['coupling'];dest=PP[v['to']]['coupling'];lab=v['label'];k=src+'|'+lab
        # Check even unreachable upper global edges against independent compact
        # wrapper semantics, not infer this monitor merely from observed paths.
        need(k in Q['edges']['hi'] and Q['edges']['hi'][k]['to']==dest,'coupling projection mismatch')
        EE[e]['coupling']=[k]
    return MM,PP,EE

def action_counts(G,M,kind):
    out={}
    for e,v in G['edges']['hi'].items():
        if kind=='product':
            lab=v['label'];out[e]={k:int(lab.startswith(k+':')) for k in M}
        elif kind=='rust':
            lab=v['label'];who=lab.split('-')[0];action=lab.split('-')[1];out[e]={k:int(k=='coupling' or k==who and action!='prepare') for k in M}
        elif kind=='paint':
            # A modeled capture-frame invalidation is one local env transition,
            # unlike the claimed zero-step listener-only reentry.
            lab=v['label'];out[e]={'capture':int(lab!='foreign' or G['scope']['case'].startswith('controlled')),'listener':int(lab=='foreign')}
        else:raise ValueError('unknown count contract')
    return out
def shared_environment_conflict():
    M={}
    for k,ok in [('A',0),('B',1)]:
        m=prev.blank({'case':'controlled shared-mode '+k}, {'mode':1})
        for v in (0,1):
            prev.add_state(m,f's{v}',['start',v],{'mode':v},True)
            prev.add_state(m,f't{v}',['done',v,v==ok],{'mode':v},bad=v!=ok)
            prev.add_edge(m,'step'+str(v),f's{v}',f't{v}',str(v))
        m['anchors']=[{'initial':f's{ok}','edges':['step'+str(ok)]}]
        prev.assume(m,'only-own-mode','shared external mode must equal '+str(ok),lambda s:int(s[-1])!=ok,lambda i,e:int(e['from'][-1])!=ok)
        M[k]=m
    G,P,E=make_product(M)
    # Restrict to globally consistent one semantic environment cell, versus
    # the false independent choice of a different mode per component.
    keep=[s for s,p in P.items() if p['A'][-1]==p['B'][-1]]
    G=restrict(G,keep,anchors=[{'initial':atom([f's{v}',f's{v}']),'edges':[]} for v in (0,1)])
    P={s:p for s,p in P.items() if s in G['states']};E={e:p for e,p in E.items() if e in G['edges']['hi']}
    G['scope']={**G['scope'],'case':'shared environmental mode consistency','one_semantic_mode_cell':True}
    return M,G,P,E
def story_macro():
    m=prev.story();M={'S':m};G=prev.blank({'case':'explicit two-redo macro over source first-call relation','scope':'one macro emits exactly two admitted source helper steps, fixed length4 and owner, only endpoints global; local covers its own micro-prefixes, no hidden global cross-module effect claim'}, {})
    P={};E={};adj=collections.defaultdict(list)
    for i,e in m['edges']['hi'].items():adj[e['from']].append((i,e['to']))
    for s in m['initial']['hi']:
        a='pre:'+s;prev.add_state(G,a,['pre'],{},True);P[a]={'S':s}
        for i,x in adj[s]:
            for j,t in adj[x]:
                z='post:'+t
                if z not in G['states']:prev.add_state(G,z,['post'],{});P[z]={'S':t}
                k=a+'|'+i+'|'+j;prev.add_edge(G,k,a,z,'two-redo',i in m['edges']['lo'] and j in m['edges']['lo']);E[k]={'S':[i,j]}
    G['anchors']=[{'initial':s,'edges':[]} for s in G['initial']['lo']]
    A={i:{'S':2} for i in G['edges']['hi']}
    return M,G,P,E,A

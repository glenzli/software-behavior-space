"""Actual archived local source relations + explicit controlled compositions."""
import hashlib,itertools,json,sys
from pathlib import Path
from contracts import *
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
INTERVAL=ARCH/'interval-policy'
PINS={'rust-fresh/results.json':'a8814cec619f3228d22ff07b61e0b891049f04ca0a15112196e30488539c5915',
      'obligation-closure/results.json':'4e3caaf2dc596f6fcea54504330e49890d669ef3aedf100bb2406fb5792c4001',
      'paint-composition/results.json':'34099ed0a4c1bffd1a894eb4d52804bb76b1e8c00cae1c92054bd8c360b92c37'}
CODE_PINS={'interval.py':'4b229f8e214d96796ce44f0c6b959f3d16d256ead878e2e3b7ee83d64f33eca5',
           'source_models.py':'307b33c16bdca629f793b5dceac1f661bb38db1f75fe63cac4cbc4471c8f7ffb'}
def source(file):
    b=(ARCH/file).read_bytes();need(hashlib.sha256(b).hexdigest()==PINS[file],'source archive changed');return json.loads(b)
def blank(scope,D,alias=None,initial=None):
    return {'scope':scope,'domains':D,'alias_binding':alias or {v:v for v in D},
            'factors':[],'actions':[],'initial_good':initial or {v:d[0] for v,d in D.items()}}
def factor(m,id,vs,fn):
    # Map logical field references to *semantic* storage before determining
    # predicate support. Coincident names become same variable. This grammar
    # is exact for point predicates; effect conflicts handled separately.
    alias=m['alias_binding'];act=list(dict.fromkeys(alias[v] for v in vs));D=m['domains']
    vals=[]
    for x in assignments(D,act):
        if fn({v:x[alias[v]] for v in vs}):vals.append([x[v] for v in act])
    m['factors'].append({'id':id,'vars':act,'allowed':vals})
def effect(setv=None,havoc=()):return {'set':setv or {},'havoc':sorted(set(havoc))}
def action(m,id,reads,fun,scope):
    # fun consumes exact logical read tuple; produces (lower, upper)
    # descriptors. Multiple writes to same physical cell with conflicting
    # constants cannot be resolved by this unordered descriptor grammar.
    A=m['alias_binding'];D=m['domains'];vs=list(dict.fromkeys(A[v] for v in reads))
    def translate(e):
        w={};h={A[v] for v in e['havoc']}
        for v,val in e['set'].items():
            k=A[v];need(k not in w or key(w[k])==key(val),'alias write order not represented')
            w[k]=val
        need(not h&set(w),'ambiguous alias havoc/set')
        return effect(w,h)
    rows=[]
    for x in assignments(D,vs):
        lo,hi=fun({v:x[A[v]] for v in reads})
        rows.append({'pre':[x[v] for v in vs],'lo':[translate(e) for e in lo],'hi':[translate(e) for e in hi]})
    m['actions'].append({'id':id,'reads':vs,'rows':rows,'effect_scope':scope})
def exact(e):return [e],[e]

def rust(n,alias_present=False,amount_domain=None,unknown=False):
    # Use accepted path certificate and verify hidden frames from frozen IR.
    for f,h in CODE_PINS.items():need(hashlib.sha256((INTERVAL/f).read_bytes()).hexdigest()==h,'prior source checker drift')
    sys.path.insert(0,str(INTERVAL))
    import source_models as sm
    s=sm.load_rust();ir=source('rust-fresh/results.json')['variants']['fixed']['ir']
    need(s['paths']['true']['present']==['const',True] and s['paths']['false']['present']==['const',False]
         and s['paths']['false']['enabled']==s['paths']['false']['bypassed']==['const',False]
         and s['paths']['true']['enabled']==['old','enabled'] and s['paths']['true']['bypassed']==['old','bypassed']
         and all(t[k]==['old',k] for t in s['paths'].values() for k in ('amount_percent','model'))
         and ir['effects']==[],'source frame changed')
    need(not alias_present or n==2,'controlled alias size')
    D={};A={};init={}
    for i in range(n):
        for f,domain in [('present',[False,True]),('enabled',[False,True]),('bypassed',[False,True]),('amount_percent',list(range(256)) if amount_domain is None else amount_domain),('model',['RawNindPublicBayerRelease5_6_0'])]:
            v=f'r{i}.{f}';q=('shared.present' if alias_present and f=='present' else v)
            A[v]=q;D[q]=domain;init[q]=domain[0]
    m=blank({'case':f'rust-{n}-copies'+('-controlled-alias' if alias_present else '')+('-unknown-call' if unknown else ''),
             'source':s,'scope':'explicit product of isolated owned-record pure method; no app operations',
             'new_assumptions':'shared present is a synthetic lowering collision, not a Rust ownership claim' if alias_present else 'explicit distinct owned record locations and no other writers in the modeled protocol',
             'initial':'all invariant states conditional; supplied satisfying example as nonempty witness'},D,A,init)
    for i in range(n):
        p,e,b=[f'r{i}.{f}' for f in ('present','enabled','bypassed')]
        factor(m,f'valid-{i}',[p,e,b],lambda x,p=p,e=e,b=b:x[p] or not(x[e] or x[b]))
        for val in [False,True]:
            def step(x,p=p,e=e,b=b,val=val):
                # Source paths assignment only; identity writes omitted, old
                # flags/amount/model preserved when present true.
                w={p:val} if val else {p:False,e:False,b:False}
                return exact(effect(w))
            action(m,f'set-{i}-{int(val)}',[],step,'frozen Rust complete owned path, exact isolated function')
    if unknown:
        # An unqualified writer cannot inherit any known frame. The upper
        # descriptor projects arbitrary writes only into each tested property.
        action(m,'unknown-external-call',[],lambda x:([],[effect(havoc=A.keys())]),'unknown footprint, all modeled actual cells potentially affected; synthetic')
    return m

def story(mode='original'):
    d=source('obligation-closure/results.json');a=d['ast']['deferral'];ver=d['virtualMutation']
    need(d['revision']=='9e3353d39418f1577248dfe74d986099ebd4e16f' and a['closedFrame'] and a['guard']=='truthy(project.publishing)'
         and a['writes']==['project.deferredNativeUpdate'] and a['protected']==['project.publishing','project.nativeState'],'source guarded frame')
    need(d['graphResults']['T-all-await-interleavings']['status']=='UNKNOWN' and ver['deferral']['writes']==['project.deferredNativeUpdate','project.publishing']
         and ver['actualTwoDeliveryOriginal'][0]['publishingTruthy'] and not ver['actualTwoDeliveryVirtualMutant'][0]['publishingTruthy'],'original/mutant archive evidence')
    # Live exact bytes independently match the archived fixed source; verify
    # bounded chronology branch rather than extrapolating sample max behavior.
    raw=(Path.home()/'lab/storybook-co-editor/app/src/project/nativeSync.ts').read_bytes()
    livehash=hashlib.sha256(raw).hexdigest()
    need(livehash==d['sourceBinding']['app/src/project/nativeSync.ts']['sha256'],'guarded source live bytes not frozen')
    text=raw.decode()
    need('return Date.parse(incoming) < Date.parse(current);' in text and
         'if (!deferred || !isEarlierRevision(update.state.last_modified, deferred.state.last_modified)) {\n            project.deferredNativeUpdate = update;\n        }\n        return null;' in text,
         'unrecognized bounded chronology branch')
    D={'active':[False,True],'publishing':[False,True],'nativeRef':['E','F'],'expectedRef':['E','F'],'deferred':[0,3,4],'floor':[0,3,4]}
    initial={'active':True,'publishing':True,'nativeRef':'E','expectedRef':'E','deferred':0,'floor':0}
    m=blank({'case':'storybook-deferral-'+mode,'archive_pin':PINS['obligation-closure/results.json'],'source_revision':d['revision'],
       'guarded_source':a,'pinned_live_source_sha256':livehash,'associated_mutant_source':ver['deferral']['sourceSliceSha'] if mode=='mutant' else None,
       'scope':'plain data, original Date.parse, fixed owner, increasing d3/d4 revision domain; frozen known callback prefix only; inactive/out-of-guard behavior conservatively unknown',
       'model_monitors':'active, expectedRef and floor are independent immutable contract observations outside callback writes',
       'initial':'active prefix can start at any satisfying declared local tuple; archived actual original/virtual two-delivery witness separately checked'},D,None,initial)
    factor(m,'guard-held',['active','publishing'],lambda x:not x['active'] or x['publishing'])
    factor(m,'native-reference-held',['active','nativeRef','expectedRef'],lambda x:not x['active'] or x['nativeRef']==x['expectedRef'])
    factor(m,'deferred-above-floor',['active','deferred','floor'],lambda x:not x['active'] or x['deferred']>=x['floor'])
    for v in (3,4):
        def step(x,v=v):
            if x['publishing']:
                sets={'deferred':max(x['deferred'],v)}
                if mode=='mutant':sets['publishing']=False
                return exact(effect(sets))
            return [],[effect(havoc=['publishing','nativeRef','deferred'])]
        action(m,'deliver-'+str(v),['publishing','deferred'],step,'publishing=true known exact deferral; outside branch opaque (logical monitors retained)')
    if mode=='unknown':
        action(m,'unclosed-async-writer',[],lambda x:([],[effect(havoc=['publishing','nativeRef','deferred'])]),'unknown writer in active owner, no unmodeled frame claimed')
    return m

def paint(mode='stale'):
    d=source('paint-composition/results.json');w=d['boundaryWitnesses']['reentryAfterFreshnessCheck']
    need(d['revision']=='6f740969ae0c6188e6845a9d62995f7890981669' and w['preRootReferencePassed'] and w['subscribedCallbackReentered']
         and [x['ids'] for x in w['publishedStates']]==[['a','b'],['a','b','c'],['b','a']] and w['interveningLayerCAbsentAfterCapturedMove'],'frozen reentry witness')
    D={'phase':['idle','captured','done'],'permit':[False,True],'word':['ab','abc','ba'],'foreignC':[False,True]}
    init={'phase':'idle','permit':False,'word':'ab','foreignC':False}
    m=blank({'case':'paint-capture-callback-compose-'+mode,'source_pin':PINS['paint-composition/results.json'],'source_revision':d['revision'],
       'scope':'explicit small source witness projection and candidate guard contract; no claim global Paint coverage; capture old snapshot ab and planned ba',
       'mutation':'invalidate permit on actual foreign edit is a controlled model alternative only' if mode=='invalidate' else 'source archived old prefix sequence',
       'initial':'only listed explicit witness is known initial; arbitrary invariant states are only inductiveness checks'},D,None,init)
    factor(m,'capture-permit-relative-to-current',['phase','permit','word'],lambda x:x['phase']!='captured' or not x['permit'] or x['word']=='ab')
    factor(m,'foreign-layer-preserved',['foreignC','word'],lambda x:not x['foreignC'] or 'c' in x['word'])
    action(m,'capture-guard',['phase','word'],lambda x:exact(effect({'phase':'captured','permit':True})) if x=={'phase':'idle','word':'ab'} else ([],[]),'frozen successful pre-root check, explicit only ab capture')
    def frem(x):
        if x['phase']!='captured' or x['word']!='ab':return [],[]
        sets={'word':'abc','foreignC':True}
        if mode=='invalidate':sets['permit']=False
        return exact(effect(sets))
    action(m,'listener-foreign-edit',['phase','word'],frem,'actual controlled callback adds C after guard; optional synthetic permit invalidation')
    action(m,'apply-captured',['phase','permit'],lambda x:exact(effect({'word':'ba','phase':'done'})) if x=={'phase':'captured','permit':True} else ([],[]),'frozen captured old result on same witness, no other modeled action')
    return m

def qualification_traces(m,acts):
    """Concrete lower path from known initial, used separately from inductiveness."""
    q=action_map(m);x=dict(m['initial_good']);P=[x]
    for id in acts:
        row=row_for(q[id],x);need(len(row['lo'])==1,'non-unique lower fixture exit')
        x=next(post_on(row['lo'][0],x,m['domains'],m['domains']));P.append(x)
    return {'actions':acts,'states':P,'violations':[{'step':i,'factor':f['id']} for i,x in enumerate(P) for f in m['factors'] if not factor_satisfies(f,x)]}

def guard_correlation():
    # A compact example in which local counterexample can only be excluded by
    # a nonlocal coupling chain; the imported factor grows the scope by one hidden cell.
    D={v:[False,True] for v in ['left','bridge','right']}
    m=blank({'case':'controlled-relational-rely-chain','scope':'supplied finite factor model; all invariant states initial'},D)
    factor(m,'left-false',['left'],lambda x:not x['left'])
    factor(m,'bridge-right',['bridge','right'],lambda x:x['bridge']==x['right'])
    factor(m,'bridge-false',['bridge'],lambda x:not x['bridge'])
    # A local projection sees an infeasible mismatch; simultaneous closure
    # uses the other factor to identify right=left, frame bridge.
    action(m,'copy-right-to-left',['right'],lambda x:exact(effect({'left':x['right']})),'explicit field copy, not product source')
    return m

def rust_shared_gate(n,atomic=True,amount_domain=None):
    """A controlled wrapper composition of accepted isolated Rust functions.
    The shared gate and cross-record atomic action are assumptions, not product features."""
    m=rust(n,amount_domain=amount_domain)
    m['scope']={**m['scope'],'case':f'rust-{n}-shared-gate-'+('atomic' if atomic else 'premature-gate-off'),
                'wrapper_assumption':'synthetic read guard for enabling and simultaneous atomic clearing on master off' if atomic else 'synthetic non-atomic first gate-off, records not yet cleared'}
    m['domains']['master.enabled']=[False,True];m['alias_binding']['master.enabled']='master.enabled';m['initial_good']['master.enabled']=True
    for i in range(n):
        p=f'r{i}.present'
        factor(m,'gated-'+str(i),['master.enabled',p],lambda x,p=p:x['master.enabled'] or not x[p])
        # True source path guarded by a pure shared read. Source method itself
        # does not supply this wrapper and is not claimed to enforce the gate.
        a=next(a for a in m['actions'] if a['id']==f'set-{i}-1')
        a['reads']=['master.enabled'];r=a['rows'][0]
        a['rows']=[{'pre':[False],'lo':[],'hi':[]},{'pre':[True],'lo':r['lo'],'hi':r['hi']}]
        a['effect_scope']+='; hypothetical master guard'
    action(m,'master-on',[],lambda x:exact(effect({'master.enabled':True})),'controlled master field')
    W={'master.enabled':False}
    if atomic:
        # Compose pure source false transforms on *distinct* owned copies.
        # Exposing the combined effect at one step requires independent atomic
        # transaction/exclusivity. We do not assert this exists in source UI.
        for i in range(n):
            W.update({f'r{i}.{f}':False for f in ['present','enabled','bypassed']})
    action(m,'master-off',[],lambda x:exact(effect(W)),'controlled simultaneous false transforms' if atomic else 'controlled premature state update')
    return m

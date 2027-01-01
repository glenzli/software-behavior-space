"""Read only prior accepted archives; all new compositions explicitly declared."""
import sys,itertools,json,hashlib,copy
from pathlib import Path
from region import need,digest,atom
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
PINS={
'may-must-refinement/fixtures.py':'64c14d68991556f128f406a7c29f11bdb22731b0a42cc5019a2c59d91b2d6543',
'may-must-refinement/refinement.py':'4a55ccb61dacf1b2da0f3180ec13b12ad74f843a98731c8a357ef4a88b497396',
'may-must-refinement/results.json':'2d2d3a9fd58c33de2e08428813287c1f9acdc175131c5b8faa8af4d8dcf1b2fe',
'local-contracts/results.json':'6ac23e76366946a12ca629046cdb75909420e0acc8c8e6ba35f1f38900f6eba3',
'rust-fresh/results.json':'a8814cec619f3228d22ff07b61e0b891049f04ca0a15112196e30488539c5915',
'rust-fresh/check.py':'316849ff8a679d7e0cf316896d97bf7f7bb59474bc068194692234e9aa0199bf',
}
# Use the archived Rust IR directly and check both complete control paths,
# rather than rerunning the prior source program.
def read(p):
    b=(ARCH/p).read_bytes();need(hashlib.sha256(b).hexdigest()==PINS[p],'changed archive '+p);return json.loads(b)
def prev():
    for p in ('may-must-refinement/fixtures.py','may-must-refinement/refinement.py','may-must-refinement/results.json'):
        need(hashlib.sha256((ARCH/p).read_bytes()).hexdigest()==PINS[p],'changed prior relation')
    sys.path.insert(0,str(ARCH/'may-must-refinement'))
    import fixtures
    return fixtures

def blank(scope,cost):
    return {'scope':scope,'states':{},'features':{f:{'cost':v} for f,v in cost.items()},'assumptions':{},'initial':{'lo':[],'hi':[]},'bad':{'lo':[],'hi':[]},'edges':{'lo':{},'hi':{}},'anchors':[]}
def add_state(m,s,base,features,initial=False,bad=False,upper_bad=False):
    need(s not in m['states'],'duplicate state')
    m['states'][s]={'base':base,'features':features}
    if initial:
        for d in m['initial'].values():d.append(s)
    if bad or upper_bad:m['bad']['hi'].append(s)
    if bad:m['bad']['lo'].append(s)
def add_edge(m,i,s,t,label=None,lo=True):
    need(i not in m['edges']['hi'],'duplicate edge')
    e={'from':s,'to':t,'label':label}
    m['edges']['hi'][i]=e
    if lo:m['edges']['lo'][i]=e
    return i
def assume(m,name,description,I=None,E=None):
    m['assumptions'][name]={'meaning':description,'reject_initial':sorted(s for s in m['initial']['hi'] if I is not None and I(s)),
        'reject_edges':sorted(i for i,e in m['edges']['hi'].items() if E is not None and E(i,e))}
def base_bad(x):return bool(x)
def paint(wrong=False,strict=False):
    s=prev();x,_=s.paint(wrong);_,r,q,_=s.gen_data();by={z['id']:z['input'] for z in r['rows']}
    costs={'hasA':1,'hasB':1,'layerCount':2,'memberMask':4,'currentWord':6,'compatible-derived':4,'lateRefSame':1}
    m=blank({'case':'paint-'+('stale-policy' if wrong else 'fixed-guard')+('-strict-anchors' if strict else ''),
       'source':x['scope'],'feature_scope':'stable frozen input row; compatibility derived from A,B,count, its cost not a measured runtime read',
       'baseline':'phase, explicit action at suffix and terminal bad-property coloring; these are known IR/control/monitor labels, not additional free app sensor'},costs)
    for i,v in x['states'].items():
        a=by[v['row']];f={k:a[k] for k in costs if k!='compatible-derived'};f['compatible-derived']=a['hasA'] and a['hasB'] and a['layerCount']==2
        base=[v['phase'],v.get('action') if v['phase']=='suffix' else v.get('meets_independent_requirement')]
        add_state(m,i,base,f,i in x['initial']['lo'],i in x['bad']['lo'])
    for u,V in x['edges']['hi'].items():
        for j,v in enumerate(V):add_edge(m,u+'->'+str(j),u,v,lo=v in x['edges']['lo'][u])
    def compat(s):return m['states'][s]['features']['compatible-derived']
    def path(s):i=next(i for i,e in m['edges']['lo'].items() if e['from']==s);t=m['edges']['lo'][i]['to'];j=next(j for j,e in m['edges']['lo'].items() if e['from']==t);return {'initial':s,'edges':[i,j]}
    m['anchors']=[path(next(s for s in m['initial']['lo'] if compat(s)))]
    if strict:m['anchors'].append(path(next(s for s in m['initial']['lo'] if not compat(s))))
    if wrong or strict:
        # These are restrictions on the frozen input cut, not result filtering.
        assume(m,'cut-compatible','environment/cut contains both captured IDs and exactly two members, invariant frozen row; filters pre-states and action source rows',
               lambda s:not compat(s),lambda i,e:not compat(e['from']))
        assume(m,'initial-compatible-only','only initial row compatibility is promised, no extra effect/suffix restriction',
               lambda s:not compat(s))
        assume(m,'cut-has-A','only frozen cut rows containing A are admitted',
               lambda s:not m['states'][s]['features']['hasA'],lambda i,e:not m['states'][e['from']]['features']['hasA'])
    return m

def story():
    src=prev();x,_=src.story('redo');cost={'cursor':2,'remaining':2,'gt0':1,'gt1':1,'parity':1,'last-result':1,'layout':1}
    m=blank({'case':'storybook-length4-no-premature-top','source':x['scope'],
        'requirement':'start physical index 0, cannot reach top index3 before 3 declared redo invocations; this is a positive expected minimum latency in step count, not a claimed software defect when top is reached at step3',
        'baseline':'top/other property coloring; same fixed four-entry length; no wall-clock claim'},cost)
    K={s for s,v in x['states'].items() if v['length']==4}
    for s in sorted(K):
        v=x['states'][s];i=v['index'];f={'cursor':i,'remaining':v['remaining'],'gt0':i>0,'gt1':i>1,'parity':i%2,'last-result':v['last_result'],'layout':v['layout']}
        add_state(m,s,['top' if v['top'] else 'other'],f,s in x['initial']['lo'],v['top'])
    for s in sorted(K):
        for j,t in enumerate(x['edges']['hi'][s]):
            need(t in K,'escaped length4');add_edge(m,s+'->'+str(j),s,t,lo=t in x['edges']['lo'][s])
    m['anchors']=[{'initial':s,'edges':[]} for s in m['initial']['lo']]
    return m

def story_guard(N):
    z=read('local-contracts/results.json')['cases']['story-original'];need(set(z['evaluability']['joint_inductive_factor_ids'])=={'guard-held','native-reference-held','deferred-above-floor'},'lost source guard closure')
    m=blank({'case':'storybook-known-deliveries-then-unqualified-tail','frame_source':z['source_model_digest'],
        'condition':'first N calls from matched-workspace guarded callbacks d3/d4, state frame same owner and plain data; at N allow an explicitly modeled unqualified external effect',
        'N':N,'actual_sources':'source-proved known callbacks; external effect upper-only controlled boundary, not product event',
        'baseline':'logical guard/reference safety property coloring plus step index known by bounded driver; no inference of source after N'}, {'deferred':2})
    for i in range(N+2):
        for d in (0,3,4):
            s=f'{i}:{d}';add_state(m,s,[i,True],{'deferred':d},i==0 and d==0)
    add_state(m,'bad',[N+1,False],{'deferred':0},upper_bad=True)
    for i in range(N+1):
        for d in (0,3,4):
            s=f'{i}:{d}'
            for k in (3,4):add_edge(m,f'{s}:deliver{k}',s,f'{i+1}:{max(d,k)}','known-delivery')
            if i==N:add_edge(m,f'{s}:unknown-writer',s,'bad','external-unqualified',False)
    m['anchors']=[{'initial':'0:0','edges':[f'{i}:{0 if i==0 else 3}:deliver3' for i in range(N+1)]}]
    assume(m,'only-known-delivery-frames','exclude unqualified external writers; source/environment contract must establish this, not inferred from absence of tests',E=lambda i,e:e['label']=='external-unqualified')
    return m

def rust_paths():
    need(hashlib.sha256((ARCH/'rust-fresh/check.py').read_bytes()).hexdigest()==PINS['rust-fresh/check.py'],'historical source checker pin')
    z=read('rust-fresh/results.json')['variants']['fixed'];ir=z['ir']
    need(z['source_identity']['revision']=='cbc18af56eeef1a584e92fabc4081fe6d8af2423' and z['source_identity']['facet']=='historical-fixed','wrong historical Rust')
    need(ir['record']=={'amount_percent':'u8','bypassed':'bool','enabled':'bool','model':'RawFoundationDenoiseModel','present':'bool'} and ir['action']=={'present':'bool'} and ir['effects']==[] and ir['frame_fields']==['model','amount_percent'] and ir['enum']=={'RawFoundationDenoiseModel':['RawNindPublicBayerRelease5_6_0']},'wrong known source record')
    seen=set();paths={}
    def value(e,v):
        if e==['action','present']:return v
        need(e[0]=='lit' and type(e[1]) is bool,'source operand');return e[1]
    for v in (False,True):
        k=ir['entry'];visited=set();r={f:['old',f] for f in ir['record']}
        while True:
            need(k not in visited and k in ir['blocks'],'open CFG');visited.add(k);seen.add(k);b=ir['blocks'][k];returned=False
            for i,s in enumerate(b['steps']):
                if s==['return-owned-copy']:
                    need(i==len(b['steps'])-1,'non-final returned copy');returned=True
                else:
                    need(s[0]=='set-owned-field' and s[1] in ('present','enabled','bypassed'),'unhandled source write');r[s[1]]=['const',value(s[2],v)]
            t=b['term']
            if t==['return']:
                need(returned,'missing copy');break
            need(not returned,'return before branch')
            if t[0]=='branch':k=t[2] if value(t[1],v) else t[3]
            elif t[0]=='jump':k=t[1]
            else:raise ValueError('unrecognized block')
        want={f:['old',f] for f in ir['record']};want['present']=['const',v]
        if not v:want['enabled']=want['bypassed']=['const',False]
        need(r==want,'source path changed');paths[v]=r
    need(seen==set(ir['blocks']),'incomplete source path proof')
    return z,paths

def rust(alias=False,opaque=False):
    src,P=rust_paths();F=['present','enabled','bypassed'];names=['A.'+k for k in F]+['B.'+k for k in F]
    m=blank({'case':'rust-two-owned-records'+('-controlled-alias' if alias else '')+('-unknown-effect' if opaque else ''),
       'source_identity':src['source_identity'],'source_ir_sha256':src['ir_sha256'],'frame_fields':['amount_percent','model'],
       'scope':'only two copies of frozen isolated owned method; amount_percent and model arbitrary frame symbols, no app-level claim',
       'requirement':'designated A flags enabled and bypassed stay true; initially both true; other record policy unrestricted',
       'baseline':'A flags conjunction property coloring; known semantic identity and frame fields. Controlled alias maps B target to A, not real Rust ownership',
       'represented_full_record_pairs':64*256**2}, {k:1 for k in names})
    def id(x):return ''.join(str(int(b)) for b in x)
    for x in itertools.product((False,True),repeat=6):
        f=dict(zip(names,x));add_state(m,id(x),[x[1] and x[2]],f,x[:3]==(True,True,True),not(x[1] and x[2]))
    for x in itertools.product((False,True),repeat=6):
        s=id(x)
        for index,req in itertools.product(range(2),(False,True)):
            j=0 if alias else index;old=dict(zip(F,x[j*3:j*3+3]));r=P[req]
            new=[old[r[k][1]] if r[k][0]=='old' else r[k][1] for k in F]
            t=id(x[:3*j]+tuple(new)+x[3*j+3:]);lab=('A' if index==0 else 'B')+('T' if req else 'F')
            add_edge(m,s+':'+lab,s,t,lab)
        if opaque:
            # No proof of upper frame. One possible arbitrary bad target,
            # but no asserted lower edge/witness from source.
            for t in m['states']:add_edge(m,s+':opaque:'+t,s,t,'opaque',False)
    m['anchors']=[{'initial':'111111','edges':['111111:AT','111111:BT']}]
    if not alias:m['anchors'].append({'initial':'111111','edges':['111111:BF']})
    assume(m,'A-true-requests','all declared A requests use present=true',E=lambda i,e:e['label']=='AF')
    assume(m,'all-true-requests','all declared A and B requests use present=true',E=lambda i,e:e['label'] in ('AF','BF'))
    assume(m,'A-no-clearing-while-both-true','A false excluded while both A flags are set',E=lambda i,e:e['label']=='AF' and e['from'][1:3]=='11')
    assume(m,'B-true-requests','all declared B requests use present=true',E=lambda i,e:e['label']=='BF')
    if opaque:assume(m,'closed-external-frame','external writer does not occur in admitted protocol (requires separate evidence)',E=lambda i,e:e['label']=='opaque')
    return m

def controlled():
    # Hidden state affects only alternative paths; no full support solves
    # if admitted observation grammar cannot separate stitched endpoints.
    m=blank({'case':'controlled-missing-feature','scope':'upper may path not concretely composable; no source claim'}, {'same':1})
    for s,b in [('a','start'),('x','mid'),('y','mid'),('e','ok'),('z','bad')]:
        add_state(m,s,[b],{'same':0},s=='a',s=='z')
    add_edge(m,'ax','a','x');add_edge(m,'xe','x','e');add_edge(m,'yz','y','z')
    m['anchors']=[{'initial':'a','edges':['ax','xe']}]
    return m

def family():
    return {'paint-correct':paint(),'paint-anchors':paint(strict=True),'paint-stale':paint(wrong=True),
            'storybook':story(),'story-guard20':story_guard(20),'rust':rust(),'rust-alias':rust(alias=True),'rust-opaque':rust(opaque=True),'missing-feature':controlled()}

def rust_at_least_one(dynamic=False,strict=False):
    m=rust()
    m['scope']={**m['scope'],'case':'rust-any-owner-keeps-active'+('-dynamic' if dynamic else ''),
                'requirement':'at least one of the two owners keeps its enabled and bypassed flags; initially both do',
                'controlled_assumption':'coordinating guard is new proposed environment contract, not existing source behavior'}
    m['features']={'A-active':{'cost':1},'B-active':{'cost':1}}
    m['initial']={'lo':[],'hi':[]};m['bad']={'lo':[],'hi':[]}
    for s,v in m['states'].items():
        a=s[1:3]=='11';b=s[4:6]=='11';v['features']={'A-active':a,'B-active':b};v['base']=[a or b]
        for k in ('lo','hi'):
            if a and b:m['initial'][k].append(s)
            if not(a or b):m['bad'][k].append(s)
    m['assumptions']={};m['anchors']=[{'initial':'111111','edges':['111111:AT','111111:BT']}]
    if strict:m['anchors'] += [{'initial':'111111','edges':['111111:AF']},{'initial':'111111','edges':['111111:BF']}]
    assume(m,'keep-A','no present=false request for A',E=lambda i,e:e['label']=='AF')
    assume(m,'keep-B','no present=false request for B',E=lambda i,e:e['label']=='BF')
    if dynamic:
        assume(m,'coordination-guard','present=false request permitted only while the other record still has both flags',
               E=lambda i,e:e['label']=='AF' and e['from'][4:6]!='11' or e['label']=='BF' and e['from'][1:3]!='11')
    return m

def rising(n,derived=False):
    F={'f'+str(j):1 for j in range(1,n+1)}
    if derived:F['aggregate-valid']=n
    m=blank({'case':'controlled-arbitrarily-growing-support','n':n,
             'scope':'finite source-independent lower-bound family, chosen feature language excludes aggregate unless explicitly supplied'},F)
    for j in range(n+1):
        f=dict.fromkeys(F,0);add_state(m,'g'+str(j),['good',j],f,j==0)
        if j<n:
            f=dict.fromkeys(F,0);f['f'+str(j+1)]=1
            if derived:f['aggregate-valid']=1
            add_state(m,'decoy'+str(j),['good',j],f)
            add_state(m,'bad'+str(j+1),['bad',j+1],dict.fromkeys(F,0),bad=True)
    for j in range(n):
        add_edge(m,'g'+str(j)+'-step','g'+str(j),'g'+str(j+1))
        add_edge(m,'decoy'+str(j)+'-fail','decoy'+str(j),'bad'+str(j+1))
    m['anchors']=[{'initial':'g0','edges':['g'+str(j)+'-step' for j in range(n)]}]
    return m

"""Archived source-bound microstep models with explicit new composition drivers.
All source qualification is frozen; no fresh source execution."""
from pathlib import Path
import hashlib,itertools,json,sys,types
from refinement import atom,need,digest
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
ROOT=ARCH.parent.parent
STORY_PINS={'experiments/retry/storybook/plan.json':'1efd71322de61b98bc1eaa2b3e9de2a289aff6f2e17d6c227b4788fa3e1bdb93',
'experiments/retry/storybook/evidence.json':'4548ca38da913388c9f71eba4a105d57c90f41d075c3591be94bca4d484a195e',
'experiments/retry/storybook/saturation-evidence.json':'62dfd934859471054a777d3107621fb185c42b159b962f3f0eea180d52159e1a'}
GP={'core.py':'a8870e1a71684028f6dbbef0dc684b7206a5a93bcfdd70091e795ebac0a8e2ed',
'adapters.py':'5c71ae05593927fc40b29156ec8ca83f4fff84439cf6cf2a52a1b1dfe51aa6d5',
'manifest.json':'0e7b8fe2aa65f7a8924cadec16289f153f83070999495d1fc891f7fa20015223',
'results.json':'1bc200a66985c2f92d67713d057a258116575e564a8a0554446fce4725aaaff9'}

def checked(p,h):
    b=p.read_bytes();need(hashlib.sha256(b).hexdigest()==h,'archive pin '+str(p.name));return b
def make(scope,states,I,B,G,lo,hi=None,ilo=None,blo=None,glo=None,dhi=(),dlo=()):
    def nl(x):return sorted(set(x))
    def edge(x):return {s:nl(x[s]) for s in states}
    return {'scope':scope,'states':states,'initial':{'lo':nl(I if ilo is None else ilo),'hi':nl(I)},
            'bad':{'lo':nl(B if blo is None else blo),'hi':nl(B)},
            'goal':{'lo':nl(G if glo is None else glo),'hi':nl(G)},
            'diverge':{'lo':nl(dlo),'hi':nl(dhi)},'edges':{'lo':edge(lo),'hi':edge(lo if hi is None else hi)}}

def story_steps():
    art={f:json.loads(checked(ROOT/f,h)) for f,h in STORY_PINS.items()}
    plan=art['experiments/retry/storybook/plan.json'];e=art['experiments/retry/storybook/evidence.json'];sat=art['experiments/retry/storybook/saturation-evidence.json']
    need(e['plan']==plan['seal']=='ba4ce7c061c98ee72920b6be35847052349fa13d8286cdd2a4cc8e9d6b4c4f92','Storybook plan seal')
    need(plan['extraction']['revision']=='9e3353d39418f1577248dfe74d986099ebd4e16f' and plan['nativeScope']['guard']=='non-reentrant, fixed pre-state and no shared writes','Storybook scope')
    native=e['native']['rows'];entries={};edges={};checks=0
    for r in native:
        a=r['id'].split('.')
        if len(a)!=6 or a[0]!='original':continue
        _,lay,n,i,op,mode=a;n=int(n);i=int(i)
        need(lay in ('distinct','repeated') and 1<=n<=4 and 0<=i<n and op in ('redo','undo') and mode in ('normal','before','afterEvent'),'unexpected original row')
        k=(lay,n);x=r['retry'][0];b=x['before'];t=x['after']
        need(len(b['entries'])==n and b['index']==i and b['canUndo']==(i>0) and b['canRedo']==(i<n-1),'bad original setup')
        if k in entries:need(entries[k]==b['entries'],'history layout changed')
        else:entries[k]=b['entries']
        j=min(n-1,i+1) if op=='redo' else max(0,i-1)
        need(t['index']==j and t['entries']==b['entries'] and t['canRedo']==(j<n-1) and t['canUndo']==(j>0),'source transition recurrence mismatch')
        if i==j:
            need(x['status']=='returned' and x['value'] is None and x['calls']==[] and x['events']==[],'boundary source callback')
            result='normal'
        else:
            need(x['calls']==[{'name':'clone','args':[b['entries'][j]],'cursorAtCall':j}],'source write-before-clone')
            if mode=='normal':
                need(x['status']=='returned' and x['value']==b['entries'][j] and not x['events'],'normal clone')
                result='normal'
            elif mode=='before':
                need(x['status']=='throw' and x['reason']=='clone-rejected' and not x['events'],'pre-event throw')
                result='throw0'
            else:
                need(x['status']=='throw' and x['reason']=='clone-rejected' and x['events']==[{'event':'clone-observed','values':[b['entries'][j]]}],'post-event throw')
                result='throw1'
        need((lay,n,i,op,mode) not in edges,'duplicate source step')
        edges[(lay,n,i,op,mode)]=(j,result);checks+=1
    expected={(lay,n,i,op,mode) for lay,n in entries for i in range(n) for op in ('redo','undo') for mode in ('normal','before','afterEvent')}
    need(set(edges)==expected and entries.keys()=={('distinct',n) for n in range(1,5)}|{('repeated',n) for n in range(2,5)},'incomplete admitted source steps')
    # Some archived rows have second retry actions; do not silently treat these
    # as one edge. The explicit test composition driver uses only first calls.
    return entries,edges,{'source_revision':plan['extraction']['revision'],'pins':STORY_PINS,'source_seal':plan['seal'],'source_first_steps_checked':checks,
                          'saturation_archive_seal':sat['seal'],'scope':plan['nativeScope']}

_story=None
def story(mode):
    global _story
    if _story is None:_story=story_steps()
    hist,edges,evidence=_story;S={};L={};I=[];B=[];G=[];q={}
    def state(l,n,i,last):return f'{l}:{n}:{i}:{last}'
    for lay,n in sorted(hist):
        if mode=='bidirectional' and n!=4:continue
        if mode=='successful-output' and n==1:continue
        for i,last in itertools.product(range(n),('none','normal','throw0','throw1')):
            s=state(lay,n,i,last);top=i==n-1
            S[s]={'layout':lay,'length':n,'index':i,'remaining':n-1-i,'last_result':last,'top':top}
            q[s]='top' if top else 'canRedo'
            if i==0 and last=='none':I.append(s)
            if top and (mode!='successful-output' or last=='normal'):G.append(s)
            if mode=='event-on-throw-safety' and last=='throw1':B.append(s)
            opts=[]
            # Driver stops at cursor top even if last clone threw (contract distinction).
            if not top:
                ops=('redo','undo') if mode=='bidirectional' and i>0 else ('redo',)
                for op in ops:
                    for fail in ('normal','before','afterEvent'):
                        j,r=edges[(lay,n,i,op,fail)];opts.append(state(lay,n,j,r))
            L[s]=sorted(set(opts))
    H={s:list(v) for s,v in L.items()}
    if mode=='partial-stutter':
        for s in I:
            if s not in G:H[s].append(s)
    elif mode=='partial-availability':
        for s in I:
            if s not in G:L[s]=[]
    elif mode=='partial-divergence':
        div=[s for s in I if s not in G]
    else:div=[]
    if mode!='partial-divergence':div=[]
    return make({'case':'storybook-retry-composed:'+mode,'origin':evidence,
          'transition_scope':'new declared sequential helper driver over archived source first-call relation; same isolated entries/cursor; retires call even on throw; no app loop or React/transport/production claim',
          'controlled_uncertainty':mode if mode.startswith('partial-') else None,
          'safety':'cursor remains within fixed entries' if mode!='event-on-throw-safety' else 'throw must not have clone-observed event',
          'progress':'reach physical cursor top' if mode!='successful-output' else 'reach physical top with successful returned clone',
          'stop':'driver stops at cursor top (regardless returned value)', 'in_round_divergence':'absent within synchronous admitted calls except explicitly modeled uncertainty'},S,I,B,G,L,H,dhi=div),q

def gen_data():
    D=ARCH/'generic-query'
    if not (D/'manifest.json').exists():D=Path('/tmp/sbs-generic-query-jan01.wbw40Xro')
    raw={f:checked(D/f,h) for f,h in GP.items()}
    for f in ('core.py','adapters.py'):
        name=f[:-3];mod=types.ModuleType(name);mod.__file__=str(D/f);sys.modules[name]=mod;exec(compile(raw[f],mod.__file__,'exec'),mod.__dict__)
    core,ad=sys.modules['core'],sys.modules['adapters'];m=json.loads(raw['manifest.json']);d=json.loads(raw['results.json'])
    q=next(j['query'] for j in m['queries'] if j['id']=='paint-preserve-and-serve');r=ad.get_registered('paint')
    core.replay(d['results'][q['id']],r,q);f=core.validate_query(r,q)
    return core,r,q,f

_paint=None
def paint(wrong=False):
    global _paint
    if _paint is None:_paint=gen_data()
    core,r,q,f=_paint
    states={};L={};I=[];B=[];G=[];P={};total=0
    # An isolated policy driver on the accepted relation: exactly one guard
    # decision, then same frozen row/cut's suffix. No new interleaving.
    for row in r['rows']:
        rid=row['id'];x=row['input'];good_choice='apply-old' if x['hasA'] and x['hasB'] and x['layerCount']==2 else 'abort'
        start=f'{rid}:choose';states[start]={'phase':'choose','row':rid,'observation_contract':'stable'}
        I.append(start);P[start]='choose';L[start]=[f'{rid}:suffix:'+('apply-old' if wrong else good_choice)]
        for act in q['actions']:
            mid=f'{rid}:suffix:{act}';states[mid]={'phase':'suffix','row':rid,'action':act,'matches_frozen_guard':act==good_choice};P[mid]='suffix:'+act;L[mid]=[]
            for i,o in enumerate(row['suffixes'][act]):
                v=f'{rid}:end:{act}:{i}';ok=f({**x,**{'o.'+k:z for k,z in o.items()}})
                states[v]={'phase':'end','row':rid,'action':act,'outcome_index':i,'meets_independent_requirement':ok}
                P[v]='end:good' if ok else 'end:bad';L[v]=[];G.append(v);L[mid].append(v);total+=1
                if not ok:B.append(v)
            need(L[mid],'declared availability expected')
        if not wrong:need(all(out not in B for mid in L[start] for out in L[mid]),'selected actual relation action not allowed')
    return make({'case':'paint-two-stage-policy'+('-stale-always-apply' if wrong else ''),
            'source_scope':r['meta']['scope'],'cut':r['meta']['cut'],'pins':GP,'relation_digest':digest(r),'query_digest':digest(q),
            'driver_assumption':'pure fixed decision then same finite row and application cut, no unmodeled interference; explicit model composition, not a new product run',
            'source_relation_outcomes_checked':total,'safety':'all declared suffix results meet independent preserve-and-serve requirement',
            'progress':'reach modeled terminal outcome (not evidence of native operation termination)'},states,I,B,G,L),P

def synthetic(case):
    opts={}
    def m(S,I,B,G,L,H=None,**kw):return make({'case':case,'scope':'supplied finite composition control only'},dict((s,{}) for s in S),I,B,G,L,H,**kw)
    if case=='spurious-cycle':
        # Traversing the abstract loop once is possible; an infinite lift isn't.
        S=['s0','s1','s2','g'];x=m(S,['s0'],[],['g'],{'s0':['s1'],'s1':['s2'],'s2':['g'],'g':[]})
        p={s:('N' if s!='g' else 'G') for s in S}
    elif case=='must-not-monotone':
        S=['a','b','c','d'];x=m(S,['a','b'],[],[],{'a':['c'],'b':['d'],'c':['a'],'d':['b']})
        p={'a':'A','b':'A','c':'C','d':'C'}
    elif case=='unknown-bad-upper':
        S=['s','g','z'];x=m(S,['s'],['z'],['g','z'],{'s':['g'],'g':[],'z':[]},{'s':['g','z'],'g':[],'z':[]})
        p={s:s for s in S}
    elif case=='goal-unproved':
        S=['s'];x=m(S,['s'],[],['s'],{'s':[]},glo=[])
        p={'s':'X'}
    elif case=='known-divergence':
        S=['s','g'];x=m(S,['s'],[],['g'],{'s':['g'],'g':[]},dlo=['s'],dhi=['s'])
        p={s:s for s in S}
    elif case=='inconsistent-concrete-join':
        S=['a','b1','b2','bad','end'];x=m(S,['a'],['bad'],['bad','end'],{'a':['b1'],'b1':['end'],'b2':['bad'],'bad':[],'end':[]})
        p={'a':'A','b1':'B','b2':'B','bad':'BAD','end':'END'}
    else:raise ValueError('unknown control')
    return x,p

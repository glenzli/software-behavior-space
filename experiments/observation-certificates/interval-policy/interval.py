"""Worst-cost adaptive policies between certified support/action bounds."""
import hashlib,json,sys,types
from pathlib import Path
from functools import lru_cache
from itertools import product
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
ADAPT_PINS={'adaptive.py':'318643265dc6da72bdf56a0b77811ae00951316b11eafc5737575aa9d8fd6c1b',
'checker.py':'c1488f16a76325f3c14dcaa186af7ff03738fec12bf635e3bb3525331b6c2bb5',
'fixtures.py':'1e4fc75288010072b3fea89e6b751af6bfd3dcc97b3cc5aa9de8d1419558ee2d'}
ADAPT=Path(__file__).resolve().parent.parent/'adaptive-observation'
if not (ADAPT/'adaptive.py').exists():ADAPT=ARCH/'adaptive-observation'
if not (ADAPT/'adaptive.py').exists():ADAPT=Path('/tmp/sbs-adaptive-observation-jan01.1mC8wZNW')
def need(v,m):
    if not v:raise ValueError(m)
for f,h in ADAPT_PINS.items():
    raw=(ADAPT/f).read_bytes();need(hashlib.sha256(raw).hexdigest()==h,'upstream byte pin: '+f)
    name=f[:-3];mod=types.ModuleType(name);mod.__file__=str(ADAPT/f);sys.modules[name]=mod
    exec(compile(raw,mod.__file__,'exec'),mod.__dict__)
import adaptive,checker
atom=adaptive.atom;digest=adaptive.digest


def validate(x):
    need(set(x)=={'scope','stable','cost','domains','actions','upper','lower','evidence'},'interval schema')
    need(isinstance(x['scope'],dict) and x['scope'],'scope')
    need(type(x['stable']) is bool,'explicit stable cut')
    C=x['cost'];A=x['actions'];F=x['domains']
    need(isinstance(C,dict) and all(type(c) is int and c>0 for c in C.values()) and set(C)==set(F),'fields/costs')
    for f,vs in F.items():need(isinstance(f,str) and isinstance(vs,list) and vs and len({atom(z) for z in vs})==len(vs),'typed finite domain')
    need(isinstance(A,list) and A and all(isinstance(a,str) for a in A) and len(set(A))==len(A),'actions')
    U=x['upper'];L=x['lower']
    need(isinstance(U,list) and U and isinstance(L,list),'nonempty cover')
    for boxes in (U,L):need(len({b['id'] for b in boxes})==len(boxes) and all(isinstance(b['id'],str) for b in boxes),'unique identities')
    for b in U:
        need(set(b)=={'id','restrict','sure'},'box')
        need(isinstance(b['restrict'],dict) and set(b['restrict'])<=set(F),'restrictions')
        for f,vs in b['restrict'].items():need(vs and len({atom(z) for z in vs})==len(vs) and {atom(z) for z in vs}<={atom(z) for z in F[f]},'box coordinate subset')
        need(len(set(b['sure']))==len(b['sure']) and set(b['sure'])<=set(A),'guaranteed actions')
    for b in L:
        need(set(b)=={'id','obs','maybe'} and set(b['obs'])==set(F),'concrete witness')
        need(all(atom(v) in {atom(z) for z in F[f]} for f,v in b['obs'].items()),'witness values')
        need(len(set(b['maybe']))==len(b['maybe']) and set(b['maybe'])<=set(A),'optimistic actions')
        need(any(contains(box,b['obs']) for box in U),'lower witness outside possible cover')
        need(all(set(box['sure'])<=set(b['maybe']) for box in U if contains(box,b['obs'])),'inconsistent bounds')
    need(isinstance(x['evidence'],dict),'evidence binding')
    return digest(x)

def contains(b,obs):
    return all(atom(obs[f]) in {atom(z) for z in vs} for f,vs in b['restrict'].items())

def covered_values(b,f,x):
    return {atom(v) for v in b['restrict'].get(f,x['domains'][f])}

def synth_upper(x,max_nodes=12000):
    """Exact minimax on rectangle relaxation, not on true partial evidence."""
    U=x['upper'];F=x['domains'];A=sorted(x['actions']);W=x['cost'];tries=0
    values=[{f:covered_values(b,f,x) for f in F} for b in U]
    @lru_cache(None)
    def go(ids,fs):
        nonlocal tries;tries+=1
        if tries>max_nodes:raise adaptive.BudgetExceeded('cover optimization budget')
        common=set.intersection(*(set(U[i]['sure']) for i in ids))
        if common:return (0,{'act':min(common)})
        best=None
        for f in fs:
            d={}
            for i in ids:
                for v in values[i][f]:d.setdefault(v,[]).append(i)
            # if membership of all boxes unchanged for every outcome, this read
            # is unnecessary: rectangles have no cross-coordinate dependencies.
            if all(tuple(v)==ids for v in d.values()):continue
            K={};cw=0
            for v,s in sorted(d.items()):
                r=go(tuple(s),tuple(g for g in fs if g!=f))
                if r is None:break
                cw=max(cw,r[0]);K[v]=r[1]
            else:
                nw=W[f]+cw
                if best is None or nw<best[0]:best=(nw,{'read':f,'if':K})
        return best
    try:return go(tuple(range(len(U))),tuple(sorted(F)))
    except adaptive.BudgetExceeded:return None

def verify_upper(x,p):
    # Independent rectangle/path checker; 'possible' values remain possible
    # throughout a path exactly because unread fields are independent in a box.
    U=x['upper'];F=x['domains'];W=x['cost'];A=set(x['actions']);counts=[0,0]
    def walk(p,ids,seen,c):
        counts[0]+=1
        if set(p)=={'act'}:
            a=p['act'];counts[1]+=len(ids)
            need(a in A and all(a in U[i]['sure'] for i in ids),'leaf not guaranteed by upper evidence')
            return c
        need(set(p)=={'read','if'} and p['read'] in F and p['read'] not in seen,'invalid or repeated read')
        f=p['read'];groups={}
        for i in ids:
            for z in U[i]['restrict'].get(f,F[f]):groups.setdefault(atom(z),[]).append(i)
        need(set(p['if'])==set(groups),'missing possible read branch')
        return max(walk(p['if'][v],i,seen|{f},c+W[f]) for v,i in groups.items())
    val=walk(p,list(range(len(U))),set(),0)
    return val,{'upper_policy_nodes_checked':counts[0],'upper_leaf_box_obligations_checked':counts[1]}

def lower_game(x):
    return {'qualification':'complete-stable-cut','binding':{'meaning':'optimistic witnessed finite subset, not complete actual domain','interval':digest(x)},
            'cost':x['cost'],'actions':x['actions'],
            'rows':[{'id':b['id'],'mass':1,'obs':b['obs'],'allowed':b['maybe']} for b in x['lower']]}

def combine(x):
    k=validate(x)
    if not x['stable']:return {'binding':k,'status':'UNKNOWN','reason':'unstable-cut'}
    L=adaptive.solve(lower_game(x)) if x['lower'] else None
    if L is not None:checker.verify(lower_game(x),L)
    if L and L['status'] in ('NO_ACTION_IN_DECLARED_ROW','NO_SNAPSHOT_POLICY'):
        return {'binding':k,'status':'CERTIFIED_NO_POLICY','lower':L,'upper':None}
    S=synth_upper(x)
    lo=L['worst'] if L and L['status']=='CERTIFIED_OPTIMUM' else 0
    up=None
    if S:
        hi,tree=S;got,work=verify_upper(x,tree);need(hi==got,'upper replay')
        up={'worst':hi,'policy':tree,'checked':work}
    return {'binding':k,'status':('CERTIFIED_OPTIMUM' if up and up['worst']==lo else 'CERTIFIED_POLICY_WITH_GAP' if up else 'UNKNOWN'),
            'worst_lower':lo,'worst_upper':None if up is None else up['worst'],'lower':L,'upper':up}

def check(x,result):
    k=validate(x);need(result['binding']==k,'interval binding changed')
    if not x['stable']:
        need(result=={'binding':k,'status':'UNKNOWN','reason':'unstable-cut'},'unstable proof');return
    L=result['lower']
    if L is not None:checker.verify(lower_game(x),L)
    if result['status']=='CERTIFIED_NO_POLICY':
        need(L and L['status'] in ('NO_ACTION_IN_DECLARED_ROW','NO_SNAPSHOT_POLICY') and result['upper'] is None,'impossibility not witnessed');return
    need(not L or L['status'] not in ('NO_ACTION_IN_DECLARED_ROW','NO_SNAPSHOT_POLICY'),'contradictory verdict')
    lo=L['worst'] if L and L['status']=='CERTIFIED_OPTIMUM' else 0;up=result['upper']
    need(result['worst_lower']==lo,'lower budget unsupported')
    if up is None:
        need(result['status']=='UNKNOWN' and result['worst_upper'] is None,'missing upper guarantee');return
    hi,work=verify_upper(x,up['policy']);need(up['worst']==hi==result['worst_upper'] and up['checked']==work and lo<=hi,'wrong upper')
    need(result['status']==('CERTIFIED_OPTIMUM' if hi==lo else 'CERTIFIED_POLICY_WITH_GAP'),'gap misclassified')


def requests(x,tree):
    """Extract just the failed box/action obligations on this candidate path.
    A witness vector is a *suggestion*; actual source eligibility must be checked.
    """
    U=x['upper'];domains=x['domains'];out=[]
    def walk(t,ids,path):
        if set(t)=={'act'}:
            for i in ids:
                b=U[i];a=t['act']
                if a not in b['sure']:
                    v={f:(json.loads(path[f]) if f in path else b['restrict'].get(f,domains[f])[0]) for f in domains}
                    out.append({'box':b['id'],'path':dict(path),'action':a,'candidate_observation':v,
                                'must_establish':'no actual states here, or every actual state permits action; a single pass does not establish either'})
            return
        f=t['read'];need(f not in path,'repeated field')
        groups={}
        for i in ids:
            for v in covered_values(U[i],f,x):groups.setdefault(v,[]).append(i)
        for v,sub in sorted(groups.items()):
            if v not in t['if']:
                out.append({'path':{**path,f:v},'must_establish':'missing possible branch; no policy for unseen observation'})
            else:walk(t['if'][v],sub,{**path,f:v})
    walk(tree,list(range(len(U))),{})
    return out

def cover_missing(x,tree):
    """Complete an optimistic witnessed-subset tree on the *upper* domain.
    Newly possible branches get a provisional arbitrary action; not a proof.
    """
    U=x['upper'];A=x['actions'];F=x['domains']
    def walk(t,ids,path):
        if t is None:return {'act':sorted(A)[0]}
        if set(t)=={'act'}:return t
        f=t['read'];need(f in F and f not in path,'invalid optimistic tree')
        groups={}
        for i in ids:
            for v in covered_values(U[i],f,x):groups.setdefault(v,[]).append(i)
        return {'read':f,'if':{v:walk(t['if'].get(v),s,path|{f}) for v,s in sorted(groups.items())}}
    return walk(tree,list(range(len(U))),set())

def action_bounds(A,required,lo,hi,require_nonempty=True):
    """For an actual fixed state, lower outcome witnesses / upper outcome covers.
    required maps every admitted outcome label to its independent Boolean
    verdict; hi[a] None means no complete upper cover available.
    Caller validates source evidence and state identity.
    """
    need(type(require_nonempty) is bool and set(A)==set(lo)==set(hi),'explicit action coverage/nonempty semantics')
    need(all(type(v) is bool for v in required.values()),'requirement outcome type')
    sure=[];maybe=[]
    for a in A:
        l=set(lo[a]);h=None if hi[a] is None else set(hi[a])
        need(l<=set(required) and (h is None or l<=h<=set(required)),'inconsistent outcome evidence')
        if all(required[e] for e in l) and (not require_nonempty or h!=set()):maybe.append(a)
        if h is not None and all(required[e] for e in h) and (not require_nonempty or l):sure.append(a)
    need(set(sure)<=set(maybe),'action evidence inconsistent')
    return sure,maybe

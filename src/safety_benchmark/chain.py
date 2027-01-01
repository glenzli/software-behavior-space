"""Qualified declared nearest-neighbor exclusion DSL, local invariant proof.

This is a closed synthetic semantics, not qualification of arbitrary source.
No global state table is constructed when n>8.
"""
from itertools import product
from ..feedback.runtime import digest,canonical
from ..obligation.machine import need

MAX_N=128


def spec(n):
    need(type(n) is int and 3<=n<=MAX_N,'BENCH_CHAIN_SIZE')
    acts=[]
    for i in range(n):
        scope=list(range(max(0,i-1),min(n,i+2)))
        for k in ('occupy','release'):
            acts.append({'id':f'{k}-{i}','op':k,'index':i,'reads':scope,'writes':[i],
                         'guard':'ALL_FOOTPRINT_ZERO' if k=='occupy' else 'TRUE',
                         'response':'SET_OR_EXPLICIT_NOOP' if k=='occupy' else 'CLEAR_OR_EXPLICIT_NOOP',
                         'effects':'NO_EXTERNAL_EFFECT','mandatory':True})
    return {'format':'sbs.declared-neighbor-exclusion/1','n':n,'initial':[0]*n,'actions':acts,
            'domains':[0,1],'property':'ADJACENT_NOT_BOTH_ONE','unit':'one complete declared attempt',
            'authority':'DECLARED_SYNTHETIC_DSL_ONLY','liveRuntime':'UNKNOWN'}


def qualify(s):
    need(type(s) is dict and 'n' in s and canonical(spec(s['n']))==canonical(s),'BENCH_CHAIN_UNQUALIFIED_DESCRIPTOR')
    # Exact closed DSL declaration binds footprint/guard/write/effect semantics;
    # frame is a definition of the declared language, never extracted from
    # unrelated code. Each command returns exactly one response.
    n=s['n']
    return {'specRef':digest(s),'initialNonempty':True,'initialIncluded':all(x==0 for x in s['initial']),
            'initialEdgeChecks':n-1,'descriptorChecks':len(s['actions']),
            'completeMandatoryAlphabet':True,'orderedExternalEffects':False,'scope':s['authority']}


def _precontexts(a):
    return [list(v) for v in product((0,1),repeat=len(a['reads'])) if all(x*y==0 for x,y in zip(v,v[1:]))]


def analytic(n):
    need(type(n) is int and 3<=n<=MAX_N,'BENCH_CHAIN_SIZE')
    # Number of independent sets length n is f(n)=f(n-1)+f(n-2).
    f0,f1=1,2
    for _ in range(2,n+1):f0,f1=f1,f0+f1
    return {'reachableStates':f1,'fullActionRows':f1*2*n,'potentialStates':1<<n,
            'localActionCases':10*n-8,'affectedEdgeChecks':20*n-28,
            'reachabilityArgument':'every invariant assignment obtained by occupying its separated 1 bits from all zero',
            'notEnumerated':n>8}


def _local(a,v):
    p=list(v);i=a['reads'].index(a['index'])
    if a['op']=='occupy':
        if any(v):response='REJECTED_NOOP'
        else:p[i]=1;response='OCCUPIED'
    else:
        response='RELEASED' if v[i] else 'EMPTY_NOOP';p[i]=0
    return p,response


def issue(s):
    q=qualify(s);moves=[]
    for a in s['actions']:
        rows=[]
        for v in _precontexts(a):
            post,response=_local(a,v);rows.append({'pre':v,'post':post,'response':response})
        moves.append({'action':a['id'],'cases':rows})
    return {'format':'sbs.local-exclusion-proof/1','scope':q,'rows':moves,'analytic':analytic(s['n'])}


def verify(s,p):
    q=qualify(s);n=s['n']
    need(type(p) is dict and set(p)=={'format','scope','rows','analytic'} and p['format']=='sbs.local-exclusion-proof/1'
         and canonical(p['scope'])==canonical(q) and canonical(p['analytic'])==canonical(analytic(n)),
         'BENCH_CHAIN_SCOPE')
    moves=p['rows'];need(type(moves) is list and len(moves)==len(s['actions']),'BENCH_CHAIN_ACTION_COVERAGE')
    cases=checks=nonempty=0
    for a,m in zip(s['actions'],moves):
        need(type(m) is dict and set(m)=={'action','cases'} and m['action']==a['id'],'BENCH_CHAIN_ACTION_BINDING')
        ins=_precontexts(a);rs=m['cases'];need(type(rs) is list and len(rs)==len(ins),'BENCH_CHAIN_PRE_COVERAGE')
        i=a['reads'].index(a['index'])
        affected=[(a['reads'].index(j),a['reads'].index(j+1)) for j in (a['index']-1,a['index']) if 0<=j<n-1]
        for v,r in zip(ins,rs):
            need(type(r) is dict and set(r)=={'pre','post','response'} and canonical(r['pre'])==canonical(v)
                 and type(r['post']) is list and len(r['post'])==len(v) and all(type(x) is int and x in (0,1) for x in r['post']),
                 'BENCH_CHAIN_CONTEXT')
            post=r['post']
            new=(int(not any(v)) or v[i]) if a['op']=='occupy' else 0
            expected=('OCCUPIED' if not any(v) else 'REJECTED_NOOP') if a['op']=='occupy' else ('RELEASED' if v[i] else 'EMPTY_NOOP')
            need(post[i]==new and all(x==v[j] for j,x in enumerate(post) if j!=i)
                 and r['response']==expected,'BENCH_CHAIN_SEMANTICS')
            # Only the two predicates touching the write coordinate can
            # change. The global source frame is inherent to the admitted DSL.
            for u,w in affected:
                need(post[u]*post[w]==0,'BENCH_CHAIN_INVARIANT');checks+=1
            nonempty+=1;cases+=1
    a=p['analytic']
    need(cases==nonempty==a['localActionCases'] and checks==a['affectedEdgeChecks'],'BENCH_CHAIN_WORK')
    return {'checked':True,'status':'SAT','allFinitePrefixes':True,'localPreCases':cases,'affectedEdgePostChecks':checks,
            'requiredNonemptyResponseChecks':nonempty,'exactLocalExtensionByOutsideZero':True,'analytic':a,
            'liveRuntime':'UNKNOWN'}


def step(n,bits,a):
    # Independent direct semantics over complete concrete bit vector.
    i=a['index'];bit=1<<i;neighbors=(bit|((bit>>1) if i else 0)|((bit<<1) if i+1<n else 0))
    if a['op']=='release':return bits&~bit,'RELEASED' if bits&bit else 'EMPTY_NOOP'
    if bits&neighbors:return bits,'REJECTED_NOOP'
    return bits|bit,'OCCUPIED'


def _safe(bits,t,response,a):
    return not (t&(t>>1)) and not ((bits^t)&~(1<<a['index'])) and response in ('RELEASED','EMPTY_NOOP','REJECTED_NOOP','OCCUPIED')


def direct(s,H):
    qualify(s);n=s['n'];count=0;leaves=0;offers=0
    need(type(H) is int and 0<=H<=5 and sum((2*n)**i for i in range(1,H+1))<=100000,'BENCH_CHAIN_DIRECT_BUDGET')
    def walk(bits,d):
        nonlocal count,leaves,offers
        if d==H:leaves+=1;return
        offers+=1
        for a in s['actions']:
            t,response=step(n,bits,a);count+=1
            need(_safe(bits,t,response,a),'BENCH_CHAIN_DIRECT_COUNTEREXAMPLE')
            walk(t,d+1)
    walk(0,0);need(leaves==(2*n)**H and count==sum((2*n)**i for i in range(1,H+1)),'BENCH_CHAIN_DIRECT_COUNT')
    return {'status':'SAT','H':H,'directEdgeChecks':count,'offerChecks':offers,'leafWords':leaves}


def explicit(s):
    qualify(s);n=s['n'];need(n<=8,'BENCH_CHAIN_EXPLICIT_LIMIT')
    ids=[x for x in range(1<<n) if not x&(x>>1)]
    rows={}
    for bits in ids:
        row={}
        for a in s['actions']:
            t,response=step(n,bits,a)
            row[a['id']]={'kind':'pass','to':f'state_{t}'} if _safe(bits,t,response,a) else {'kind':'bad','reason':'DECLARED_INVARIANT'}
        rows[f'state_{bits}']=row
    actions=[a['id'] for a in s['actions']]
    need(len(rows)==analytic(n)['reachableStates'],'BENCH_CHAIN_EXPLICIT_CARDINAL')
    return {'H':'all','initial':'state_0','actions':actions,'rows':rows,'required':{sid:actions for sid in rows}},{sid:actions for sid in rows}

"""Calibrate identical finite prefix-safety goals on admitted or declared arenas."""
from ..feedback.runtime import ROOT,sha,digest,canonical
from ..obligation.machine import need
from ..horizon_rank import rank
from ..monitor_histogram import storybook
from . import prefix,chain

CHAIN_CASES=((3,4),(6,3),(8,3))
OPAQUE_CASES=(32,64)
LATE_CASES=(4,8)


def synthetic_scope(name):
    return {'authority':'DECLARED_SYNTHETIC_FINITE_SCOPE_ONLY','case':name,'clock':'complete action; no arrival offer at final H',
            'goal':'all admitted prefixes through H safe and required/nonempty before every step',
            'liveRuntime':'UNKNOWN'}


def actual():
    doc,arena,masks,_,scope=storybook.admitted()
    scope={**scope,'benchmarkGoal':'fixed admitted policy prefix safety; command endpoint, no final offer',
           'liveRuntime':'UNKNOWN','noNewSourceAcquisition':True}
    need(len(arena['rows'])==9 and sum(map(len,masks.values()))==30,'BENCH_STORYBOOK_SCOPE')
    return arena,masks,scope


def actual_receipt(submitted=None):
    a,m,s=actual();r=prefix.compare(a,m,s,4,submitted)
    need(r['result']['status']=='SAT' and r['result']['nativeRankCheck']['edgeChecks']==30
         and r['direct']['passingPrefixesByDepth']==[1,6,36,184,960] and r['direct']['edgeChecks']==1186,
         'BENCH_STORYBOOK_REFERENCE')
    return r


def opaque(n,bad=False):
    need(type(n) is int and 3<=n<=64,'BENCH_OPAQUE_SIZE')
    A=['a0','a1','a2'];rows={}
    for s in range(n):
        rows[f'state_{s}']={a:{'kind':'pass','to':f'state_{(s+1)%n if a=="a0" else s}'} for a in A}
    if bad:rows[f'state_{n-1}']['a2']={'kind':'bad','reason':'OPAQUE_LATE_CELL'}
    arena={'initial':'state_0','H':'all','actions':A,'rows':rows,'required':{s:A for s in rows}}
    return arena,{s:A for s in rows}


def qualify_opaque(a,m):
    _,A,R,required=rank.domain(a,m);checks=0;gaps=[]
    # Full extensional audit; no assumption based on the names or a sample.
    for s in R:
        need(m[s]==required[s]==A,'BENCH_OPAQUE_SUPPORT')
        for x in A:
            e=R[s][x];checks+=1
            if e['kind']!='pass':gaps.append([s,x,e['kind']])
    return {'scopeRef':digest({'arena':a,'mask':m}),'candidateUniform':not gaps,'qualifierRows':checks,'badOrUnknownCells':gaps}


def quotient_opaque(a,m):
    q=qualify_opaque(a,m);need(q['candidateUniform'],'BENCH_OPAQUE_QUOTIENT_REJECTED')
    A=a['actions'];r={'state_0':{x:{'kind':'pass','to':'state_0'} for x in A}}
    return {'initial':'state_0','H':'all','actions':A,'rows':r,'required':{'state_0':A}},{'state_0':A},q


def late(L):
    need(type(L) is int and 1<=L<=8,'BENCH_LATE_SIZE')
    A=['tick','stay'];rows={}
    for s in range(L):
        rows[f'state_{s}']={'stay':{'kind':'pass','to':f'state_{s}'},
                           'tick':{'kind':'bad','reason':'LATE_BAD'} if s==L-1 else {'kind':'pass','to':f'state_{s+1}'}}
    return {'initial':'state_0','H':'all','actions':A,'rows':rows,'required':{s:A for s in rows}},{s:A for s in rows}


def open_controls():
    A=['a','b'];R={'state_0':{'a':{'kind':'unknown','reason':'MISSING_OUTCOME'},'b':{'kind':'pass','to':'state_1'}},
                   'state_1':{'a':{'kind':'pass','to':'state_1'},'b':{'kind':'bad','reason':'KNOWN_VIOLATION'}}}
    ar={'initial':'state_0','H':'all','actions':A,'rows':R,'required':{s:A for s in R}}
    m={s:A for s in R}
    # At command H1 unknown, H2 known bad. Offer gap is detected before the
    # next command, not at C0 or by falsely treating absence as success.
    blocked={**m,'state_0':['a']}
    return ar,m,blocked


def _rank_check(a,m,s,p):
    q=rank.issue(a,m,s) if p is None else p
    return q,rank.verify(a,m,s,q)


def run(submitted=None):
    if submitted is not None:need(type(submitted) is dict and set(submitted)=={'actual','chain','opaque','late','open'},'BENCH_SUITE_FORMAT')
    actual_proof=actual_receipt(submitted['actual'] if submitted is not None else None)
    chains=[];cr=[]
    if submitted is not None:need(type(submitted['chain']) is list and len(submitted['chain'])==len(CHAIN_CASES)+1,'BENCH_CHAIN_SUITE')
    for ix,(n,H) in enumerate((*CHAIN_CASES,(64,100))):
        s=chain.spec(n);prev=submitted['chain'][ix] if submitted is not None else None
        if prev is not None:need(set(prev)=={'local','explicit','directDSL'},'BENCH_CHAIN_SUITE')
        local=chain.issue(s) if prev is None else prev['local'];checked=chain.verify(s,local)
        if n<=8:
            a,m=chain.explicit(s);scope={**synthetic_scope(f'neighbor-{n}'),'descriptorRef':digest(s)}
            explicit=prefix.compare(a,m,scope,H,prev['explicit'] if prev is not None else None);dsl=chain.direct(s,H)
            need(explicit['result']['status']==dsl['status']==checked['status']=='SAT'
                 and explicit['direct']['edgeChecks']==dsl['directEdgeChecks']
                 and explicit['direct']['offerChecks']==dsl['offerChecks']
                 and explicit['result']['nativeRankCheck']['reached']==checked['analytic']['reachableStates']
                 and explicit['result']['nativeRankCheck']['edgeChecks']==checked['analytic']['fullActionRows'],
                 'BENCH_CHAIN_SAME_PROPERTY')
        else:explicit=dsl=None
        obj={'local':local,'explicit':explicit,'directDSL':dsl}
        if prev is not None:need(canonical(obj)==canonical(prev),'BENCH_CHAIN_SUITE_DIFFERS')
        chains.append(obj);cr.append({'n':n,'H':H,'localCheck':checked,'explicit':None if explicit is None else explicit['result'],
                                     'directDSL':dsl,'enormousGraphNotEnumerated':n>8})
    os=[];orr=[]
    if submitted is not None:need(type(submitted['opaque']) is list and len(submitted['opaque'])==len(OPAQUE_CASES)+1,'BENCH_OPAQUE_SUITE')
    for i,(n,bad) in enumerate([*( (n,False) for n in OPAQUE_CASES),(32,True)]):
        a,m=opaque(n,bad);s=synthetic_scope(f'opaque-{n}-{bad}');old=submitted['opaque'][i] if submitted is not None else None
        if old is not None:need(set(old)=={'explicitRank','quotientRank','qualification'},'BENCH_OPAQUE_SUITE')
        p,c=_rank_check(a,m,s,old['explicitRank'] if old is not None else None);q=qualify_opaque(a,m)
        status=rank.query(p,n)
        if not bad:
            qa,qm,qs=quotient_opaque(a,m)
            qr,qc=_rank_check(qa,qm,{**s,'quotientQualification':qs},old['quotientRank'] if old is not None else None)
            need(rank.query(qr,n)['status']==status['status']=='SAT' and q['qualifierRows']==c['edgeChecks']==n*3,
                 'BENCH_OPAQUE_EQUAL_GOAL')
            quotient_work=qc['edgeChecks']
        else:
            qr=None;quotient_work=None
            w=p['first']['bad'];need(not q['candidateUniform'] and status['status']=='UNSAT' and w['phase']==2*n
                  and prefix.replay(a,m,w),'BENCH_OPAQUE_LATE_CELL')
        obj={'explicitRank':p,'quotientRank':qr,'qualification':q}
        if old is not None:need(canonical(obj)==canonical(old),'BENCH_OPAQUE_SUITE_DIFFERS')
        os.append(obj);orr.append({'n':n,'changedLastCell':bad,'qualifierRows':q['qualifierRows'],'qualifiedOneBlock':q['candidateUniform'],
          'explicitRankRows':c['edgeChecks'],'quotientRankRows':quotient_work,'status':status['status'],'badWitness':p['first']['bad']})
    ls=[];lr=[]
    if submitted is not None:need(type(submitted['late']) is list and len(submitted['late'])==len(LATE_CASES),'BENCH_LATE_SUITE')
    for i,L in enumerate(LATE_CASES):
        a,m=late(L);s=synthetic_scope(f'late-{L}');r=prefix.compare(a,m,s,L,submitted['late'][i] if submitted is not None else None)
        first=prefix.first_bad_search(a,m,L,['tick','stay']);last=prefix.first_bad_search(a,m,L,['stay','tick'])
        need(r['result']['firstPhases']['bad']==2*L and r['result']['safeThrough']==L-1
             and first['witness']['word']==last['witness']['word']==['tick']*L
             and first['edgeChecks']==L and last['edgeChecks']==2**(L+1)-2,'BENCH_LATE_WITNESS')
        ls.append(r);lr.append({'L':L,'sameGoal':r['result'],'tickFirstSearchOnly':first,'tickLastSearchOnly':last})
    ar,m,blocked=open_controls();opens=[];op=[]
    if submitted is not None:need(type(submitted['open']) is list and len(submitted['open'])==3,'BENCH_OPEN_SUITE')
    for i,(mask,H,want) in enumerate(((m,1,'UNKNOWN'),(m,2,'UNSAT'),(blocked,1,'UNSAT'))):
        s=synthetic_scope(f'unknown-or-mandatory-{i}')
        r=prefix.compare(ar,mask,s,H,submitted['open'][i] if submitted is not None else None)
        need(r['result']['status']==want,'BENCH_OPEN_SCOPE')
        opens.append(r);op.append(r['result'])
    return {'actual':actual_proof,'chain':chains,'opaque':os,'late':ls,'open':opens}, {
        'actual':actual_proof['result'],'actualDirect':actual_proof['direct'],'chains':cr,'opaque':orr,'late':lr,'openControls':op,
        'claimScope':'fixed complete command prefix safety, declared relation only; no exact-H or liveness/counterfactual policy claim'}

"""Equal-goal exhaustive shared-prefix reference for the native rank checker."""
from ..horizon_rank import rank
from ..feedback.runtime import canonical
from ..obligation.machine import need

MAX_VISITS=100000


def direct(arena,masks,H):
    root,actions,rows,required=rank.domain(arena,masks)
    need(type(H) is int and 0<=H<=100,'BENCH_HORIZON')
    first={k:None for k in rank.KINDS};counts=[0]*(H+1);edges=offers=0
    def note(k,w):
        old=first[k]
        if old is None or (w['phase'],w['word'])<(old['phase'],old['word']):first[k]=w
    def visit(s,path):
        nonlocal edges,offers
        d=len(path);counts[d]+=1
        if d==H:return
        offers+=1;need(offers<=MAX_VISITS,'BENCH_DIRECT_BUDGET')
        kind,missing=rank.blocked(required,masks,s)
        if kind:
            note('blocked',{'phase':2*d+1,'kind':kind,'state':s,'word':path,'missing':missing});return
        for a in masks[s]:
            edges+=1;need(edges<=MAX_VISITS,'BENCH_DIRECT_BUDGET')
            e=rows[s][a];word=[*path,a]
            if e['kind']=='pass':visit(e['to'],word)
            else:note(e['kind'],{'phase':2*(d+1),'kind':e['kind'],'state':s,'word':word,'reason':e['reason']})
    visit(root,[])
    known=min((first[k]['phase'] for k in ('bad','blocked') if first[k] is not None),default=None)
    unknown=None if first['unknown'] is None else first['unknown']['phase']
    lower=min((v for v in (known,unknown) if v is not None),default=None)
    return {'H':H,'phase':2*H,'status':'UNSAT' if known is not None else 'UNKNOWN' if unknown is not None else 'SAT',
            'safeThrough':H if lower is None else (lower-1)//2,'first':first,'edgeChecks':edges,'offerChecks':offers,
            'passingPrefixesByDepth':counts}


def replay(arena,masks,w):
    root,_,rows,required=rank.domain(arena,masks);s=root
    for i,a in enumerate(w['word']):
        need(rank.blocked(required,masks,s)[0] is None and a in masks[s],'BENCH_WITNESS_PREFIX')
        e=rows[s][a]
        if e['kind']!='pass':
            need(i+1==len(w['word']) and w['kind']==e['kind'] and w['phase']==2*(i+1)
                 and w['state']==s and w['reason']==e['reason'],'BENCH_WITNESS_TERMINAL')
            return True
        s=e['to']
    kind,missing=rank.blocked(required,masks,s)
    need(kind is not None and w['kind']==kind and w['state']==s and w['phase']==2*len(w['word'])+1
         and w['missing']==missing,'BENCH_WITNESS_OFFER')
    return True


def compare(arena,masks,scope,H,submitted=None):
    if submitted is not None:need(type(submitted) is dict and set(submitted)=={'nativeRank','direct','result'},'BENCH_RECEIPT_SCHEMA')
    proof=rank.issue(arena,masks,scope) if submitted is None else submitted['nativeRank']
    check=rank.verify(arena,masks,scope,proof);res=rank.query(proof,H,False);d=direct(arena,masks,H)
    need(res['status']==d['status'],'BENCH_DIFFERENT_SAFETY_STATEMENT')
    clipped={}
    for k,native in proof['first'].items():
        actual=d['first'][k]
        if native is None or native['phase']>2*H:
            need(actual is None,'BENCH_FIRST_PHASE');clipped[k]=None
        else:
            need(actual is not None and native['phase']==actual['phase'] and replay(arena,masks,native)
                 and replay(arena,masks,actual),'BENCH_FIRST_PHASE');clipped[k]=native['phase']
    boundary=min((v for v in clipped.values() if v is not None),default=None)
    need(d['safeThrough']==(H if boundary is None else (boundary-1)//2),'BENCH_SAFE_THROUGH')
    out={'status':res['status'],'safeThrough':d['safeThrough'],'phase':2*H,'firstPhases':clipped,'nativeRankCheck':check,
         'explicitStates':len(arena['rows']),'completeArenaRows':len(arena['rows'])*len(arena['actions']),
         'directEdgeChecks':d['edgeChecks'],'directOfferChecks':d['offerChecks'],'sameFirstTerminalGuarantee':True}
    result={'nativeRank':proof,'direct':d,'result':out}
    if submitted is not None:need(canonical(submitted)==canonical(result),'BENCH_RECEIPT_DIFFERS')
    return result


def first_bad_search(arena,masks,H,order):
    """Witness search only; not claimed to prove minimality or absence."""
    root,actions,rows,required=rank.domain(arena,masks);need(set(order)==set(actions),'BENCH_ORDER')
    edges=0;hit=None
    def walk(s,path):
        nonlocal edges,hit
        if len(path)==H:return False
        if rank.blocked(required,masks,s)[0]:return False
        for a in order:
            if a not in masks[s]:continue
            edges+=1;need(edges<=MAX_VISITS,'BENCH_DIRECT_BUDGET')
            e=rows[s][a];p=path+[a]
            if e['kind']=='bad':
                hit={'kind':'bad','phase':2*len(p),'word':p,'state':s,'reason':e['reason']};return True
            if e['kind']=='pass' and walk(e['to'],p):return True
        return False
    walk(root,[])
    if hit:replay(arena,masks,hit)
    return {'edgeChecks':edges,'witness':hit,'notMinimalityProof':True}

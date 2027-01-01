"""Declared nonnegative disjoint contributions and deletion-aware max/AND.

The complete current contributor universe is an independent premise; an index
of old values is not proof that the same universe still covers new behavior.
"""
from dataclasses import dataclass
from ..feedback.runtime import canonical,digest
from ..obligation.machine import need
from . import dag,ports

SCOPE={'authority':'DECLARED_SYNTHETIC_CONTRIBUTOR_FAMILY_ONLY','world':'one fixed synthetic model',
       'actor':'none','clock':'one declared contribution per distinct active ID',
       'observer':'qualified input facts before aggregation','unit':'nonnegative integer cost',
       'carrier':'independently declared current contributor universe (membership may vary)',
       'sumLaw':'disjoint additive contributions; unknown contributions nonnegative'}


def _admit(rows):
    need(type(rows) is dict and set(rows)=={'universe','complete','cells'} and type(rows['complete']) is bool
         and type(rows['universe']) is list and rows['universe']==sorted(set(rows['universe']))
         and len(rows['universe'])<=64 and all(type(i) is str and i for i in rows['universe'])
         and type(rows['cells']) is dict and set(rows['cells'])==set(rows['universe']),'DAG_AGG_UNIVERSE')
    for c in rows['cells'].values():
        need(type(c) is list and len(c)==3 and all(v is None or type(v) is int and v>=0 for v in c[:2])
             and (c[2] is None or type(c[2]) is bool),'DAG_AGG_CELL')


def _empty():
    return {'maxBuckets':{},'maxMissing':set(),'sumTerms':{},'sumMissing':set(),'sumTotal':0,
            'false':set(),'true':set(),'andMissing':set()}


def _insert(idx,id,c):
    x,y,z=c
    if x is None:idx['maxMissing'].add(id)
    else:idx['maxBuckets'].setdefault(x,set()).add(id)
    if y is None:idx['sumMissing'].add(id)
    else:idx['sumTerms'][id]=y;idx['sumTotal']+=y
    idx['andMissing' if z is None else 'true' if z else 'false'].add(id)


def _remove(idx,id,c):
    x,y,z=c
    if x is None:idx['maxMissing'].remove(id)
    else:
        bucket=idx['maxBuckets'][x];bucket.remove(id)
        if not bucket:del idx['maxBuckets'][x]
    if y is None:idx['sumMissing'].remove(id)
    else:need(idx['sumTerms'].pop(id)==y,'DAG_AGG_SUM_MEMBER');idx['sumTotal']-=y
    idx['andMissing' if z is None else 'true' if z else 'false'].remove(id)


def _encode(idx):
    return {'maxBuckets':[[v,sorted(ids)] for v,ids in sorted(idx['maxBuckets'].items())],
            'sumTerms':[[id,v] for id,v in sorted(idx['sumTerms'].items())],'sumTotal':idx['sumTotal'],
            **{k:sorted(idx[k]) for k in ('maxMissing','sumMissing','false','true','andMissing')}}


def _copy(idx):
    return {k:({i:set(v) for i,v in vs.items()} if k=='maxBuckets' else dict(vs) if k=='sumTerms'
             else set(vs) if isinstance(vs,set) else vs) for k,vs in idx.items()}


@dataclass
class CheckedIndex:
    rows:dict
    index:dict
    receipt:dict


def _index(rows,old=None,submitted=None):
    _admit(rows);need(old is None or isinstance(old,CheckedIndex),'DAG_INDEX_PRIOR')
    cells=rows['cells'];before={} if old is None else old.rows['cells']
    changed=sorted(k for k in set(before)|set(cells) if k not in before or k not in cells or before[k]!=cells[k])
    idx=_empty() if old is None else _copy(old.index)
    for id in changed:
        if id in before:_remove(idx,id,before[id])
        if id in cells:_insert(idx,id,cells[id])
    # The full active census is part of the proof, independent of index
    # update. Compare all IDs to prevent disappearing or duplicated unknowns.
    U=set(rows['universe']);maxids=[i for ids in idx['maxBuckets'].values() for i in ids]
    need(len(maxids)==len(set(maxids)) and set(maxids).isdisjoint(idx['maxMissing'])
         and set(maxids)|idx['maxMissing']==U and set(idx['sumTerms']).isdisjoint(idx['sumMissing'])
         and set(idx['sumTerms'])|idx['sumMissing']==U and idx['false'].isdisjoint(idx['true'])
         and (idx['false']|idx['true']).isdisjoint(idx['andMissing']) and idx['false']|idx['true']|idx['andMissing']==U,
         'DAG_INDEX_COVERAGE')
    e={'currentRef':digest(rows),'priorRef':None if old is None else old.receipt['currentRef'],
       'index':_encode(idx),'changedContributors':changed,'work':{'comparedIDs':len(set(before)|set(cells)),
       'removed':sum(k in before for k in changed),'added':sum(k in cells for k in changed),
       'actualChangedContributors':len(changed),'completeCurrentUniverse':rows['complete']}}
    if submitted is not None:need(canonical(e)==canonical(submitted),'DAG_INDEX_REPAIR_DIFFERS')
    return CheckedIndex(rows,idx,e)


def issue(rows,old=None):return _index(rows,old)
def check(rows,submitted,old=None):return _index(rows,old,submitted)


def exports(cur):
    idx=cur.index;rows=cur.rows;U=rows['universe'];complete=rows['complete'] and bool(U)
    lo=max(idx['maxBuckets'],default=None);hi=lo if complete and not idx['maxMissing'] else None
    q=idx['sumTotal'];qhi=q if complete and not idx['sumMissing'] else None
    max_witness=None if lo is None else min(idx['maxBuckets'][lo])
    truth=False if idx['false'] else True if complete and not idx['andMissing'] else None
    refuter=min(idx['false']) if idx['false'] else None
    mxscope={**SCOPE,'query':'maximum current contributor cost; nonempty required'}
    sumscope={**SCOPE,'query':'sum current disjoint nonnegative costs'}
    andscope={**SCOPE,'query':'AND of current contributor judgments; nonempty required'}
    cov={'universe':U,'declaredComplete':rows['complete'],'nonempty':bool(U),'maxMissing':sorted(idx['maxMissing']),
         'sumMissing':sorted(idx['sumMissing']),'andMissing':sorted(idx['andMissing'])}
    return {
        'max':ports.port('INTERVAL',mxscope,[lo,hi]),'maxLower':ports.port('LOWER_INT',mxscope,lo,known=lo is not None),
        'maxUpper':ports.port('UPPER_INT',mxscope,hi,known=hi is not None),
        'maxWitness':ports.port('WITNESS',mxscope,{'lowerWitness':max_witness,'value':lo} if lo is not None else None,known=lo is not None),
        'sum':ports.port('INTERVAL',sumscope,[q,qhi]),
        'sumWitness':ports.port('WITNESS',sumscope,{'terms':_encode(idx)['sumTerms'],'certifiedSubtotal':q}),
        'and':ports.port('BOOL',andscope,truth,known=truth is not None),
        'andWitness':ports.port('WITNESS',andscope,{'refuting':refuter} if refuter else {'allTrue':U} if truth is True else None,
                                known=truth is not None),
        'coverage':ports.port('COVERAGE',SCOPE,cov),
    }


def rules():
    r=dag.Rule
    cases=[('maxDashboard','max','INTERVAL'),('maxReplay','maxWitness','WITNESS'),('sumDashboard','sum','INTERVAL'),
           ('sumReplay','sumWitness','WITNESS'),('andDashboard','and','BOOL'),('andReplay','andWitness','WITNESS'),
           ('coverageReview','coverage','COVERAGE')]
    rr=[r(n,(('index',key,k),),(('value',k),),lambda x:{'value':x}) for n,key,k in cases]
    rr.extend([r('lowerFive',(('index','maxLower',('LOWER_INT',5)),),(('claim','LOWER_INT'),),lambda x:{'claim':x}),
               r('upperFive',(('index','maxUpper',('UPPER_INT',5)),),(('claim','UPPER_INT'),),lambda x:{'claim':x})])
    return tuple(rr)


def fixtures():
    def rows(c,complete=True):return {'universe':sorted(c),'complete':complete,'cells':c}
    a={'a':[5,1,False],'b':[3,4,True]}
    b={'a':[4,2,True],'b':[5,3,False]}
    c={**b,'c':[None,None,None]}
    d={**b,'c':[6,1,True]}
    e={**d,'d':[6,0,False]}
    f={k:v for k,v in e.items() if k!='c'}
    g={k:v for k,v in f.items() if k!='b'}
    h={k:v for k,v in g.items() if k!='d'}
    return [rows(x) for x in (a,b,c,d,e,f,g,h,{})]+[rows(h,False)]

"""Trusted synthetic five-world fixture and separate stage34 provenance."""
from itertools import combinations
from ..feedback.runtime import ROOT,sha,digest
from ..obligation.machine import need
from ..readout_reuse.admission import native
from scripts.evaluate import documents

FIXTURE='experiments/strategy-rebind/fixture.json'
FRONTIER='experiments/capability-frontier/receipts/proof.json'
FRONTIER_SHA='79af6137568a8f78312906cdfdc0ceedfeb59eb18ce792bd22b6517bbc5077e0'
FIXTURE_SHA='b38df57ff0bf380edf4c7bc7796b8c0ba3ae8ed684adde8791ca246bfc71055b'


def load():
    for path,expected in ((FIXTURE,FIXTURE_SHA),(FRONTIER,FRONTIER_SHA)):
        need(sha((ROOT/path).read_bytes())==expected,'STRATEGY_SOURCE_PIN_DRIFT')
    f=documents(ROOT/FIXTURE,16384); prior=documents(ROOT/FRONTIER,131072)
    need(f['format']=='sbs.five-world-strategy-fixture/1' and f['authority']=='DECLARED_SYNTHETIC_NOT_RUNTIME'
         and f['liveRuntime']=='UNKNOWN' and f['catalogue']==['D','M'] and f['cost']=={'g':1,'a':2,'b':1}
         and [r['id'] for r in f['rows']]==['A0','A1','B0','B1','C'],'STRATEGY_SCOPE')
    need(prior['format']=='sbs.capability-frontier/1' and prior['seal']=='45ca6085920d7d0b4b8dec260aa017309fcf6da3ed981a9a12e0c360c0c0eeff'
         and digest({k:v for k,v in prior.items() if k!='seal'})==prior['seal']
         and prior['result']['minimalSAT']==[7,27] and prior['liveRuntime']=='UNKNOWN','STRATEGY_PRIOR_PROVENANCE')
    need(all(set(r['qualifiedLower'])<=set(r['new'])<=set(r['possibleUpper'])<=set(r['old']) for r in f['rows']),
         'STRATEGY_FIXTURE_POLARITY')
    # D and M are names inspired only by prior direct-busy / tick-memory
    # packages; the declared five worlds are NOT lifted from the app.
    scope={'authority':f['authority'],'fixtureRef':FIXTURE_SHA,'priorStage34Ref':FRONTIER_SHA,
           'prototypeNames':{'D':7,'M':27},'priorOnly':'names of two capability alternatives; not a world or policy admission',
           'clock':f['clock'],'snapshot':'complete immutable deterministic synthetic rows',
           'objective':'minimum worst-case acquisition cost, total reported separately',
           'liveRuntime':'UNKNOWN','mayPromoteLive':False}
    return f,scope


def game(f,scope,column,*,revoked=False):
    need(column in ('old','new','qualifiedLower','possibleUpper','refuted'),'STRATEGY_COLUMN')
    cost={k:v for k,v in f['cost'].items() if not revoked or k!='b'}
    binding={**scope,'menu':sorted(cost),'query':column}
    result={'qualification':'complete-stable-cut','binding':binding,'actions':f['catalogue'],'cost':cost,
            'rows':[{'id':r['id'],'mass':r['mass'],'obs':{k:r['obs'][k] for k in cost},'allowed':r['qualifiedLower'] if column=='refuted' else r[column]} for r in f['rows']]}
    adaptive,_=native();adaptive.validate(result)
    return result


def cores(g):
    """Tiny finite witness list, not another Bellman solver.

    Any empty intersection of a finite catalogue of size r has a witness
    of size <=r. The fixed two-policy fixture permits singles/pairs.
    """
    rows=g['rows'];A=set(g['actions']);out=[]
    need(len(A)==2 and len(rows)==5,'STRATEGY_CORE_SCOPE')
    for n in range(1,len(A)+1):
        for group in combinations(rows,n):
            ids=[r['id'] for r in group]
            if any(set(x)<=set(ids) for x in out):continue
            if not A.intersection(*(set(r['allowed']) for r in group)):out.append(ids)
    return out

"""Admission of aligned archived deterministic driver policies.

Arithmetic is over the fixed stationary driver model, never deployment or a new
claim of real long-lived software execution.
"""
from ..feedback.runtime import ROOT,canonical,digest,sha
from ..obligation.machine import need
from ..environment import check,policy
from ..enforcement.domain import census
from ..word_delta import admission
from ..monitor_histogram import support
from ..monitor_histogram.controls import make
from scripts.evaluate import documents
from . import count,power

H=10**12
T=1_000_000
DELTA='experiments/word-delta/receipts/proof.json'
HIST='experiments/monitor-histogram/receipts/proof.json'
PINS={**admission.PINS,DELTA:'2c85f79fb996c1bd983419d70d33752728bd37f6b12a2b99c2cf59068c90f3e0',
      HIST:'c418efbb0932dcc6528a1b6c62620ec3d870112dc531a1643fa979f8c937019c'}


def _graph(doc,arena):
    sol=doc['solution'];need(check.verify(arena,sol) and sol['status']=='SAT' and sol['lower']['stable'],
                            'TRANSFER_NATIVE_LOWER')
    mask=sol['lower']['layers'][-1];reachable,error=policy._reachable(arena,mask)
    need(error is None and reachable.keys()==mask.keys()==arena['rows'].keys() and len(mask)==9,
         'TRANSFER_NATIVE_POLICY_CARRIER')
    edges={}
    for s,acts in mask.items():
        need(all(arena['rows'][s][a]['kind']=='pass' for a in acts),'TRANSFER_SELECTED_UNKNOWN_ROW')
        edges[s]={a:[arena['rows'][s][a]['to']] for a in acts}
    g=make('RETAINED_DETERMINISTIC',arena['actions'],[arena['initial']],edges,{s:0 for s in mask},['RETAINED'])
    support.prepare(g)
    return g,mask


def admitted():
    for k,h in PINS.items():need(sha((ROOT/k).read_bytes())==h,'TRANSFER_SOURCE_PIN_DRIFT')
    old,new,left,right,scope=admission.admit()
    A,ma=_graph(old,left);B,mb=_graph(new,right)
    need(new['solution']['lower']==new['solution']['upper'],'TRANSFER_FRESH_CERTIFICATE_BOUND')
    delta=documents(ROOT/DELTA,262144);hist=documents(ROOT/HIST,262144)
    need(delta['seal']==digest({k:v for k,v in delta.items() if k!='seal'}) and canonical(delta['scope'])==canonical(scope)
         and delta['bounds']['oldKnownSafe']==954 and delta['bounds']['newExactOnAdmittedDriver']==960
         and delta['liveRuntime']=='UNKNOWN' and hist['seal']==digest({k:v for k,v in hist.items() if k!='seal'})
         and hist['scope']['sourceSeal']==new['seal'] and hist['scope']['policyRef']==digest(mb)
         and hist['result']['nativeDeterministicSafeWords']==960 and hist['liveRuntime']=='UNKNOWN',
         'TRANSFER_PRIOR_RECEIPT_BINDING')
    need(census(left,4,ma)['safe']==954 and census(right,4,mb)['safe']==960,'TRANSFER_PRIOR_SHORT_COUNT')
    diff=[]
    for s in A['states']:
        for a in A['actions']:
            if A['rows'][s][a]!=B['rows'][s][a]:diff.append([s,a,A['rows'][s][a],B['rows'][s][a]])
    need(len(diff)==1 and diff[0][2]==[] and len(diff[0][3])==1,'TRANSFER_SOURCE_DIFF')
    scope={'authority':'ARCHIVED_STATIONARY_LOWER_POLICY_ANALYSIS_ONLY','sourceDelta':scope,
           'priorPolicyRef':digest(ma),'freshPolicyRef':digest(mb),'oldGraphRef':digest(A),'newGraphRef':digest(B),
           'deltaReceiptSeal':delta['seal'],'histogramReceiptSeal':hist['seal'],'changedLabelRows':diff,
           'countedClock':'one admitted driver command per label; no measured elapsed time',
           'qualification':'complete declared deterministic selected relation, no runtime deployment',
           'liveRuntime':'UNKNOWN','mayPromoteLive':False}
    return A,B,scope


def _aligned(A,B):
    a,sa,ia,na=count._product(A,1);b,sb,ib,nb=count._product(B,1)
    need(A['states']==B['states'] and A['terminal']==B['terminal'] and A['types']==B['types']
         and na==nb and ia==ib and all(canonical(sa[k])==canonical(sb[k]) for k in sa if k!='graphRef'),
         'TRANSFER_UNALIGNED_SCOPE')
    return a,sa,ia,b,sb,ib


def reuse(A,B,scope,submitted=None):
    a,sa,ia,b,sb,ib=_aligned(A,B)
    sa={**sa,'sourceRef':scope['oldGraphRef'],'admissionRef':digest(scope)}
    sb={**sb,'sourceRef':scope['newGraphRef'],'admissionRef':digest(scope)}
    if submitted is not None:need(type(submitted) is dict and set(submitted)=={'oldPowers','freshPatch','freshAmbiguity','result'},'TRANSFER_REPAIR_SCHEMA')
    p=power.build(a,sa,T,H) if submitted is None else submitted['oldPowers']
    old=power.verify(a,sa,T,H,p)
    patch=power.repair(old,sa,b,sb) if submitted is None else submitted['freshPatch']
    fresh=power.verify_repair(old,sa,b,sb,patch)
    # Same horizon/cap threshold of fresh graph by reused checked powers.
    # The Boolean K+1 proof is separate, at exactly H and all retained types;
    # a fresh numeric DAG would duplicate the checked local repair.
    ba=submitted['freshAmbiguity'] if submitted is not None else None
    qual=count.ambiguity(B,H,1,ba);ba=qual.proof;aw=qual.work
    need(count.cap_holds(B,H,1,1,qual),'TRANSFER_FRESH_AMBIGUITY')
    V,w=power.endpoint(fresh,sb,ib,H,T);need(min(T,sum(V.values()))==T,'TRANSFER_FRESH_PATCH_THRESHOLD')
    left,lw=power.endpoint(old,sa,ia,4,1000);right,rw=power.endpoint(fresh,sb,ib,4,1000)
    need(sum(left.values())==954 and sum(right.values())==960 and max([*left.values(),*right.values()])<1000,
         'TRANSFER_SHORT_REUSE_COUNTS')
    # Exact count of summed capped endpoint masses needs strict global cap;
    # values <1000 AND sum<1000 here ensure no individual terminal saturation.
    # Independently, threshold receipt on fresh graph proves its K=1 at H.
    changed=[len(x['changed']) for x in patch['levels']]
    dirty=[x['dirtyCells'] for x in patch['levels']]
    need(changed[:4]==[2,18,80,0] and dirty[:4]==[2,18,80,81] and not any(changed[4:]) and not any(dirty[4:]),
         'TRANSFER_PATCH_EXPECTED_FRONTIER')
    out={'oldPowerWork':old.work,'patchCheckWork':fresh.work,'dirtyBySquare':dirty,'changedBySquare':changed,
         'freshAtHThreshold':T,'freshVectorWork':w,'freshAmbiguityWork':aw,'freshAmbiguityK':1,'freshAmbiguityH':H,'shortReuse':{'H':4,'lowerCap':1000,'oldExact':sum(left.values()),
          'freshExact':sum(right.values()),'oldWork':lw,'freshWork':rw},
         'cappedPowerEqualityFromSquare':4,'notExactUncappedEquality':True}
    receipt={'oldPowers':p,'freshPatch':patch,'freshAmbiguity':ba,'result':out}
    if submitted is not None:need(canonical(submitted)==canonical(receipt),'TRANSFER_REPAIR_RESULT')
    return receipt

"""Fixed five-world receipt: reuse old worst lower, repair one upper branch."""
import copy
from ..feedback.runtime import ROOT,sha,digest,files
from ..obligation.machine import need
from ..readout_reuse import admission
from scripts.evaluate import documents
from . import fixture,local

BASE='experiments/strategy-rebind/receipts/'
PINS={
 fixture.FIXTURE:fixture.FIXTURE_SHA,fixture.FRONTIER:fixture.FRONTIER_SHA,
 BASE+'old.json':'cc730a58e88bf93dc23d0239225967375d6a0deb86e040b65f152dde716541bc',
 BASE+'new-reference.json':'bc60fff359e9f17b1be111e5d340feb1809c7f0b27af626a3ce14df0cc6b4621',
 BASE+'unknown-lower.json':'a37705f7f7002d3e3ed5e291b9b2fa3b7f1870e0a5b549d626a89853223132f7',
 BASE+'refuted.json':'f43564c1c61e6a82447eefa46d40e4cd3106423062c5d3c0e4efa3b6d96c0f19',
 BASE+'revoked.json':'7cffa482fc33fef7d08fc3e0d7a0b40c70b08e43cf5c8c9b085f0c2a82a035d3',
}


def tools():
    return files('scripts/strategy_rebind.py','src/readout_reuse/admission.py','src/readout_reuse/reuse.py',
                 admission.NATIVE+'adaptive.py',admission.NATIVE+'checker.py',
                 *(f'src/strategy_rebind/{n}.py' for n in ('__init__','fixture','local','certificate')))


def admitted():
    f,scope=fixture.load()
    for path,h in PINS.items():need(sha((ROOT/path).read_bytes())==h,'STRATEGY_INPUT_PIN_DRIFT')
    proofs={n:documents(ROOT/(BASE+n+'.json'),131072) for n in ('old','new-reference','unknown-lower','refuted','revoked')}
    old=fixture.game(f,scope,'old');new=fixture.game(f,scope,'new')
    return f,scope,old,new,proofs


def repaired_tree(oldproof):
    tree=copy.deepcopy(oldproof['policy'])
    need(tree['read']=='g' and tree['if']['1']=={'act':'M'},'STRATEGY_EXPECTED_OLD_BRANCH')
    tree['if']['1']={'read':'b','if':{'0':{'act':'M'},'1':{'act':'D'}}}
    return tree


def _common(rows):
    return sorted(set.intersection(*(set(r['allowed']) for r in rows)))


def local_bounds(old,new,proof):
    """Direct residual facts for this fixture, not a core optimizer."""
    def group(g,k):return [r for r in g['rows'] if r['obs']['g']==k]
    def cost(g,k):
        rows=group(g,k); common=_common(rows)
        if common:return 0,common,[]
        need(len(rows)==2 and all(r['allowed'] for r in rows),'STRATEGY_RESIDUAL_SCOPE')
        differing=sorted(f for f in g['cost'] if rows[0]['obs'][f]!=rows[1]['obs'][f])
        need(len(differing)==1,'STRATEGY_RESIDUAL_SCOPE')
        return g['cost'][differing[0]],common,differing
    previous=[cost(old,k) for k in range(3)];after=[cost(new,k) for k in range(3)]
    need([x[0] for x in previous]==[2,0,0] and [x[0] for x in after]==[2,1,0],'STRATEGY_RESIDUAL_COSTS')
    root_lower=proof['worst'];g_cost=old['cost']['g'];maximum=max(x[0] for x in previous)
    alpha=g_cost+maximum-root_lower
    need(alpha==0,'STRATEGY_ABSTRACT_SLACK')
    children=[]
    for k,(prior,now) in enumerate(zip(previous,after)):
        beta=maximum-prior[0];t=0-alpha+beta
        children.append({'g':k,'oldLocalLower':prior[0],'oldCommon':prior[1],'newLocalLower':now[0],
                         'newCommon':now[1],'newSeparators':now[2],'beta':beta,'transferredHeadroom':t,
                         'additionalResidualCost':now[0]-prior[0],'fits':now[0]-prior[0]<=t})
    # The old zero/core-only state cannot distinguish these future requests.
    need(previous[1][0]==previous[2][0]==0 and previous[1][1]==previous[2][1]==['M']
         and after[1][0]!=after[2][0],'STRATEGY_FUTURE_QUOTIENT_CONTROL')
    return {'rootOldLower':root_lower,'rootBudget':root_lower,'firstRead':'g','alpha':alpha,'children':children,
            'oldCores':fixture.cores(old),'newCores':fixture.cores(new),
            'coarseOldResidualCollision':{'B':{'cost':0,'common':['M']},'C':{'cost':0,'common':['M']}},
            'futureSeparate':{'B':{'cost':after[1][0],'common':after[1][1]},'C':{'cost':after[2][0],'common':after[2][1]}}}


def controls(f,scope,old,prior,tree,accepted,proofs):
    adaptive,checker=admission.native()
    possible=fixture.game(f,scope,'possibleUpper'); qualified=fixture.game(f,scope,'qualifiedLower')
    need(all(set(x['allowed'])<=set(y['allowed']) for x,y in zip(qualified['rows'],possible['rows'])),'STRATEGY_EVIDENCE_BRACKET')
    upper_reuse=local.verify(old,prior,possible,tree,accepted)
    checker.verify(qualified,proofs['unknown-lower']);need(proofs['unknown-lower']['status']=='NO_ACTION_IN_DECLARED_ROW','STRATEGY_CONTROL_LOWER')
    refuted=fixture.game(f,scope,'refuted'); checker.verify(refuted,proofs['refuted'])
    revoked=fixture.game(f,scope,'possibleUpper',revoked=True);checker.verify(revoked,proofs['revoked'])
    need(proofs['refuted']['status']=='NO_ACTION_IN_DECLARED_ROW' and proofs['revoked']['status']=='NO_SNAPSHOT_POLICY',
         'STRATEGY_REFUTATION_CONTROL')
    # Two proven witness rows with equal remaining observations suffice even
    # under the optimistic allowed-policy completion when b is unavailable.
    return {'unknownD':{'status':'UNKNOWN','minimumWorstInterval':[upper_reuse['oldWorstLower'],None],
                        'optimisticWorst':upper_reuse['upper']['worst'],'conservativeNativeStatus':proofs['unknown-lower']['status'],
                        'unknownRows':[r['id'] for r in f['rows'] if r['qualifiedLower']!=r['possibleUpper']]},
            'refutedD':{'status':'NO_POLICY_IN_DECLARED_MENU','minimumWorst':None,'witness':proofs['refuted']['row']},
            'revokedB':{'status':'NO_POLICY_IN_DECLARED_MENU','minimumWorst':None,'exclusions':proofs['revoked']['exclusions'],
                        'optimistic':True,'differentMenuNoReuse':True}}


def derive(f,scope,old,new,proofs,tree,accepted):
    prior=proofs['old'];r=local.verify(old,prior,new,tree,accepted)
    return {'rebind':r,'maxBranchHeadroom':local_bounds(old,new,prior),
            'controls':controls(f,scope,old,prior,tree,accepted,proofs)}


def issue():
    pins=tools();f,scope,old,new,proofs=admitted();accepted=local.accept(old,proofs['old'])
    tree=repaired_tree(proofs['old']);result=derive(f,scope,old,new,proofs,tree,accepted)
    adaptive,_=admission.native()
    body={'format':'sbs.strategy-rebind/1','inputs':PINS,'tools':pins,'scope':scope,'tree':tree,'result':result,
          'newLexReferenceRef':adaptive.digest(proofs['new-reference']),'liveRuntime':'UNKNOWN','mayPromoteLive':False}
    need(tools()==pins,'STRATEGY_TOOL_DRIFT'); return {**body,'seal':digest(body)}


def check(candidate):
    pins=tools();f,scope,old,new,proofs=admitted();adaptive,_=admission.native()
    need(type(candidate) is dict and set(candidate)=={'format','inputs','tools','scope','tree','result','newLexReferenceRef','liveRuntime','mayPromoteLive','seal'}
         and candidate['format']=='sbs.strategy-rebind/1','STRATEGY_PROOF_FORMAT')
    need(candidate['inputs']==PINS and candidate['tools']==pins and candidate['scope']==scope
         and candidate['newLexReferenceRef']==adaptive.digest(proofs['new-reference']) and candidate['liveRuntime']=='UNKNOWN'
         and candidate['mayPromoteLive'] is False,'STRATEGY_SCOPE_DRIFT')
    need(candidate['seal']==digest({k:v for k,v in candidate.items() if k!='seal'}),'STRATEGY_SEAL')
    accepted=local.accept(old,proofs['old'])
    out=derive(f,scope,old,new,proofs,candidate['tree'],accepted)
    need(out==candidate['result'] and tools()==pins,'STRATEGY_RESULT_DIFFERS')
    return {'checked':True,'seal':candidate['seal'],'scopeRef':digest(scope),'liveRuntime':'UNKNOWN','mayPromoteLive':False,**out}


def reference():
    f,scope,old,new,proofs=admitted();adaptive,checker=admission.native();p=proofs['new-reference'];checker.verify(new,p)
    need(p['status']=='CERTIFIED_OPTIMUM','STRATEGY_NATIVE_REFERENCE')
    return {'checked':True,'scopeRef':digest(scope),'referenceRef':adaptive.digest(p),'lowerNodes':len(p['nodes']),
            'worst':p['worst'],'total':p['mass_total_cost'],'liveRuntime':'UNKNOWN'}

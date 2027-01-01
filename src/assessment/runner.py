"""One integrated, demand-driven archived source assessment.

All semantic work is done by existing environment/obligation and source-ledger
checkers. The runner binds their current inputs and typed output; no app runs.
"""
from collections import Counter
from ..feedback.runtime import canonical,digest,files
from ..obligation.machine import need
from ..environment import certificate as native
from . import admission,plan


def tools(doc):
    adapter=doc['source']['adapter']
    need(files(*adapter)==adapter,'ASSESS_ADAPTER_DRIFT')
    return {'nativeEnvironment':native._tools(admission.CASE),'sourceAdapter':adapter,**files(
        'scripts/assess_sbs.py','src/capabilities/evidence.py','src/feedback/runtime.py',
        *(f'src/assessment/{n}.py' for n in ('__init__','admission','plan','runner')))}


def _trace(proof,k):
    q=proof['baseline']['result'][k];trace=proof['baseline']['traces'][k]
    d=q['distance'];h=proof['request']['H']
    need((d is None and trace is None and not q['word']) or
         (type(d) is int and type(trace) is list and len(trace)==len(q['word'])==d),
         'ASSESS_NATIVE_TRACE')
    return {'distance':d,'word':q['word'],'withinRequestedH':d is not None and d<=h,
            'terminal':None if trace is None else trace[-1],
            'meaning':'qualified declared model witness, not actual live execution'}


def stage_report(doc,stage,snap,proof,goal):
    b=proof['baseline']['result'];m=proof['arena'];p=proof['product'];sol=proof['solution']
    counts=Counter(e['kind'] for row in m['rows'].values() for e in row.values())
    lower,upper=(sol[k]['layers'][-1].get(m['initial']) for k in ('lower','upper'))
    cand=plan.candidates(doc,stage,snap,proof,goal)
    src=admission.relation_summary(doc,stage,snap)
    return {'sourceRelation':src,
            'monitor':{'requirementRef':digest(proof['request']),'nativeRule':proof['baseline']['rule'],
                       'binding':proof['baseline']['binding'],'productRef':digest(p),'states':len(p['states']),
                       'unfilteredRows':len(p['rows']),'rowsByOutcome':dict(counts),
                       'monitorResidual':'exact base state plus live obligation identities/ages; bound clock is native driver command'},
            'abstraction':{'route':'FULL_DECLARED_PRODUCT_NO_ADDITIONAL_QUOTIENT',
                           'reason':'finite horizon preserves exact modeled control/obligation states; unknown rows kept distinct',
                           'analysisStateNotRuntimeReadAuthority':True,'mandatoryOffers':m['required'],
                           'sameRequirementAcrossRebind':True},
            'certificate':{'nativeSeal':proof['seal'],'nativeFormat':proof['format'],'checked':True,
                           'primaryGoal':goal,'primaryStatus':plan.primary_status(proof,goal),
                           'policy':{'status':sol['status'],'fullDeclaredStateOnly':True,
                                     'initialOffersLower':lower,'initialOffersOptimisticUpper':upper,
                                     'knownGuaranteeDepth':proof['guarantee']['lower']['depth'],
                                     'optimisticDepth':proof['guarantee']['upper']['depth'],
                                     'boundsAgree':sol['lower']==sol['upper'],'schedule':proof['schedule'],
                                     'lowerMeaning':'safe selected pass edges in declared full-information model only',
                                     'upperMeaning':'optimistic unknown may succeed; no qualification of real successor coverage',
                                     'runtimeObservationPermission':'UNKNOWN','runtimeEnforcement':'UNKNOWN'},
                           'unrestricted':{'status':b['status'],'safeThrough':b['safeThrough'],
                                           'knownBad':_trace(proof,'bad'),'unknown':_trace(proof,'unknown'),
                                           'unresolvedReachableProductPointsWithinH':len(b['frontier'])},
                           'actualRuntime':'UNKNOWN','mayPromoteLive':False},
            'gapPlan':{'primaryStatus':plan.primary_status(proof,goal),'candidatePoints':cand,
                       'completeAlternativeProbeSearchClaim':False,'actualProbeExecuted':False}}


def _build(request,supplied=None):
    doc=admission.load();req,stages=admission.validate(request,doc);pins=tools(doc)
    if supplied is not None:
        need(type(supplied) is dict and set(supplied)=={'format','request','inputs','tools','proofs','report','liveRuntime','mayPromoteLive','seal'}
             and supplied['format']=='sbs.assessment-proof/1' and canonical(supplied['request'])==canonical(request)
             and supplied['inputs']=={admission.LEDGER:admission.SHA} and supplied['tools']==pins
             and supplied['liveRuntime']=='UNKNOWN' and supplied['mayPromoteLive'] is False,'ASSESS_PROOF_SCOPE')
        need(supplied['seal']==digest({k:v for k,v in supplied.items() if k!='seal'}),'ASSESS_PROOF_SEAL')
        need(type(supplied['proofs']) is list and 1<=len(supplied['proofs'])<=len(stages),'ASSESS_PROOF_ROUTE')
    goal=request['requirement']['goal'];receipts=[];reports=[];transition=None;step=0;previous=None
    while step<len(stages):
        stage=stages[step]['stage'];snap=admission.snapshot(doc,stage)
        if supplied is not None:need(len(supplied['proofs'])>step,'ASSESS_NATIVE_PROOF_MISSING')
        p=admission.native_proof(req,stage,doc,supplied['proofs'][step] if supplied is not None else None)
        r=stage_report(doc,stage,snap,p,goal);receipts.append(p);reports.append(r)
        if previous is not None:
            prev_stage,prev_snap,prev_proof,match=previous
            transition=plan.rebind(doc,prev_stage,prev_snap,snap,prev_proof,p,match)
        status=r['certificate']['primaryStatus'];cand=r['gapPlan']['candidatePoints']
        if status!='UNKNOWN':
            stop='PRIMARY_PROVED_ON_DECLARED_MODEL' if status=='SAT' else 'PRIMARY_REFUTED_ON_DECLARED_MODEL'
            break
        if not cand or not any(x['point']['eligibleControlledCapability'] for x in cand):
            stop='UNKNOWN_NO_ELIGIBLE_SOURCE_CAPABILITY';break
        if step+1>=len(stages):
            stop='UNKNOWN_NO_APPROVED_ARCHIVE_SUCCESSOR';break
        # A future recorded observation is admitted solely if it answers a
        # currently demanded, eligible exact source point. No use of a later
        # stage for planning, no skip to a different point, no fresh probe.
        match=plan.recorded_match(doc,stage,cand)
        if match is None:
            stop='UNKNOWN_APPROVED_NEXT_STAGE_NOT_MATCHED_TO_DEMAND';break
        r['gapPlan']['matchedRecordedPoint']=match
        previous=(stage,snap,p,match);step+=1
    report={'format':'sbs.assessment-report/1','sourceRequestRef':digest(request['source']),
            'independentRequirementRef':digest(request['requirement']),'primaryGoal':goal,
            'primaryStatus':reports[-1]['certificate']['primaryStatus'],'stopReason':stop,'stages':reports,'rebind':transition,
            'approvedArchiveStages':[x['stage'] for x in stages],'admittedStages':[x['sourceRelation']['stage'] for x in reports],
            'sourceAcquisitionMode':'ARCHIVED_MATCHED_POINT_ONLY','actualProbeExecuted':False,
            'actualRuntime':'UNKNOWN','mayPromoteLive':False,
            'unproved':['deployment authority and observation permission','actual app execution and full-source adequacy',
                        'arbitrary OPEN tails','wall time, external effects and liveness','other independent requirements']}
    payload={'format':'sbs.assessment-proof/1','request':request,'inputs':{admission.LEDGER:admission.SHA},
             'tools':pins,'proofs':receipts,'report':report,'liveRuntime':'UNKNOWN','mayPromoteLive':False}
    need(tools(doc)==pins and canonical(admission.load())==canonical(doc),'ASSESS_SOURCE_OR_TOOL_DRIFT')
    expected={**payload,'seal':digest(payload)}
    if supplied is not None:
        need(canonical(supplied)==canonical(expected),'ASSESS_ROUTE_OR_REPORT_DIFFERS')
        return {'checked':True,'seal':supplied['seal'],**report}
    return expected


def issue(request):return _build(request)
def check(request,proof):return _build(request,proof)

def summary(proof):return {'checked':True,'seal':proof['seal'],**proof['report']}

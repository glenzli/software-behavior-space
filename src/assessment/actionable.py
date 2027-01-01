"""Bounded presentation of an already verified Stage50 assessment, not a probe planner.

Only the current route calls present() after its original owner issues/checks.
It does not accept a standalone report or invoke an owner/source/qualification.
"""
from ..feedback.runtime import canonical,digest,files
from ..obligation.machine import need
from . import admission,entry

RULE='sbs.actionable-stage50-view/1'
FAMILY_LIMIT=4
ROW_LIMIT=512


def supported(req):
    return type(req) is dict and req.get('format')=='sbs.assessment-entry/1' and req.get('provider')==entry.STORY


def _identity(src,cell):
    return {'sourceRef':src['sourceRef'],'semanticRef':src['semanticRef'],
            'sourceStateId':cell['stateId'],'actionId':cell['actionId'],'sourceRowDigest':cell['row']}


def _point_key(p):
    return digest({k:p[k] for k in ('sourceRef','semanticRef','sourceStateId','actionId','sourceRowDigest')})


def _terminal_support(src,proof,goal,rows):
    """Current graph, prospective final-command safe closure units only.
    Every unit must eventually cover all required terminal contexts; not arbitrary
    partial evidence, guaranteed probe results, or an actual observation right.
    """
    m=proof['arena'];H=m['H'];states=m['rows'];acts=m['actions'];root=m['initial']
    fallback=lambda reason:{'kind':'CANDIDATE_ONLY','reason':reason,'minimumUnitCount':None}
    if len(rows)>ROW_LIMIT:return fallback('PRODUCT_VIEW_BUDGET')
    live={root};units={}
    for h in range(1,H+1):
        nxt=set()
        for s in sorted(live):
            for a in acts:
                e=states[s][a]
                if e['kind']=='pass':nxt.add(e['to'])
                elif e['kind']=='unknown':
                    if h<H:return fallback('EARLIER_OPEN_CONTINUATION_NOT_QUALIFIED')
                    ident=_identity(src,rows[s,a]['journal'][0]['sourceCell']);k=digest(ident)
                    units.setdefault(k,{'identity':ident,'terminalContexts':[]})['terminalContexts'].append({'productStateId':s,'actionId':a})
        live=nxt
    if len(units)>FAMILY_LIMIT:return fallback('SOURCE_UNIT_VIEW_BUDGET')
    keys=sorted(units);bits={k:1<<i for i,k in enumerate(keys)}
    def minimal(f):
        return {x for x in f if not any(y!=x and y&x==y for y in f)}
    def meet(*fs):
        z={0}
        for f in fs:z=minimal({a|b for a in z for b in f})
        return z
    F={s:{0} for s in states}
    bycell={(x['productStateId'],x['actionId']):bits[k] for k,v in units.items() for x in v['terminalContexts']}
    for h in range(1,H+1):
        G={}
        for s,rs in states.items():
            T={a:(F[e['to']] if e['kind']=='pass' else {bycell[s,a]}
                  if h==1 and e['kind']=='unknown' and (s,a) in bycell else set())
               for a,e in rs.items()}
            if goal=='UNRESTRICTED_PREFIX_SAFETY':G[s]=meet(*T.values())
            else:G[s]=meet(minimal(set().union(*T.values())),*(T[a] for a in m['required'][s]))
        F=G
    fam=F[root]
    # Unknown primary: an empty support would contradict its known lower.
    need(0 not in fam,'ACTIONABLE_LOWER_CONTRADICTION')
    if not fam:return fallback('NO_CERTIFIED_TERMINAL_SUPPORT')
    families=sorted(([k for k in keys if bits[k]&x] for x in fam),key=lambda x:(len(x),x))
    return {'kind':'EXACT_CONDITIONAL_TERMINAL_CLOSURE_SUPPORT','families':families,
            'minimumUnitCount':len(families[0]),'units':units,
            'costUnit':'DISTINCT_GROUPED_SAFE_TERMINAL_SOURCE_CLOSURE',
            'scope':'FIXED_DECLARED_FULL_PRODUCT_AND_TERMINAL_CONTEXT_ROSTER',
            'requiresIndependentCompleteSafeClosure':True}


def _stage_view(stage,proof,source_req,req):
    src=stage['sourceRelation'];c=stage['certificate'];g=stage['gapPlan'];m=proof['arena'];p=proof['product']
    approved={x['stage']:x['semanticRef'] for x in source_req['approvedStages']}
    need(approved.get(src['stage'])==src['semanticRef'] and source_req['sourceRef']==src['sourceRef']
         and source_req['ledgerSHA']==src['ledgerSHA'] and source_req['ledgerSeal']==src['ledgerSeal']
         and src['actualSourceAdequacy']=='CONDITIONAL_ARCHIVED_LEDGER_ONLY','ACTIONABLE_SOURCE_SCOPE')
    need(req['clock']==admission.CLOCK and req['observation']==admission.OBS and req['goal'] in admission.GOALS
         and all(req[k]==proof['request'][k] for k in ('H','due','always'))
         and 1<=m['H']==req['H']<=8,'ACTIONABLE_REQUIREMENT_SCOPE')
    status=c['primaryStatus'];goal=req['goal']
    expected=(proof['solution']['status'] if goal=='NONBLOCKING_POLICY' else
        {'PROVED_CONDITIONAL':'SAT','MODEL_COUNTEREXAMPLE':'UNSAT','UNKNOWN':'UNKNOWN'}[proof['baseline']['result']['status']])
    need(c['nativeSeal']==proof['seal'] and c['primaryGoal']==goal and status==g['primaryStatus']==expected
         and stage['monitor']['productRef']==digest(p) and stage['monitor']['requirementRef']==digest(proof['request'])
         and c['actualRuntime']=='UNKNOWN' and c['mayPromoteLive'] is False and g['actualProbeExecuted'] is False,
         'ACTIONABLE_STAGE_BINDING')
    v={'sourceStage':src['stage'],'semanticRef':src['semanticRef'],'nativeSeal':proof['seal'],
       'productRef':stage['monitor']['productRef'],'nativeRequirementRef':stage['monitor']['requirementRef'],
       'primaryStatus':status,'candidatePoints':[],'semanticSupport':None,'selectedTarget':None,
       'minimumAdmissibleTotalUnits':None,'conditionalAdmissibleSuccessUnits':None,
       'evidenceOutcome':'UNREACHED','afterAcquisitionStatus':None,
       'actualRuntime':'UNKNOWN','actualProbeAuthorized':False,'actualProbeExecuted':False,'actualCost':None}
    if status!='UNKNOWN':
        need(not g['candidatePoints'] and 'matchedRecordedPoint' not in g,'ACTIONABLE_DECISIVE_GAP')
        v.update(route='STOP_CONDITIONAL_PROVED' if status=='SAT' else 'STOP_CONDITIONAL_REFUTED',
                 decisionProofPort=('guarantee.lower' if status=='SAT' else 'guarantee.upper.loss')
                 if goal=='NONBLOCKING_POLICY' else 'baseline.result',
                 minimumAdmissibleTotalUnits=0,evidenceOutcome='NOT_REQUIRED')
        return v
    rows={(r['stateId'],r['actionId']):r for r in p['rows']}
    need(len(rows)==len(p['rows']),'ACTIONABLE_PRODUCT_ROWS')
    support=_terminal_support(src,proof,goal,rows);v['semanticSupport']=support
    points={}
    for x in g['candidatePoints']:
        z=x['point'];ref=x['pointRef'];key=_point_key(z)
        need(ref==digest(z) and ref not in points and z['stage']==src['stage']
             and z['semanticRef']==src['semanticRef'] and z['sourceRef']==src['sourceRef']
             and z['sourceOutcome']=='unknown' and z['afterStateId'] is None
             and z['actualProbeAuthorized'] is False and z['actualProbeExecuted'] is False
             and x['contexts'],'ACTIONABLE_POINT_BINDING')
        for ctx in x['contexts']:
            s=m['initial'];word=ctx['word']
            need(1<=len(word)<=m['H'],'ACTIONABLE_FRONTIER_CLOCK')
            for a in word[:-1]:
                e=m['rows'][s][a];need(e['kind']=='pass','ACTIONABLE_FRONTIER_PREFIX');s=e['to']
            row=rows[s,word[-1]]
            need(s==ctx['productStateId'] and m['rows'][s][word[-1]]['kind']=='unknown'
                 and digest(_identity(src,row['journal'][0]['sourceCell']))==key
                 and ctx['actualKnownPrefixThroughTerminal']==row['afterPrefix'],'ACTIONABLE_FRONTIER_IDENTITY')
        points[ref]=x
        v['candidatePoints'].append({'kind':'SOURCE_OPEN','pointRef':ref,'semanticUnitRef':key,
             'sourceRowDigest':z['sourceRowDigest'],'prefixDigest':z['prefixDigest'],'missing':z['missing'],
             'contextCount':len(x['contexts']),'contextsRef':digest(x['contexts']),
             'eligibleControlledCapability':z['eligibleControlledCapability'],'actualProbeAuthorized':False})
    if not any(x['point']['eligibleControlledCapability'] for x in points.values()):
        v['route']='STOP_UNKNOWN_NO_ELIGIBLE_CAPABILITY'
    elif src['stage']+1 not in approved:
        need('matchedRecordedPoint' not in g,'ACTIONABLE_UNAPPROVED_MATCH')
        v['route']='STOP_UNKNOWN_NO_APPROVED_NEXT'
    elif 'matchedRecordedPoint' not in g:
        v['route']='STOP_UNKNOWN_NEXT_NOT_MATCHED'
    else:
        match=g['matchedRecordedPoint'];z=points[match['pointRef']]['point'];key=_point_key(z)
        need(z['eligibleControlledCapability'] and match['nextStage']==src['stage']+1
             and match['sourceStateId']==z['sourceStateId'] and match['actionId']==z['actionId'],'ACTIONABLE_MATCH_SCOPE')
        v['route']='MATCHED_APPROVED_ARCHIVE_ONLY'
        v['selectedTarget']={'pointRef':match['pointRef'],'semanticUnitRef':key,'nextStage':match['nextStage'],
             'recordedEvidenceRef':match['recordedEvidenceRef'],'nextArchiveAdmissionUnits':1,
             'actualProbeAuthorized':False}
        if support.get('families') and [key] in support['families']:
            v['conditionalAdmissibleSuccessUnits']=1
        # If not in the exact support, preserve native ownership; never assert
        # that a matching leaf is mathematically necessary or an optimal choice.
        v['selectedTarget']['inCertifiedSupport']=any(key in f for f in support['families']) if 'families' in support else None
    return v


def present(request,proof,verified_report):
    """Called only on the owner's successful current issue/check path."""
    need(supported(request) and proof['entryRequest']==request
         and canonical(verified_report)==canonical(entry.summary(proof))
         and proof['nativeProofRef']==digest(proof['nativeProof'])
         and proof['seal']==digest({k:v for k,v in proof.items() if k!='seal'})
         and verified_report['checked'] is True and verified_report['actualRuntime']=='UNKNOWN'
         and verified_report['mayPromoteLive'] is False and verified_report['actualProbeExecuted'] is False,
         'ACTIONABLE_VERIFIED_OWNER_BINDING')
    report=verified_report['report'];native=proof['nativeProof'];req=request['nativeRequest']
    need(native['request']==req and native['seal']==report['seal']
         and report['sourceRequestRef']==digest(req['source']) and report['independentRequirementRef']==digest(req['requirement'])
         and report['sourceAcquisitionMode']=='ARCHIVED_MATCHED_POINT_ONLY'
         and len(native['proofs'])==len(report['stages'])==len(report['admittedStages']) in (1,2),
         'ACTIONABLE_NATIVE_BINDING')
    # Prospective support sees only each admitted stage. Outcome linking below is
    # deliberately after every view is computed, using verified existing rebind.
    views=[_stage_view(s,p,req['source'],req['requirement']) for s,p in zip(report['stages'],native['proofs'])]
    need([v['sourceStage'] for v in views]==report['admittedStages'],'ACTIONABLE_STAGE_ORDER')
    for v in views:v['perspective']='HISTORICAL_PRE_ADMISSION' if v is not views[-1] else 'CURRENT_FINAL_STAGE'
    if len(views)==2:
        prior,after=views;rb=report['rebind'];target=prior['selectedTarget']
        need(target and rb['sourceTransportChecked'] and rb['actualProbeExecuted'] is False
             and rb['sourceCell']['evidenceRef']==target['recordedEvidenceRef']
             and target['nextStage']==after['sourceStage'] and rb['oldSemanticRef']==prior['semanticRef']
             and rb['newSemanticRef']==after['semanticRef'],'ACTIONABLE_REBIND_BINDING')
        prior.update(evidenceOutcome='ARCHIVED_REBIND_CHECKED_BY_OWNER',afterAcquisitionStatus=after['primaryStatus'])
    need(views[-1]['primaryStatus']==report['primaryStatus'] and views[-1]['selectedTarget'] is None,
         'ACTIONABLE_FINAL_STAGE')
    view={'format':RULE,'presentationRuleFiles':files('src/assessment/actionable.py'),
          'parentEntrySeal':proof['seal'],'nativeProofRef':proof['nativeProofRef'],
          'sourceRequestRef':report['sourceRequestRef'],'independentRequirementRef':report['independentRequirementRef'],
          'typedScope':verified_report['typedScope'],'approvedArchiveStages':report['approvedArchiveStages'],
          'admittedStages':report['admittedStages'],'stages':views,'primaryStatus':report['primaryStatus'],
          'actualRuntime':'UNKNOWN','actualProbeAuthorized':False,'actualProbeExecuted':False,'mayPromoteLive':False}
    return {**verified_report,'actionable':view}

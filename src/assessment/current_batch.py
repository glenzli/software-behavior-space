"""Same-transaction requirement batch over one independently checked raw scope.
The fixed provider owns source qualification; the existing roster owns monitor
semantics. This owner neither calls apps nor grants cross-transaction reuse.
"""
from pathlib import Path
from ..feedback.runtime import ROOT,canonical,digest,files,sha
from ..obligation.machine import need
from . import current_registry as registry,roster

FORMAT='sbs.assessment-current-batch/1'
PROOF='sbs.assessment-current-batch-proof/1'
PROOF_DOCUMENT_LIMIT=4_194_304
ADMISSIONS={
 'TYPESCRIPT_CURRENT_RAW_CALL':('732eaa1a888194beb3fefc77506a5e1426c465902d2fb3cb52f215e102e1d3fd','FINITE_SINGLE_TS_CALL_COMPLETION'),
 'PYTHON_CURRENT_RAW_CALL':('ca6c89269cd99234052d9857d75deaf5d502ace2de5e67ff1d4443f345d6a198','FINITE_SINGLE_PYTHON_CALL_COMPLETION'),
}


def request_shape(request):
    need(type(request) is dict and set(request)=={'format','provider','qualificationRequest','requirements'}
         and request['format']==FORMAT and type(request['provider']) is str and request['provider'] in ADMISSIONS
         and type(request['qualificationRequest']) is dict and type(request['requirements']) is list
         and 2<=len(request['requirements'])<=8,'CURRENT_BATCH_REQUEST')
    reqs=[roster.requirement(x) for x in request['requirements']]
    need(len({digest(x) for x in reqs})==len(reqs),'CURRENT_BATCH_DUPLICATE_REQUIREMENT')
    return reqs


def owner_and_pins(provider):
    # Independent semantic selection: the registry may only admit the same
    # fixed owner. No caller-selected module, script, descriptor path, or
    # arbitrary executable. The registry/router bytes are not proof authority.
    if provider=='TYPESCRIPT_CURRENT_RAW_CALL':
        from . import raw_ts as owner
    elif provider=='PYTHON_CURRENT_RAW_CALL':
        from . import raw_python as owner
    else:
        raise ValueError('CURRENT_BATCH_PROVIDER')
    need(registry.select(provider) is owner,'CURRENT_BATCH_OWNER')
    descriptor=f'src/assessment/providers/{provider}.json'
    h,_=ADMISSIONS[provider]
    need(files(descriptor)=={descriptor:h},'CURRENT_BATCH_DESCRIPTOR_DRIFT')
    rawpins=owner.tools()
    pins={**rawpins,**files(descriptor,'src/assessment/current_batch.py')}
    return owner,rawpins,pins


def checked_roster(owner,workspace,q,receipt_path,rawpins):
    # Existing immutable owner check; exactly one per transaction. The result
    # is consumed here, never a supplied wire "checked" flag or cross-call cache.
    if owner.PROVIDER=='TYPESCRIPT_CURRENT_RAW_CALL':
        from . import typescript_calls as tc
        h=owner.checked_current(workspace,q,receipt_path,rawpins)
        p,r,c,source_sha,receipt_sha=h.receipt,h.relation,h.native_check,h.source_sha,h.receipt_sha
        rr=tc.ingest(r,[])
        param=tc.PARAM
    else:
        p,r,c,source_sha,receipt_sha=owner.check_qualification(workspace,q,receipt_path,rawpins)
        rr=owner.ingest_checked(r)
        param=owner.PARAM
    need(r['scope']['clockKind']==rr['clock']==roster.CLOCK and q['source']['sha256']==source_sha
         and not rr['policyFiltered'] and rr['composition']=='NOT_QUALIFIED'
         and rr['actualRuntime']=='UNKNOWN' and rr['mayPromoteLive'] is False
         and all(x['historicalEvidence'] is None for x in rr['rows']),'CURRENT_BATCH_SCOPE')
    return p,r,c,source_sha,receipt_sha,rr,param


def issue(workspace,request,receipt_path):
    reqs=request_shape(request);request_ref=digest(request)
    provider=request['provider'];q=request['qualificationRequest'];owner,rawpins,pins=owner_and_pins(provider)
    p,r,c,source_sha,receipt_sha,rr,param=checked_roster(owner,workspace,q,receipt_path,rawpins)
    roster_ref=digest(rr)
    # Every requirement runs against the identical independently qualified,
    # unfiltered complete/OPEN roster. No early aggregate verdict or mutation
    # of observation authority, no acquisition/execution between requirements.
    results=[]
    for req in reqs:
        result=roster.assess(req,rr)
        need(digest(rr)==roster_ref,'CURRENT_BATCH_ROSTER_MUTATION')
        results.append({'requirementRef':digest(req),'result':result})
    h,scope_kind=ADMISSIONS[provider]
    scope={**{k:r[k] for k in ('sourceRef','scopeRef','semanticRef','qualificationRef','actorRef','actionRef')},
           'provider':provider,'scopeKind':scope_kind,'sourceFile':q['source']['file'],'sourceSHA':source_sha,
           'sourceRequestRef':digest(q),'qualificationReceiptSHA':receipt_sha,'qualificationReceiptSeal':p['seal'],
           'providerDescriptorSHA':h,'callerContract':r['scope']['contract'],'parameterType':param,
           'goal':roster.GOAL,'clock':roster.CLOCK,'observation':roster.OBS,'authorityScope':r['authority'],
           'actualRuntime':'UNKNOWN','mayPromoteLive':False}
    # All inputs and tool pins are rebound after consumption. A current source
    # change is evidence withdrawal, not an independent bad witness.
    now_owner,now_rawpins,now_pins=owner_and_pins(provider)
    need(now_owner is owner and now_rawpins==rawpins and now_pins==pins and digest(request)==request_ref
         and sha(owner.snapshot(workspace))==source_sha
         and sha(owner.bounded(Path(receipt_path),2_097_152))==receipt_sha,'CURRENT_BATCH_SOURCE_OR_TOOL_DRIFT')
    body={'format':PROOF,'request':request,'requestRef':request_ref,'typedScope':scope,'tools':pins,
          'sourceQualification':p,'qualifierCheck':c,'qualifiedRoster':rr,'qualifiedRosterRef':roster_ref,
          'requirements':results,'qualificationRechecksInThisIssue':1,'rosterIngestsInThisIssue':1,
          'independentMonitorEvaluations':len(reqs),'actualRuntime':'UNKNOWN','mayPromoteLive':False,
          'actualProbeExecuted':False,'crossTransactionReuse':False}
    return bounded_proof({**body,'seal':digest(body)})


def bounded_proof(proof):
    # CLI prints canonical UTF-8 JSON followed by one newline. An issued
    # proof must fit the very same document budget used on explicit replay.
    need(len(canonical(proof).encode('utf-8'))+1<=PROOF_DOCUMENT_LIMIT,'CURRENT_BATCH_PROOF_SIZE')
    return proof


def summary(proof):
    s=proof['typedScope']
    return {'format':'sbs.assessment-current-batch-report/1','checked':True,'seal':proof['seal'],
            'typedScope':s,'requestRef':proof['requestRef'],'qualifiedRosterRef':proof['qualifiedRosterRef'],
            'assessmentProofRef':digest(proof),'qualificationReceiptRef':digest(proof['sourceQualification']),
            'dependencyRef':digest({'tools':proof['tools'],'sourceSHA':s['sourceSHA'],
                                    'qualificationReceiptSHA':s['qualificationReceiptSHA'],'sourceRequestRef':s['sourceRequestRef']}),
            'requirements':proof['requirements'],'qualificationRechecksInThisIssue':proof['qualificationRechecksInThisIssue'],
            'rosterIngestsInThisIssue':proof['rosterIngestsInThisIssue'],
            'independentMonitorEvaluations':proof['independentMonitorEvaluations'],'crossTransactionReuse':False,
            'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False}


def check(workspace,request,receipt_path,candidate):
    need(type(candidate) is dict and candidate.get('format')==PROOF and
         canonical(candidate.get('request'))==canonical(request)
         and candidate.get('seal')==digest({k:v for k,v in candidate.items() if k!='seal'}),'CURRENT_BATCH_PROOF_SCOPE')
    proof=issue(workspace,request,receipt_path)
    need(canonical(candidate)==canonical(proof),'CURRENT_BATCH_PROOF_REPLAY')
    return summary(proof)

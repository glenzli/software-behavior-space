"""Explicit current-continuation evidence lifecycle; no automatic transport.

Intake independently replays an actual source-qualified owner proof. Inspect
only compares metadata. Changed-source reissue requires the exact preserved
original request, freshly qualified explicit local snapshots and approved plan.
"""
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
from ..feedback.runtime import canonical,digest,files,sha
from ..obligation.machine import need
from . import current_continuation as cc,current_maintenance as cm,current_reissue as cr

OWNER='src/assessment/continuation_maintenance.py'
RECORD='sbs.current-continuation-evidence-record/1'
INSPECTION='sbs.current-continuation-evidence-inspection/1'
COMPARISON='sbs.current-continuation-evidence-comparison/1'
PLAN='sbs.current-continuation-reissue-plan/1'
BUNDLE='sbs.current-continuation-reissue/1'
KNOWN={'PASS','BAD'}


def owner_identity():
    return files(OWNER,cm.OWNER,cr.OWNER)


def safe_bytes(path,limit):
    try:return cm.bounded(path,limit)
    except (ValueError,OSError):return None


def identity(value,expected):
    return 'UNAVAILABLE' if value is None else ('MATCHES_RECORDED_IDENTITY_ONLY' if value==expected else 'DIFFERENT')


def catalog_contract(request,relation):
    # Only an alignment contract. All prior source/cut identities remain in
    # exact record; no proof transports through this source-independent key.
    scope=deepcopy(relation['scope']);q=request['qualificationRequest']
    need(scope['paramIdentity']['values']==q['caller']['values'],'CONTINUATION_MAINTENANCE_CARRIER')
    del scope['paramIdentity']['values']
    return {'provider':request['provider'],'assessmentFormat':request['format'],'cut':request['continuationContract'],
            'scopeWithoutCarrier':scope,'semanticContract':relation['semantic'],
            'sourceLanguage':q['source']['language'],'sourceFile':q['source']['file'],'entry':q['entry']}


def intake(workspace,request_path,qualification_path,proof_path):
    reqraw,req=cm.load(request_path,32768);qraw,_=cm.load(qualification_path,2_097_152)
    praw,proof=cm.load(proof_path,cc.LIMIT);demand=cc.request_shape(req)
    root=cc.bound_root(workspace)
    checked=cc.check(root,req,qualification_path,proof)
    need(checked['checked'] is True and checked['seal']==proof['seal'] and checked['actualRuntime']=='UNKNOWN'
         and checked['mayPromoteLive'] is False and checked['actualProbeExecuted'] is False,'CONTINUATION_MAINTENANCE_CHECK')
    owner=cc.selected();q=req['qualificationRequest'];s=proof['typedScope'];report=checked['report']
    relation=proof['sourceQualification']['relation'];contract=catalog_contract(req,relation)
    carrier=[{q['caller']['parameter']:v} for v in q['caller']['values']]
    need(carrier==report['declaredPoints']==[m['params'] for m in report['members']]
         and len(carrier)==len({canonical(p) for p in carrier}) and bool(carrier)
         and report['newActualRows']==0 and s['sourceSHA']==q['source']['sha256']==sha(owner.snapshot(root))
         and s['qualificationReceiptSHA']==sha(qraw) and s['workspaceBinding']==cc.root_binding(root,owner.SOURCE)
         and cc.bound_root(workspace)==root,
         'CONTINUATION_MAINTENANCE_BINDING')
    key={'contract':contract,'originalCaller':q['caller'],'independentRequirement':demand}
    body={'catalogKey':digest(key),'provider':cc.PROVIDER,'assessmentFormat':cc.FORMAT,
          'qualificationRequest':q,'continuationContract':req['continuationContract'],'originalCarrier':carrier,
          'independentRequirement':demand,'scopeContract':contract,'typedScope':s,
          'sourceScope':relation['scope'],'report':report,'qualificationStatus':relation['status'],
          'inputs':{'sourceSHA':s['sourceSHA'],'workspaceBinding':s['workspaceBinding'],'requestByteSHA':sha(reqraw),
                    'requestJSONRef':digest(req),'qualificationByteSHA':sha(qraw),'qualificationSeal':s['qualificationReceiptSeal'],
                    'proofByteSHA':sha(praw),'proofSeal':proof['seal'],'checkedReportRef':digest(checked)},
          'tools':proof['tools'],'maintenanceOwners':owner_identity(),'ownerCheckedAtIntake':True,
          'proofRechecksInIntake':1,'actualRuntime':'UNKNOWN','mayPromoteLive':False,
          'actualProbeExecuted':False,'externalActionExecuted':False,'catalogMutation':False}
    result=cm.finish(RECORD,body)
    rebind(workspace,request_path,qualification_path,proof_path,result)
    return result


def record_integrity(record):
    need(type(record) is dict and record.get('format')==RECORD and record.get('provider')==cc.PROVIDER
         and record.get('assessmentFormat')==cc.FORMAT and record.get('seal')==digest({k:v for k,v in record.items() if k!='seal'})
         and canonical(record.get('continuationContract'))==canonical(cc.CONTRACT)
         and record.get('actualRuntime')=='UNKNOWN' and record.get('mayPromoteLive') is False,
         'CONTINUATION_MAINTENANCE_RECORD_SCOPE')
    return record


def inspect(workspace,request_path,qualification_path,proof_path,record):
    """Metadata only, including unavailable source. Self-seal is not proof."""
    record_integrity(record);rec=record['inputs']
    try:owner=cc.selected()
    except (ValueError,OSError,KeyError,TypeError):owner=None
    try:
        root=cc.bound_root(workspace) if owner is not None else None
        binding=cc.root_binding(root,owner.SOURCE) if root is not None else None
        raw=owner.snapshot(root) if root is not None else None
    except (ValueError,OSError,RuntimeError):root=raw=binding=None
    def h(b):return None if b is None else sha(b)
    reqraw=safe_bytes(request_path,32768);qraw=safe_bytes(qualification_path,2_097_152);praw=safe_bytes(proof_path,cc.LIMIT)
    try:
        loaded,req=cm.load(request_path,32768);need(loaded==reqraw,'CONTINUATION_MAINTENANCE_INPUT_DRIFT')
        demand=cc.request_shape(req);q=req['qualificationRequest']
        reqref=digest(req);source_same=canonical(q)==canonical(record['qualificationRequest'])
        caller_same=canonical(q['caller'])==canonical(record['qualificationRequest']['caller'])
        demand_same=canonical(demand)==canonical(record['independentRequirement'])
        stale=raw is None or h(raw)!=q['source']['sha256']
    except (ValueError,OSError,KeyError,TypeError):reqref=None;source_same=caller_same=demand_same=False;stale=True
    try:toolmatch=owner is not None and canonical(cc.tool_pins(owner))==canonical(record['tools'])
    except (ValueError,OSError,KeyError,TypeError):toolmatch=False
    try:maintmatch=owner_identity()==record['maintenanceOwners']
    except (ValueError,OSError):maintmatch=False
    # Detect observed alias/root changes after reading the bounded source and
    # metadata. Never pair source bytes from one root with another identity.
    try:stable_root=root is not None and cc.bound_root(workspace)==root
    except (ValueError,OSError,RuntimeError):stable_root=False
    if not stable_root:raw=binding=None;stale=True
    now={'sourceSHA':h(raw),'workspaceBinding':binding,'requestByteSHA':h(reqraw),'requestJSONRef':reqref,
         'qualificationByteSHA':h(qraw),'proofByteSHA':h(praw)}
    states={k:identity(v,rec[k]) for k,v in now.items()}
    plans=[]
    if not caller_same or not demand_same:plans.append('CHANGED_OR_UNAVAILABLE_ORIGINAL_DEMAND_OR_CARRIER')
    if stale:plans.append('SUPPLIED_SOURCE_REQUEST_STALE_OR_UNAVAILABLE')
    if any(states[k]!='MATCHES_RECORDED_IDENTITY_ONLY' for k in ('sourceSHA','workspaceBinding')) or not source_same:
        plans.append('WITHDRAW_CURRENT_CONTINUATION_ELIGIBILITY_EXPLICIT_SOURCE_REQUALIFICATION_REQUIRED')
    if any(x!='MATCHES_RECORDED_IDENTITY_ONLY' for x in states.values()) or not toolmatch or not maintmatch:
        plans.append('WITHDRAW_EXACT_REPLAY_ELIGIBILITY_RESTORE_OR_REISSUE')
    if not plans:plans.append('EXPLICIT_OWNER_REPLAY_REQUIRED_NO_CURRENT_PROOF_CHECK')
    return {'format':INSPECTION,'recordSeal':record['seal'],'catalogKey':record['catalogKey'],
            'recordStatus':'SUPPLIED_RECORD_INTEGRITY_ONLY_NOT_PROVENANCE','identity':states,
            'currentSourceSHA':h(raw),'currentWorkspaceBinding':binding,'toolBytesMatch':toolmatch,
            'maintenanceOwnerByteMatch':maintmatch,'sameSourceRequest':source_same,'sameOriginalCaller':caller_same,
            'sameIndependentRequirement':demand_same,'plans':plans,'proofRechecked':False,
            'parserEnvironmentRechecked':False,'actualRuntime':'UNKNOWN','mayPromoteLive':False,
            'externalActionExecuted':False,'catalogMutation':False}


def rebind(w,r,q,p,record):
    s=inspect(w,r,q,p,record)
    need(s['plans']==['EXPLICIT_OWNER_REPLAY_REQUIRED_NO_CURRENT_PROOF_CHECK']
         and all(v=='MATCHES_RECORDED_IDENTITY_ONLY' for v in s['identity'].values())
         and s['toolBytesMatch'] and s['maintenanceOwnerByteMatch'] and s['sameSourceRequest']
         and s['sameOriginalCaller'] and s['sameIndependentRequirement'],'CONTINUATION_MAINTENANCE_INPUT_DRIFT')


def check_record(workspace,request_path,qualification_path,proof_path,candidate):
    record_integrity(candidate)
    current=intake(workspace,request_path,qualification_path,proof_path)
    need(canonical(candidate)==canonical(current),'CONTINUATION_MAINTENANCE_RECORD_REPLAY')
    return current


def comparison_checked(old,new):
    """Internal only, consume independently replayed records, not wire claims."""
    need(canonical(old['scopeContract'])==canonical(new['scopeContract'])
         and canonical(old['independentRequirement'])==canonical(new['independentRequirement'])
         and old['provider']==new['provider']==cc.PROVIDER,'CONTINUATION_COMPARE_SCOPE')
    a=old['qualificationRequest']['caller'];b=new['qualificationRequest']['caller']
    need({k:v for k,v in a.items() if k!='values'}=={k:v for k,v in b.items() if k!='values'},'CONTINUATION_COMPARE_CALLER')
    ro,rn=old['report'],new['report'];goal=old['independentRequirement']['goal']
    ox={canonical(m['params']):m for m in ro['members']};nx={canonical(m['params']):m for m in rn['members']}
    need(list(ox)==[canonical(p) for p in old['originalCarrier']]
         and list(nx)==[canonical(p) for p in new['originalCarrier']],'CONTINUATION_COMPARE_ROSTER')
    matched=[];unmatched=[]
    for k,x in ox.items():
        if k not in nx:continue
        y=nx[k];u=x['labels'][goal]['classification'];v=y['labels'][goal]['classification']
        item={'params':x['params'],'oldLabel':u,'newLabel':v,'oldDisposition':x['disposition'],'newDisposition':y['disposition'],
              'oldPointRef':x['pointRef'],'newPointRef':y['pointRef'],'oldMemberRef':x['memberRef'],'newMemberRef':y['memberRef'],
              'oldWitnessRef':x['lowerWitnessRef'],'newWitnessRef':y['lowerWitnessRef'],
              'oldDAGRef':x['dagDependency']['receiptRef'],'newDAGRef':y['dagDependency']['receiptRef'],
              'oldSelectedCutRef':x['selectedCutRef'],'newSelectedCutRef':y['selectedCutRef'],
              'sameEvidenceIdentity':all(x[n]==y[n] for n in ('memberRef','pointRef','typedSourceRowRef','journalRef','lowerWitnessRef'))}
        if u in KNOWN and v in KNOWN:matched.append({**item,'transition':u+'_TO_'+v,'sameOutcomeValue':x['outcome']==y['outcome']})
        else:unmatched.append({**item,'reason':'UNMATCHED_QUALIFICATION_OR_OBSERVATION'})
    common=set(ox)&set(nx);removed=[m for k,m in ox.items() if k not in nx];added=[m for k,m in nx.items() if k not in ox]
    need(len(matched)+len(unmatched)==len(common),'CONTINUATION_COMPARE_COVERAGE')
    exact=canonical(a)==canonical(b)
    return cm.finish(COMPARISON,{'originalRecordRef':old['seal'],'currentRecordRef':new['seal'],'currentRecord':new,
        'originalCatalogKey':old['catalogKey'],'currentCatalogKey':new['catalogKey'],
        'originalSourceSHA':old['inputs']['sourceSHA'],'currentSourceSHA':new['inputs']['sourceSHA'],
        'originalCarrier':old['originalCarrier'],'currentCarrier':new['originalCarrier'],'sameOriginalCaller':exact,
        'sameIndependentRequirement':True,'sameContinuationContract':True,'sameRawScopeRef':old['typedScope']['scopeRef']==new['typedScope']['scopeRef'],
        'sameCurrentQualifiedScopeRef':digest(old['typedScope'])==digest(new['typedScope']),
        'originalStatus':ro['primaryStatus'],'currentDeclaredStatus':rn['primaryStatus'],
        'currentOriginalCarrierStatus':rn['primaryStatus'] if exact else 'NOT_EXPLICITLY_REISSUED',
        'oldCounts':ro['counts'],'newCounts':rn['counts'],'oldDispositions':ro['dispositions'],'newDispositions':rn['dispositions'],
        'memberCounts':{'original':len(ox),'current':len(nx),'common':len(common),'removed':len(removed),'added':len(added)},
        'matchedKnown':matched,'unmatchedQualificationOrObservation':unmatched,'removedOriginalPoints':removed,'addedCurrentPoints':added,
        'oldOwnerProofRechecked':True,'newOwnerProofRechecked':True,'qualificationTransported':False,
        'oldDAGReused':False,'sourceEquivalenceProved':False,'actualRuntime':'UNKNOWN','mayPromoteLive':False,
        'actualProbeExecuted':False,'externalActionExecuted':False,'catalogMutation':False})


def compare(record,old_workspace,old_request,old_qualification,old_proof,workspace,request,qualification,proof):
    old_inputs=(old_workspace,old_request,old_qualification,old_proof);new_inputs=(workspace,request,qualification,proof)
    old=check_record(*old_inputs,record);new=intake(*new_inputs)
    rebind(*old_inputs,old);rebind(*new_inputs,new)
    return comparison_checked(old,new)


def prepare(record,old_workspace,old_request,old_qualification,old_proof,workspace):
    old_inputs=(old_workspace,old_request,old_qualification,old_proof)
    old=check_record(*old_inputs,record)
    reqraw,req=cm.load(old_request,32768)
    need(sha(reqraw)==old['inputs']['requestByteSHA'] and digest(req)==old['inputs']['requestJSONRef'],
         'CONTINUATION_REISSUE_ORIGINAL_REQUEST')
    owner=cc.selected();root=cc.bound_root(workspace);old_root=cc.bound_root(old_workspace)
    raw=owner.snapshot(root);new_sha=sha(raw)
    new=deepcopy(req);new['qualificationRequest']['source']['sha256']=new_sha
    owner.source_request(new['qualificationRequest'],raw);cc.request_shape(new)
    mask=deepcopy(new);mask['qualificationRequest']['source']['sha256']=old['inputs']['sourceSHA']
    need(canonical(mask)==canonical(req),'CONTINUATION_REISSUE_ORIGINAL_SCOPE')
    bindings={'original':cc.root_binding(old_root,owner.SOURCE),'current':cc.root_binding(root,owner.SOURCE)}
    owners=owner_identity();pins=cc.tool_pins(owner)
    need(bindings['original']==old['inputs']['workspaceBinding'],'CONTINUATION_REISSUE_ORIGINAL_WORKSPACE')
    plan=cm.finish(PLAN,{'originalRecordRef':old['seal'],'originalCatalogKey':old['catalogKey'],
        'originalSourceSHA':old['inputs']['sourceSHA'],'currentSourceSHA':new_sha,'workspaceBindings':bindings,
        'originalCaller':old['qualificationRequest']['caller'],'originalCarrier':old['originalCarrier'],
        'independentRequirementRef':digest(old['independentRequirement']),'cutContractRef':digest(cc.CONTRACT),
        'newAssessmentRequest':new,'originalProofRechecked':True,'newQualificationPerformed':False,
        'newProofIssued':False,'ownerIdentity':owners,'tools':pins,'scopeStatus':'ORIGINAL_SCOPE_EXCEPT_SOURCE_SHA_NOT_YET_QUALIFIED',
        'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False,'externalActionExecuted':False,'catalogMutation':False})
    rebind(*old_inputs,old)
    need(sha(owner.snapshot(root))==new_sha and owner_identity()==owners and cc.tool_pins(owner)==pins
         and cc.bound_root(workspace)==root and cc.bound_root(old_workspace)==old_root,'CONTINUATION_REISSUE_PLAN_DRIFT')
    return old,new,plan,owner,root,old_root


def plan(record,old_workspace,old_request,old_qualification,old_proof,workspace):
    return prepare(record,old_workspace,old_request,old_qualification,old_proof,workspace)[2]


def execute(record,old_workspace,old_request,old_qualification,old_proof,workspace,approved_plan=None):
    # Unlike older raw reissue, this route requires explicit approved plan.
    need(type(approved_plan) is dict and approved_plan.get('format')==PLAN,'CONTINUATION_REISSUE_APPROVED_PLAN_REQUIRED')
    old,new_request,p,owner,root,old_root=prepare(record,old_workspace,old_request,old_qualification,old_proof,workspace)
    need(canonical(approved_plan)==canonical(p),'CONTINUATION_REISSUE_APPROVED_PLAN_MISMATCH')
    qualification=owner.qualify(root,new_request['qualificationRequest'])
    with TemporaryDirectory(prefix='sbs-continuation-reissue-') as d:
        artifact_root=Path(d);r=artifact_root/'request.json';q=artifact_root/'qualification.json';f=artifact_root/'proof.json'
        cr.write_bounded(r,new_request,32768);cr.write_bounded(q,qualification,2_097_152)
        proof=cc.issue(root,new_request,q);cr.write_bounded(f,proof,cc.LIMIT)
        new=intake(root,r,q,f)
        rebind(old_root,old_request,old_qualification,old_proof,old);rebind(root,r,q,f,new)
        need(owner_identity()==p['ownerIdentity'] and cc.tool_pins(owner)==p['tools']
             and new['inputs']['workspaceBinding']==p['workspaceBindings']['current']
             and new['inputs']['sourceSHA']==p['currentSourceSHA']
             and cc.bound_root(workspace)==root and cc.bound_root(old_workspace)==old_root,'CONTINUATION_REISSUE_INPUT_DRIFT')
        result=comparison_checked(old,new)
        need(result['sameOriginalCaller'] and result['sameIndependentRequirement'] and result['sameContinuationContract']
             and result['originalCatalogKey']==result['currentCatalogKey']
             and result['memberCounts']['removed']==result['memberCounts']['added']==0,'CONTINUATION_REISSUE_ORIGINAL_SCOPE')
        return cm.finish(BUNDLE,{'plan':p,'newQualification':qualification,'newAssessmentProof':proof,'comparison':result,
            'oldOwnerProofRechecks':1,'newQualificationIssuances':1,'newAssessmentIssues':1,'newIntakeProofRechecks':1,
            'additionalComparisonProofRechecks':0,'actualRuntime':'UNKNOWN','mayPromoteLive':False,
            'actualProbeExecuted':False,'externalActionExecuted':False,'catalogMutation':False})


def check(record,old_workspace,old_request,old_qualification,old_proof,workspace,candidate):
    need(type(candidate) is dict and candidate.get('format')==BUNDLE
         and candidate.get('seal')==digest({k:v for k,v in candidate.items() if k!='seal'}),'CONTINUATION_REISSUE_BUNDLE_SCOPE')
    expected=execute(record,old_workspace,old_request,old_qualification,old_proof,workspace,candidate['plan'])
    need(canonical(expected)==canonical(candidate),'CONTINUATION_REISSUE_BUNDLE_REPLAY')
    return expected

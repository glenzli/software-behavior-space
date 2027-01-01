"""Explicit original-carrier current raw reissue, no automatic action.
Original records must independently replay. Prepare only binds current bytes
and derives the exact request. Execute is an explicit static transaction.
"""
from copy import deepcopy
from dataclasses import dataclass
from pathlib import Path
from tempfile import TemporaryDirectory
from ..feedback.runtime import canonical,digest,files,sha
from ..obligation.machine import need
from . import current_maintenance as cm,current_batch

PLAN='sbs.current-evidence-reissue-plan/1'
BUNDLE='sbs.current-evidence-reissue/1'
OWNER='src/assessment/current_reissue.py'


@dataclass(frozen=True)
class Prepared:
    """Local only; never a trusted supplied wire handle."""
    original:dict
    request:dict
    plan:dict
    owner:object
    original_inputs:tuple
    workspace:str


def owner_identity():
    return files(OWNER,cm.OWNER)


def workspace_binding(workspace,source_file):
    # Approval of a particular explicit local root is not authorization to
    # silently switch to a different workspace that happens to share bytes.
    base=Path(workspace).expanduser().resolve(strict=True)
    need(base.is_dir(),'REISSUE_WORKSPACE_SCOPE')
    return digest({'resolvedWorkspace':str(base),'relativeSourceFile':source_file})


def rebind(w,r,q,p,record):
    state=cm.inspect(w,r,q,p,record)
    need(all(x=='MATCHES_RECORDED_IDENTITY_ONLY' for x in state['identity'].values())
         and state['toolBytesMatch'] and state['maintenanceOwnerByteMatch'] and state['sameSourceRequest']
         and state['sameIndependentRequirements'],'REISSUE_INPUT_DRIFT')


def prepare(record,old_workspace,old_request,old_qualification,old_proof,workspace):
    original_inputs=(old_workspace,old_request,old_qualification,old_proof)
    old=cm.check_record(*original_inputs,record)
    raw,req=cm.load(old_request,32768)
    need(sha(raw)==old['inputs']['requestByteSHA'] and digest(req)==old['inputs']['requestJSONRef'],'REISSUE_ORIGINAL_REQUEST_DRIFT')
    fmt,owner,reqs=cm.request_parts(req)
    source=owner.snapshot(workspace);new_sha=sha(source)
    new=deepcopy(req)
    new['qualificationRequest']['source']['sha256']=new_sha
    owner.source_request(new['qualificationRequest'],source)
    # Derive *only* the current source SHA. Caller order, entries, whole
    # original requirement list, and explicit contract cannot be replaced.
    mask=deepcopy(new);mask['qualificationRequest']['source']['sha256']=old['inputs']['sourceSHA']
    need(canonical(mask)==canonical(req) and canonical(new['qualificationRequest']['caller'])==canonical(old['qualificationRequest']['caller']),
         'REISSUE_ORIGINAL_SCOPE')
    owners=owner_identity()
    bindings={'original':workspace_binding(old_workspace,owner.SOURCE),'current':workspace_binding(workspace,owner.SOURCE)}
    plan=cm.finish(PLAN,{'originalRecordRef':old['seal'],'originalCatalogKey':old['catalogKey'],
         'originalSourceSHA':old['inputs']['sourceSHA'],'currentSourceSHA':new_sha,
         'sameSourceByteIdentity':old['inputs']['sourceSHA']==new_sha,
         'originalCaller':old['qualificationRequest']['caller'],'originalCarrier':old['originalCarrier'],
         'independentRequirementRefs':[digest(r) for r in reqs],'newQualificationRequest':new['qualificationRequest'],
         'newAssessmentRequest':new,'originalProofRechecked':True,'newQualificationPerformed':False,
         'newProofIssued':False,'scopeStatus':'ORIGINAL_REQUEST_PRESERVED_EXCEPT_CURRENT_SOURCE_SHA_NOT_YET_QUALIFIED',
         'ownerIdentity':owners,'workspaceBindings':bindings,'actualRuntime':'UNKNOWN','mayPromoteLive':False,
         'actualProbeExecuted':False,'externalActionExecuted':False,'catalogMutation':False})
    rebind(*original_inputs,old)
    need(sha(owner.snapshot(workspace))==new_sha and owner_identity()==owners
         and bindings=={'original':workspace_binding(old_workspace,owner.SOURCE),'current':workspace_binding(workspace,owner.SOURCE)},'REISSUE_INPUT_DRIFT')
    return Prepared(old,new,plan,owner,original_inputs,workspace)


def plan(record,old_workspace,old_request,old_qualification,old_proof,workspace):
    return prepare(record,old_workspace,old_request,old_qualification,old_proof,workspace).plan


def write_bounded(path,doc,limit):
    raw=(canonical(doc)+'\n').encode('utf-8')
    need(len(raw)<=limit,'REISSUE_DOCUMENT_LIMIT')
    path.write_bytes(raw)


def execute(record,old_workspace,old_request,old_qualification,old_proof,workspace,approved_plan=None):
    tx=prepare(record,old_workspace,old_request,old_qualification,old_proof,workspace)
    if approved_plan is not None:
        need(canonical(approved_plan)==canonical(tx.plan),'REISSUE_APPROVED_PLAN_MISMATCH')
    owner=tx.owner;req=tx.request;q=req['qualificationRequest']
    # Fresh native static qualification issuance at the exact new source.
    # The original owner subsequently independently checks this raw receipt;
    # maintenance intake then independently verifies the new proof, once.
    qualification=owner.qualify(workspace,q)
    with TemporaryDirectory(prefix='sbs-current-reissue-') as d:
        p=Path(d);request_path=p/'request.json';qualification_path=p/'qualification.json';proof_path=p/'proof.json'
        write_bounded(request_path,req,32768);write_bounded(qualification_path,qualification,2_097_152)
        if req['format']==current_batch.FORMAT:proof=current_batch.issue(workspace,req,qualification_path)
        else:proof=owner.issue(workspace,req,qualification_path)
        write_bounded(proof_path,proof,cm.LIMIT)
        new=cm.intake(workspace,request_path,qualification_path,proof_path)
        # No third owner proof replay merely to compare. Both already checked
        # record identities are rebound after issue/intake, then compared.
        rebind(*tx.original_inputs,tx.original);rebind(workspace,request_path,qualification_path,proof_path,new)
        need(owner_identity()==tx.plan['ownerIdentity'],'REISSUE_TOOL_DRIFT')
        need(tx.plan['workspaceBindings']=={'original':workspace_binding(old_workspace,owner.SOURCE),
               'current':workspace_binding(workspace,owner.SOURCE)},'REISSUE_WORKSPACE_DRIFT')
        comparison=cm._comparison_checked(tx.original,new)
        need(comparison['sameOriginalCallerDeclaration'] and comparison['sameIndependentRequirements']
             and comparison['originalScopeResultExplicitlyRecheckedOnCurrentSource']
             and comparison['originalCatalogKey']==comparison['currentCatalogKey']
             and comparison['memberCounts']['added']==0==comparison['memberCounts']['removed']
             and new['inputs']['sourceSHA']==tx.plan['currentSourceSHA'],'REISSUE_ORIGINAL_SCOPE')
        # Complete exact new request/receipt/proof exported, but no durable
        # catalog write; save from the explicit bundle if desired.
        return cm.finish(BUNDLE,{'plan':tx.plan,'newQualification':qualification,'newAssessmentProof':proof,
            'comparison':comparison,'oldOwnerProofRechecks':1,'newQualificationIssuances':1,
            'newAssessmentIssues':1,'newIntakeProofRechecks':1,'additionalComparisonProofRechecks':0,
            'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False,
            'externalActionExecuted':False,'catalogMutation':False})


def check(record,old_workspace,old_request,old_qualification,old_proof,workspace,candidate):
    need(type(candidate) is dict and candidate.get('format')==BUNDLE
         and candidate.get('seal')==digest({k:v for k,v in candidate.items() if k!='seal'}),'REISSUE_BUNDLE_SCOPE')
    expected=execute(record,old_workspace,old_request,old_qualification,old_proof,workspace,candidate['plan'])
    need(canonical(expected)==canonical(candidate),'REISSUE_BUNDLE_REPLAY')
    return expected

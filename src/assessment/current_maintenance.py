"""Finite current-raw evidence intake and version comparison, no transport.
Each intake independently checks the owner. Inspect is metadata only.
No app execution or automatic catalog mutation/qualification/reissue.
"""
from pathlib import Path
from copy import deepcopy
from ..feedback.runtime import canonical,digest,files,sha
from ..obligation.machine import need
from scripts.evaluate import documents
from . import current_registry as registry,current_batch,roster

RECORD='sbs.current-evidence-record/1'
COMPARISON='sbs.current-evidence-comparison/1'
LIMIT=4_194_304
IDENTITY=('sourceRef','scopeRef','semanticRef','qualificationRef','actorRef','actionRef')
KNOWN={'PASS','BAD'}
UNRESOLVED={'OPEN_SOURCE','UNKNOWN_OBSERVATION'}
OWNER='src/assessment/current_maintenance.py'


def bounded(path,limit):
    p=Path(path)
    need(p.is_file() and not p.is_symlink() and p.stat().st_size<=limit,'MAINTENANCE_INPUT_FILE')
    with p.open('rb') as f:b=f.read(limit+1)
    need(0<len(b)<=limit,'MAINTENANCE_INPUT_LIMIT')
    return b


def load(path,limit):
    raw=bounded(path,limit);doc=documents(path,limit)
    need(bounded(path,limit)==raw,'MAINTENANCE_INPUT_DRIFT')
    return raw,doc


def finish(format,body):
    out={'format':format,**body}
    out['seal']=digest(out)
    need(len(canonical(out).encode('utf-8'))+1<=LIMIT,'MAINTENANCE_OUTPUT_LIMIT')
    return out


def request_parts(req):
    need(type(req) is dict and type(req.get('provider')) is str,'MAINTENANCE_REQUEST')
    fmt=req.get('format')
    if fmt=='sbs.assessment-current-raw/1':
        need(set(req)=={'format','provider','qualificationRequest','requirement'},'MAINTENANCE_REQUEST')
        reqs=[roster.requirement(req['requirement'])]
    elif fmt==current_batch.FORMAT:
        reqs=current_batch.request_shape(req)
    else:raise ValueError('MAINTENANCE_REQUEST')
    owner=registry.select(req['provider'])
    return fmt,owner,reqs


def owner_pins(fmt,owner):
    if fmt==current_batch.FORMAT:
        _,_,pins=current_batch.owner_and_pins(owner.PROVIDER);return pins
    return owner.tools()


def scope_contract(relation,scope,req):
    # The original source scope remains intact in record. Only a separate
    # comparison alignment key excludes finite carrier values; no result or
    # source/scope/action/actor identity is transported using this key.
    s=deepcopy(relation['scope']);p=s['paramIdentity']
    need(canonical(p['values'])==canonical(req['qualificationRequest']['caller']['values'])
         and p['name']==req['qualificationRequest']['caller']['parameter'],'MAINTENANCE_CARRIER')
    del p['values']
    return {'sourceLanguage':req['qualificationRequest']['source']['language'],'sourceFile':scope['sourceFile'],
            'entry':req['qualificationRequest']['entry'],'qualifiedScopeWithoutCarrier':s,
            'semanticContract':relation['semantic'],
            **{k:scope[k] for k in ('provider','scopeKind','callerContract','parameterType','goal','clock','observation','authorityScope')}}


def results_of(proof,checked,reqs):
    if checked['format']=='sbs.assessment-current-batch-report/1':
        result=checked['requirements']
    else:
        report=checked['report'];stage=report['stages'][0]
        result=[{'requirementRef':report['independentRequirementRef'],'result':{
            'primaryStatus':report['primaryStatus'],'classified':stage['monitor']['classifications'],
            'counts':stage['monitor']['counts'],'nonemptyDeclaredDomain':stage['certificate']['nonemptyDeclaredDomain'],
            'semanticRosterClosed':stage['sourceRelation']['semanticRosterClosed'],
            'allDeclaredCompletionsQualified':stage['certificate']['allDeclaredCompletionsQualified'],
            'qualifiedBadWitnesses':stage['certificate']['knownBadWitnesses'],'frontier':stage['gapPlan']['candidatePoints'],
            'unknownDoesNotConsumeCompletionClock':stage['gapPlan']['unknownDoesNotConsumeCompletionClock'],
            'multiInvocationHorizon':stage['certificate']['multiInvocationHorizon']}}]
    need([x['requirementRef'] for x in result]==[digest(req) for req in reqs],'MAINTENANCE_REQUIREMENT_IDS')
    rr=proof['qualifiedRoster']; by={canonical(x):x for x in rr['declaredPoints']}
    need(bool(by) and len(by)==len(rr['declaredPoints']),'MAINTENANCE_CARRIER')
    for item in result:
        rows=item['result']['classified']
        need(len(rows)==len(by) and {canonical(r['params']) for r in rows}==set(by)
             and all(r['classification'] in KNOWN|UNRESOLVED for r in rows),'MAINTENANCE_RESULT_CARRIER')
    return result


def intake(workspace,request_path,qualification_path,proof_path):
    reqraw,req=load(request_path,32768);qualraw,_=load(qualification_path,2_097_152);proofraw,proof=load(proof_path,LIMIT)
    fmt,owner,reqs=request_parts(req)
    if fmt==current_batch.FORMAT:checked=current_batch.check(workspace,req,qualification_path,proof)
    else:checked=owner.check(workspace,req,qualification_path,proof)
    need(checked['checked'] is True and checked['actualRuntime']=='UNKNOWN' and checked['mayPromoteLive'] is False
         and checked['actualProbeExecuted'] is False and checked['seal']==proof['seal'],'MAINTENANCE_OWNER_CHECK')
    q=req['qualificationRequest'];s=proof['typedScope'];r=proof['sourceQualification']['relation'];rr=proof['qualifiedRoster']
    need(s['sourceSHA']==sha(owner.snapshot(workspace))==q['source']['sha256'] and s['qualificationReceiptSHA']==sha(qualraw)
         and proof['sourceQualification']['seal']==s['qualificationReceiptSeal'],'MAINTENANCE_SOURCE_BINDING')
    contract=scope_contract(r,s,req)
    result=results_of(proof,checked,reqs)
    carrier=rr['declaredPoints']
    expected=[{q['caller']['parameter']:v} for v in q['caller']['values']]
    need(canonical(carrier)==canonical(expected),'MAINTENANCE_CARRIER')
    key={'assessmentFormat':fmt,'scopeContract':contract,'originalCaller':q['caller'],'requirements':reqs}
    body={'catalogKey':digest(key),'assessmentFormat':fmt,'provider':req['provider'],
          'qualificationRequest':q,'originalCarrier':carrier,'independentRequirements':reqs,
          'scopeContract':contract,'typedScope':s,'sourceScope':r['scope'],'qualifiedRosterRef':digest(rr),
          'qualificationStatus':r['status'],'independentResults':result,
          'inputs':{'sourceSHA':s['sourceSHA'],'requestByteSHA':sha(reqraw),'requestJSONRef':digest(req),
                    'qualificationByteSHA':sha(qualraw),'qualificationSeal':proof['sourceQualification']['seal'],
                    'proofByteSHA':sha(proofraw),'proofSeal':proof['seal'],'checkedReportRef':digest(checked)},
          'tools':proof['tools'],'maintenanceOwnerSHA':files(OWNER)[OWNER],'ownerCheckedAtIntake':True,'proofRechecksInIntake':1,
          'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False,
          'externalActionExecuted':False,'catalogMutation':False}
    need(bounded(request_path,32768)==reqraw and bounded(qualification_path,2_097_152)==qualraw
         and bounded(proof_path,LIMIT)==proofraw and sha(owner.snapshot(workspace))==s['sourceSHA']
         and owner_pins(fmt,owner)==proof['tools'],'MAINTENANCE_INPUT_DRIFT')
    return finish(RECORD,body)


def record_integrity(record):
    need(type(record) is dict and record.get('format')==RECORD
         and record.get('seal')==digest({k:v for k,v in record.items() if k!='seal'}),'MAINTENANCE_RECORD_INTEGRITY')
    # A self-sealed record is not provenance or a currently validated proof.
    need(record.get('actualRuntime')=='UNKNOWN' and record.get('mayPromoteLive') is False
         and record.get('provider') in current_batch.ADMISSIONS
         and record.get('assessmentFormat') in ('sbs.assessment-current-raw/1',current_batch.FORMAT),
         'MAINTENANCE_RECORD_SCOPE')
    return record


def check_record(workspace,request_path,qualification_path,proof_path,candidate):
    record_integrity(candidate)
    current=intake(workspace,request_path,qualification_path,proof_path)
    need(canonical(candidate)==canonical(current),'MAINTENANCE_RECORD_REPLAY')
    return current


def inspect(workspace,request_path,qualification_path,proof_path,record):
    """Compare recorded byte identities only. Never accept self-seal as proof."""
    record_integrity(record);reqraw,req=load(request_path,32768)
    qualraw=bounded(qualification_path,2_097_152);proofraw=bounded(proof_path,LIMIT)
    fmt,owner,reqs=request_parts(req)
    need(record['provider']==req['provider'] and record['assessmentFormat']==fmt,'MAINTENANCE_INSPECT_PROVIDER')
    q=req['qualificationRequest'];source_sha=sha(owner.snapshot(workspace))
    recorded=record['inputs'];now={'sourceSHA':source_sha,'requestByteSHA':sha(reqraw),'requestJSONRef':digest(req),
                               'qualificationByteSHA':sha(qualraw),'proofByteSHA':sha(proofraw)}
    states={k:('MATCHES_RECORDED_IDENTITY_ONLY' if v==recorded[k] else 'DIFFERENT') for k,v in now.items()}
    try:
        pins=owner_pins(fmt,owner)
        toolmatch=canonical(pins)==canonical(record['tools'])
    except (ValueError,OSError,KeyError,TypeError):
        toolmatch=False
    maintenance_same=record.get('maintenanceOwnerSHA')==files(OWNER)[OWNER]
    requirement_same=canonical(reqs)==canonical(record['independentRequirements'])
    old=record['qualificationRequest'];new_same_caller=canonical(q['caller'])==canonical(old['caller'])
    source_request_same=canonical(q)==canonical(old)
    plans=[]
    if not requirement_same:plans.append('NEW_INDEPENDENT_REQUIREMENT_NOT_ORIGINAL_CLAIM')
    if not new_same_caller:plans.append('CHANGED_CALLER_CARRIER_OR_IDENTITY_NOT_ORIGINAL_CLAIM')
    if source_sha!=q['source']['sha256']:plans.append('SUPPLIED_SOURCE_REQUEST_STALE')
    if states['sourceSHA']=='DIFFERENT' or not source_request_same or not toolmatch or not maintenance_same:
        plans.append('WITHDRAW_CURRENT_ELIGIBILITY_AND_EXPLICIT_SOURCE_REQUALIFICATION_REQUIRED')
    if states['qualificationByteSHA']=='DIFFERENT' or states['proofByteSHA']=='DIFFERENT' or not requirement_same:
        plans.append('EXPLICIT_OWNER_PROOF_REPLAY_OR_REISSUE_REQUIRED')
    if not plans:plans.append('EXPLICIT_OWNER_REPLAY_REQUIRED_NO_CURRENT_PROOF_CHECK')
    return {'format':'sbs.current-evidence-inspection/1','recordSeal':record['seal'],
            'recordStatus':'SUPPLIED_RECORD_INTEGRITY_ONLY_NOT_PROVENANCE','catalogKey':record['catalogKey'],
            'identity':states,'toolBytesMatch':toolmatch,'maintenanceOwnerByteMatch':maintenance_same,'currentSourceSHA':source_sha,
            'sameIndependentRequirements':requirement_same,'sameOriginalCaller':new_same_caller,
            'sameSourceRequest':source_request_same,'plans':plans,'proofRechecked':False,
            'parserEnvironmentRechecked':False,'actualRuntime':'UNKNOWN','mayPromoteLive':False,
            'externalActionExecuted':False,'catalogMutation':False}


def _comparison_checked(old,new):
    """Internal: only consume two independently rechecked intake records."""
    need(old['assessmentFormat']==new['assessmentFormat'] and old['provider']==new['provider'],'MAINTENANCE_COMPARE_PROVIDER')
    need(canonical(old['independentRequirements'])==canonical(new['independentRequirements']),'MAINTENANCE_REQUIREMENT_CHANGED')
    need(canonical(old['scopeContract'])==canonical(new['scopeContract']),'MAINTENANCE_SCOPE_OR_ENVIRONMENT_MISMATCH')
    a,b=old['qualificationRequest'],new['qualificationRequest']
    need({k:v for k,v in a['caller'].items() if k!='values'}=={k:v for k,v in b['caller'].items() if k!='values'},
         'MAINTENANCE_CALLER_MISMATCH')
    oldkeys={canonical(x):x for x in old['originalCarrier']};newkeys={canonical(x):x for x in new['originalCarrier']}
    common=set(oldkeys)&set(newkeys);removed=set(oldkeys)-set(newkeys);added=set(newkeys)-set(oldkeys)
    # Stable declared order for display, not identity transport or subset proof.
    old_order=list(oldkeys);new_order=list(newkeys);exact_caller=canonical(a['caller'])==canonical(b['caller'])
    pairs=[]
    for o,n in zip(old['independentResults'],new['independentResults']):
        ro,rn=o['result'],n['result']
        ox={canonical(x['params']):x for x in ro['classified']};nx={canonical(x['params']):x for x in rn['classified']}
        matched=[];unmatched=[]
        for k in old_order:
            if k not in common:continue
            x,y=ox[k],nx[k];u,v=x['classification'],y['classification']
            item={'params':oldkeys[k],'old':x,'new':y}
            if u in KNOWN and v in KNOWN:
                matched.append({**item,'transition':u+'_TO_'+v,
                                'sameOutcomeValue':canonical(x['outcome'])==canonical(y['outcome']),
                                'sameEvidenceIdentity':x['pointRef']==y['pointRef'] and x['rowRef']==y['rowRef'] and x['journalRef']==y['journalRef']})
            else:unmatched.append({**item,'reason':'UNMATCHED_QUALIFIED_COMPARISON_OR_OBSERVATION'})
        need(len(matched)+len(unmatched)==len(common),'MAINTENANCE_COMMON_COVERAGE')
        pairs.append({'requirementRef':o['requirementRef'],'originalStatus':ro['primaryStatus'],'currentDeclaredStatus':rn['primaryStatus'],
                      'currentOriginalCarrierStatus':rn['primaryStatus'] if exact_caller else 'NOT_EXPLICITLY_REISSUED',
                      'matchedKnown':matched,'unmatchedQualificationOrObservation':unmatched,
                      'removedOriginalPoints':[ox[k] for k in old_order if k in removed],
                      'addedCurrentPoints':[nx[k] for k in new_order if k in added],
                      'oldCounts':ro['counts'],'currentCounts':rn['counts']})
    return finish(COMPARISON,{'originalRecordRef':old['seal'],'currentRecordRef':new['seal'],'currentRecord':new,
         'originalCatalogKey':old['catalogKey'],'currentCatalogKey':new['catalogKey'],
         'originalCarrier':old['originalCarrier'],'currentDeclaredCarrier':new['originalCarrier'],
         'originalSourceSHA':old['inputs']['sourceSHA'],'currentSourceSHA':new['inputs']['sourceSHA'],
         'sameSourceByteIdentity':old['inputs']['sourceSHA']==new['inputs']['sourceSHA'],
         'sameTypedCarrierMembers':not added and not removed,'sameOriginalCallerDeclaration':exact_caller,
         'sameIndependentRequirements':True,'sameScopeAndSemanticContractExceptCarrier':True,
         'originalScopeResultExplicitlyRecheckedOnCurrentSource':exact_caller,
         'memberCounts':{'original':len(oldkeys),'current':len(newkeys),'common':len(common),'removed':len(removed),'added':len(added)},
         'commonTypedParameterKeys':[oldkeys[k] for k in old_order if k in common],
         'removedOriginalCarrier':[oldkeys[k] for k in old_order if k in removed],
         'addedCurrentCarrier':[newkeys[k] for k in new_order if k in added],
         'requirements':pairs,'oldOwnerProofRechecked':True,'newOwnerProofRechecked':True,
         'sourceEquivalenceProved':False,'qualificationTransported':False,'actualRuntime':'UNKNOWN',
         'mayPromoteLive':False,'actualProbeExecuted':False,'externalActionExecuted':False,'catalogMutation':False})


def compare(original_record,old_workspace,old_request,old_qualification,old_proof,workspace,request,qualification,proof):
    old=check_record(old_workspace,old_request,old_qualification,old_proof,original_record)
    new=intake(workspace,request,qualification,proof)
    # Both exact source/version inputs remain bound through comparison. This
    # is metadata-only rebind after separate full source proofs, not transport.
    for w,r,q,p,rec in ((old_workspace,old_request,old_qualification,old_proof,old),
                        (workspace,request,qualification,proof,new)):
        state=inspect(w,r,q,p,rec)
        need(all(x=='MATCHES_RECORDED_IDENTITY_ONLY' for x in state['identity'].values())
             and state['toolBytesMatch'] and state['maintenanceOwnerByteMatch']
             and state['sameSourceRequest'] and state['sameIndependentRequirements'],'MAINTENANCE_COMPARE_DRIFT')
    return _comparison_checked(old,new)

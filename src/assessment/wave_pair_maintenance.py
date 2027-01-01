"""Typed current Wave pair evidence intake/metadata inspection only.
No changed-source qualification, reissue, comparison, or runtime promotion.
Uses the existing independently checking Wave owner, not its stateless cousin.
"""
from collections import Counter
from ..feedback.runtime import canonical,digest,files,sha
from ..obligation.machine import need
from . import current_maintenance as cm,current_registry as registry,raw_wave_pair as owner

RECORD='sbs.current-wave-pair-evidence-record/1'
OWNER='src/assessment/wave_pair_maintenance.py'
PROVIDER=owner.PROVIDER
SOURCE_VECTOR=(('HEADER',owner.SOURCE),('DIAGNOSTIC_TEST_OPEN',owner.TEST))


def source_vector(raw):
    need(type(raw) is tuple and len(raw)==len(SOURCE_VECTOR),'WAVE_MAINTENANCE_SOURCE_VECTOR')
    return [{'role':role,'file':path,'sha256':sha(b)} for (role,path),b in zip(SOURCE_VECTOR,raw)]


def request_shape(req):
    need(type(req) is dict and set(req)=={'format','provider','qualificationRequest','requirement'}
         and req['format']=='sbs.assessment-current-raw/1' and req['provider']==PROVIDER,'WAVE_MAINTENANCE_REQUEST')
    need(registry.select(PROVIDER) is owner,'WAVE_MAINTENANCE_OWNER')
    return req


def metadata_relation(qual,proof,checked):
    """Record only identities and checked classifier membership, not a solver."""
    rel=qual['relation'];s=proof['typedScope'];stage=checked['report']['stages'][0];src=stage['sourceRelation'];mon=stage['monitor']
    need(canonical(src['sourceScope'])==canonical(rel['scope']) and src['carrierRef']==digest(rel['carrier'])
         and src['completePointCatalogue'] is True and src['qualifiedOfferedPairsClosed'] is True
         and src['semanticRosterClosed'] is False and src['unfilteredRows']==504 and src['knownRows']==352 and src['unknownRows']==152,
         'WAVE_MAINTENANCE_CARRIER_SCOPE')
    st={x['stateRef']:x['state'] for x in rel['carrier']}
    need(len(st)==len(rel['carrier'])==252,'WAVE_MAINTENANCE_CARRIER_STATES')
    pts={}
    for rows,known in ((rel['known'],True),(rel['open'],False)):
        for x in rows:
            row=x['release'] if known else x
            key=(row['stateRef'],row['params']['slot'])
            need(key not in pts and key[0] in st and key[1] in (0,1)
                 and type(row['offer']['offered']) is bool and row['offer']['offered'] is known,
                 'WAVE_MAINTENANCE_POINT_KEY')
            pts[key]={'stateRef':key[0],'slot':key[1],'pointRef':row['pointRef'],'offered':known}
    need(set(pts)=={(state,slot) for state in st for slot in (0,1)} and len(rel['known'])==352 and len(rel['open'])==152,
         'WAVE_MAINTENANCE_CATALOGUE')
    # Preserve each selected classification verbatim and its full projected
    # before+slot key. Unselected points are not removed from the source roster.
    classes=mon['classifications'];seen=set()
    for x in classes:
        key=(x['stateRef'],x['params']['slot'])
        need(key in pts and key not in seen and x['pointRef']==pts[key]['pointRef']
             and canonical(x['before'])==canonical(st[key[0]])
             and x['offer']['offered'] is pts[key]['offered'],'WAVE_MAINTENANCE_SELECTED_KEY')
        seen.add(key)
    need(len(classes)==mon['selectedPoints'] and len(classes)+mon['notSelectedPoints']==len(pts)
         and dict(Counter(x['classification'] for x in classes))==mon['counts'],'WAVE_MAINTENANCE_SELECTED_COUNTS')
    carrier={'carrierRef':src['carrierRef'],'sourceRoster':rel['sourceRoster'],'fullStateCount':252,
             'fullDeclaredPointCount':504,'qualifiedOfferedPairCount':352,'unofferedSourceOpenCount':152,
             'completePointIdentityRef':digest([pts[k] for k in sorted(pts)]),
             'fullProjectedStateAndSlotKeys':True,'selectedPointCount':len(classes),
             'notSelectedPointCount':mon['notSelectedPoints'],'selectedPointIdentityRef':digest(
                 [{'stateRef':x['stateRef'],'slot':x['params']['slot'],'pointRef':x['pointRef']} for x in classes]),
             'comparisonAlignmentOnlyNotTransport':True}
    result={'independentRequirementRef':mon['independentRequirementRef'],'primaryStatus':checked['report']['primaryStatus'],
            'monitor':mon,'certificate':stage['certificate'],'gapPlan':stage['gapPlan']}
    return rel,src,carrier,result


def intake(workspace,request_path,qualification_path,proof_path):
    reqraw,req=cm.load(request_path,32768);request_shape(req)
    qraw,qual=cm.load(qualification_path,owner.RECEIPT_LIMIT)
    praw,proof=cm.load(proof_path,owner.PROOF_LIMIT)
    checked=owner.check(workspace,req,qualification_path,proof)
    need(checked['checked'] is True and checked['seal']==proof['seal'] and checked['actualRuntime']=='UNKNOWN'
         and checked['mayPromoteLive'] is False and checked['actualProbeExecuted'] is False,'WAVE_MAINTENANCE_OWNER_CHECK')
    raw=owner.snapshot(workspace);vector=source_vector(raw)
    s=proof['typedScope'];q=req['qualificationRequest'];reqmt=req['requirement'];qr=proof['qualificationReceiptRef']
    need(vector[0]['sha256']==s['sourceSHA']==q['source']['sha256']==owner.SOURCE_SHA
         and vector[1]['sha256']==s['diagnosticTestSHA']==q['testCaller']['sha256']==owner.TEST_SHA
         and s['clock']=='SERIAL_FIXTURE_ACTION_COMPLETION'==reqmt['clock']
         and qr['externalReceiptRequiredForCheck'] is True and qr['byteLimit']==owner.RECEIPT_LIMIT
         and qr['byteSHA']==sha(qraw)==s['qualificationReceiptSHA']
         and qr['seal']==qual['seal']==s['qualificationReceiptSeal']
         and qr['jsonRef']==digest(qual)==checked['qualificationReceiptRef']
         and qr['relationRef']==digest(qual['relation']),'WAVE_MAINTENANCE_EXTERNAL_BINDING')
    rel,src,carrier,result=metadata_relation(qual,proof,checked)
    need(result['independentRequirementRef']==digest(reqmt)==s['independentRequirementRef']
         and s['scopeRef']==rel['scopeRef'] and s['semanticRef']==rel['semanticRef']
         and s['ownerRef']==rel['ownerRef'] and s['epochRef']==rel['epochRef'] and s['joinRef']==rel['joinRef'],
         'WAVE_MAINTENANCE_TYPED_SCOPE')
    # This fixed byte-matched qualifier does not define a source-version
    # transport. Keep key local to exact fixture/AST/request and carrier.
    key={'provider':PROVIDER,'sourceRequest':q,'sourceScope':rel['scope'],
         'carrierIdentity':carrier['completePointIdentityRef'],'independentRequirement':reqmt}
    body={'provider':PROVIDER,'catalogKey':digest(key),'qualificationMode':'PINNED_CURRENT_BYTES_STATIC',
          'assessmentFormat':req['format'],'sourceVector':vector,'qualificationRequest':q,
          'independentRequirement':reqmt,'typedScope':s,'sourceScope':rel['scope'],
          'conditionalCarrier':carrier,'independentResult':result,
          'externalQualificationReceiptRef':qr,'sourceIdentityRefs':{k:rel[k] for k in
              ('sourceRef','callerSourceRef','semanticRef','qualificationRef','scopeRef','ownerRef','epochRef','joinRef','releaseActionRef','collectActionRef')},
          'currentCallerCoverage':{'test':src['testCallerStatus'],'production':src['productionCallerStatus'],
              'historicalEvidenceImported':src['historicalEvidenceImported'],'actualSourceAdequacy':src['actualSourceAdequacy']},
          'inputs':{'sourceVector':vector,'requestByteSHA':sha(reqraw),'requestJSONRef':digest(req),
                    'qualificationByteSHA':sha(qraw),'qualificationSeal':qr['seal'],'proofByteSHA':sha(praw),
                    'proofSeal':proof['seal'],'checkedReportRef':digest(checked)},
          'tools':proof['tools'],'maintenanceOwnerSHA':files(OWNER)[OWNER],'ownerCheckedAtIntake':True,
          'proofRechecksInIntake':1,'changedSourceComparisonAvailable':False,'changedSourceReissueAvailable':False,
          'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False,
          'externalActionExecuted':False,'catalogMutation':False}
    need(owner.snapshot(workspace)==raw and cm.bounded(request_path,32768)==reqraw
         and cm.bounded(qualification_path,owner.RECEIPT_LIMIT)==qraw and cm.bounded(proof_path,owner.PROOF_LIMIT)==praw
         and owner.tools()==proof['tools'] and registry.select(PROVIDER) is owner,'WAVE_MAINTENANCE_INPUT_DRIFT')
    return cm.finish(RECORD,body)


def integrity(record):
    need(type(record) is dict and record.get('format')==RECORD and record.get('provider')==PROVIDER
         and record.get('seal')==digest({k:v for k,v in record.items() if k!='seal'})
         and record.get('actualRuntime')=='UNKNOWN' and record.get('mayPromoteLive') is False,'WAVE_MAINTENANCE_RECORD_INTEGRITY')
    s=record['typedScope'];qr=record['externalQualificationReceiptRef']
    need(s['provider']==PROVIDER and s['clock']=='SERIAL_FIXTURE_ACTION_COMPLETION'
         and s['scopeKind']=='FINITE_SERIAL_WAVE_PAIR_COMPLETION' and qr['externalReceiptRequiredForCheck'] is True
         and qr['byteLimit']==owner.RECEIPT_LIMIT and record['changedSourceComparisonAvailable'] is False
         and record['changedSourceReissueAvailable'] is False,'WAVE_MAINTENANCE_RECORD_SCOPE')
    need([(x['role'],x['file']) for x in record['inputs']['sourceVector']]==list(SOURCE_VECTOR),'WAVE_MAINTENANCE_RECORD_VECTOR')
    return record


def check_record(workspace,request_path,qualification_path,proof_path,candidate):
    integrity(candidate)
    record=intake(workspace,request_path,qualification_path,proof_path)
    need(canonical(record)==canonical(candidate),'WAVE_MAINTENANCE_RECORD_REPLAY')
    return record


def identity(value,expected):
    return 'UNAVAILABLE' if value is None else ('MATCHES_RECORDED_IDENTITY_ONLY' if value==expected else 'DIFFERENT')


def safe_bytes(path,limit):
    try:return cm.bounded(path,limit)
    except (ValueError,OSError):return None


def inspect(workspace,request_path,qualification_path,proof_path,record):
    """Metadata only; pair snapshot is all-or-nothing, never infer semantics."""
    integrity(record);rec=record['inputs'];expected=rec['sourceVector']
    try:
        raw=owner.snapshot(workspace);vector=source_vector(raw);snapshot_status='AVAILABLE'
    except (ValueError,OSError):
        vector=[{'role':role,'file':path,'sha256':None} for role,path in SOURCE_VECTOR]
        snapshot_status='PAIR_SNAPSHOT_UNAVAILABLE'
    source_identity=[{**x,'status':identity(x['sha256'],y['sha256'])} for x,y in zip(vector,expected)]
    reqraw=safe_bytes(request_path,32768);qraw=safe_bytes(qualification_path,owner.RECEIPT_LIMIT);praw=safe_bytes(proof_path,owner.PROOF_LIMIT)
    def h(b):return None if b is None else sha(b)
    states={'requestByteSHA':identity(h(reqraw),rec['requestByteSHA']),
            'qualificationByteSHA':identity(h(qraw),rec['qualificationByteSHA']),
            'proofByteSHA':identity(h(praw),rec['proofByteSHA'])}
    try:
        _,req=cm.load(request_path,32768)
        source_same=canonical(req['qualificationRequest'])==canonical(record['qualificationRequest'])
        demand_same=canonical(req['requirement'])==canonical(record['independentRequirement']) and req['provider']==PROVIDER
    except (ValueError,OSError,KeyError,TypeError):
        source_same=demand_same=False
    try:registered=registry.select(PROVIDER) is owner
    except (ValueError,OSError,KeyError,TypeError):registered=False
    try:toolmatch=canonical(owner.tools())==canonical(record['tools'])
    except (ValueError,OSError,KeyError,TypeError):toolmatch=False
    maintmatch=files(OWNER)[OWNER]==record.get('maintenanceOwnerSHA')
    plans=[]
    if any(x['status']!='MATCHES_RECORDED_IDENTITY_ONLY' for x in source_identity) or not source_same:
        plans.extend(['WITHDRAW_ENTIRE_EXACT_SOURCE_QUALIFICATION_AND_DEPENDENT_PROOF',
                      'CHANGED_SOURCE_REQUALIFICATION_UNAVAILABLE_FIXED_HEADER_TEST_BYTES'])
    if not demand_same:plans.append('DIFFERENT_OR_UNAVAILABLE_INDEPENDENT_REQUIREMENT_SEPARATE_RECORD')
    if any(x!='MATCHES_RECORDED_IDENTITY_ONLY' for x in states.values()) or not registered or not toolmatch or not maintmatch:
        plans.append('WITHDRAW_EXACT_EVIDENCE_REPLAY_ELIGIBILITY_RESTORE_ORIGINAL_PINNED_INPUTS')
    if not plans:plans.append('EXPLICIT_FIXED_OWNER_REPLAY_REQUIRED_NO_CURRENT_CHECK')
    return {'format':'sbs.current-wave-pair-evidence-inspection/1','recordStatus':'SUPPLIED_RECORD_INTEGRITY_ONLY_NOT_PROVENANCE',
            'recordSeal':record['seal'],'catalogKey':record['catalogKey'],'sourceSnapshotStatus':snapshot_status,
            'sourceIdentity':source_identity,'externalEvidenceIdentity':states,'selectedRegistrationAvailable':registered,
            'toolBytesMatch':toolmatch,'maintenanceOwnerByteMatch':maintmatch,'sameFixedSourceRequest':source_same,
            'sameIndependentRequirement':demand_same,'plans':plans,'proofRechecked':False,'parserEnvironmentRechecked':False,
            'changedSourceReissueAvailable':False,'changedSourceComparisonAvailable':False,'actualRuntime':'UNKNOWN',
            'mayPromoteLive':False,'actualProbeExecuted':False,'externalActionExecuted':False,'catalogMutation':False}

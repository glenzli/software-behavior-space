"""Fixed, prospective conditional archived-caller repeat suffix provider.
The only native operation is one existing Stage72 static qualification check.
No source app execution, typed current caller, initialized reachability or
replay authority for the old Stage73 repeat goal.
"""
from pathlib import Path
from ..feedback.runtime import ROOT,canonical,digest,files,sha
from ..obligation.machine import need
from . import raw_wave_pair as parent,wave_repeat_roster as roster

PROVIDER='CPP_CURRENT_WAVE_ARCHIVE_REPEAT_SUFFIX'
DESCRIPTOR='src/assessment/providers/'+PROVIDER+'.json'
DESCRIPTOR_SHA='8b88da3b4b5e5e81ac9ee7ef13844f136c5317273195b0e7649a2a6f1ea71820'
PARENT_RECEIPT='experiments/raii-release/receipts/proof.json'
DOCKET='experiments/assessment-wave-repeat/archive/reviewed-caller-docket.json'
DOCKET_SHA='c4c6de72cfb46e0846ff7099eb3bf7673ae9e8961d6d898dc885f3819aed28e6'
EXTRA_PINS={'experiments/state-erasure/archive/capture-plan.json':'406af7cb3af60f836f7fe1dc49192d2335cb2015dc07be188fb22963593cd64e'}
QUAL_FORMAT='sbs.wave-archive-repeat-suffix-source-qualification/1'
FORMAT='sbs.assessment-wave-archive-repeat-suffix-proof/1'
LIMIT=4_194_304
SOURCE=parent.SOURCE
TEST=parent.TEST


def fixed_bytes(name,limit,expected):
    p=ROOT/name
    need(not any(x.is_symlink() for x in (p,*p.parents) if x.is_relative_to(ROOT)),'WAVE_REPEAT_FIXED_PATH')
    b=parent._bounded(p,limit);need(sha(b)==expected,'WAVE_REPEAT_FIXED_BYTES')
    return b


def tools():
    fixed_bytes(DESCRIPTOR,4096,DESCRIPTOR_SHA)
    fixed_bytes(DOCKET,32768,DOCKET_SHA)
    fixed_bytes(PARENT_RECEIPT,parent.RECEIPT_LIMIT,roster.PARENT_SHA)
    need(files(*EXTRA_PINS)==EXTRA_PINS,'WAVE_REPEAT_DOCKET_DRIFT')
    return {**parent.tools(),**EXTRA_PINS,DOCKET:DOCKET_SHA,PARENT_RECEIPT:roster.PARENT_SHA,
            **files(DESCRIPTOR,'src/assessment/raw_wave_repeat.py','src/assessment/wave_repeat_roster.py')}


def caller_evidence(p,r):
    d=parent._decode(fixed_bytes(DOCKET,32768,DOCKET_SHA))
    need(d['status']=='PRIVATE_STATIC_DOCKET_NO_NEW_QUALIFICATION' and d['callerAST']=='ABSENT'
         and p['sourceIntake']['fixtureCallerAST']=='ABSENT' and p['sourceIntake']['testCallerAST']=='ABSENT'
         and d['actualRuntime']=='UNKNOWN' and d['newActualRows']==0 and d['mayPromoteLive'] is False
         and d['sourceParent']['receiptSHA']==roster.PARENT_SHA
         and d['sourceParent']['seal']==p['seal']
         and all(d['sourceParent'][k]==r[k] for k in ('sourceRef','scopeRef','qualificationRef'))
         and d['candidateNewScope']['id']==roster.CONTRACT,'WAVE_REPEAT_CALLER_DOCKET')
    need(files(*d['pins'])==d['pins'] and len(d['anchors'])==17,'WAVE_REPEAT_CALLER_DOCKET_DRIFT')
    needed={x for v in roster.ANCHOR_NAMES.values() for x in v}
    need(needed<=set(d['anchors']),'WAVE_REPEAT_CALLER_ANCHORS')
    source={name:fixed_bytes(name,65536,d['pins'][name]) for name in
        (roster.CALLER['file'],'experiments/state-erasure/archive/original.hpp')}
    refs={}
    for name,a in d['anchors'].items():
        b=source[a['file']];start,end=a['start'],a['end']
        need(type(start) is int and type(end) is int and 0<=start<end<=len(b)
             and b[start:end]==a['text'].encode() and sha(b[start:end])==a['sha256']
             and b[:start].count(b'\n')+1==a['lineStart'] and b[:end].count(b'\n')+1==a['lineEnd'],
             'WAVE_REPEAT_CALLER_ANCHOR_DRIFT')
        refs[name]=digest(a)
    # Independently checked Stage72 confirms the archived typed header and
    # absent caller AST. The exact reviewed caller text provides conditional
    # branch/phase anchors only, not typed/current driver authority.
    return {'docketSHA':DOCKET_SHA,'anchorRefs':refs,'sourcePins':d['pins'],'caller':roster.CALLER,
            'typedCallerAST':'ABSENT','currentCallerQualification':'UNKNOWN','initializedReachability':'UNKNOWN',
            'archiveReviewedTextOnly':True,'actualRuntime':'UNKNOWN','newActualRows':0}


def seal(format,body):
    p={'format':format,**body};p['seal']=digest(p)
    need(len(canonical(p).encode('utf-8'))+1<=LIMIT,'WAVE_REPEAT_OUTPUT_LIMIT')
    return p


def _current_source(workspace,q):
    roster.source_shape(q)
    pins=tools();oldpins=parent.tools();fixed=ROOT/PARENT_RECEIPT
    p,r,c,raw,b=parent.check_qualification(workspace,q['parentSourceRequest'],fixed,oldpins)
    need(sha(b)==roster.PARENT_SHA,'WAVE_REPEAT_PARENT_RECEIPT')
    ev=caller_evidence(p,r)
    rel,states,details=roster.source_relation(q,r,ev)
    qual=seal(QUAL_FORMAT,{'request':q,'tools':pins,
             'parentQualificationReceipt':{'file':PARENT_RECEIPT,'byteSHA':sha(b),'seal':p['seal'],
                  'scopeRef':r['scopeRef'],'qualificationRef':r['qualificationRef'],'relationRef':digest(r),'checked':True},
             'parentQualifierCheck':c,'relation':rel,'parentQualificationRechecks':1,
             'sourceAuthority':roster.AUTHORITY,'actualRuntime':'UNKNOWN','mayPromoteLive':False,
             'actualProbeAuthorized':False,'newActualRows':0})
    _rebind(workspace,raw,pins,b)
    return qual,states,details,raw,b


def _rebind(workspace,raw,pins,b):
    need(parent.snapshot(workspace)==raw and fixed_bytes(PARENT_RECEIPT,parent.RECEIPT_LIMIT,roster.PARENT_SHA)==b
         and tools()==pins,'WAVE_REPEAT_SOURCE_OR_TOOL_DRIFT')


def qualify(workspace,q):
    return _current_source(workspace,q)[0]


def issue(workspace,request,receipt_path):
    need(roster.shape(request,('format','provider','qualificationRequest','requirement'))
         and request['format']=='sbs.assessment-current-raw/1' and request['provider']==PROVIDER,
         'WAVE_REPEAT_ASSESS_REQUEST')
    q=request['qualificationRequest'];_,_,k,_=roster.source_shape(q);req=roster.requirement(request['requirement'],k)
    path=Path(receipt_path);need(receipt_path!='-','WAVE_REPEAT_RECEIPT_PATH')
    rb=parent._bounded(path,LIMIT);candidate=parent._decode(rb)
    need(type(candidate) is dict and candidate.get('format')==QUAL_FORMAT
         and candidate.get('seal')==digest({k:v for k,v in candidate.items() if k!='seal'}),
         'WAVE_REPEAT_QUAL_RECEIPT_SCOPE')
    qual,states,details,raw,b=_current_source(workspace,q)
    need(canonical(candidate)==canonical(qual),'WAVE_REPEAT_QUAL_RECEIPT_REPLAY')
    r=qual['relation'];result=roster.assess(req,r,states,details)
    sr=digest(q);rr=digest(req)
    ident={k:r[k] for k in ('sourceRef','scopeRef','semanticRef','qualificationRef')}
    receipt={'byteSHA':sha(rb),'seal':qual['seal'],'jsonRef':digest(qual),'relationRef':digest(r),
             'externalReceiptRequiredForCheck':True,'byteLimit':LIMIT,
             'fixedParentReceipt':qual['parentQualificationReceipt']}
    scope={**ident,'provider':PROVIDER,'scopeKind':'CONDITIONAL_ARCHIVED_WAVE_REPEAT_SUFFIX_ONLY',
           'sourceFile':SOURCE,'sourceSHA':sha(raw[0]),'diagnosticTestFile':TEST,'diagnosticTestSHA':sha(raw[1]),
           'sourceRequestRef':sr,'independentRequirementRef':rr,'qualificationReceiptSHA':sha(rb),
           'qualificationReceiptSeal':qual['seal'],'providerDescriptorSHA':DESCRIPTOR_SHA,'callerContract':roster.CONTRACT,
           'goal':req['goal'],'clock':req['clock'],'horizon':req['horizon'],'observation':req['observation'],
           'authorityScope':roster.AUTHORITY,'actualRuntime':'UNKNOWN','mayPromoteLive':False}
    status=result['primaryStatus']
    source={**ident,'sourceScope':r['scope'],'sourceContext':r['sourceContext'],'sourceRoster':r['sourceRoster'],
            'counts':r['counts'],'carrierRef':r['carrierRef'],'conditionalRelationRef':digest(r),
            'freshConditionalEventOccurrences':r['freshConditionalEventOccurrences'],
            'qualificationReceiptRef':receipt,'actualSourceAdequacy':'ARCHIVED_TEXT_AND_EXPLICIT_CONDITIONAL_PREMISES_ONLY',
            'actualRuntime':'UNKNOWN','RminusActual':[],'RplusActual':{'kind':'OPEN','carrierClosed':False},'newActualRows':0}
    cert={k:result[k] for k in ('primaryStatus','nonemptyDeclaredDomain','allDeclaredCompletionsQualified',
                'qualifiedRequestedCompletionCount','witnessCount','knownBadPointRefs','knownBadWitnesses')}
    cert.update(primaryGoal=req['goal'],conditionalSourceChecked=True,actualRuntime='UNKNOWN',mayPromoteLive=False,
                requestedTargetHorizon=req['horizon'],actualInitializedReachability='UNKNOWN',
                multiInvocationHorizon='CONDITIONAL_FIXED_SAME_TRIAL_ONLY')
    stage={'sourceRelation':source,
           'monitor':{'independentRequirementRef':rr,'goal':req['goal'],'clock':req['clock'],'horizon':req['horizon'],
                      'observation':req['observation'],'where':req['where'],'slots':req['slots'],'predicate':req['forbidden'],
                      'classifications':result['classified'],'counts':result['counts'],
                      'selectedPoints':result['selectedPoints'],'notSelectedPoints':result['notSelectedPoints']},
           'abstraction':{'route':'FULL_PARENT_POINT_ROSTER_AND_QUALIFIED_LOCAL_TEMPLATE_APPLICATIONS',
                          'sourcePolicyFiltered':False,'valueIdempotenceDoesNotMergeOccurrences':True},
           'certificate':cert,
           'gapPlan':{'primaryStatus':status,'candidatePointRefs':result['frontierPointRefs'] if status=='UNKNOWN' else [],
                      'unresolvedPointCount':len(result['frontierPointRefs']),'unknownDoesNotConsumeCompletionClock':True,
                      'actualProbeExecuted':False}}
    report={'format':'sbs.assessment-report/1','sourceRequestRef':sr,'independentRequirementRef':rr,
            'primaryGoal':req['goal'],'primaryStatus':status,'stages':[stage],
            'sourceAcquisitionMode':'CHECKED_CURRENT_PARENT_BYTES_NEW_ARCHIVED_CONDITIONAL_SCOPE_ONLY',
            'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False,
            'unproved':['actual initialized caller reachability, current typed caller and trial inputs',
                        'real test or production caller, physical occurrences, whole-trial output and last-owner effects',
                        'original Stage73 repeat scope remains OPEN; no source reissue or runtime probe authority']}
    _rebind(workspace,raw,qual['tools'],b)
    need(parent._bounded(path,LIMIT)==rb,'WAVE_REPEAT_RECEIPT_DRIFT')
    return seal(FORMAT,{'request':request,'typedScope':scope,'tools':qual['tools'],
                        'qualificationReceiptRef':receipt,'report':report,
                        'qualificationRechecksInThisIssue':1,'actualRuntime':'UNKNOWN','mayPromoteLive':False,
                        'actualProbeExecuted':False})


def check(workspace,request,receipt_path,candidate):
    need(type(candidate) is dict and candidate.get('format')==FORMAT
         and canonical(candidate.get('request'))==canonical(request)
         and candidate.get('seal')==digest({k:v for k,v in candidate.items() if k!='seal'}),
         'WAVE_REPEAT_PROOF_SCOPE')
    expected=issue(workspace,request,receipt_path)
    need(canonical(expected)==canonical(candidate),'WAVE_REPEAT_PROOF_REPLAY')
    return summary(expected)


def summary(p):
    return {'format':'sbs.assessment-entry-report/1','checked':True,'seal':p['seal'],'typedScope':p['typedScope'],
            'dependencyRef':digest({'tools':p['tools'],'typedScope':p['typedScope'],'qualificationReceiptRef':p['qualificationReceiptRef']}),
            'nativeProofRef':None,'assessmentProofRef':digest(p),'qualificationReceiptRef':p['qualificationReceiptRef']['jsonRef'],
            'report':{'checked':True,'seal':p['seal'],**p['report']},'actualRuntime':'UNKNOWN',
            'mayPromoteLive':False,'actualProbeExecuted':False}

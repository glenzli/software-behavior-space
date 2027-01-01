"""Fixed provider selection and typed transport for the two assessment owners.

This layer binds bytes, scopes and native reports; all native verification and
semantic computation stay in their existing checkers. No user supplied modules,
commands, provider callables or dynamic registry paths.
"""
from ..feedback.runtime import ROOT,canonical,digest,files,sha
from ..obligation.machine import need
from scripts.evaluate import documents
from . import runner,qualified_calls

REGISTRY='experiments/assessment-entry/providers.json'
REGISTRY_SHA='d9dd3aeaf27b6f0ce5901f7adaed1c114f3d12894cb7a6283da3d38171d87cf8'
STORY='STORYBOOK_COMMAND_ARCHIVE'
PYTHON='PYTHON_SINGLE_CALL_ARCHIVE'
# Static reviewed callable binding. Registry values are metadata, not code.
_ENGINES={STORY:(runner.issue,runner.check,runner.summary),
          PYTHON:(qualified_calls.issue,qualified_calls.check,qualified_calls.summary)}
_PROOF_FIELDS={'format','entryRequest','typedScope','dependencyFingerprint','nativeProofRef','nativeProof',
               'nativeReport','actualRuntime','mayPromoteLive','actualProbeExecuted','seal'}


def descriptor(provider):
    need(type(provider) is str and provider in _ENGINES,'ENTRY_UNREGISTERED_PROVIDER')
    need(sha((ROOT/REGISTRY).read_bytes())==REGISTRY_SHA,'ENTRY_REGISTRY_PIN')
    reg=documents(ROOT/REGISTRY,32768)
    need(reg['format']=='sbs.assessment-provider-registry/1' and
         tuple(r['id'] for r in reg['providers'])==(STORY,PYTHON),'ENTRY_REGISTRY_SCOPE')
    return next(r for r in reg['providers'] if r['id']==provider)


def dependencies(d):
    pins=d['pins']
    need(files(*pins)==pins,'ENTRY_PROVIDER_DEPENDENCY_DRIFT')
    source=d['sourceReceipt']
    need(pins.get(source['path'])==source['sha256'],'ENTRY_PROVIDER_SOURCE_PIN')
    own=files(REGISTRY,'scripts/assessment.py','src/assessment/entry.py')
    need(own[REGISTRY]==REGISTRY_SHA,'ENTRY_REGISTRY_PIN')
    body={'format':'sbs.assessment-dependencies/1','provider':d['id'],
          'providerDescriptorRef':digest(d),'registeredSourceReceipt':source,
          'nativeDependencyFiles':pins,'entryDependencyFiles':own,
          'nativeToolsRef':d['nativeToolsRef'],'nativeInputsRef':d['nativeInputsRef']}
    return {**body,'ref':digest(body)}


def bind(request,d):
    need(type(request) is dict and set(request)=={'format','provider','nativeRequest'}
         and request['format']=='sbs.assessment-entry/1' and request['provider']==d['id'],'ENTRY_REQUEST')
    native=request['nativeRequest']
    need(type(native) is dict and set(native)=={'format','source','requirement'}
         and native['format']==d['nativeRequestFormat'],'ENTRY_NATIVE_FORMAT')
    req=native['requirement'];source=native['source'];receipt=d['sourceReceipt']
    need(type(req) is dict and type(source) is dict and req.get('goal') in d['goals']
         and req.get('clock')==d['clock'] and req.get('observation')==d['observation'],'ENTRY_CLOCK_GOAL_OBSERVATION')
    if d['id']==STORY:
        need(source.get('case')=='storybook' and source.get('ledgerSHA')==receipt['sha256']
             and source.get('ledgerSeal')==receipt['seal'],'ENTRY_SOURCE_RECEIPT')
    else:
        need(source.get('provider')==qualified_calls.PROVIDER and source.get('case') in qualified_calls.CASE_IDS
             and source.get('receiptSHA')==receipt['sha256'] and source.get('receiptSeal')==receipt['seal'],
             'ENTRY_SOURCE_RECEIPT')
    return {'provider':d['id'],'scopeKind':d['scopeKind'],'goal':req['goal'],'clock':req['clock'],
            'observation':req['observation'],'sourceRequestRef':digest(source),
            'independentRequirementRef':digest(req),'nativeRequestRef':digest(native),
            'registeredSourceReceipt':receipt,'authorityScope':d['authorityScope'],
            'actualRuntime':'UNKNOWN','mayPromoteLive':False}


def native_binding(native,request,d):
    need(type(native) is dict and native.get('format')==d['nativeProofFormat']
         and canonical(native.get('request'))==canonical(request['nativeRequest'])
         and digest(native.get('tools'))==d['nativeToolsRef']
         and native.get('liveRuntime')=='UNKNOWN' and native.get('mayPromoteLive') is False,
         'ENTRY_NATIVE_PROOF_SCOPE')
    ins=native['inputs'] if d['id']==STORY else {'providerReceiptSeal':native['providerReceiptSeal']}
    need(digest(ins)==d['nativeInputsRef'],'ENTRY_NATIVE_PROOF_INPUTS')


def report_binding(report,native,typed,d):
    need(type(report) is dict and report.get('format')=='sbs.assessment-report/1'
         and report.get('checked') is True and report.get('seal')==native['seal']
         and report.get('sourceRequestRef')==typed['sourceRequestRef']
         and report.get('independentRequirementRef')==typed['independentRequirementRef']
         and report.get('primaryGoal')==typed['goal']
         and report.get('primaryStatus') in ('SAT','UNSAT','UNKNOWN')
         and report.get('sourceAcquisitionMode')==d['sourceAcquisitionMode']
         and report.get('actualRuntime')=='UNKNOWN' and report.get('mayPromoteLive') is False
         and report.get('actualProbeExecuted') is False,'ENTRY_REPORT_SCOPE')
    # Existing report variant owns all internal proof fields unchanged.
    need(canonical(report)==canonical({'checked':True,'seal':native['seal'],**native['report']}),
         'ENTRY_REPORT_NOT_NATIVE')


def _prepare(request):
    need(type(request) is dict,'ENTRY_REQUEST')
    d=descriptor(request.get('provider'));scope=bind(request,d);dep=dependencies(d)
    return d,scope,dep


def _assemble(request,d,scope,dep,native,report):
    native_binding(native,request,d)
    report_binding(report,native,scope,d)
    need(dependencies(d)==dep,'ENTRY_DEPENDENCIES_CHANGED_DURING_CHECK')
    body={'format':'sbs.assessment-entry-proof/1','entryRequest':request,'typedScope':scope,
          'dependencyFingerprint':dep,'nativeProofRef':digest(native),'nativeProof':native,
          'nativeReport':report,'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False}
    return {**body,'seal':digest(body)}


def issue(request):
    d,scope,dep=_prepare(request)
    issue_,_,summary_=_ENGINES[d['id']]
    native=issue_(request['nativeRequest'])
    return _assemble(request,d,scope,dep,native,summary_(native))


def check(request,candidate):
    d,scope,dep=_prepare(request)
    need(type(candidate) is dict and set(candidate)==_PROOF_FIELDS and
         candidate['format']=='sbs.assessment-entry-proof/1' and
         canonical(candidate['entryRequest'])==canonical(request) and candidate['typedScope']==scope
         and candidate['dependencyFingerprint']==dep and candidate['actualRuntime']=='UNKNOWN'
         and candidate['mayPromoteLive'] is False and candidate['actualProbeExecuted'] is False,
         'ENTRY_PROOF_SCOPE')
    need(candidate['seal']==digest({k:v for k,v in candidate.items() if k!='seal'})
         and candidate['nativeProofRef']==digest(candidate['nativeProof']),'ENTRY_PROOF_SEAL')
    native=candidate['nativeProof']
    native_binding(native,request,d) # reject cross-provider graft before native check
    _,check_,_=_ENGINES[d['id']]
    report=check_(request['nativeRequest'],native)
    expected=_assemble(request,d,scope,dep,native,report)
    need(canonical(expected)==canonical(candidate),'ENTRY_PROOF_REPLAY')
    return summary(expected)


def summary(proof):
    # Existing report is intact and typed; the enclosing transport merely
    # exposes route and dependency identity, never joins its quantifiers.
    return {'format':'sbs.assessment-entry-report/1','checked':True,'seal':proof['seal'],
            'typedScope':proof['typedScope'],'dependencyRef':proof['dependencyFingerprint']['ref'],
            'nativeProofRef':proof['nativeProofRef'],'report':proof['nativeReport'],
            'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False}

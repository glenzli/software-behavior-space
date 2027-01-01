"""Add one fixed TypeScript provider to the Stage53 assessment transport.

Old requests/proofs delegate to the immutable v1 selector. Only the new TS
branch needs a typed admission extension; transport checks reuse v1 functions.
"""
from ..feedback.runtime import ROOT,canonical,digest,files,sha
from ..obligation.machine import need
from scripts.evaluate import documents
from . import entry,roster,typescript_calls as tc

EXTENSION='experiments/assessment-typescript/provider-v2.json'
EXTENSION_SHA='da9da9d130e63eda31f11ec408b30ba974b10ad8dcd926c105ee8f1a49c4e584'
TS='TYPESCRIPT_SINGLE_CALL_ARCHIVE'


def descriptor():
    need(sha((ROOT/EXTENSION).read_bytes())==EXTENSION_SHA,'ENTRY_V2_REGISTRY_PIN')
    x=documents(ROOT/EXTENSION,32768)
    need(x['format']=='sbs.assessment-provider-extension/1' and x['baseRegistrySHA']==entry.REGISTRY_SHA
         and x['provider']['id']==TS,'ENTRY_V2_REGISTRY_SCOPE')
    d=x['provider']
    # Immutable extension file plus the two new dispatch implementation files
    # become part of the descriptor passed to the existing fingerprint/check.
    own=files(EXTENSION,'scripts/assessment_v2.py','src/assessment/entry_v2.py')
    need(own[EXTENSION]==EXTENSION_SHA,'ENTRY_V2_REGISTRY_PIN')
    return {**d,'pins':{**d['pins'],**own},'baseRegistrySHA':x['baseRegistrySHA'],'extensionSHA':EXTENSION_SHA}


def prepare(request):
    need(type(request) is dict and set(request)=={'format','provider','nativeRequest'}
         and request['format']=='sbs.assessment-entry/1' and request['provider']==TS,'ENTRY_V2_REQUEST')
    d=descriptor();native=request['nativeRequest']
    need(type(native) is dict and set(native)=={'format','source','requirement'}
         and native['format']==d['nativeRequestFormat'],'ENTRY_V2_NATIVE_FORMAT')
    req=roster.requirement(native['requirement']);source=native['source'];receipt=d['sourceReceipt']
    need(req['goal'] in d['goals'] and req['clock']==d['clock'] and req['observation']==d['observation'],
         'ENTRY_V2_CLOCK_GOAL_OBSERVATION')
    need(type(source) is dict and source.get('provider')==tc.PROVIDER and source.get('case') in tc.CASE_IDS
         and source.get('receiptSHA')==receipt['sha256'] and source.get('receiptSeal')==receipt['seal'],
         'ENTRY_V2_SOURCE_RECEIPT')
    scope={'provider':TS,'scopeKind':d['scopeKind'],'goal':req['goal'],'clock':req['clock'],
           'observation':req['observation'],'sourceRequestRef':digest(source),'independentRequirementRef':digest(req),
           'nativeRequestRef':digest(native),'registeredSourceReceipt':receipt,'authorityScope':d['authorityScope'],
           'callerContract':d['callerContract'],'parameterType':d['parameterType'],
           'actualRuntime':'UNKNOWN','mayPromoteLive':False}
    return d,scope,entry.dependencies(d)


def issue(request):
    if type(request) is not dict or request.get('provider')!=TS:return entry.issue(request)
    d,scope,dep=prepare(request)
    native=tc.issue(request['nativeRequest'])
    return entry._assemble(request,d,scope,dep,native,tc.summary(native))


def check(request,candidate):
    if type(request) is not dict or request.get('provider')!=TS:return entry.check(request,candidate)
    d,scope,dep=prepare(request)
    need(type(candidate) is dict and set(candidate)==entry._PROOF_FIELDS and
         candidate['format']=='sbs.assessment-entry-proof/1' and canonical(candidate['entryRequest'])==canonical(request)
         and candidate['typedScope']==scope and candidate['dependencyFingerprint']==dep
         and candidate['actualRuntime']=='UNKNOWN' and candidate['mayPromoteLive'] is False
         and candidate['actualProbeExecuted'] is False,'ENTRY_V2_PROOF_SCOPE')
    need(candidate['seal']==digest({k:v for k,v in candidate.items() if k!='seal'})
         and candidate['nativeProofRef']==digest(candidate['nativeProof']),'ENTRY_V2_PROOF_SEAL')
    native=candidate['nativeProof']
    entry.native_binding(native,request,d)
    report=tc.check(request['nativeRequest'],native)
    expected=entry._assemble(request,d,scope,dep,native,report)
    need(canonical(expected)==canonical(candidate),'ENTRY_V2_PROOF_REPLAY')
    return entry.summary(expected)


summary=entry.summary

"""Additive fixed method provider route, preserving archived dispatcher versions.

The existing report/proof transport is shared. Static delegation preserves
unchanged old provider identities; no registry value is a code path.
"""
from ..feedback.runtime import ROOT,canonical,digest,files,sha
from ..obligation.machine import need
from scripts.evaluate import documents
from . import entry,cpp_methods as cp,method_roster as ro

EXTENSION='experiments/assessment-method/provider.json'
EXTENSION_SHA='1b5168059d13eba2c82bd5358fc61391d2d412567ad9aa5eae82e364c89c7bc4'
CPP='CPP_SINGLE_METHOD_ARCHIVE'


def descriptor():
    need(sha((ROOT/EXTENSION).read_bytes())==EXTENSION_SHA,'CATALOG_METHOD_REGISTRY_PIN')
    x=documents(ROOT/EXTENSION,32768)
    need(x['format']=='sbs.assessment-provider-extension/1' and x['baseRegistrySHA']==entry.REGISTRY_SHA
         and x['provider']['id']==CPP,'CATALOG_METHOD_REGISTRY_SCOPE')
    d=x['provider'];own=files(EXTENSION,'src/assessment/entry_catalog.py','scripts/assessment_catalog.py')
    need(own[EXTENSION]==EXTENSION_SHA,'CATALOG_METHOD_REGISTRY_PIN')
    return {**d,'pins':{**d['pins'],**own},'baseRegistrySHA':x['baseRegistrySHA'],'extensionSHA':EXTENSION_SHA}


def prepare(request):
    need(type(request) is dict and set(request)=={'format','provider','nativeRequest'}
         and request['format']=='sbs.assessment-entry/1' and request['provider']==CPP,'CATALOG_METHOD_REQUEST')
    d=descriptor();n=request['nativeRequest']
    need(type(n) is dict and set(n)=={'format','source','requirement'} and n['format']==d['nativeRequestFormat'],'CATALOG_METHOD_FORMAT')
    req=ro.requirement(n['requirement']);s=n['source'];receipt=d['sourceReceipt']
    need(req['clock']==d['clock'] and req['goal'] in d['goals'] and req['observation']==d['observation'],'CATALOG_METHOD_CLOCK_GOAL')
    need(type(s) is dict and s.get('provider')==cp.PROVIDER and s.get('case') in cp.CASE_IDS
         and s.get('receiptSHA')==receipt['sha256'] and s.get('receiptSeal')==receipt['seal'],'CATALOG_METHOD_SOURCE_RECEIPT')
    scope={'provider':CPP,'scopeKind':d['scopeKind'],'goal':req['goal'],'clock':req['clock'],'observation':req['observation'],
           'sourceRequestRef':digest(s),'independentRequirementRef':digest(req),'nativeRequestRef':digest(n),
           'registeredSourceReceipt':receipt,'authorityScope':d['authorityScope'],'callerContract':d['callerContract'],
           'projectionType':d['projectionType'],'actualRuntime':'UNKNOWN','mayPromoteLive':False}
    return d,scope,entry.dependencies(d)


def issue(request):
    if type(request) is not dict or request.get('provider')!=CPP:
        from . import entry_v2
        return entry_v2.issue(request)
    d,scope,dep=prepare(request);native=cp.issue(request['nativeRequest'])
    return entry._assemble(request,d,scope,dep,native,cp.summary(native))


def check(request,candidate):
    if type(request) is not dict or request.get('provider')!=CPP:
        from . import entry_v2
        return entry_v2.check(request,candidate)
    d,scope,dep=prepare(request)
    need(type(candidate) is dict and set(candidate)==entry._PROOF_FIELDS and candidate['format']=='sbs.assessment-entry-proof/1'
         and canonical(candidate['entryRequest'])==canonical(request) and candidate['typedScope']==scope
         and candidate['dependencyFingerprint']==dep and candidate['actualRuntime']=='UNKNOWN'
         and candidate['mayPromoteLive'] is False and candidate['actualProbeExecuted'] is False,'CATALOG_METHOD_PROOF_SCOPE')
    need(candidate['seal']==digest({k:v for k,v in candidate.items() if k!='seal'})
         and candidate['nativeProofRef']==digest(candidate['nativeProof']),'CATALOG_METHOD_PROOF_SEAL')
    native=candidate['nativeProof'];entry.native_binding(native,request,d)
    report=cp.check(request['nativeRequest'],native)
    expected=entry._assemble(request,d,scope,dep,native,report)
    need(canonical(expected)==canonical(candidate),'CATALOG_METHOD_PROOF_REPLAY')
    return entry.summary(expected)


summary=entry.summary

"""Pin native graph admission and independent arithmetic proof to exact scope."""
from ..feedback.runtime import ROOT,canonical,digest,files,sha
from ..obligation.machine import need
from ..environment import certificate as env_certificate
from . import storybook,controls
from scripts.evaluate import documents

ARCHIVE='experiments/threshold-transfer/archive/astra-transfer.json'
ARCHIVE_SHA='0bfeb1ac747831c4ce68385a4d849cbc81bc1c66a670ff557dddade335543677'


def comparison(source,synthetic):
    # No source authority delegated to the comparative exploration.
    need(sha((ROOT/ARCHIVE).read_bytes())==ARCHIVE_SHA,'TRANSFER_COMPARISON_PIN')
    x=documents(ROOT/ARCHIVE,131072);p=x['sourcePatch']
    need(x['actualRuntime']=='UNKNOWN' and x['authorityUpgrade'] is False and x['sourceShortCounts']==[954,960]
         and [r['dirty'] for r in p]==source['dirtyBySquare'] and [r['effectiveDelta'] for r in p]==source['changedBySquare']
         and x['nearThreshold']['moments']==synthetic['near']['moments'] and x['nearThreshold']['exactDistinct']==synthetic['near']['exactDistinct'],
         'TRANSFER_COMPARISON_DIFFERS')
    return {'independentComparisonSHA':ARCHIVE_SHA,'sameSourcePatchAndNearThreshold':True,
            'differentSyntheticBlockedCarrierCountsNotEquated':True,'authorityUpgrade':False}


def tools():
    return {'nativeEnvironment':env_certificate._tools('storybook'),**files(
        'scripts/threshold_transfer.py','src/feedback/runtime.py','src/word_delta/admission.py',
        'src/capabilities/evidence.py','src/enforcement/domain.py','src/monitor_histogram/support.py',
        'src/monitor_histogram/controls.py',*(f'src/threshold_transfer/{n}.py' for n in (
            '__init__','power','count','storybook','controls','certificate')))}


def _build(submitted=None):
    pins=tools();A,B,scope=storybook.admitted()
    if submitted is not None:
        need(type(submitted) is dict and set(submitted)=={'format','scope','tools','inputs','source','controls','summary',
             'liveRuntime','mayPromoteLive','seal'} and submitted['format']=='sbs.threshold-transfer/1'
             and canonical(submitted['scope'])==canonical(scope) and submitted['tools']==pins
             and submitted['inputs']==storybook.PINS and submitted['liveRuntime']=='UNKNOWN'
             and submitted['mayPromoteLive'] is False,'TRANSFER_RECEIPT_SCOPE')
        need(submitted['seal']==digest({k:v for k,v in submitted.items() if k!='seal'}),'TRANSFER_RECEIPT_SEAL')
    source=storybook.reuse(A,B,scope,submitted['source'] if submitted is not None else None)
    proofs,summary=controls.receipt(submitted['controls'] if submitted is not None else None)
    result={'actualArchivedPolicy':source['result'],'synthetic':summary,'comparison':comparison(source['result'],summary),
            'claims':{'arbitraryCompleteImplementation':False,'universalBranchGuarantee':False,
                      'exactUncappedLongCount':False,'sourceAuthorityUpgrade':False}}
    body={'format':'sbs.threshold-transfer/1','scope':scope,'tools':pins,'inputs':storybook.PINS,
          'source':source,'controls':proofs,'summary':result,'liveRuntime':'UNKNOWN','mayPromoteLive':False}
    need(tools()==pins,'TRANSFER_TOOL_DRIFT')
    if submitted is not None:
        need(canonical(submitted)==canonical({**body,'seal':digest(body)}),'TRANSFER_RESULT_MISMATCH')
        return {'checked':True,'seal':submitted['seal'],'scopeRef':digest(scope),'liveRuntime':'UNKNOWN','mayPromoteLive':False,**result}
    return {**body,'seal':digest(body)}


def issue():return _build()
def check(proof):return _build(proof)

"""Same proof statement, source-bound prefix calibration, no runtime promotion."""
from ..feedback.runtime import ROOT,canonical,digest,files,sha
from ..obligation.machine import need
from ..environment import certificate as env_certificate
from ..monitor_histogram import storybook
from scripts.evaluate import documents
from . import cases

ARCHIVE='experiments/safety-benchmark/archive/astra-comparison.json'
ARCHIVE_SHA='3f379cfeb48344685989078d6be156a0b105958d282c2f78bd638dc01dee438d'


def tools():
    return {'nativeEnvironment':env_certificate._tools('storybook'),**files(
        'scripts/safety_benchmark.py','src/horizon_rank/__init__.py','src/horizon_rank/rank.py',
        'src/monitor_histogram/storybook.py','src/word_delta/admission.py','src/capabilities/evidence.py',
        'src/enforcement/domain.py','src/feedback/runtime.py',
        *(f'src/safety_benchmark/{x}.py' for x in ('__init__','prefix','chain','cases','certificate','timing')))}


def compare_independent(out):
    need(sha((ROOT/ARCHIVE).read_bytes())==ARCHIVE_SHA,'BENCH_COMPARISON_PIN')
    c=documents(ROOT/ARCHIVE,131072);a=c['actual'];b=out['actual']
    need(c['actualRuntime']=='UNKNOWN' and c['authorityUpgrade'] is False and a['reachableStates']==b['explicitStates']
         and a['qualifiedRowsInSourceProduct']==b['completeArenaRows'] and a['graphAllowedRowChecks']==b['nativeRankCheck']['edgeChecks']
         and a['directPrefixTransitionChecksH4']==b['directEdgeChecks']
         and a['directWordsByLength']=={str(i):v for i,v in enumerate(out['actualDirect']['passingPrefixesByDepth'])},'BENCH_COMPARATIVE_STORYBOOK')
    by_n={x['n']:x for x in c['chain']}
    for r in out['chains']:
        if r['n'] not in by_n:continue
        x=by_n[r['n']];y=r['localCheck']
        need(x['localActionPreCases']==y['localPreCases'] and x['affectedEdgePostChecks']==y['affectedEdgePostChecks']
             and x['analyticReachableIndependentSets']==y['analytic']['reachableStates']
             and x['analyticFullGraphActionRows']==y['analytic']['fullActionRows'],'BENCH_COMPARATIVE_CHAIN')
    for x,y in zip(c['late'],out['late']):
        need(x['minimumBadHorizon']==y['L'] and x['counterexample']==y['tickFirstSearchOnly']['witness']['word']
             and x['directTickFirstEdges']==y['tickFirstSearchOnly']['edgeChecks']
             and x['directTickLastEdges']==y['tickLastSearchOnly']['edgeChecks'],'BENCH_COMPARATIVE_LATE')
    return {'archiveSHA':ARCHIVE_SHA,'sameActualOperationCounts':True,'sameChainCountsAtSharedN':[3,6,64],
            'sameLateWitnessButNativeRankChecksFullEdges':True,'noAuthorityUpgrade':True}


def _build(submitted=None):
    pins=tools();inputs={**storybook.PINS,ARCHIVE:ARCHIVE_SHA}
    if submitted is not None:
        need(type(submitted) is dict and set(submitted)=={'format','tools','inputs','proofs','summary','liveRuntime','mayPromoteLive','seal'}
             and submitted['format']=='sbs.same-safety-benchmark/1' and submitted['tools']==pins and submitted['inputs']==inputs
             and submitted['liveRuntime']=='UNKNOWN' and submitted['mayPromoteLive'] is False,'BENCH_TOP_BINDING')
        need(submitted['seal']==digest({k:v for k,v in submitted.items() if k!='seal'}),'BENCH_TOP_SEAL')
    proofs,out=cases.run(submitted['proofs'] if submitted is not None else None)
    summary={**out,'independentComparison':compare_independent(out),'timingIsSeparateMeasurementNotProof':True}
    body={'format':'sbs.same-safety-benchmark/1','tools':pins,'inputs':inputs,'proofs':proofs,
          'summary':summary,'liveRuntime':'UNKNOWN','mayPromoteLive':False}
    need(tools()==pins,'BENCH_TOOLS_DRIFT')
    result={**body,'seal':digest(body)}
    if submitted is not None:
        need(canonical(submitted)==canonical(result),'BENCH_TOP_RESULT')
        return {'checked':True,'seal':submitted['seal'],'liveRuntime':'UNKNOWN','mayPromoteLive':False,**summary}
    return result


def issue():return _build()
def check(proof):return _build(proof)

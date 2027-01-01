"""One fixed evidence envelope; the monitor and information analyses keep distinct scopes."""
from . import admission,monitor,information
from src.feedback.runtime import canonical,digest,sha
from .admission import ROOT,PINS,need

PATHS=('src/fixture_assessment/__init__.py','src/fixture_assessment/admission.py',
       'src/fixture_assessment/monitor.py','src/fixture_assessment/information.py',
       'src/fixture_assessment/certificate.py','scripts/fixture_assessment.py')
FORMAT='sbs.fixture-assessment/1'
def tools():return {f:sha((ROOT/f).read_bytes()) for f in PATHS}
def base(program,ctx):
 return {'format':FORMAT,'sourcePins':PINS,'tools':program,
    'sourceLineage':{'stage61Seal':ctx[0]['seal'],'stage58QualificationRef':ctx[1]['qualificationRef'],
                  'stage59Statuses':ctx[3]},
    'authority':'FIXED_STAGE38_MODEL_SOURCE_CONDITIONAL_COLLECT_AND_MODEL_INFO_ONLY',
    'preservesSourceComposition':'NOT_QUALIFIED','actualRuntime':'UNKNOWN','liveRuntime':'UNKNOWN','newActualRows':0,'mayPromoteLive':False}
def issue():
 p=tools();ctx=admission.context()
 body={**base(p,ctx),'serialMonitor':monitor.issue(ctx),'informationCalibration':information.issue(ctx)}
 need(tools()==p,'FIXTURE_ASSESSMENT_TOOL_DRIFT')
 return {**body,'seal':digest(body)}
def check(candidate):
 p=tools();ctx=admission.context();root=base(p,ctx)
 need(type(candidate) is dict and set(candidate)==set(root)|{'serialMonitor','informationCalibration','seal'}
   and all(canonical(candidate[k])==canonical(v) for k,v in root.items()),'FIXTURE_ASSESSMENT_SCOPE')
 need(candidate.get('seal')==digest({k:v for k,v in candidate.items() if k!='seal'}),'FIXTURE_ASSESSMENT_SEAL')
 # The native rank checker validates supplied ranks; do not generate new ranks.
 monitor.check(ctx,candidate['serialMonitor'])
 information.check(ctx,candidate['informationCalibration'])
 need(tools()==p,'FIXTURE_ASSESSMENT_TOOL_DRIFT')
 return summary(candidate)
def summary(p):
 m=p['serialMonitor'];i=p['informationCalibration']
 return {'checked':True,'seal':p['seal'],'serialMonitor':[{'id':z['id'],'states':len(z['arena']['rows']),
    'firstBadCompletedMethod':z['firstBadCompletedMethod'],'allFiniteModelHorizonsSafe':z['allFiniteModelHorizonsSafe']} for z in m['cases']],
    'mixedKnownCompletedPrefix':m['mixed']['knownCompletedMethodCount'],'mixedNextCompletedClock':None,
    'informationMinimum':{k:{'minimumUnitCost':v['minimumUnitCost'],'feasibleMasks':v['feasibleMasks'],
      'inclusionMinimal':v['inclusionMinimal']} for k,v in i['goals'].items()},'dualCover':i['dualCover'],
    'perBoundaryG1':{k:v['minimumUnitFactsAcrossTwoBoundaries'] for k,v in i['perBoundaryG1'].items()},
    'actualRuntime':'UNKNOWN','liveRuntime':'UNKNOWN','newActualRows':0,'mayPromoteLive':False}

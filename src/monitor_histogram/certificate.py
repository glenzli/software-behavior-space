"""Fixed qualified Storybook monitor histogram, independent finite checks."""
from ..feedback.runtime import files,digest,canonical
from ..environment import certificate as env_certificate
from ..obligation.machine import need
from . import storybook,support,controls

H=4


def tools():
    return {'nativeEnvironment':env_certificate._tools('storybook'),**files('scripts/monitor_histogram.py',
            'src/word_delta/admission.py','src/capabilities/evidence.py','src/enforcement/domain.py','src/feedback/runtime.py',
            *(f'src/monitor_histogram/{n}.py' for n in ('__init__','storybook','support','controls','certificate')))}


def admitted():
    doc,arena,mask,obs,scope=storybook.admitted();full=storybook.model(arena,mask,obs)
    classes=doc['schedule']['minimal']['classes'];q,mapping=storybook.quotient(full,classes)
    need(len(full['rows'])==9 and len(q['rows'])==7,'MONITOR_EXPECTED_CLASSES')
    return doc,arena,mask,obs,scope,classes,mapping,storybook.graph(full),storybook.graph(q)


def summary(doc,arena,mask,obs,scope,classes,mapping,g,q,source,quot):
    need(support.verify(g,H,source) and support.verify(q,H,quot),'MONITOR_PRODUCT_RECURRENCE')
    need(source['histogram']==quot['histogram'] and source['modelPaths']==quot['modelPaths']==storybook.reference(arena,mask)==960,
         'MONITOR_REFERENCE_COUNTS')
    need(source['wordUniverse']==quot['wordUniverse']==1296 and source['histogram'][0]==[0,336]
         and all(m==0 or m&(m-1)==0 for m,v in source['histogram']),'MONITOR_RETAINED_SCOPE')
    h=source['histogram'];n=len(g['types']);all_types=(1<<n)-1
    choices={'anyRetained':all_types,'everTwo':sum(1<<i for i in range(n) if i&1),
             'everAAge1':sum(1<<i for i in range(n) if i&2),'terminalA':sum(1<<i for i in range(n) if i&4),
             'terminalB':sum(1<<i for i in range(n) if i&8),'terminalBoth':sum(1<<i for i in range(n) if i&12==12),
             'allFourBits':1<<15}
    values={k:{'goodMask':v,**support.queries(h,n,v)} for k,v in choices.items()}
    need(values['anyRetained']['existential']==values['anyRetained']['allNonempty']==[960,960],'MONITOR_NONVACUITY')
    return {'sourceStates':9,'labelledQuotientStates':7,'sourceProductStates':len(g['states']),'quotientProductStates':len(q['states']),
            'sourceWork':source['work'],'quotientWork':quot['work'],'nativeDeterministicSafeWords':960,
            'wordUniverse':1296,'unadmittedEmptySupport':336,'retainedHistogram':h,'queries':values,
            'inversion':support.invert(h,n),'distinctions':storybook.distinctions(doc,arena,obs,classes,g,source),
            'syntheticControls':controls.run()}


def issue():
    pins=tools();doc,arena,mask,obs,scope,classes,mapping,g,q=admitted();source,quot=support.run(g,H),support.run(q,H)
    result=summary(doc,arena,mask,obs,scope,classes,mapping,g,q,source,quot)
    body={'format':'sbs.monitor-histogram/1','tools':pins,'inputs':storybook.PINS,'scope':scope,'classes':classes,
          'mapping':mapping,'sourceCount':source,'quotientCount':quot,'result':result,'liveRuntime':'UNKNOWN','mayPromoteLive':False}
    need(tools()==pins,'MONITOR_TOOL_DRIFT');return {**body,'seal':digest(body)}


def check(candidate):
    pins=tools();doc,arena,mask,obs,scope,classes,mapping,g,q=admitted()
    need(type(candidate) is dict and set(candidate)=={'format','tools','inputs','scope','classes','mapping','sourceCount','quotientCount','result','liveRuntime','mayPromoteLive','seal'}
         and candidate['format']=='sbs.monitor-histogram/1','MONITOR_PROOF_FORMAT')
    need(candidate['inputs']==storybook.PINS and candidate['tools']==pins and canonical(candidate['scope'])==canonical(scope)
         and candidate['classes']==classes and candidate['mapping']==mapping and candidate['liveRuntime']=='UNKNOWN'
         and candidate['mayPromoteLive'] is False,'MONITOR_SCOPE_DRIFT')
    need(candidate['seal']==digest({k:v for k,v in candidate.items() if k!='seal'}),'MONITOR_PROOF_SEAL')
    out=summary(doc,arena,mask,obs,scope,classes,mapping,g,q,candidate['sourceCount'],candidate['quotientCount'])
    need(canonical(candidate['result'])==canonical(out) and tools()==pins,'MONITOR_RESULT_DIFFERS')
    return {'checked':True,'seal':candidate['seal'],'scopeRef':digest(scope),'liveRuntime':'UNKNOWN','mayPromoteLive':False,**out}

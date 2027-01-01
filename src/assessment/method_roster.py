"""Finite one-method boundary quantification, distinct from function-call roster.

The existing Stage52 roster theorem is applied to BEFORE+PARAMS cells rather
than disguising state as a call parameter. Existing monitor DSL is unchanged.
"""
from collections import Counter
from ..feedback.runtime import canonical,digest
from ..feedback.monitor import validate,evaluate
from ..obligation.machine import need

GOAL='ALL_DECLARED_SINGLE_METHOD_COMPLETIONS'
CLOCK='SERIAL_METHOD_COMPLETION'
OBS='QUALIFIED_PROJECTED_BEFORE_AFTER_OUTCOME_AND_ORDERED_EFFECTS'


def requirement(req):
    need(type(req) is dict and set(req)=={'format','goal','clock','observation','role','forbidden'}
         and req['format']=='sbs.assessment-method-requirement/1' and req['goal']==GOAL
         and req['clock']==CLOCK and req['observation']==OBS and type(req['role']) is str
         and 0<len(req['role'])<=256,'METHOD_REQUIREMENT')
    validate(req['forbidden'])
    stack=[req['forbidden']];n=0
    while stack:
        e=stack.pop();n+=1
        need(n<=256,'METHOD_PREDICATE_BUDGET')
        if e[0]=='read':need(e[1] in ('before','params','outcome','afterPrefix'),'METHOD_READ_NOT_QUALIFIED')
        elif e[0]!='lit':stack.extend(e[1:])
    return req


def assess(req,r):
    requirement(req)
    need(r['clock']==CLOCK and r['policyFiltered'] is False and r['composition']=='NOT_QUALIFIED'
         and r['actualRuntime']=='UNKNOWN' and r['mayPromoteLive'] is False,'METHOD_ROSTER_SCOPE')
    expected=r['declaredPoints'];rows=r['rows']
    need(type(expected) is list and 0<len(expected)<=256 and len(rows)==len(expected),'METHOD_NONEMPTY_COVERAGE')
    distinct={canonical(x) for x in expected}
    need(len(distinct)==len(expected) and distinct=={canonical({'before':x['before'],'params':x['params']}) for x in rows}
         and len({x['pointRef'] for x in rows})==len(rows),'METHOD_POINT_COVERAGE')
    classified=[];bad=[];gaps=[]
    for x in rows:
        need(all(x[k]==r[k] for k in ('sourceRef','scopeRef','qualificationRef','actorRef','actionRef')),'METHOD_ROW_SCOPE')
        base={k:x[k] for k in ('pointRef','before','params','evidenceClass','effectEvidenceClass')}
        if x['status']=='OPEN':
            need(all(x[k] is None for k in ('after','outcome','journal','relationRef','journalRef','completedClock','branch')),
                 'METHOD_FALSE_OPEN')
            item={**base,'classification':'OPEN_SOURCE','after':None,'outcome':None,'completedClock':None,'reason':x['reason']}
            gaps.append({**base,'kind':'OPEN_SOURCE','reason':x['reason'],'sourceAnchors':x['sourceAnchors'],
                         'qualifiedClockConsumed':None,'knownPrefix':None,'qualifiedProbeCapability':False,'actualProbeAuthorized':False})
        else:
            need(x['status']=='EXACT_CONDITIONAL_COMPLETION' and x['completedClock']==1
                 and type(x['after']) is dict and x['outcome']['kind']=='RETURN' and x['relationRef']
                 and x['journalRef']==digest(x['journal']) and x['sourceAnchors'] and x['branch'],'METHOD_EXACT_PORT')
            # Explicit decoration only for this independent method observation
            # contract: raw outcome preserved; journal is ordered qualified
            # projected source effects, NOT measured inner hardware events.
            env={'before':x['before'],'params':x['params'],'afterPrefix':x['after'],
                 'outcome':{**x['outcome'],'journal':x['journal']}}
            v,reason=evaluate(req['forbidden'],env)
            label='UNKNOWN_OBSERVATION' if v is None else ('BAD' if v else 'PASS')
            item={**base,'classification':label,'after':x['after'],'outcome':x['outcome'],'completedClock':1,
                  'rowRef':x['relationRef'],'branch':x['branch'],'journalRef':x['journalRef'],'reason':reason}
            if v is None:gaps.append({**base,'kind':'MONITOR_READ_GAP','reason':reason,'rowRef':x['relationRef'],
                                      'qualifiedClockConsumed':1,'qualifiedProbeCapability':False,'actualProbeAuthorized':False})
            elif v:bad.append({**item,'sourceAnchors':x['sourceAnchors'],'journal':x['journal'],
                               'qualification':'CONDITIONAL_SINGLE_METHOD_PROJECTED_SOURCE_WITNESS'})
        classified.append(item)
    counts=Counter(x['classification'] for x in classified);closed=r['semanticRosterClosed'] is True
    if not closed:gaps.append({'kind':'SEMANTIC_ROSTER_OPEN','reason':'full method/entry semantic roster not qualified',
                               'sourceAnchors':r['sourceRosterAnchors'],'qualifiedClockConsumed':None,
                               'knownPrefix':None,'qualifiedProbeCapability':False,'actualProbeAuthorized':False})
    status='UNSAT' if bad else ('SAT' if closed and counts['PASS']==len(expected) else 'UNKNOWN')
    return {'primaryStatus':status,'classified':classified,'counts':dict(counts),'qualifiedBadWitnesses':bad,
            'frontier':gaps,'nonemptyDeclaredDomain':True,'semanticRosterClosed':closed,
            'allDeclaredCompletionsQualified':closed and counts['PASS']+counts['BAD']+counts['UNKNOWN_OBSERVATION']==len(expected),
            'unknownDoesNotConsumeCompletionClock':True,'multiInvocationHorizon':'NOT_QUALIFIED'}

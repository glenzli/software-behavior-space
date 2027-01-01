"""Finite single-boundary consumer; not a source verifier or a graph solver.

Only a checked provider may construct a roster. A declared input point is
different from a qualified branch/complete exit, even when its input is known.
"""
from collections import Counter
from ..feedback.runtime import canonical,digest
from ..feedback.monitor import validate,evaluate
from ..obligation.machine import need

GOAL='ALL_DECLARED_SINGLE_INVOCATION_COMPLETIONS'
CLOCK='SERIAL_FUNCTION_CALL_COMPLETION'
OBS='QUALIFIED_PARAMS_AND_EXIT_ONLY'


def requirement(req):
    need(type(req) is dict and set(req)=={'format','goal','clock','observation','role','forbidden'}
         and req['format']=='sbs.assessment-completion-requirement/1' and req['goal']==GOAL
         and req['clock']==CLOCK and req['observation']==OBS and type(req['role']) is str
         and 0<len(req['role'])<=256,'ROSTER_REQUIREMENT')
    validate(req['forbidden'])
    # Do not present empty state/synthetic choices as known data.
    stack=[req['forbidden']];n=0
    while stack:
        e=stack.pop();n+=1
        need(n<=256,'ROSTER_PREDICATE_BUDGET')
        if e[0]=='read':
            need(e[1] in ('params','outcome'),'ROSTER_READ_NOT_QUALIFIED')
        elif e[0]!='lit':stack.extend(e[1:])
    return req


def assess(req,roster):
    """Quantify all declared points in a verified finite input roster.

    Provider must qualify actual conditional singleton exits or leave OPEN.
    Incomplete roster and OPEN block universal proof even for tautologies.
    A qualified bad completion is sufficient for a counterexample.
    """
    requirement(req)
    need(roster['clock']==CLOCK and roster['policyFiltered'] is False and
         roster['composition']=='NOT_QUALIFIED' and roster['actualRuntime']=='UNKNOWN' and
         roster['mayPromoteLive'] is False,'ROSTER_SCOPE')
    expected=roster['declaredPoints'];rows=roster['rows']
    need(type(expected) is list and 0<len(expected)<=256 and
         type(rows) is list and len(rows)==len(expected),'ROSTER_NONEMPTY_COVERAGE')
    points={canonical(x) for x in expected}
    need(len(points)==len(expected) and {canonical(r['params']) for r in rows}==points and
         len({r['pointRef'] for r in rows})==len(rows),'ROSTER_POINT_COVERAGE')
    known=[];gaps=[];result=[]
    for r in rows:
        need(r['scopeRef']==roster['scopeRef'] and r['sourceRef']==roster['sourceRef']
             and r['qualificationRef']==roster['qualificationRef'] and r['actionRef']==roster['actionRef']
             and r['actorRef']==roster['actorRef'],'ROSTER_ROW_SCOPE')
        base={'pointRef':r['pointRef'],'params':r['params'],'evidenceClass':r['evidenceClass']}
        if r['status']=='OPEN':
            need(r['outcome'] is None and r['completedClock'] is None and r['relationRef'] is None
                 and r['journalRef'] is None and r['branch'] is None,'ROSTER_FALSE_OPEN')
            item={**base,'classification':'OPEN_SOURCE','outcome':None,'completedClock':None,
                  'reason':r['reason']}
            gaps.append({**base,'kind':'OPEN_SOURCE','reason':r['reason'],'sourceAnchors':r['sourceAnchors'],
                         'knownPrefix':None,'qualifiedClockConsumed':None,
                         'qualifiedProbeCapability':False,'actualProbeAuthorized':False})
        else:
            need(r['status']=='EXACT_CONDITIONAL_COMPLETION' and r['completedClock']==1
                 and r['outcome']['kind'] in ('RETURN','RAISE') and r['relationRef'] and r['journalRef']
                 and type(r['branch']) is str and r['sourceAnchors'],'ROSTER_EXACT_COMPLETION')
            bad,reason=evaluate(req['forbidden'],{'params':r['params'],'outcome':r['outcome']})
            label='UNKNOWN_OBSERVATION' if bad is None else ('BAD' if bad else 'PASS')
            item={**base,'classification':label,'outcome':r['outcome'],'completedClock':1,
                  'reason':reason,'rowRef':r['relationRef'],'branch':r['branch'],'journalRef':r['journalRef']}
            if bad is None:
                gaps.append({**base,'kind':'MONITOR_READ_GAP','reason':reason,'rowRef':r['relationRef'],
                             'knownCompletion':r['outcome'],'qualifiedClockConsumed':1,
                             'qualifiedProbeCapability':False,'actualProbeAuthorized':False})
            elif bad:known.append({**item,'sourceAnchors':r['sourceAnchors'],
                                   'qualification':'CONDITIONAL_SINGLE_INVOCATION_WITNESS'})
        result.append(item)
    counts=Counter(r['classification'] for r in result)
    closed=roster['semanticRosterClosed'] is True
    if not closed:
        gaps.append({'kind':'SEMANTIC_ROSTER_OPEN','reason':'source provider has not qualified full branch coverage',
                     'sourceAnchors':roster['sourceRosterAnchors'],'knownPrefix':None,
                     'qualifiedClockConsumed':None,'qualifiedProbeCapability':False,'actualProbeAuthorized':False})
    # Counterexample dominance is valid for this universal requirement only,
    # using a qualified lower witness of THIS exact conditional scope.
    status='UNSAT' if known else ('SAT' if closed and counts['PASS']==len(expected) else 'UNKNOWN')
    return {'primaryStatus':status,'classified':result,'counts':dict(counts),
            'nonemptyDeclaredDomain':True,'semanticRosterClosed':closed,
            'allDeclaredCompletionsQualified':closed and counts['PASS']+counts['BAD']+counts['UNKNOWN_OBSERVATION']==len(expected),
            'qualifiedBadWitnesses':known,'frontier':gaps,
            'unknownDoesNotConsumeCompletionClock':True,'multiInvocationHorizon':'NOT_QUALIFIED'}

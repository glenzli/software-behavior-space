"""Consume only the independently verified Stage72 finite serial pair relation."""
from collections import Counter
from ..feedback.runtime import canonical,digest
from ..feedback.monitor import validate,evaluate
from ..obligation.machine import need

CLOCK='SERIAL_FIXTURE_ACTION_COMPLETION'
OBS='QUALIFIED_BEFORE_MIDDLE_FINAL_AND_ORDERED_PAIR_EFFECTS'
ADMITTED='ALL_ADMITTED_PAIR_COMPLETIONS'
REQUIRED='REQUIRED_OFFER_AND_PAIR_COMPLETION'
ATTEMPTS='ALL_REQUESTED_ATTEMPTS_COMPLETE'
CONTINUE='REPEATED_COLLECT_AFTER_SUCCESS'
GOALS=(ADMITTED,REQUIRED,ATTEMPTS,CONTINUE)
SCOPE='QUALIFIED_ONLY_NEW_SERIAL_SAME_OWNER_FULL_PROJECTED_RESET_TO_COLLECT_SCOPE'


def requirement(req):
    need(type(req) is dict and set(req)=={'format','goal','clock','observation','role','where','slots','forbidden','additionalCollects'}
         and req['format']=='sbs.assessment-wave-pair-requirement/1' and req['goal'] in GOALS
         and req['clock']==CLOCK and req['observation']==OBS and type(req['role']) is str
         and 0<len(req['role'])<=256 and type(req['slots']) is list and 1<=len(req['slots'])<=2
         and all(type(i) is int and i in (0,1) for i in req['slots']) and len(set(req['slots']))==len(req['slots'])
         and type(req['additionalCollects']) is int
         and (1<=req['additionalCollects']<=2 if req['goal']==CONTINUE else req['additionalCollects']==0),
         'WAVE_PAIR_REQUIREMENT')
    for expr,allowed in ((req['where'],('before','params')),(req['forbidden'],('before','params','outcome','afterPrefix'))):
        stack=[expr];count=0
        while stack:
            e=stack.pop();count+=1
            need(count<=256 and type(e) is list and e and type(e[0]) is str,'WAVE_PAIR_PREDICATE_BUDGET')
            if e[0]=='read':need(len(e)>=2 and e[1] in allowed,'WAVE_PAIR_READ_NOT_QUALIFIED')
            elif e[0]!='lit':stack.extend(e[1:])
        validate(expr)
    return req


def _ports(r):
    """Bind qualified point roster and pair ports; do not derive missing source rows."""
    need(r['format']=='sbs.raii-release-source-qualified-frame/1'
         and r['composition']==SCOPE and r['priorCollectComposition']=='NOT_QUALIFIED'
         and r['scope']['clockKind']==CLOCK and r['theorem']['clock']==2
         and r['actualRuntime']=='UNKNOWN' and r['mayPromoteLive'] is False and r['policyFiltered'] is False
         and r['newActualSourceRows']==0,'WAVE_PAIR_SOURCE_SCOPE')
    states={s['stateRef']:s for s in r['carrier']};points={}
    need(len(states)==len(r['carrier'])==252,'WAVE_PAIR_STATE_COVERAGE')
    common=('scopeRef','sourceRef','semanticRef','qualificationRef','ownerRef','epochRef')
    for chain in r['known']:
        a,b,j=chain['release'],chain['collect'],chain['bridge']
        need(all(a[k]==b[k]==r[k] for k in common) and all(a[k]==j[k] for k in ('scopeRef','ownerRef','epochRef'))
             and all(z['status']=='QUALIFIED_CONDITIONAL_EXACT' and z['completedClock']==z['exit']['clockConsumption']==1
                     and z['exit']['completedBoundary'] is True and z['Rminus']==[z['relationRef']]==z['Rplus']['rows']
                     and z['Rplus']['carrierClosed'] is True and z['actualRuntime']=='UNKNOWN' for z in (a,b))
             and a['afterStateRef']==b['stateRef']==j['intermediateStateRef'] and j['completedClock']==2
             and j['releaseRelationRef']==a['relationRef'] and j['collectRelationRef']==b['relationRef']
             and a['offer']['kind']=='EXACT_DECLARED_FIXTURE_OFFER' and a['offer']['offered'] is True
             and b['outcome']['kind']=='RETURN' and b['outcome']['type']=='bool' and type(b['outcome']['value']) is bool,
             'WAVE_PAIR_JOIN_BINDING')
        key=(a['stateRef'],a['params']['slot'])
        need(key not in points and a['stateRef'] in states and b['stateRef'] in states and b['afterStateRef'] in states,
             'WAVE_PAIR_POINT_ID')
        points[key]=(a,chain)
    for a in r['open']:
        need(all(a[k]==r[k] for k in common) and a['status']=='OPEN_OUTSIDE_DECLARED_FIXTURE_ACTION_DOMAIN'
             and a['offer']['kind']=='EXACT_DECLARED_FIXTURE_OFFER' and a['offer']['offered'] is False
             and all(a[k] is None for k in ('after','outcome','exit','journal','completedClock'))
             and a['Rminus']==[] and a['Rplus']=={'kind':'OPEN','carrierClosed':False},'WAVE_PAIR_OPEN_PORT')
        key=(a['stateRef'],a['params']['slot']);need(key not in points,'WAVE_PAIR_POINT_ID');points[key]=(a,None)
    need(len(r['known'])==352 and len(r['open'])==152 and set(points)=={(s,i) for s in states for i in (0,1)}
         and len({a['pointRef'] for a,_ in points.values()})==504,'WAVE_PAIR_POINT_COVERAGE')
    return states,points


def assess(req,r):
    """Universal monitor over entered pairs, required offers, or requested attempts.
    Further collect entry is unqualified, even if a compatible projected value
    occurs in the source carrier. Source action authority is never inferred.
    """
    requirement(req);states,points=_ports(r)
    classified=[];gaps=[];known_bad=[];counts=Counter();selected=0;not_selected=0
    goal=req['goal']
    for (s,i),(p,chain) in points.items():
        if i not in req['slots']:not_selected+=1;continue
        before=states[s]['state'];params={'slot':i}
        take,why=evaluate(req['where'],{'before':before,'params':params})
        if take is False:not_selected+=1;continue
        selected+=1
        base={'pointRef':p['pointRef'],'stateRef':s,'oldStateIndex':states[s]['oldStateIndex'],
              'before':before,'params':params,'offer':p['offer']}
        def unresolved(kind,reason,**extra):
            return {**base,'classification':kind,'reason':reason,'completedClock':None,'outcome':None,
                    'actualProbeAuthorized':False,**extra}
        if take is None:
            row=unresolved('UNKNOWN_SELECTION',why);gaps.append({**row,'kind':'MONITOR_SELECTION_READ_GAP'})
        elif chain is None:
            label={ADMITTED:'OUTSIDE_ENTERED_DOMAIN',CONTINUE:'OUTSIDE_ENTERED_DOMAIN',REQUIRED:'MISSING_REQUIRED_OFFER',ATTEMPTS:'OPEN_SOURCE'}[goal]
            row=unresolved(label,'verified declared fixture guard is false; underlying reset/throw behavior remains OPEN')
            if label=='MISSING_REQUIRED_OFFER':
                known_bad.append({**row,'qualification':'EXACT_DECLARED_MISSING_OFFER_NOT_COMPLETED_SOURCE_WITNESS'})
            elif label=='OPEN_SOURCE':gaps.append({**row,'kind':'OPEN_SOURCE'})
        else:
            a,b,j=chain['release'],chain['collect'],chain['bridge']
            mid=states[a['afterStateRef']]['state'];final=states[b['afterStateRef']]['state']
            effects=[{'invocationOrdinal':1,'relationRef':a['relationRef'],'journal':a['journal']},
                     {'invocationOrdinal':2,'relationRef':b['relationRef'],'journal':b['journal']}]
            # Count source expression occurrences on qualified journal, not physical writes/destruction.
            outcome={**b['outcome'],'releaseOutcome':a['outcome'],
                     'clearExpressionCount':sum(e.get('operation')=='vector clear' for e in b['journal'])}
            ports={'before':before,'params':params,'outcome':outcome,
                   'afterPrefix':{'middle':mid,'final':final,'journal':effects,'completedClock':2}}
            prefix={'completedClock':2,'jointRelationRef':chain['jointRelationRef'],
                    'releaseRelationRef':a['relationRef'],'collectRelationRef':b['relationRef'],
                    'middleStateRef':a['afterStateRef'],'finalStateRef':b['afterStateRef'],
                    'outcome':outcome,'orderedJournalRef':digest(effects)}
            if goal==CONTINUE:
                if not b['outcome']['value']:
                    row={**base,'classification':'OUTSIDE_SUCCESS_FILTER','knownCompletedPrefix':prefix}
                else:
                    # Requested next collect has no independent source seam.
                    # Do not evaluate final predicate using the two-step prefix.
                    row=unresolved('OPEN_CONTINUATION','collect-exit to fresh collect-entry seam not qualified',
                        knownCompletedPrefix=prefix,nextRequestedOrdinal=3,
                        remainingCollects=req['additionalCollects'],predicateEvaluated=False)
                    gaps.append({**row,'kind':'UNQUALIFIED_COLLECT_CONTINUATION'})
            else:
                bad,why=evaluate(req['forbidden'],ports)
                label='UNKNOWN_OBSERVATION' if bad is None else 'BAD' if bad else 'PASS'
                row={**base,**prefix,'classification':label,'reason':why}
                if bad:known_bad.append({**row,'qualification':'CONDITIONAL_TWO_COMPLETION_SOURCE_WITNESS'})
                elif bad is None:gaps.append({**row,'kind':'MONITOR_READ_GAP','actualProbeAuthorized':False})
        counts[row['classification']]+=1;classified.append(row)
    need(selected==len(classified) and selected+not_selected==504,'WAVE_PAIR_SELECTION_COVERAGE')
    domain=selected-counts['UNKNOWN_SELECTION']-counts['OUTSIDE_ENTERED_DOMAIN']-counts['OUTSIDE_SUCCESS_FILTER']
    status='UNSAT' if known_bad else 'UNKNOWN' if gaps or domain<=0 else 'SAT'
    complete=counts['PASS']+counts['BAD']+counts['UNKNOWN_OBSERVATION']
    qualified=domain>0 and not counts['UNKNOWN_SELECTION'] and complete==domain
    return {'primaryStatus':status,'classified':classified,'counts':dict(counts),'selectedPoints':selected,
            'notSelectedPoints':not_selected,'nonemptyDeclaredDomain':domain>0,
            'allDeclaredCompletionsQualified':qualified,'qualifiedRequestedCompletionCount':complete,
            'witnessCount':len(known_bad),'knownBadWitnesses':known_bad[:2],
            'knownBadPointRefs':sorted(x['pointRef'] for x in known_bad),
            'frontier':gaps,'actualRuntime':'UNKNOWN','actualProbeExecuted':False}

"""Conditional same-trial suffix over an independently checked Stage72 relation.
Source qualification never reads a monitor. No actual caller, initialization,
physical occurrence, runtime/probe authority or original Stage73 promotion.
"""
from collections import Counter
from ..feedback.runtime import canonical,digest
from ..feedback.monitor import evaluate
from ..obligation.machine import need
from . import wave_chain_roster as pair

REQUEST='sbs.wave-archive-repeat-suffix-source-request/1'
CONTRACT='WAVE_ARCHIVED_WITHIN_TRIAL_COLLECT_SUFFIX_CONDITIONAL_V1'
AUTHORITY='DECLARED_CONDITIONAL_SCOPE_NOT_ACTUAL_EVIDENCE'
CUT='HYPOTHETICAL_ALREADY_QUALIFIED_PAIR_NOT_INITIALIZED_REACHABILITY'
PARENT_SHA='707f67fb2e8bacb1cbfa82e57168480ee7609754f2fb84ec92500cb8690fc2c1'
CALLER={'file':'experiments/state-erasure/archive/probe.cpp',
        'sha256':'0a496cfec95a17a701b31f5b78d5428501d6925e953f8264856bd5f20078ad53',
        'authority':'ARCHIVED_REVIEWED_TEXT_CONDITIONAL_ONLY'}
CLOCK=pair.CLOCK
OBS='QUALIFIED_PAIR_START_AND_REPEATED_METHOD_OCCURRENCE_PREFIX_V1'
REQ='sbs.assessment-wave-repeat-suffix-requirement/1'
ATTEMPT='ALL_REQUESTED_SUFFIX_TARGETS_COMPLETE'
REQUIRED='REQUIRED_SAME_TRIAL_POSITION_CAPACITY_AND_TARGET_COMPLETE'
METHOD='FINAL_METHOD_RETURN'
DRIVER='FINAL_DRIVER_ITERATION'
NORMAL='NORMAL_IF_REACHED'
OPEN='UNQUALIFIED'
BOUND='ASSUMED_SAME_TRIAL_LIVE_OWNER_DISTINCT_RETAINED_CONTROL_BLOCKS'
SUPPLIED='SUPPLIED_2_IF_REACHED'
DIFFERENT='DIFFERENT_TOKEN_IF_REACHED'
READBACK='NORMAL_FRAME_IDENTITY_IF_REACHED'
SEAM='SAME_BOUND_TRIAL_OWNER_FULL_STATE_IF_REACHED'
OTHER='DIFFERENT_TRIAL_OR_OWNER_IF_REACHED'
FRAME='STANDARD_NORMAL_LOCAL_COLLECT_IF_ENTERED'
NOT_REACHED='NOT_REACHED_OR_NOT_QUALIFIED'
PROVED='CONDITIONAL_PHASE_QUALIFIED'
PHASES=('previousTail','position','inputSupply','parse','beforeReadback','sameWorldFrame','methodPrimitiveFrame')
INTERPRETATION={
    BOUND:'same live hypothetical trial f, stable owner/lifetime generation and control thread, A/B distinct retained strong control blocks; no other actor, operation, reentry, alternate owning alias, resource failure or external effects in full projected frame',
    NORMAL:'if reached, ordinary conversion/return and caller readback (driver tail), or matching integer input parse (input phase), terminate normally without changing full frame',
    READBACK:'if reached, ordinary state()/label readback and standard operations return normally and preserve full projection',
    SEAM:'if reached, bind exactly the same trial owner/lifetime generation/control blocks, live slot tokens, full state and serial execution context; no inherited physical identity',
    FRAME:'if entered, independently qualified old primitive SeqCst atomic load, standard vector clear/empty and return expression interpretations apply under retained-frame premises; not an assumed requested result or whole-method completion',
    SUPPLIED:'at this declared hypothetical position if reached, supply exactly integer action 2, not actual input observed',
    OPEN:'premise not established; no subsequent source response or clock inferred'
}
ANCHOR_NAMES={
    'previousTail':('case_collect','dispatch','after_state','state_readback','label_and_slot'),
    'position':('trial_count_input','trial_count_bound','trial_f','loop_guard','case_collect'),
    'inputSupply':('action_input',),'parse':('action_input',),
    'beforeReadback':('before_state','state_readback','label_and_slot'),
    'sameWorldFrame':('trial_f','owner','slots','a_b_retained','before_state'),
    'methodPrimitiveFrame':('case_collect','dispatch','collect_method'),
    'finalDriverTail':('case_collect','dispatch','after_state','state_readback','label_and_slot')
}


def shape(o,keys):
    return type(o) is dict and set(o)==set(keys)


def source_shape(q):
    need(shape(q,('format','contract','parentSourceRequest','parentQualificationReceiptSHA','caller','cut',
                  'position','requestedSuffix','premiseAuthority','assumptions','clock'))
         and q['format']==REQUEST and q['contract']==CONTRACT and q['parentQualificationReceiptSHA']==PARENT_SHA
         and type(q['parentSourceRequest']) is dict and q['caller']==CALLER and q['cut']==CUT
         and q['premiseAuthority']==AUTHORITY and q['clock']==CLOCK,'WAVE_REPEAT_SOURCE_REQUEST')
    p=q['position'];need(shape(p,('trialActionCount','pairFinalMethodOrdinal')),'WAVE_REPEAT_POSITION')
    N,j=p['trialActionCount'],p['pairFinalMethodOrdinal']
    need(type(N) is int and type(j) is int and 1<=N<=128 and 2<=j<=N,'WAVE_REPEAT_POSITION')
    w=q['requestedSuffix'];need(type(w) is list and len(w) in (1,2) and all(type(x) is int and x==2 for x in w),
                                  'WAVE_REPEAT_SUFFIX')
    k=len(w);a=q['assumptions']
    need(shape(a,('trialOwnerRetainedFrame','driverTails','entries'))
         and a['trialOwnerRetainedFrame'] in (BOUND,OPEN) and type(a['driverTails']) is list
         and len(a['driverTails'])==k+1 and all(x in (NORMAL,OPEN) for x in a['driverTails'])
         and type(a['entries']) is list and len(a['entries'])==k,'WAVE_REPEAT_PREMISES')
    for e in a['entries']:
        need(shape(e,('input','beforeReadback','seam','methodFrame'))
             and e['beforeReadback'] in (READBACK,OPEN) and e['seam'] in (SEAM,OTHER,OPEN)
             and e['methodFrame'] in (FRAME,OPEN),'WAVE_REPEAT_ENTRY')
        v=e['input']
        need(type(v) is dict and v.get('parse') in (NORMAL,OPEN),'WAVE_REPEAT_INPUT')
        if v.get('supply')==DIFFERENT:
            need(shape(v,('supply','parse','token')) and type(v['token']) is int
                 and -(2**31)<=v['token']<2**31 and v['token']!=2,'WAVE_REPEAT_INPUT')
        else:
            need(shape(v,('supply','parse')) and v['supply'] in (SUPPLIED,OPEN),'WAVE_REPEAT_INPUT')
    return N,j,k,a


def phase_context(q,anchors):
    N,j,k,a=source_shape(q);remaining=N-j
    capacity={'remaining':remaining,'allRequestedPositionsAvailable':k<=remaining,
              'requiredPositionCapacityFails':k>remaining,
              'firstUnavailableRequestedIndex':remaining+1 if k>remaining else None,
              'firstUnavailableCallerOrdinal':N+1 if k>remaining else None,
              'authority':'INDEPENDENT_SAME_TRIAL_POSITION_ARITHMETIC_NOT_REACHED_EVENT'}
    t=0;gap=None;ledger=[]
    for h in range(1,k+1):
        row={'h':h,'previousMethodCallerOrdinal':j+h-1,'expectedCallerOrdinal':j+h,
             'methodInvocationOrdinal':2+h,**{p:NOT_REACHED for p in PHASES}}
        e=a['entries'][h-1]
        conditions=[
            ('previousTail',a['trialOwnerRetainedFrame']==BOUND and a['driverTails'][h-1]==NORMAL,
             'PRIOR_DRIVER_TAIL_OR_SHARED_TRIAL_FRAME_OPEN'),
            ('position',j+h<=N,'MISSING_SAME_TRIAL_POSITION'),
            ('inputSupply',e['input']['supply']==SUPPLIED,
             'INPUT_TRANSCRIPT_MISMATCH' if e['input']['supply']==DIFFERENT else 'INPUT_SUPPLY_OPEN'),
            ('parse',e['input']['parse']==NORMAL,'INPUT_PARSE_OPEN'),
            ('beforeReadback',e['beforeReadback']==READBACK,'BEFORE_READBACK_OPEN'),
            ('sameWorldFrame',e['seam']==SEAM,'DIFFERENT_TRIAL_OR_OWNER' if e['seam']==OTHER else 'SAME_WORLD_FRAME_OPEN'),
            ('methodPrimitiveFrame',e['methodFrame']==FRAME,'METHOD_PRIMITIVE_RESPONSE_FRAME_OPEN')]
        if gap is None:
            for phase,ok,reason in conditions:
                row[phase]=PROVED if ok else reason
                if not ok:
                    gap={'phase':phase,'reason':reason,'h':h,'knownPrefixClock':2+t,
                         'expectedNextCallerOrdinal':j+h,'anchorRefs':[anchors[x] for x in ANCHOR_NAMES[phase]],
                         'actualReachability':'UNKNOWN'}
                    break
            if gap is None:t+=1
        # Primitive-response premises are used below to derive a method
        # transfer from the independently validated local template, not by
        # assuming the requested method result in this shared context.
        row['localTemplateApplicationEligible']=all(row[p]==PROVED for p in PHASES)
        ledger.append(row)
    full=t==k
    tail=PROVED if full and a['driverTails'][k]==NORMAL and a['trialOwnerRetainedFrame']==BOUND else OPEN if full else NOT_REACHED
    tail_gap=None
    if full and tail==OPEN:
        tail_gap={'phase':'finalDriverTail','reason':'FINAL_DRIVER_TAIL_OPEN','h':k,'knownPrefixClock':2+t,
                  'expectedNextCallerOrdinal':j+k,'anchorRefs':[anchors[x] for x in ANCHOR_NAMES['finalDriverTail']],
                  'actualReachability':'UNKNOWN'}
    return {'N':N,'j':j,'k':k,'capacity':capacity,'phaseLedger':ledger,
            'conditionalTemplateApplicationCount':t,'allRequestedTemplateApplicationsEligible':full,
            'finalDriverTailPremise':tail,'firstOperationalGap':gap,'finalDriverTailGap':tail_gap}


def local_templates(r):
    # Stage72 source verifier is the admission authority; _ports provides the
    # exact complete source-point roster, including never-offered points.
    states,points=pair._ports(r);local={}
    for _,chain in points.values():
        if chain is None:continue
        a,b,j=chain['release'],chain['collect'],chain['bridge'];s=b['stateRef'];f=b['afterStateRef']
        need(a['completedClock']==b['completedClock']==1 and j['completedClock']==2
             and b['Rminus']==[b['relationRef']] and b['Rplus']=={'kind':'EXACT_ONLY_IN_CONDITIONAL_DECLARED_FIXTURE_POINT','carrierClosed':True,'rows':[b['relationRef']]}
             and b['actualRuntime']=='UNKNOWN' and b['status']=='QUALIFIED_CONDITIONAL_EXACT'
             and b['exit']=={'kind':'RETURN_TO_CALLER','completedBoundary':True,'clockConsumption':1},
             'WAVE_REPEAT_LOCAL_RESPONSE')
        need(s not in local or canonical(local[s])==canonical(b),'WAVE_REPEAT_LOCAL_TEMPLATE_CONFLICT')
        local[s]=b
        before=states[s]['state'];after=states[f]['state'];n=before['readers']
        expected={**before,'retired':[] if n==0 else before['retired']}
        need(type(n) is int and n in (0,1) and canonical(after)==canonical(expected)
             and b['outcome']=={'kind':'RETURN','type':'bool','value':not after['retired']},
             'WAVE_REPEAT_LOCAL_TRANSFER')
        ops=[(e.get('kind'),e.get('operation')) for e in b['journal']]
        expected_ops=[('READ','atomic load')]+([('WRITE','vector clear')] if n==0 else [])+[('READ','vector empty'),('EXIT',None)]
        need(ops==expected_ops and b['journal'][0]['observed']==n
             and b['journal'][-2]['observedNonempty']==bool(after['retired'])
             and b['journal'][-1]['value']==b['outcome']['value']
             and (n!=0 or b['journal'][1]['before']==before['retired'] and b['journal'][1]['after']==[]),
             'WAVE_REPEAT_LOCAL_JOURNAL')
    finals={b['afterStateRef'] for b in local.values()}
    need(len(local)==128 and len(finals)==114 and finals<=set(local),'WAVE_REPEAT_LOCAL_CLOSURE')
    need(all(local[f]['afterStateRef']==f for f in finals),'WAVE_REPEAT_LOCAL_IDEMPOTENT_VALUE')
    need(all(local[b['afterStateRef']]['outcome']==b['outcome'] for b in local.values()),'WAVE_REPEAT_LOCAL_RESULT')
    return states,points,local


def source_relation(q,r,caller_evidence):
    """Derive a compact pointwise relation *after* independent parent check.
    This internal algebra can also be unit-tested on the frozen archive; its
    output alone is not the external source qualification receipt.
    """
    anchors=caller_evidence['anchorRefs'];ctx=phase_context(q,anchors)
    jointly_bound=q['assumptions']['trialOwnerRetainedFrame']==BOUND
    states,points,local=local_templates(r)
    parent={k:r[k] for k in ('sourceRef','scopeRef','semanticRef','qualificationRef','ownerRef','epochRef','joinRef')}
    scope={'contract':CONTRACT,'authority':AUTHORITY,'cut':CUT,'clock':CLOCK,
           'requestRef':digest(q),'parent':parent,'callerEvidence':caller_evidence,
           'premiseInterpretation':INTERPRETATION,
           'actualInitializedReachability':'UNKNOWN','currentTypedCaller':'UNKNOWN',
           'physicalRuntime':'UNKNOWN','allPremisesConditionalOnly':True}
    sid=digest(scope)
    semantic=digest({'scopeRef':sid,'localRule':'C preserves full projected frame; clear ordered retired iff readers=0; return iff final retired empty; source occurrences not value quotient',
                     'parentSemanticRef':r['semanticRef'],'phaseContext':ctx})
    qual=digest({'scopeRef':sid,'semanticRef':semantic,'carrierRef':digest(r['carrier']),
                 'localTemplates':digest(local),'parentQualificationRef':r['qualificationRef']})
    rows=[];details={};groups=Counter();occurrences=set()
    for (s,i),(p,chain) in points.items():
        point={'parentPointRef':p['pointRef'],'stateRef':s,'slot':i,'scopeRef':sid}
        pointRef=digest(point)
        if chain is None:
            row={**point,'pointRef':pointRef,'status':'OPEN_ORIGINAL_UNOFFERED_PAIR',
                 'knownMethodPrefixClock':None,'fullMethodRequestedClock':None,'fullDriverRequestedClock':None,
                 'conditionalPrefixRminus':[],'fullMethodResponseRminus':[],'fullDriverResponseRminus':[],'fullMethodTargetRef':None,'fullDriverTargetRef':None,'fullMethodResponseRplus':{'kind':'OPEN','carrierClosed':False},
                 'fullDriverResponseRplus':{'kind':'OPEN','carrierClosed':False},'additionalOccurrences':[]}
            groups['OPEN_ORIGINAL_PAIR']+=1
        else:
            a,b=chain['release'],chain['collect'];f=b['afterStateRef']
            world={'scopeRef':sid,'parentJointRelationRef':chain['jointRelationRef'],'pairPointRef':p['pointRef'],
                   'trialBinder':digest({'scopeRef':sid,'pointRef':pointRef,'binder':'SINGLE_LIVE_HYPOTHETICAL_FIXTURE_F'}),
                   'parentOwnerPatternRef':r['ownerRef'],'parentEpochPatternRef':r['epochRef'],
                   'boundGeneration':'SAME_TRIAL_OWNER_LIFETIME_AND_GENERATION',
                   'strongBlocks':['DESIGNATED_DISTINCT_RETAINED_A','DESIGNATED_DISTINCT_RETAINED_B'],
                   'fullPairFinalStateRef':f,'pairMethodCallerOrdinals':[ctx['j']-1,ctx['j']]}
            worldRef=digest(world) if jointly_bound else None
            if not jointly_bound:world=None
            # Rebind each extra occurrence to the same world and full state.
            # Reusing an identical C(s)=s template does not merge occurrences.
            template=local[f];t=ctx['conditionalTemplateApplicationCount']
            need(jointly_bound or t==0,'WAVE_REPEAT_UNBOUND_SUFFIX')
            effects=[{'invocationOrdinal':1,'relationRef':a['relationRef'],'journal':a['journal']},
                     {'invocationOrdinal':2,'relationRef':b['relationRef'],'journal':b['journal']}]
            extra=[]
            for h in range(1,t+1):
                occurrence={'scopeRef':sid,'worldRef':worldRef,'pointRef':pointRef,
                            'callerOrdinal':ctx['j']+h,'invocationOrdinal':2+h,'action':2,
                            'methodEntryStateRef':f,'methodExitStateRef':template['afterStateRef'],
                            'localTemplateRef':template['relationRef'],'phase':'FRESH_METHOD_ENTRY_RETURN'}
                occurrenceRef=digest(occurrence);event_refs=[];journal=[]
                for n,event in enumerate(template['journal'],1):
                    eventRef=digest({'occurrenceRef':occurrenceRef,'eventOrdinal':n,'templateEventRef':digest(event)})
                    need(eventRef not in occurrences,'WAVE_REPEAT_OCCURRENCE_REUSE');occurrences.add(eventRef);event_refs.append(eventRef)
                    journal.append({**event,'eventOrdinal':n,'occurrenceRef':eventRef})
                extra.append({**occurrence,'occurrenceRef':occurrenceRef,'eventOccurrenceRefs':event_refs})
                effects.append({'invocationOrdinal':2+h,'relationRef':template['relationRef'],'occurrenceRef':occurrenceRef,'journal':journal})
            outcome={**b['outcome'],'releaseOutcome':a['outcome'],
                     'clearExpressionCount':sum(e.get('operation')=='vector clear' for x in effects[1:] for e in x['journal'])}
            full=t==ctx['k']
            driver=full and ctx['finalDriverTailPremise']==PROVED
            parentPrefixRef=digest({'parentScopeRef':r['scopeRef'],'parentJointRelationRef':chain['jointRelationRef'],
                                    'methodClock':2,'orderedJournalRef':digest(effects[:2])})
            prefixRef=digest({'scopeRef':sid,'worldRef':worldRef,'parentJointRelationRef':chain['jointRelationRef'],
                              'additionalOccurrences':[o['occurrenceRef'] for o in extra],
                              'orderedJournalRef':digest(effects),'outcome':outcome,'methodClock':2+t}) if jointly_bound else None
            methodRef=digest({'scopeRef':sid,'prefixRef':prefixRef,'horizon':METHOD}) if full else None
            driverRef=digest({'scopeRef':sid,'prefixRef':prefixRef,'horizon':DRIVER,
                              'driverTailPremise':ctx['finalDriverTailPremise'],
                              'tailAnchorRefs':[anchors[x] for x in ANCHOR_NAMES['finalDriverTail']]}) if driver else None
            def upper(target):return {'kind':'EXACT_CONDITIONAL_REQUESTED_TARGET' if target else 'OPEN',
                                      'carrierClosed':target is not None,**({'rows':[target]} if target else {})}
            row={**point,'pointRef':pointRef,'status':'CONDITIONAL_PAIR_WITH_SUFFIX_PREFIX','boundWorldRef':worldRef,'boundWorld':world,
                 'worldBindingAuthority':'DECLARED_CONDITIONAL_SAME_WORLD' if jointly_bound else 'UNQUALIFIED_PROPOSED_WORLD',
                 'parentJointRelationRef':chain['jointRelationRef'],'parentPairReturn':b['outcome']['value'],
                 'parentMiddleStateRef':a['afterStateRef'],'finalStateRef':f,
                 'localTemplateRef':template['relationRef'],'knownMethodPrefixClock':2+t,
                 'fullMethodRequestedClock':2+ctx['k'] if full else None,
                 'fullDriverRequestedClock':2+ctx['k'] if driver else None,
                 'parentPrefixRef':parentPrefixRef,'conditionalPrefixRminus':[prefixRef] if prefixRef else [],'fullMethodResponseRminus':[methodRef] if methodRef else [],
                 'fullDriverResponseRminus':[driverRef] if driverRef else [],'fullMethodTargetRef':methodRef,
                 'fullDriverTargetRef':driverRef,'fullMethodResponseRplus':upper(methodRef),
                 'fullDriverResponseRplus':upper(driverRef),'additionalOccurrences':extra,
                 'knownPrefixOutcome':outcome,'knownOrderedJournalRef':digest(effects)}
            details[pointRef]={'before':states[s]['state'],'params':{'slot':i},'outcome':outcome,
                               'afterPrefix':{'middle':states[a['afterStateRef']]['state'],'final':states[f]['state'],
                                              'journal':effects,'completedClock':2+t}}
            groups['TRUE_PAIR' if b['outcome']['value'] else 'FALSE_PAIR']+=1
        rows.append(row)
    need(groups=={'TRUE_PAIR':160,'FALSE_PAIR':192,'OPEN_ORIGINAL_PAIR':152}
         and len(rows)==504 and len({x['pointRef'] for x in rows})==504,'WAVE_REPEAT_SOURCE_ROSTER')
    relation={'format':'sbs.wave-archive-repeat-suffix-conditional-relation/1','scope':scope,'scopeRef':sid,
              'sourceRef':digest({'parentSourceRef':r['sourceRef'],'archivedCaller':CALLER}),'semanticRef':semantic,'qualificationRef':qual,
              'parentIdentity':parent,'sourceContext':ctx,'carrierRef':digest(r['carrier']),
              'sourceRoster':{'parentPointCount':504,'qualifiedOriginalPairs':352,'originalUnofferedOpen':152,
                              'localTemplates':128,'localFinalValues':114,'completePointCatalogue':True,
                              'allPairReturnClassesRetained':True,'sourcePolicyFiltered':False},
              'sourceRows':rows,'counts':dict(groups),'freshConditionalEventOccurrences':len(occurrences),
              'RminusActual':[],'RplusActual':{'kind':'OPEN','carrierClosed':False},
              'newActualRows':0,'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeAuthorized':False}
    return relation,states,details


def requirement(req,k):
    need(shape(req,('format','goal','clock','observation','prefixFilter','where','slots','forbidden','horizon'))
         and req['format']==REQ and req['goal'] in (ATTEMPT,REQUIRED) and req['clock']==CLOCK
         and req['observation']==OBS and req['prefixFilter']=='PAIR_RETURN_TRUE'
         and req['horizon'] in (METHOD,DRIVER),'WAVE_REPEAT_REQUIREMENT')
    # Reuse existing predicate validation and slot menu only, not old goals.
    pair.requirement({'format':'sbs.assessment-wave-pair-requirement/1','goal':pair.CONTINUE,'clock':CLOCK,
                      'observation':pair.OBS,'role':'shape-only validation','where':req['where'],'slots':req['slots'],
                      'forbidden':req['forbidden'],'additionalCollects':k})
    return req


def assess(req,r,states,details):
    ctx=r['sourceContext'];requirement(req,ctx['k'])
    rows=[];counts=Counter();bad=[];gaps=[];not_selected=0
    driver=req['horizon']==DRIVER
    for p in r['sourceRows']:
        before=states[p['stateRef']]['state'];params={'slot':p['slot']}
        if p['slot'] not in req['slots']:not_selected+=1;continue
        take,why=evaluate(req['where'],{'before':before,'params':params})
        if take is False:not_selected+=1;continue
        row={'pointRef':p['pointRef'],'parentPointRef':p['parentPointRef'],'stateRef':p['stateRef'],'before':before,'params':params,
             'requestedTarget':{'horizon':req['horizon'],'completedClock':None},'knownCompletedPrefix':None,
             'terminalPredicateEvaluated':False,'actualProbeAuthorized':False}
        if take is None:
            row.update(classification='UNKNOWN_SELECTION',reason=why);gaps.append(row)
        elif p['status']=='OPEN_ORIGINAL_UNOFFERED_PAIR':
            row.update(classification='OUTSIDE_ENTERED_DOMAIN',reason='original pair not offered; underlying source remains OPEN')
        else:
            row['knownCompletedPrefix']={'methodClock':p['knownMethodPrefixClock'],'outcome':p['knownPrefixOutcome'],
                                         'cumulativeClearExpressionCount':p['knownPrefixOutcome']['clearExpressionCount'],
                                         'parentPrefixRef':p['parentPrefixRef'],
                                         'conditionalPrefixRef':p['conditionalPrefixRminus'][0] if p['conditionalPrefixRminus'] else None,
                                         'orderedJournalRef':p['knownOrderedJournalRef']}
            row['requestedTarget'].update(methodComplete=p['fullMethodRequestedClock'] is not None,
                                          driverIterationComplete=p['fullDriverRequestedClock'] is not None)
            if not p['parentPairReturn']:
                row.update(classification='OUTSIDE_SUCCESS_FILTER',reason='original pair false; source relation retained')
                # The source qualifies false-pair suffixes too, but this
                # requirement only enters after success; report old prefix 2.
                original=details[p['pointRef']]['afterPrefix']['journal'][:2]
                row['knownCompletedPrefix']={'methodClock':2,'parentJointRelationRef':p['parentJointRelationRef'],'orderedJournalRef':digest(original),
                      'cumulativeClearExpressionCount':sum(e.get('operation')=='vector clear' for e in original[1]['journal'])}
                row['requestedTarget'].update(methodComplete=None,driverIterationComplete=None)
            else:
                clock=p['fullDriverRequestedClock'] if driver else p['fullMethodRequestedClock']
                row['requestedTarget']['completedClock']=clock
                row['requestedTarget']['targetRef']=p['fullDriverTargetRef'] if driver else p['fullMethodTargetRef']
                row['firstOperationalGap']=ctx['firstOperationalGap'] or (ctx['finalDriverTailGap'] if driver else None)
                if req['goal']==REQUIRED and ctx['capacity']['requiredPositionCapacityFails']:
                    row.update(classification='MISSING_REQUIRED_POSITION_CAPACITY',capacityWitness=ctx['capacity'],
                               qualification='CONDITIONAL_ARITHMETIC_POSITION_REFUTATION_NOT_ACTUAL_METHOD_FAILURE')
                    bad.append(row)
                elif clock is None:
                    row.update(classification='OPEN_CONTINUATION',reason='requested terminal horizon not qualified');gaps.append(row)
                else:
                    x,why=evaluate(req['forbidden'],details[p['pointRef']])
                    row.update(classification='UNKNOWN_OBSERVATION' if x is None else 'BAD' if x else 'PASS',
                               terminalPredicateEvaluated=True,reason=why)
                    if x is True:
                        row['qualification']='CONDITIONAL_COMPLETED_REQUESTED_TARGET_WITNESS';bad.append(row)
                    elif x is None:gaps.append(row)
        rows.append(row);counts[row['classification']]+=1
    need(len(rows)+not_selected==504,'WAVE_REPEAT_SELECTION_COVERAGE')
    domain=len(rows)-counts['UNKNOWN_SELECTION']-counts['OUTSIDE_ENTERED_DOMAIN']-counts['OUTSIDE_SUCCESS_FILTER']
    complete=counts['PASS']+counts['BAD']+counts['UNKNOWN_OBSERVATION']
    status='UNSAT' if bad else 'UNKNOWN' if gaps or domain<=0 else 'SAT'
    return {'primaryStatus':status,'classified':rows,'counts':dict(counts),'selectedPoints':len(rows),
            'notSelectedPoints':not_selected,'declaredDomain':domain,'nonemptyDeclaredDomain':domain>0,
            'allDeclaredCompletionsQualified':domain>0 and not counts['UNKNOWN_SELECTION'] and complete==domain,
            'qualifiedRequestedCompletionCount':complete,'witnessCount':len(bad),'knownBadPointRefs':sorted(x['pointRef'] for x in bad),
            'knownBadWitnesses':bad[:2],'frontierPointRefs':[x['pointRef'] for x in gaps],
            'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False}

"""Goal-relative readout on one already checked, fixed Wave retained-owner pair carrier.

No new source/transition authority. Existing monitor semantics; new evaluation path
is not the native Stage73 proof checker. No original monitor invocation per point
on the projected path.
"""
from collections import Counter, defaultdict
from dataclasses import dataclass
from src.assessment import wave_chain_roster as native
from src.feedback.monitor import evaluate
from src.feedback.runtime import canonical,digest
from src.obligation.machine import need

# Native monitor syntax aliases to exact typed projected scalar fields.
SCALARS={
 ('before','readers'):'n', ('params','slot'):'i',
 ('afterPrefix','middle','readers'):'m', ('afterPrefix','final','readers'):'m',
 ('outcome','value'):'ret', ('outcome','kind'):'kind', ('outcome','type'):'type',
 ('outcome','releaseOutcome','kind'):'releaseKind',
 ('outcome','releaseOutcome','type'):'releaseType',
 ('outcome','releaseOutcome','oldFixtureMarker'):'releaseMarker',
 ('outcome','clearExpressionCount'):'clear',
 ('afterPrefix','completedClock'):'clock',
}
EMPTYNESS={
 ('before','retired'):'b',
 ('afterPrefix','middle','retired'):'b',
 ('afterPrefix','final','retired'):'finalB',
}

class RefinementRequired(ValueError):
    def __init__(self,phase,path):
        self.phase=phase;self.path=path
        super().__init__(f'{phase}: projection cannot qualify {path!r}')

@dataclass
class Certified:
    states: dict
    points: dict
    keys: dict
    cells: dict
    certificate: dict


def _values(key):
    o,b,e,i=key[:4]
    n=int(e)+int(o!=e)
    v={'n':n,'b':b,'i':i}
    if e:
        v.update(m=n-1, ret=(not b or o),kind='RETURN',type='bool',
                 releaseKind='VOID_COMPLETION',releaseType='void',releaseMarker=None,
                 clear=int(o),clock=2,finalB=b and not o)
    if len(key)==5:v['refinedMatch']=key[4]
    return v


def certify(relation):
    """Independent complete point cover and factorization for exact read roles.
    Roster source closure belongs to existing native admission. No requirement
    predicate is evaluated here. Reject drift, unknown row/clock or formula mismatch.
    """
    states,points=native._ports(relation)
    keys={};cells=defaultdict(list)
    for key,(a,chain) in points.items():
        s,i=key;state=states[s]['state'];n=state['readers']
        need(type(n)is int and n in (0,1,2) and type(i)is int and i in (0,1)
             and len(state['slots'])==2 and all(type(x)is str and x in ('X','N','A','B') for x in state['slots'])
             and type(state['retired'])is list and n==sum(x!='X' for x in state['slots'])
             and a['oldStateIndex']==states[s]['oldStateIndex'],'PROJECTION_CARRIER')
        b=bool(state['retired']);e=state['slots'][i]!='X';o=n==1
        k=(o,b,e,i);v=_values(k)
        need(v['n']==n and a['offer']['offered'] is e and (chain is not None)==e,'PROJECTION_OFFER')
        if chain:
            ar,co,j=(chain[x] for x in ('release','collect','bridge'))
            mid=states[ar['afterStateRef']]['state'];final=states[co['afterStateRef']]['state']
            need(type(mid['retired'])is list and type(final['retired'])is list
                 and type(mid['readers'])is int and type(final['readers'])is int
                 and mid['readers']==final['readers']==v['m']
                 and bool(mid['retired']) is b and bool(final['retired']) is v['finalB']
                 and co['outcome']=={'kind':v['kind'],'type':v['type'],'value':v['ret']}
                 and ar['outcome']=={'kind':v['releaseKind'],'type':v['releaseType'],'oldFixtureMarker':v['releaseMarker']}
                 and sum(z.get('operation')=='vector clear' for z in co['journal'])==v['clear']
                 and j['completedClock']==v['clock'],'PROJECTION_PORT_FACTOR')
        keys[key]=k;cells[k].append(key)
    need(len(cells)==16 and len({(o,b,e) for o,b,e,i in cells})==8 and sum(map(len,cells.values()))==504,'PROJECTION_CELL_COVER')
    # PointRef is not collapsed or synthesized. Exact total disjoint point membership.
    roster=[]
    for k,ks in sorted(cells.items()):
        roster.append({'key':list(k),'weight':len(ks),
                       'pointRefs':[points[x][0]['pointRef'] for x in ks]})
    need(len({ref for row in roster for ref in row['pointRefs']})==504,'PROJECTION_MEMBER_ID')
    body={'format':'wave.fixed-goal-relative-carrier/1','relationRef':digest(relation),
          'scopeRef':relation['scopeRef'],'qualificationRef':relation['qualificationRef'],
          'ownerRef':relation['ownerRef'],'epochRef':relation['epochRef'],
          'clock':native.CLOCK,'observation':native.OBS,'keys':['o','b','e','slot'],
          'members':roster,'points':504,'states':252,'offered':352,'open':152,
          'scalarRoles':[[list(p),v] for p,v in SCALARS.items()],
          'retiredEmptyComparisonRoles':[[list(p),v] for p,v in EMPTYNESS.items()],
          'actualRuntime':'UNKNOWN','newActualRows':0,'repeatedSeam':'OPEN'}
    return Certified(states,points,keys,dict(cells),{**body,'seal':digest(body)})


def compile_monitor(expr,phase):
    """Strict typed role substitution, never constructs fake arrays/objects.
    Conservatively require support for every syntactic operand of entered expr.
    Native ordered AND / eager arrays still govern transformed execution.
    """
    paths=[]
    def go(e):
        op,*args=e
        if op=='lit':return e
        if op in ('eq','ne'):
            for arg,other in ((args[0],args[1]),(args[1],args[0])):
                if arg[0]=='read' and tuple(arg[1:]) in EMPTYNESS and other==['lit',[]]:
                    p=tuple(arg[1:]);f=EMPTYNESS[p]
                    if phase=='where' and p[0]!='before':raise RefinementRequired(phase,p)
                    paths.append({'path':list(p),'scalar':f,'proof':'EXACT_EMPTYNESS_LITERAL'})
                    # Retired is a qualified list; equality to [] iff nonempty=false.
                    q=['read','params',f];l=['lit',False]
                    return [op,q,l] if arg is args[0] else [op,l,q]
        if op=='read':
            p=tuple(args);f=SCALARS.get(p)
            if f is None or phase=='where' and p[0] not in ('before','params'):
                raise RefinementRequired(phase,p)
            paths.append({'path':list(p),'scalar':f,'proof':'EXACT_TYPED_SCALAR'})
            return ['read','params',f]
        return [op,*map(go,args)]
    transformed=go(expr)
    return transformed,tuple(sorted({p['scalar'] for p in paths})),paths


def _decision_groups(keys,expr,phase):
    return _group_compiled(keys,*compile_monitor(expr,phase),phase)


def _group_compiled(keys,trans,deps,paths,phase):
    groups=defaultdict(list)
    for k in keys:
        values=_values(k)
        # All qualified read roles in this phase must have an assigned scalar.
        need(all(d in values for d in deps),'PROJECTION_PHASE_READ')
        signature=canonical([values[d] for d in deps])
        groups[signature].append(k)
    values={};audit=[]
    for ks in groups.values():
        first=_values(ks[0]);env={'params':{d:first[d] for d in deps}}
        result=evaluate(trans,env)
        for k in ks:values[k]=result
        audit.append({'arguments':env['params'],'cellKeys':[list(k) for k in ks],
                      'value':result[0],'reason':result[1]})
    return values,{'phase':phase,'qualifiedReads':paths,'projectedScalars':list(deps),
                   'rewrittenMonitor':trans,'inputCells':len(keys),'monitorCalls':len(audit),
                   'argumentClasses':audit}


def calculate(req,cert):
    """Evaluate each certified argument signature once, then weight classes."""
    native.requirement(req)
    keys=[k for k in cert.cells if k[3] in req['slots']]
    where,wa=_decision_groups(keys,req['where'],'where')
    complete=[k for k in keys if where[k][0] is True and k[2] and req['goal']!=native.CONTINUE]
    # If no qualified target is entered, the forbidden expression is not read
    # by the original owner either. This is not arbitrary future-read permission.
    forbidden,fa=_decision_groups(complete,req['forbidden'],'forbidden') if complete else ({},
            {'phase':'forbidden','notEvaluated':'NO_ENTERED_TARGET_COMPLETION','inputCells':0,'monitorCalls':0})
    return _finalize(req,cert,where,wa,forbidden,fa)


def _finalize(req,cert,where,wa,forbidden,fa):
    labels={};counts=Counter()
    for k,ks in cert.cells.items():
        goal=req['goal']
        if k not in where or where[k][0] is False:label=('NOT_SELECTED',None,None,None)
        elif where[k][0] is None:label=('UNKNOWN_SELECTION',where[k][1],None,None)
        elif not k[2]:
            c={native.ADMITTED:'OUTSIDE_ENTERED_DOMAIN',native.CONTINUE:'OUTSIDE_ENTERED_DOMAIN',
               native.REQUIRED:'MISSING_REQUIRED_OFFER',native.ATTEMPTS:'OPEN_SOURCE'}[goal]
            label=(c,'verified declared fixture guard is false; underlying reset/throw behavior remains OPEN',None,None)
        elif goal==native.CONTINUE:
            label=('OPEN_CONTINUATION','collect-exit to fresh collect-entry seam not qualified',None,2) if _values(k)['ret'] else ('OUTSIDE_SUCCESS_FILTER',None,None,2)
        else:
            val,reason=forbidden[k]
            label=('UNKNOWN_OBSERVATION' if val is None else 'BAD' if val else 'PASS',reason,2,None)
        labels[k]=label;counts[label[0]]+=len(ks)
    need(sum(counts.values())==504,'PROJECTION_WEIGHT_COVER')
    return labels,{'format':'wave.fixed-goal-relative-readout/1','carrierCertificateRef':cert.certificate['seal'],
                   'requirementRef':digest(req),'selector':wa,'forbidden':fa,'weightedCounts':dict(counts),
                   'classifications':[{'key':list(k),'result':list(v),'weight':len(cert.cells[k])} for k,v in sorted(labels.items())],
                   'route':'CERTIFIED_GOAL_RELATIVE_SCALAR_PROJECTION','actualRuntime':'UNKNOWN',
                   'newActualRows':0,'repeatedSeam':'OPEN'}


def expand(req,cert,labels):
    """Recover *original* exact evidence in native point roster order.
    No projected representative substituted for state, journal, ref or gap.
    No monitor evaluation, no new source authority, no invented transition.
    """
    classified=[];gaps=[];bad=[];counts=Counter();not_selected=0
    for key,(p,chain) in cert.points.items():
        s,i=key;label,why,clock,prefixClock=labels[cert.keys[key]]
        if label=='NOT_SELECTED':not_selected+=1;continue
        before=cert.states[s]['state'];base={'pointRef':p['pointRef'],'stateRef':s,
             'oldStateIndex':cert.states[s]['oldStateIndex'],'before':before,'params':{'slot':i},'offer':p['offer']}
        def unresolved(kind,reason,**extra):
            return {**base,'classification':kind,'reason':reason,'completedClock':None,'outcome':None,
                    'actualProbeAuthorized':False,**extra}
        if label=='UNKNOWN_SELECTION':
            row=unresolved(label,why);gaps.append({**row,'kind':'MONITOR_SELECTION_READ_GAP'})
        elif chain is None:
            row=unresolved(label,why)
            if label=='MISSING_REQUIRED_OFFER':bad.append({**row,'qualification':'EXACT_DECLARED_MISSING_OFFER_NOT_COMPLETED_SOURCE_WITNESS'})
            elif label=='OPEN_SOURCE':gaps.append({**row,'kind':'OPEN_SOURCE'})
        else:
            a,b=chain['release'],chain['collect']
            effects=[{'invocationOrdinal':1,'relationRef':a['relationRef'],'journal':a['journal']},
                     {'invocationOrdinal':2,'relationRef':b['relationRef'],'journal':b['journal']}]
            outcome={**b['outcome'],'releaseOutcome':a['outcome'],
                     'clearExpressionCount':sum(e.get('operation')=='vector clear' for e in b['journal'])}
            prefix={'completedClock':2,'jointRelationRef':chain['jointRelationRef'],
                    'releaseRelationRef':a['relationRef'],'collectRelationRef':b['relationRef'],
                    'middleStateRef':a['afterStateRef'],'finalStateRef':b['afterStateRef'],
                    'outcome':outcome,'orderedJournalRef':digest(effects)}
            if label=='OUTSIDE_SUCCESS_FILTER':row={**base,'classification':label,'knownCompletedPrefix':prefix}
            elif label=='OPEN_CONTINUATION':
                row=unresolved(label,why,knownCompletedPrefix=prefix,nextRequestedOrdinal=3,
                    remainingCollects=req['additionalCollects'],predicateEvaluated=False)
                gaps.append({**row,'kind':'UNQUALIFIED_COLLECT_CONTINUATION'})
            else:
                row={**base,**prefix,'classification':label,'reason':why}
                if label=='BAD':bad.append({**row,'qualification':'CONDITIONAL_TWO_COMPLETION_SOURCE_WITNESS'})
                elif label=='UNKNOWN_OBSERVATION':gaps.append({**row,'kind':'MONITOR_READ_GAP','actualProbeAuthorized':False})
        need(row.get('completedClock')==clock and row.get('knownCompletedPrefix',{}).get('completedClock')==prefixClock,'PROJECTION_CLOCK_EXPANSION')
        counts[label]+=1;classified.append(row)
    selected=len(classified)
    need(selected+not_selected==504,'PROJECTION_EXPANSION_COVER')
    domain=selected-counts['UNKNOWN_SELECTION']-counts['OUTSIDE_ENTERED_DOMAIN']-counts['OUTSIDE_SUCCESS_FILTER']
    status='UNSAT' if bad else 'UNKNOWN' if gaps or domain<=0 else 'SAT'
    complete=counts['PASS']+counts['BAD']+counts['UNKNOWN_OBSERVATION']
    return {'primaryStatus':status,'classified':classified,'counts':dict(counts),'selectedPoints':selected,
            'notSelectedPoints':not_selected,'nonemptyDeclaredDomain':domain>0,
            'allDeclaredCompletionsQualified':domain>0 and not counts['UNKNOWN_SELECTION'] and complete==domain,
            'qualifiedRequestedCompletionCount':complete,'witnessCount':len(bad),'knownBadWitnesses':bad[:2],
            'knownBadPointRefs':sorted(x['pointRef'] for x in bad),'frontier':gaps,
            'actualRuntime':'UNKNOWN','actualProbeExecuted':False}

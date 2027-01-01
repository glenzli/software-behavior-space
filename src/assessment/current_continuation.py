"""Fixed current TS intra-invocation continuation consumer, not a source qualifier.

Only the independently rechecked existing raw source receipt can construct
ports. The selected source occurrence and clock are distinct from a terminal
method boundary. No cross-version, external invocation or actual authority.
"""
from collections import Counter
from pathlib import Path
from ..feedback.runtime import canonical,digest,files,sha
from ..obligation.machine import need
from ..certificate_dag import dag
from . import continuation as c,current_registry as registry,roster,typescript_calls as tc

FORMAT='sbs.assessment-current-continuation/1'
PROOF='sbs.assessment-current-continuation-proof/1'
PROVIDER='TYPESCRIPT_CURRENT_RAW_CALL'
OWNER='src/assessment/current_continuation.py'
DESCRIPTOR='src/assessment/providers/'+PROVIDER+'.json'
CONTRACT={'id':'TS_IS_SELECTION_TOOL_HELPER_ENTRY_TO_OUTER_RETURN_V1','H':1,'clockOrigin':0,
          'observation':roster.OBS,'prefixClockKind':'QUALIFIED_LOCAL_SOURCE_EVENT_ORDINAL_NOT_OUTER_ACTION_CLOCK',
          'scope':'CONDITIONAL_WITHIN_ONE_ISOLATED_OUTER_INVOCATION_NO_ACTUAL_RUNTIME',
          'target':'ORIGINAL_ISOLATED_OUTER_TYPED_RETURN','targetClockKind':roster.CLOCK}
LIMIT=4_194_304


def request_shape(request):
    need(type(request) is dict and set(request)=={'format','provider','qualificationRequest','requirement','continuationContract'}
         and request['format']==FORMAT and request['provider']==PROVIDER
         and canonical(request['continuationContract'])==canonical(CONTRACT),'CURRENT_CONTINUATION_REQUEST')
    return roster.requirement(request['requirement'])


def selected():
    from . import raw_ts as owner
    need(registry.select(PROVIDER) is owner and owner.PROVIDER==PROVIDER and owner.ENTRY=='isSelectionTool' and owner.SOURCE=='src/ui/tools.ts',
         'CURRENT_CONTINUATION_PROVIDER')
    return owner


def bound_root(workspace):
    need(type(workspace) is str and bool(workspace.strip()),'CURRENT_CONTINUATION_WORKSPACE')
    root=Path(workspace).expanduser().resolve(strict=True)
    need(root.is_dir(),'CURRENT_CONTINUATION_WORKSPACE')
    return str(root)


def root_binding(root,source_file):
    # root is the exact string produced by bound_root. Do not resolve it again
    # to derive identity independently of the bytes read through that root.
    return digest({'resolvedWorkspace':root,'relativeSourceFile':source_file})


def tool_pins(owner):
    return {**owner.tools(),**files(OWNER,DESCRIPTOR,'src/assessment/continuation.py',
            'src/certificate_dag/ports.py','src/certificate_dag/dag.py','src/certificate_dag/__init__.py',
            'src/assessment/current_reissue.py')}


def role(r):
    """Admit one specific direct, same-source cut role; no AST evaluator."""
    tree=r['frontend']['tree'];a=r['anchors']
    need(type(tree) is dict and tree['kind']=='function' and tree['name']=='isSelectionTool'
         and tree['entry']=='entry' and tree['param']=='root.param' and tree['returnAnchor']=='root.return'
         and tree['body']['kind']=='or' and tree['body']['anchor']=='root.expr','CURRENT_CONTINUATION_ROOT_ROLE')
    body=tree['body'];call=body['right']
    need(call['kind']=='call' and call['anchor']=='root.expr.R' and call['argument']=='root.expr.R.arg'
         and call['callee']=='root.expr.R.callee','CURRENT_CONTINUATION_CALL_ROLE')
    helper=call['helper']
    need(helper['kind']=='function' and helper['name']=='isImageSelectionTool'
         and helper['entry']=='root.expr.R.call.entry' and helper['param']=='root.expr.R.call.param'
         and helper['returnAnchor']=='root.expr.R.call.return','CURRENT_CONTINUATION_HELPER_ROLE')
    # No competing, nested or unrecognized call shape. Current raw qualifier
    # already resolved every primitive and branch; these are structural roles.
    def no_call(e):
        need(type(e) is dict and e['kind'] in ('eq','or'),'CURRENT_CONTINUATION_OTHER_CALL')
        if e['kind']=='or':no_call(e['left']);no_call(e['right'])
    no_call(body['left']);no_call(helper['body'])
    analysis=r['frontend']['analysis']
    need(set(analysis['isolatedFunctions'])=={tree['name'],helper['name']}
         and analysis['externalEffects']==[] and analysis['receiver'] is None and r['frontend']['ok'] is True,
         'CURRENT_CONTINUATION_ISOLATION')
    keys={'call':call['anchor'],'callee':call['callee'],'argument':call['argument'],'definition':helper['entry'],
          'helperParam':helper['param'],'helperReturn':helper['returnAnchor'],'rootParam':tree['param'],
          'outerReturn':tree['returnAnchor']}
    for k in keys.values():need(a[k]['sourceSHA']==r['request']['source']['sha256'],'CURRENT_CONTINUATION_ANCHOR_SOURCE')
    return {'anchors':{k:a[v]['ref'] for k,v in keys.items()},'anchorRoles':keys,'calleeName':helper['name'],
            'qualifiedTreeRef':digest(tree),'sourceClosureRef':analysis['sourceClosure']}


def ordered_occurrences(row,cut_role,source_branch,all_anchors):
    """Verify selected occurrence/exit seam using the checked source ledger.
    Helper return does not complete the outer call. N is independently closed.
    """
    journal=row['journal'];anchors=cut_role['anchors'];params=row['params'];x=params['tool']
    need(row['entry']['kind']=='DECLARED_DIRECT_CALL' and row['entry']['clock']==roster.CLOCK
         and row['entry']['occurrence']=='one arbitrary isolated invocation, not a physical event ID'
         and row['exit']=={'kind':'RETURN_TO_CALLER','completedBoundary':True},'CURRENT_CONTINUATION_EXIT')
    # Independent provider branch roster and journal have the same ordered
    # semantic occurrences; no inference from endpoint equality or count.
    events=source_branch['events']
    need(len(journal)==len(events) and all(j['kind']==e['kind'] and j['anchor']==all_anchors[e['anchor']]['ref']
         and ('value' not in e or canonical(j['value'])==canonical(e['value'])) for j,e in zip(journal,events)),
         'CURRENT_CONTINUATION_BRANCH_JOURNAL')
    enters=[i for i,j in enumerate(journal) if j['kind']=='LOCAL_CALL_ENTER']
    returns=[i for i,j in enumerate(journal) if j['kind']=='LOCAL_CALL_RETURN']
    exits=[i for i,j in enumerate(journal) if j['kind']=='RETURN']
    outer=journal[-1];first=journal[0];outcome=row['outcome']
    need(exits==[len(journal)-1] and outer['anchor']==anchors['outerReturn']
         and outcome=={'kind':'RETURN','type':'bool','value':outer['value']} and outer['type']=='bool'
         and type(outer['value']) is bool and first=={'kind':'PARAMETER_BOUND','actor':'declared-outer-caller',
         'anchor':anchors['rootParam'],'input':x,'type':'EXACT_PRIMITIVE_JS_STRING'},'CURRENT_CONTINUATION_OUTER_RETURN')
    if not enters and not returns:
        need(not any(j['kind']=='PARAMETER_BOUND' for j in journal[1:]),'CURRENT_CONTINUATION_NO_CUT_JOURNAL')
        return {'disposition':'QUALIFIED_NO_SELECTED_CUT','cutEventOrdinal':None,'localReturnEventOrdinal':None,
                'outerReturnEventOrdinal':len(journal),'knownPrefixEventOrdinal':len(journal)}
    need(len(enters)==len(returns)==1,'CURRENT_CONTINUATION_MULTIPLE_CALLS')
    i,k=enters[0],returns[0]
    need(0<i<i+1<k==len(journal)-2 and journal[i]=={
          'kind':'LOCAL_CALL_ENTER','anchor':anchors['call'],'callee':cut_role['calleeName'],
          'argument':x,'argumentSource':anchors['argument'],'calleeSource':anchors['callee'],
          'definition':anchors['definition'],'clock':'inside outer declared invocation; not an environment step'}
         and journal[i+1]=={'kind':'PARAMETER_BOUND','actor':'same-isolated-invocation','anchor':anchors['helperParam'],
                            'input':x,'type':'EXACT_PRIMITIVE_JS_STRING'},'CURRENT_CONTINUATION_CALL_SEAM')
    local=journal[k]
    need(local['anchor']==anchors['helperReturn'] and local['type']=='bool' and type(local['value']) is bool
         and local['completedOuterBoundary'] is False and local['value'] is outer['value']
         and [j for j in journal if j['kind']=='PARAMETER_BOUND']==[first,journal[i+1]],'CURRENT_CONTINUATION_LOCAL_RETURN')
    return {'disposition':'CUT_REACHED','cutEventOrdinal':i+1,'localReturnEventOrdinal':k+1,
            'outerReturnEventOrdinal':len(journal),'knownPrefixEventOrdinal':i+1}


def member(scope,row,typed,cut_role,source_branches,all_anchors):
    context={'sourceScopeRef':scope['scopeRef'],'currentScopeRef':digest(scope),'pointRef':row['pointRef'],
             'sourceRef':scope['sourceRef'],'qualificationRef':scope['qualificationRef'],
             'actorRef':scope['actorRef'],'actionRef':scope['actionRef'],'params':row['params'],
             'relationRef':typed['relationRef'],'journalRef':typed['journalRef'],'branch':typed['branch'],
             'roleRef':digest(cut_role),'occurrenceAuthority':'ONE_CONDITIONAL_ISOLATED_INVOCATION_NOT_PHYSICAL_ID'}
    context_ref=digest(context);member_ref=digest({'contextRef':context_ref,'role':CONTRACT['id']})
    ids={'memberRef':member_ref,'contextRef':context_ref}
    if typed['status']=='OPEN':
        ordinals={'disposition':'OPEN_BEFORE_CUT','cutEventOrdinal':None,'localReturnEventOrdinal':None,
                  'outerReturnEventOrdinal':None,'knownPrefixEventOrdinal':None}
        boundary=digest({'contextRef':context_ref,'kind':'TYPED_UNQUALIFIED_SOURCE_GAP_NOT_SELECTED_CUT',
                         'reason':typed['reason']})
        meta={**ids,'pointRef':row['pointRef'],'context':context,'disposition':ordinals['disposition'],'cutRef':boundary}
        gaps=[{'reason':typed['reason'],'cutRef':boundary}]
        inputs={'meta':c.known('STATUS',scope,meta),'prefix':c.absent('PREFIX',scope),
                'candidate':c.absent('ROW',scope),'transport':c.absent('ROW',scope),'lower':c.absent('WITNESS',scope),
                'gaps':c.known('GAPS',scope,gaps)}
        return inputs,{**ordinals,'selectedCutRef':None,'boundaryRef':boundary,'outcome':None,'sourceCarrierClosed':False,
                       'typedSourceRowRef':None,'journalRef':None,'params':row['params']}
    ordinals=ordered_occurrences(row,cut_role,source_branches[row['branch']],all_anchors)
    j=row['journal'];prefix_n=ordinals['knownPrefixEventOrdinal'];cut=ordinals['cutEventOrdinal']
    boundary=digest({'contextRef':context_ref,'kind':'SELECTED_HELPER_ENTER' if cut else 'DIRECT_OUTER_TERMINAL_BOUNDARY_NOT_SELECTED_CUT',
                     'eventOrdinal':prefix_n,'event':j[prefix_n-1],'orderedPrefixRef':digest(j[:prefix_n])})
    target=digest({'contextRef':context_ref,'outerReturnOrdinal':len(j),'outerReturn':j[-1],
                   'exit':row['exit'],'outcome':row['outcome'],'journalRef':typed['journalRef']})
    transport=digest({'contextRef':context_ref,'sourceBoundaryRef':boundary,'qualifiedTargetRef':target,
                      'sourceRowRef':row['relationRef'],'sameInvocationOrderedTapeRef':typed['journalRef'],
                      'cutContractRef':digest(CONTRACT)})
    witness=digest({'contextRef':context_ref,'sameQualifiedRow':row['relationRef'],'boundaryRef':boundary,
                    'targetRef':target,'transportRef':transport,'completeOrderedJournalRef':typed['journalRef']})
    meta={**ids,'context':context,'pointRef':row['pointRef'],'disposition':ordinals['disposition'],'cutRef':boundary}
    prefix={**ids,'prefixRef':boundary,'knownCutClock':cut,'knownPrefixClock':prefix_n,'clockKind':scope['prefixClockKind']}
    candidate={**ids,'targetRef':target,'targetClock':1,'phase':scope['targetPhase'],'clockKind':scope['clockKind'],
               'observation':{'params':row['params'],'outcome':row['outcome']}}
    seam={**ids,'kind':'SAME_CONTEXT_CONTINUATION' if cut else 'DIRECT_NO_CUT_TARGET','transportRef':transport,
          'sourceCutRef':boundary,'targetRef':target,'clockKind':scope['clockKind'],'qualifiedUpper':True}
    lower={**ids,'sourceCutRef':boundary,'targetRef':target,'transportRef':transport,'witnessRef':witness}
    inputs={'meta':c.known('STATUS',scope,meta),'prefix':c.known('PREFIX',scope,prefix),
            'candidate':c.known('ROW',scope,candidate),'transport':c.known('ROW',scope,seam),
            'lower':c.known('WITNESS',scope,lower),'gaps':c.known('GAPS',scope,[])}
    return inputs,{**ordinals,'selectedCutRef':boundary if cut else None,'boundaryRef':boundary,'outcome':row['outcome'],
                   'sourceCarrierClosed':True,'typedSourceRowRef':row['relationRef'],'journalRef':typed['journalRef'],'params':row['params']}


def checked_member(scope,inputs,detail,demand):
    """One fixed small native DAG per admitted member, cold on each scope.
    Persist receipt/node refs; verifier regenerates full port DAG independently.
    """
    kinds=(('meta','STATUS'),('prefix','PREFIX'),('candidate','ROW'),('transport','ROW'),('lower','WITNESS'),('gaps','GAPS'))
    exports=(('status','STATUS'),('prefix','PREFIX'),('target','ROW'),('lower','WITNESS'),('gaps','GAPS'))
    p=dag.primitive({**inputs,'demand':demand},{'scopeRef':digest(scope),'bindingRef':digest(detail)})
    rules=(dag.Rule('qualify',tuple(('source',n,k) for n,k in kinds),exports,c.qualify),
           dag.Rule('readout',tuple(('qualify',n,k) for n,k in exports)+(('source','demand','ROW'),),(('readout','ROW'),),c.readout))
    checked=dag.issue({'scopeRef':digest(scope),'memberRef':inputs['meta']['value']['memberRef']},{'source':p},rules)
    return checked.records['readout']['ports']['readout'],{'primitiveRef':p['ref'],
           'receiptRef':digest(checked.receipt),'rulebookRef':checked.rulebook,
           'qualifyNodeRef':checked.records['qualify']['ref'],'readoutNodeRef':checked.records['readout']['ref']}


def build(scope,r,rr,req):
    typed=rr['rows'];rows=r['rows'];expected=rr['declaredPoints']
    need(0<len(expected)<=256 and [x['params'] for x in typed]==[x['params'] for x in rows]==expected
         and len({p['pointRef'] for p in rows})==len(rows) and all(all(p[k]==scope[k] for k in tc.IDENTITY if k!='semanticRef') for p in rows),
         'CURRENT_CONTINUATION_ROSTER')
    # Fully OPEN raw source cannot establish the helper role. Still disclose
    # all original points and exact source reason; no cut or completed prefix.
    cut_role=role(r) if any(x['status']!='OPEN' for x in typed) else None
    branches={b['id']:b for b in r['controlCoverage']['sourceRoster']['branches']}
    need(len(branches)==len(r['controlCoverage']['sourceRoster']['branches']),'CURRENT_CONTINUATION_BRANCH_IDS')
    demand=c.known('ROW',scope,{'goals':{req['goal']:req['forbidden']},'targetPhase':scope['targetPhase'],'clockKind':scope['clockKind']})
    reports=[];ledger=[];by={}
    for row,t in zip(rows,typed):
        need(t['pointRef']==row['pointRef'] and (t['status']=='OPEN' or t['branch'] in branches),'CURRENT_CONTINUATION_POINT_BINDING')
        inputs,detail=member(scope,row,t,cut_role,branches,r['anchors'])
        readout,dep=checked_member(scope,inputs,detail,demand);v=readout['value']
        by[row['pointRef']]=[v['memberRef']];reports.append(readout)
        ledger.append({**detail,**v,'dagDependency':dep})
    coverage=c.known('COVERAGE',scope,{'pointMembers':by,'sourceRosterClosed':rr['semanticRosterClosed']})
    result=c.aggregate(coverage,demand,*reports)['result']['value'];g=result['goals'][req['goal']]
    return {'goal':req['goal'],'primaryStatus':g['status'],'counts':dict(Counter(x['labels'][req['goal']]['classification'] for x in ledger)),
            'dispositions':dict(Counter(x['disposition'] for x in ledger)),'members':ledger,'result':result,
            'coverageRef':digest(coverage),'demandRef':digest(demand),'cutRole':cut_role,
            'sourceRosterClosed':rr['semanticRosterClosed'],'semanticBranchRosterRef':digest(r['controlCoverage']),
            'declaredPoints':expected,'newActualRows':0,'actualRuntime':'UNKNOWN','actualCompletionClock':None}


def issue(workspace,request,receipt_path):
    req=request_shape(request);q=request['qualificationRequest'];owner=selected();pins=tool_pins(owner)
    root=bound_root(workspace);binding=root_binding(root,owner.SOURCE)
    h=owner.checked_current(root,q,receipt_path,owner.tools());r=h.relation;rr=tc.ingest(r,[])
    scope={**{k:r[k] for k in tc.IDENTITY},'provider':PROVIDER,'scopeKind':'FINITE_CURRENT_TS_LOCAL_CONTINUATION',
           'sourceFile':owner.SOURCE,'sourceSHA':h.source_sha,'sourceRequestRef':digest(q),'workspaceBinding':binding,
           'qualificationReceiptSHA':h.receipt_sha,'qualificationReceiptSeal':h.receipt['seal'],'qualificationReceiptRef':digest(h.receipt),
           'descriptorSHA':pins[DESCRIPTOR],'toolsRef':digest(pins),'independentRequirementRef':digest(req),
           'continuationContractRef':digest(CONTRACT),'targetPhase':CONTRACT['target'],'clockKind':roster.CLOCK,
           'prefixClockKind':CONTRACT['prefixClockKind'],'H':1,'clockOrigin':0,'observation':req['observation'],
           'authorityScope':r['authority'],'actualRuntime':'UNKNOWN','mayPromoteLive':False}
    report=build(scope,r,rr,req)
    need(sha(owner.snapshot(root))==h.source_sha and sha(owner.bounded(Path(receipt_path),2_097_152))==h.receipt_sha
         and selected() is owner and tool_pins(owner)==pins and bound_root(workspace)==root,
         'CURRENT_CONTINUATION_INPUT_DRIFT')
    body={'format':PROOF,'request':request,'typedScope':scope,'tools':pins,'qualifierCheck':h.native_check,
          'sourceQualification':h.receipt,'report':report,'qualificationRechecksInThisIssue':1,
          'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False}
    proof={**body,'seal':digest(body)}
    need(len(canonical(proof).encode('utf-8'))+1<=LIMIT,'CURRENT_CONTINUATION_PROOF_LIMIT')
    return proof


def summary(p):
    return {'format':'sbs.assessment-current-continuation-report/1','checked':True,'seal':p['seal'],
            'typedScope':p['typedScope'],'report':p['report'],'proofRef':digest(p),
            'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False}


def check(workspace,request,receipt_path,candidate):
    need(type(candidate) is dict and candidate.get('format')==PROOF and canonical(candidate.get('request'))==canonical(request)
         and candidate.get('seal')==digest({k:v for k,v in candidate.items() if k!='seal'}),'CURRENT_CONTINUATION_PROOF_SCOPE')
    expected=issue(workspace,request,receipt_path)
    need(canonical(candidate)==canonical(expected),'CURRENT_CONTINUATION_PROOF_REPLAY')
    return summary(expected)

"""Checked Stage54 TypeScript single-call adapter to the Stage52 roster consumer.

The source qualifier exclusively owns the parser, declared domain and ordered
branch semantics. This adapter only binds its checked result and typed ports.
"""
import json,subprocess
from ..feedback.runtime import ROOT,canonical,digest,files,sha
from ..obligation.machine import need
from scripts.evaluate import documents
from . import roster,qualified_calls

PROVIDER='ARCHIVED_TYPESCRIPT_QUALIFICATION'
CASE_IDS=('paint-selection','paint-mixed-carrier','paint-dom-unsupported')
PROOF='experiments/typescript-qualification/receipts/proof.json'
CHECKER='scripts/typescript_qualification.mjs'
PROOF_SHA='e7a018673ec2d13f1cfa445a77ad3aa70606ab8cd07a12ee05a42fd16b9d0124'
PROOF_SEAL='e41d77ee0dcd50047e7aff9281fc0793f68c23aa4a64b06aeb416a7742e5498e'
IDENTITY=qualified_calls.IDENTITY
CONTRACT='ISOLATED_ES2022_EXACT_PRIMITIVE_STRING_OR_NULL_CALL_V1'
PARAM='EXACT_PRIMITIVE_JS_STRING_OR_NULL'


def tools(p):
    old={**p['tools'],**p['sourcePins'],**p['archivePins']}
    need(files(*old)==old,'TS_CALL_PROVIDER_PINS')
    return {**old,**files(PROOF,'experiments/typescript-qualification/request.json',
          'src/assessment/typescript_calls.py','src/assessment/roster.py','src/assessment/qualified_calls.py',
          'src/assessment/__init__.py','scripts/evaluate.py','src/feedback/runtime.py','src/feedback/monitor.py',
          'src/feedback/__init__.py','src/obligation/machine.py','src/obligation/__init__.py',
          'experiments/observation-certificates/python-vertical-slice/theory/pins.py',
          'experiments/observation-certificates/python-vertical-slice/theory/registry.py')}


def load_provider():
    need(sha((ROOT/PROOF).read_bytes())==PROOF_SHA,'TS_CALL_PROVIDER_RECEIPT_PIN')
    p=documents(ROOT/PROOF,2_097_152)
    need(p['seal']==PROOF_SEAL and p['format']=='sbs.typescript-qualification/1','TS_CALL_PROVIDER_RECEIPT_PIN')
    pins=tools(p)
    # Static syntax-only provider replays checked qualification; no source eval.
    call=subprocess.run(['node',str(ROOT/CHECKER),'--check',str(ROOT/PROOF)],cwd=ROOT,
                        capture_output=True,check=False,timeout=15)
    need(call.returncode==0 and 0<len(call.stdout)<=2_097_152,'TS_CALL_PROVIDER_CHECK')
    c=json.loads(call.stdout)
    need(c['checked'] is True and c['seal']==p['seal'] and c['liveRuntime']=='UNKNOWN'
         and c['mayPromoteLive'] is False and p['liveRuntime']=='UNKNOWN' and p['mayPromoteLive'] is False
         and tuple(x['id'] for x in p['relations'])==CASE_IDS,'TS_CALL_PROVIDER_SCOPE')
    need(tools(p)==pins,'TS_CALL_PROVIDER_OR_TOOL_DRIFT')
    return p,c


def bind(request,p,c):
    need(type(request) is dict and set(request)=={'format','source','requirement'}
         and request['format']=='sbs.assessment-completion/1','TS_CALL_ASSESS_REQUEST')
    s=request['source']
    need(type(s) is dict and set(s)=={'provider','case','receiptSHA','receiptSeal',*IDENTITY}
         and s['provider']==PROVIDER and s['case'] in CASE_IDS and s['receiptSHA']==PROOF_SHA
         and s['receiptSeal']==c['seal']==PROOF_SEAL,'TS_CALL_ASSESS_RECEIPT')
    r=next(x['relation'] for x in p['relations'] if x['id']==s['case'])
    need(all(s[k]==r[k] for k in IDENTITY),'TS_CALL_ASSESS_IDENTITY')
    req=roster.requirement(request['requirement'])
    need(r['request']['source']['language']=='TypeScript' and r['scope']['contract']==CONTRACT
         and r['scope']['paramIdentity']['kind']==PARAM and r['scope']['clockKind']==req['clock']
         and r['authority']=='CONDITIONAL_ISOLATED_SOURCE_ONLY' and r['policyFiltered'] is False
         and r['composition']=='NOT_QUALIFIED' and r['actualRuntime']=='UNKNOWN'
         and r['mayPromoteLive'] is False,'TS_CALL_ASSESS_SCOPE')
    return r


def ingest(r,historical):
    """Call only after the fixed source provider verified this exact relation."""
    caller=r['request']['caller'];name=caller['parameter'];values=caller['values'];scope=r['scope']
    c=r['controlCoverage'];rows=r['rows'];src=c['sourceRoster']
    need(scope['contract']==caller['contract']==CONTRACT and scope['paramIdentity']['kind']==PARAM
         and scope['paramIdentity']['name']==name and canonical(scope['paramIdentity']['values'])==canonical(values)
         and all(type(v) is str or v is None for v in values) and scope['clockKind']==roster.CLOCK
         and not scope['persistentStateProjection'],'TS_CALL_INPUT_ROSTER')
    kind=c['kind'];closed=kind=='EXACT_CONDITIONAL_AST_PATH_ROSTER_ON_DECLARED_DOMAIN'
    partial=kind=='PARTIAL_CONDITIONAL_AST_PATH_ROSTER'
    need(closed or partial or kind=='OPEN_NO_COMPLETE_QUALIFICATION','TS_CALL_ROSTER_KIND')
    all_anchors=list(dict.fromkeys(a['ref'] for a in r['anchors'].values()))
    # Distinct AST roles may deliberately refer to identical exact source spans.
    covered={};known={p['pointRef'] for p in rows if p['status']=='QUALIFIED_CONDITIONAL_EXACT'}
    if closed or partial:
        need(src['completeness']=='EXACT_CONDITIONAL_AST_PATH_ROSTER','TS_CALL_PATH_ROSTER')
        for b in c['branches']:
            refs=b['pointRefs']
            need((refs and b['status']=='QUALIFIED_ALL_MATCHING_DECLARED_POINTS') or
                 (not refs and b['status']=='NO_POINTS_IN_EXACT_DECLARED_DOMAIN_NOT_GLOBAL_UNREACHABILITY'),
                 'TS_CALL_PATH_POINT_SCOPE')
            for p in refs:
                need(p not in covered,'TS_CALL_OVERLAPPING_PATH_POINTS');covered[p]=b
        need(set(covered)==known and ((closed and len(known)==len(rows)) or (partial and 0<len(known)<len(rows))),
             'TS_CALL_PATH_COVERAGE')
    else:
        need(not known and src['completeness']=='OPEN_NO_SEMANTIC_ROSTER','TS_CALL_OPEN_ROSTER')
    observed={h['pointRef']:h for h in historical}
    need(len(observed)==len(historical) and set(observed)<=known,'TS_CALL_HISTORICAL_SCOPE')
    out=[]
    for p in rows:
        base={**{k:p[k] for k in IDENTITY if k!='semanticRef'},'pointRef':p['pointRef'],'params':p['params']}
        plus=p['Rplus'];b=covered.get(p['pointRef'])
        if p['status']=='QUALIFIED_CONDITIONAL_EXACT':
            v=p['outcome']
            need(b is not None and type(p['params'][name]) is str and p['branch']==b['id']
                 and b['exitKind']==p['exit']['kind']=='RETURN_TO_CALLER' and p['exit']['completedBoundary'] is True
                 and v['kind']=='RETURN' and v['type']=='bool' and type(v['value']) is bool and v['value'] is b['returnValue']
                 and plus['carrierClosed'] is True and plus['kind']=='EXACT_ONLY_ON_DECLARED_CONDITIONAL_POINT'
                 and p['Rminus']==plus['rows']==[p['relationRef']] and p['journal']
                 and all(j['anchor'] in all_anchors for j in p['journal']),'TS_CALL_COMPLETION_PORT')
            h=observed.get(p['pointRef'])
            need(h is None or (h['relationRef']==p['relationRef'] and h['outcome']==v),'TS_CALL_HISTORICAL_SCOPE')
            out.append({**base,'status':'EXACT_CONDITIONAL_COMPLETION','branch':p['branch'],
                        'outcome':v,'completedClock':1,'relationRef':p['relationRef'],'journalRef':digest(p['journal']),
                        'sourceAnchors':[j['anchor'] for j in p['journal']],
                        'evidenceClass':h['qualification'] if h is not None else 'CONDITIONAL_SOURCE_ONLY',
                        'historicalEvidence':None if h is None else h['evidence']})
        else:
            need(b is None and p['status']=='UNKNOWN' and plus['kind']=='OPEN' and plus['carrierClosed'] is False
                 and p['Rminus']==[] and all(p[k] is None for k in ('after','outcome','exit','journal')),'TS_CALL_OPEN_PORT')
            out.append({**base,'status':'OPEN','outcome':None,'completedClock':None,'reason':p['reason'],
                        'relationRef':None,'journalRef':None,'branch':None,'sourceAnchors':all_anchors,
                        'evidenceClass':'UNQUALIFIED_OPEN','historicalEvidence':None})
    return {**{k:r[k] for k in IDENTITY},'clock':scope['clockKind'],'policyFiltered':r['policyFiltered'],
            'composition':r['composition'],'actualRuntime':r['actualRuntime'],'mayPromoteLive':r['mayPromoteLive'],
            'declaredPoints':[{name:v} for v in values],'semanticRosterClosed':closed,
            'sourceRosterAnchors':all_anchors,'rows':out}


def issue(request):
    p,c=load_provider();pins=tools(p);r=bind(request,p,c)
    history=p['historical']['rows'] if request['source']['case']==CASE_IDS[0] else []
    rr=ingest(r,history);req=request['requirement'];q=roster.assess(req,rr);status=q['primaryStatus']
    # Same four-object report contract; no rewrite of the Python source owner.
    src={**{k:r[k] for k in IDENTITY},'case':request['source']['case'],'stage':None,'provider':PROVIDER,
         'providerReceiptSeal':p['seal'],'providerReceiptSHA':PROOF_SHA,'sourceSHA':r['request']['source']['sha256'],
         'sourceScope':r['scope'],'authority':r['authority'],'outsideCarrier':r['outsideCarrier'],
         'unfilteredRows':len(r['rows']),'knownRows':sum(x['status']=='EXACT_CONDITIONAL_COMPLETION' for x in rr['rows']),
         'unknownRows':sum(x['status']=='OPEN' for x in rr['rows']),'declaredInputRoster':rr['declaredPoints'],
         'semanticBranchRoster':r['controlCoverage'],'semanticRosterClosed':rr['semanticRosterClosed'],
         'sourceAnchors':r['anchors'],'policyFiltered':False,
         'actualSourceAdequacy':'CONDITIONAL_ISOLATED_SOURCE_ONLY','liveRuntime':'UNKNOWN'}
    step={'sourceRelation':src,'monitor':{'independentRequirementRef':digest(req),
              'goal':req['goal'],'predicate':req['forbidden'],'clock':req['clock'],'observation':req['observation'],
              'classifications':q['classified'],'counts':q['counts']},
          'abstraction':{'route':'IDENTITY_ON_DECLARED_SINGLE_INVOCATION_POINTS','policyFiltered':False,
                         'analysisStateNotRuntimeReadAuthority':True,'composition':'NOT_QUALIFIED'},
          'certificate':{'primaryGoal':req['goal'],'primaryStatus':status,'nativeProviderChecked':True,
                         'nonemptyDeclaredDomain':q['nonemptyDeclaredDomain'],
                         'allDeclaredCompletionsQualified':q['allDeclaredCompletionsQualified'],
                         'knownBadWitnesses':q['qualifiedBadWitnesses'],'multiInvocationHorizon':q['multiInvocationHorizon'],
                         'actualRuntime':'UNKNOWN','mayPromoteLive':False},
          'gapPlan':{'primaryStatus':status,'candidatePoints':q['frontier'],'unknownDoesNotConsumeCompletionClock':True,
                     'actualProbeExecuted':False,'completeAlternativeProbeSearchClaim':False}}
    report={'format':'sbs.assessment-report/1','sourceRequestRef':digest(request['source']),
            'independentRequirementRef':digest(req),'primaryGoal':req['goal'],'primaryStatus':status,
            'stopReason':{'SAT':'PRIMARY_PROVED_ON_DECLARED_SINGLE_CALLS','UNSAT':'PRIMARY_REFUTED_ON_DECLARED_SINGLE_CALLS',
                          'UNKNOWN':'UNKNOWN_SOURCE_OR_MONITOR_GAP'}[status],
            'stages':[step],'rebind':None,'approvedArchiveStages':[],'admittedStages':[],
            'sourceAcquisitionMode':'CHECKED_QUALIFICATION_RECEIPT_ONLY','actualProbeExecuted':False,
            'actualRuntime':'UNKNOWN','mayPromoteLive':False,
            'unproved':['live module and external caller adequacy or control/observation authority',
                        'composition, repeated calls, runtime type checks and wall time',
                        'unqualified outside caller carrier, exceptions and OPEN source tails',
                        'effects or properties outside the chosen exit-only observation']}
    need(tools(p)==pins,'TS_CALL_PROVIDER_OR_TOOL_DRIFT')
    body={'format':'sbs.assessment-ts-completion-proof/1','request':request,'tools':pins,'providerReceiptSeal':p['seal'],
          'providerChecked':c['checked'],'roster':rr,'report':report,'liveRuntime':'UNKNOWN','mayPromoteLive':False}
    return {**body,'seal':digest(body)}


def check(request,candidate):
    need(type(candidate) is dict and candidate.get('seal')==digest({k:v for k,v in candidate.items() if k!='seal'}),
         'TS_CALL_PROOF_SEAL')
    expected=issue(request)
    need(canonical(expected)==canonical(candidate),'TS_CALL_PROOF_REPLAY')
    return summary(expected)


summary=qualified_calls.summary

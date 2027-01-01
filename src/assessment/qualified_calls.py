"""The first source-qualification ingress to the assessment report contract.

Static, reviewed provider; never accept a caller supplied verifier or evidence
status. The provider owns source/guard/branch/ordered-event rederivation.
"""
import subprocess
from ..feedback.runtime import ROOT,canonical,digest,files,sha
from ..obligation.machine import need
from scripts.evaluate import documents
from . import roster

PROVIDER='ARCHIVED_PYTHON_QUALIFICATION'
PROOF='experiments/python-qualification/receipts/proof.json'
CHECKER='scripts/python_qualification.mjs'
PROOF_SHA='76c36fbf1bb2d8a6be2264dcb8cc71a9dc0daa56dc8cc9eee37112fab1252efc'
PROOF_SEAL='18440f5a27f8887302a2761eb6424ca0abbb2d63feebaad1fd6e8e18dd313721'
CASE_IDS=('shadow-orientation','shadow-matrix-unsupported')
IDENTITY=('sourceRef','scopeRef','semanticRef','qualificationRef','actorRef','actionRef')


def load_provider():
    need(sha((ROOT/PROOF).read_bytes())==PROOF_SHA,'CALL_PROVIDER_RECEIPT_PIN')
    proof=documents(ROOT/PROOF,1_048_576)
    need(proof['seal']==PROOF_SEAL,'CALL_PROVIDER_RECEIPT_PIN')
    pins=tools(proof)
    # Fixed path and command, no caller-supplied source verifier or app run.
    # This program replays the provider's static AST qualification, not source execution.
    p=subprocess.run(['node',str(ROOT/CHECKER),'--check',str(ROOT/PROOF)],cwd=ROOT,
                     capture_output=True,check=False,timeout=15)
    need(p.returncode==0 and 0<len(p.stdout)<=1_048_576,'CALL_PROVIDER_CHECK')
    import json
    c=json.loads(p.stdout)
    need(c['checked'] is True and c['seal']==proof['seal'] and c['liveRuntime']=='UNKNOWN'
         and c['mayPromoteLive'] is False and proof['liveRuntime']=='UNKNOWN'
         and proof['mayPromoteLive'] is False,'CALL_PROVIDER_SCOPE')
    need(tuple(x['id'] for x in proof['relations'])==CASE_IDS,'CALL_PROVIDER_CASES')
    need(tools(proof)==pins,'CALL_PROVIDER_OR_TOOL_DRIFT')
    return proof,c


def bind(request,proof,checked):
    need(type(request) is dict and set(request)=={'format','source','requirement'}
         and request['format']=='sbs.assessment-completion/1','CALL_ASSESS_REQUEST')
    s=request['source']
    need(type(s) is dict and set(s)=={'provider','case','receiptSHA','receiptSeal',*IDENTITY}
         and s['provider']==PROVIDER and s['case'] in CASE_IDS and s['receiptSeal']==checked['seal']
         and s['receiptSHA']==PROOF_SHA,'CALL_ASSESS_RECEIPT')
    r=next(x['relation'] for x in proof['relations'] if x['id']==s['case'])
    need(all(s[k]==r[k] for k in IDENTITY),'CALL_ASSESS_IDENTITY')
    req=roster.requirement(request['requirement'])
    need(r['scope']['clockKind']==req['clock'] and r['authority']=='CONDITIONAL_ISOLATED_SOURCE_ONLY'
         and r['policyFiltered'] is False and r['composition']=='NOT_QUALIFIED'
         and r['actualRuntime']=='UNKNOWN' and r['mayPromoteLive'] is False,'CALL_ASSESS_SCOPE')
    return r


def ingest(relation,historical):
    """Only call for a relation extracted from the successfully checked receipt."""
    r=relation;caller=r['request']['caller'];c=r['controlCoverage'];points=r['rows']
    scope=r['scope'];name=caller['parameter'];values=caller['values']
    need(scope['paramIdentity']['name']==name and canonical(scope['paramIdentity']['values'])==canonical(values)
         and scope['clockKind']==roster.CLOCK and not scope['persistentStateProjection'],'CALL_INPUT_ROSTER')
    closed=c['kind']=='EXACT_CONDITIONAL_AST_BRANCH_ROSTER_ON_DECLARED_DOMAIN'
    need(closed or c['kind']=='OPEN_NO_COMPLETE_QUALIFICATION','CALL_ROSTER_KIND')
    src=c['sourceRoster'];all_anchors=[a['ref'] for a in r['anchors'].values()]
    need(len(set(all_anchors))==len(all_anchors),'CALL_ANCHOR_PORT')
    covered={}
    if closed:
        need(src['completeness']=='EXACT_CONDITIONAL_AST_TEMPLATE_ROSTER','CALL_BRANCH_ROSTER')
        for b in c['branches']:
            need(b['status']=='QUALIFIED_ALL_MATCHING_DECLARED_POINTS','CALL_BRANCH_COVERAGE')
            for p in b['pointRefs']:
                need(p not in covered,'CALL_OVERLAPPING_BRANCH_POINTS')
                covered[p]=b
        need(set(covered)=={x['pointRef'] for x in points},'CALL_INCOMPLETE_BRANCH_POINTS')
    else:
        need(src['completeness']=='OPEN_NO_SEMANTIC_ROSTER','CALL_OPEN_ROSTER')
    observed={h['pointRef']:h for h in historical}
    need(len(observed)==len(historical) and set(observed)<={p['pointRef'] for p in points},'CALL_HISTORICAL_PORT')
    out=[]
    for p in points:
        base={**{k:p[k] for k in IDENTITY if k!='semanticRef'},
              'pointRef':p['pointRef'],'params':p['params']}
        plus=p['Rplus']
        if p['status']=='QUALIFIED_CONDITIONAL_EXACT':
            b=covered.get(p['pointRef'])
            need(closed and b is not None and p['branch']==b['id']
                 and b['exitKind']==p['exit']['kind'] and p['exit']['completedBoundary'] is True
                 and plus['carrierClosed'] is True and plus['kind']=='EXACT_ONLY_ON_DECLARED_CONDITIONAL_POINT'
                 and p['Rminus']==plus['rows']==[p['relationRef']]
                 and ((p['outcome']['kind']=='RETURN' and p['exit']['kind']=='RETURN_TO_CALLER')
                      or (p['outcome']['kind']=='RAISE' and p['exit']['kind']=='RAISE_TO_CALLER'))
                 and p['journal'] and all(j['anchor'] in all_anchors for j in p['journal']),'CALL_COMPLETION_PORT')
            h=observed.get(p['pointRef'])
            need(h is None or h['relationRef']==p['relationRef'],'CALL_HISTORICAL_SCOPE')
            out.append({**base,'status':'EXACT_CONDITIONAL_COMPLETION','branch':p['branch'],
                        'evidenceClass':h['qualification'] if h is not None else 'CONDITIONAL_SOURCE_ONLY',
                        'historicalEvidence':None if h is None else h['evidence'],
                        'outcome':p['outcome'],'completedClock':1,'relationRef':p['relationRef'],
                        'journalRef':digest(p['journal']),'sourceAnchors':[j['anchor'] for j in p['journal']]})
        else:
            need(p['status']=='UNKNOWN' and plus['kind']=='OPEN' and plus['carrierClosed'] is False
                 and p['Rminus']==[] and all(p[k] is None for k in ('after','outcome','exit','journal')),
                 'CALL_OPEN_PORT')
            out.append({**base,'status':'OPEN','outcome':None,'completedClock':None,'reason':p['reason'],
                        'relationRef':None,'journalRef':None,'branch':None,'sourceAnchors':all_anchors,
                        'evidenceClass':'UNQUALIFIED_OPEN','historicalEvidence':None})
    return {**{k:r[k] for k in IDENTITY},'clock':scope['clockKind'],'policyFiltered':r['policyFiltered'],
            'composition':r['composition'],'actualRuntime':r['actualRuntime'],'mayPromoteLive':r['mayPromoteLive'],
            'declaredPoints':[{name:v} for v in values],'semanticRosterClosed':closed,
            'sourceRosterAnchors':all_anchors,'rows':out}


def tools(proof):
    old={**proof['tools'],**proof['sourcePins'],**proof['archivePins']}
    need(files(*old)==old,'CALL_PROVIDER_PINS')
    return {**old,**files(PROOF,'experiments/python-qualification/request.json',
            'scripts/assess_call.py','scripts/evaluate.py','src/assessment/roster.py',
            'src/assessment/qualified_calls.py','src/assessment/__init__.py','src/feedback/runtime.py','src/feedback/monitor.py',
            'src/feedback/__init__.py','src/obligation/__init__.py',
            'experiments/observation-certificates/python-vertical-slice/theory/pins.py',
            'experiments/observation-certificates/python-vertical-slice/theory/registry.py',
            'src/obligation/machine.py')}


def issue(request):
    proof,verified=load_provider();pins=tools(proof)
    r=bind(request,proof,verified);history=proof['historical']['rows'] if request['source']['case']==CASE_IDS[0] else []
    rr=ingest(r,history);req=request['requirement']
    q=roster.assess(req,rr);status=q['primaryStatus']
    src={**{k:r[k] for k in IDENTITY},'case':request['source']['case'],'stage':None,
         'provider':PROVIDER,'providerReceiptSeal':proof['seal'],'providerReceiptSHA':request['source']['receiptSHA'],
         'sourceSHA':r['request']['source']['sha256'],'sourceScope':r['scope'],'authority':r['authority'],
         'unfilteredRows':len(r['rows']),'knownRows':sum(x['status']=='EXACT_CONDITIONAL_COMPLETION' for x in rr['rows']),
         'unknownRows':sum(x['status']=='OPEN' for x in rr['rows']),
         'declaredInputRoster':rr['declaredPoints'],'semanticBranchRoster':r['controlCoverage'],
         'semanticRosterClosed':rr['semanticRosterClosed'],'sourceAnchors':r['anchors'],'policyFiltered':False,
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
            'unproved':['live module and caller adequacy or control/observation authority',
                        'composition, repeated calls and wall time','unqualified OPEN source tails and outside caller domain',
                        'effects or properties outside the chosen exit-only observation']}
    need(tools(proof)==pins,'CALL_PROVIDER_OR_TOOL_DRIFT')
    body={'format':'sbs.assessment-completion-proof/1','request':request,'tools':pins,
          'providerReceiptSeal':proof['seal'],'providerChecked':verified['checked'],'roster':rr,
          'report':report,'liveRuntime':'UNKNOWN','mayPromoteLive':False}
    return {**body,'seal':digest(body)}


def check(request,candidate):
    need(type(candidate) is dict and candidate.get('seal')==digest({k:v for k,v in candidate.items() if k!='seal'}),
         'CALL_PROOF_SEAL')
    expected=issue(request)
    need(canonical(expected)==canonical(candidate),'CALL_PROOF_REPLAY')
    return summary(expected)


def summary(proof):
    return {'checked':True,'seal':proof['seal'],**proof['report']}

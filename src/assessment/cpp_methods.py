"""Stage58 archived C++ source-qualification consumer; no current Clang/app."""
import json,subprocess
from ..feedback.runtime import ROOT,canonical,digest,files,sha
from ..obligation.machine import need
from scripts.evaluate import documents
from . import method_roster as roster,qualified_calls

PROVIDER='ARCHIVED_CPP_QUALIFICATION'
CASE_IDS=('wave-collect-six-cells','wave-collect-mixed-carrier','wave-publish-unsupported')
PROOF='experiments/cpp-qualification/receipts/proof.json'
CHECKER='scripts/cpp_qualification.mjs'
PROOF_SHA='69c315c0f3ab255c2655096927fd89600737091e0ce343039030adbbaa269bcb'
PROOF_SEAL='dc9fa2d9c6ff84a24c44331850b0e4f9608a455528275dba6a336c3b11f9a235'
STAGE38='experiments/state-erasure/receipts/proof.json'
IDENTITY=qualified_calls.IDENTITY
CONTRACT='WAVE_FIXED_SERIAL_OWNER_TWO_READER_THREE_PUBLISH_FUEL_PROJECTED_METHOD_V1'
AUTHORITY='CONDITIONAL_ARCHIVED_FIXTURE_PROJECTED_SOURCE_ONLY'
EFFECT='SOURCE_CONDITIONAL_ORDERED_PROJECTED_EFFECTS_NOT_HISTORICAL_OBSERVATION'


def tools(p):
    # Stage58's archivePins include raw decompressed digests. The checked
    # Stage38 receipt binds actual file paths and compressed + raw hashes.
    need(sha((ROOT/STAGE38).read_bytes())==p['pins'][STAGE38],'CPP_METHOD_STAGE38_PIN')
    a=documents(ROOT/STAGE38,262_144)
    old={**p['tools'],**p['pins'],**a['tools']['owner'],**a['tools']['native'],
         **{'experiments/state-erasure/archive/'+n:h for n,h in a['inputs'].items()}}
    need(files(*old)==old,'CPP_METHOD_PROVIDER_PINS')
    return {**old,**files(PROOF,'experiments/cpp-qualification/request.json','src/assessment/cpp_methods.py',
           'src/assessment/method_roster.py','src/assessment/qualified_calls.py','src/assessment/__init__.py',
           'scripts/evaluate.py','src/feedback/runtime.py','src/feedback/monitor.py','src/feedback/__init__.py',
           'src/obligation/machine.py','src/obligation/__init__.py',
           'experiments/observation-certificates/python-vertical-slice/theory/pins.py',
           'experiments/observation-certificates/python-vertical-slice/theory/registry.py')}


def load_provider():
    need(sha((ROOT/PROOF).read_bytes())==PROOF_SHA,'CPP_METHOD_RECEIPT_PIN')
    p=documents(ROOT/PROOF,1_048_576);need(p['format']=='sbs.cpp-qualification/1' and p['seal']==PROOF_SEAL,'CPP_METHOD_RECEIPT_PIN')
    pins=tools(p)
    call=subprocess.run(['node',str(ROOT/CHECKER),'--check',str(ROOT/PROOF)],cwd=ROOT,capture_output=True,check=False,timeout=15)
    need(call.returncode==0 and 0<len(call.stdout)<=1_048_576,'CPP_METHOD_PROVIDER_CHECK')
    c=json.loads(call.stdout)
    need(c['checked'] is True and c['seal']==PROOF_SEAL and c['liveRuntime']=='UNKNOWN' and c['mayPromoteLive'] is False
         and p['liveRuntime']=='UNKNOWN' and p['mayPromoteLive'] is False and tuple(x['id'] for x in p['relations'])==CASE_IDS,
         'CPP_METHOD_PROVIDER_SCOPE')
    need(tools(p)==pins,'CPP_METHOD_PROVIDER_OR_TOOL_DRIFT')
    return p,c


def bind(request,p,c):
    need(type(request) is dict and set(request)=={'format','source','requirement'} and request['format']=='sbs.assessment-method/1','CPP_METHOD_REQUEST')
    s=request['source']
    need(type(s) is dict and set(s)=={'provider','case','receiptSHA','receiptSeal',*IDENTITY}
         and s['provider']==PROVIDER and s['case'] in CASE_IDS and s['receiptSHA']==PROOF_SHA and
         s['receiptSeal']==c['seal']==PROOF_SEAL,'CPP_METHOD_SOURCE_RECEIPT')
    r=next(x['relation'] for x in p['relations'] if x['id']==s['case']);req=roster.requirement(request['requirement'])
    need(all(s[k]==r[k] for k in IDENTITY) and r['scope']['contract']==CONTRACT and r['scope']['clockKind']==req['clock']
         and r['request']['source']['language']=='C++' and r['authority']==AUTHORITY and r['policyFiltered'] is False
         and r['composition']=='NOT_QUALIFIED' and r['actualRuntime']=='UNKNOWN' and r['mayPromoteLive'] is False,'CPP_METHOD_SCOPE')
    return r


def ingest(r,historical):
    caller=r['request']['caller'];scope=r['scope'];points=caller['points'];c=r['controlCoverage'];rows=r['rows'];src=c['sourceRoster']
    need(caller['contract']==scope['contract']==CONTRACT and canonical(points)==canonical(scope['declaredPoints'])
         and scope['clockKind']==roster.CLOCK,'CPP_METHOD_INPUT_ROSTER')
    kind=c['kind'];closed=kind=='EXACT_CONDITIONAL_AST_BRANCH_ROSTER_ON_DECLARED_DOMAIN';partial=kind=='PARTIAL_CONDITIONAL_AST_BRANCH_ROSTER'
    need(closed or partial or kind=='OPEN_NO_COMPLETE_QUALIFICATION','CPP_METHOD_ROSTER_KIND')
    anchors=list(dict.fromkeys(a['ref'] for a in r['anchors'].values()))
    covered={};known={p['pointRef'] for p in rows if p['status']=='QUALIFIED_CONDITIONAL_EXACT'}
    if closed or partial:
        need(src['completeness']=='EXACT_NARROW_ARCHIVED_AST_BRANCH_ROSTER','CPP_METHOD_BRANCH_ROSTER')
        for b in c['branches']:
            refs=b['pointRefs']
            need((refs and b['status']=='QUALIFIED_ALL_MATCHING_DECLARED_POINTS') or
                 (not refs and b['status']=='NO_POINTS_IN_EXACT_DECLARED_DOMAIN_NOT_GLOBAL_UNREACHABILITY'),'CPP_METHOD_BRANCH_SCOPE')
            for p in refs:
                need(p not in covered,'CPP_METHOD_OVERLAP');covered[p]=b
        need(set(covered)==known and ((closed and len(known)==len(rows)) or (partial and 0<len(known)<len(rows))),
             'CPP_METHOD_BRANCH_COVERAGE')
    else:need(not known and src['completeness']=='OPEN_SYNTAX_ONLY_NO_SEMANTIC_ROSTER','CPP_METHOD_OPEN_ROSTER')
    histories={h['pointRef']:h for h in historical}
    need(len(histories)==len(historical) and set(histories)<=known,'CPP_METHOD_HISTORICAL_SCOPE')
    locs={loc['locationRef'] for loc in (r['locations'] or [])};out=[]
    for p in rows:
        base={**{k:p[k] for k in IDENTITY if k!='semanticRef'},'pointRef':p['pointRef'],'before':p['before'],'params':p['params']}
        b=covered.get(p['pointRef']);plus=p['Rplus']
        if p['status']=='QUALIFIED_CONDITIONAL_EXACT':
            need(b is not None and r['request']['entry']=='collectRetired' and p['branch']==b['id']
                 and b['exitKind']==p['exit']['kind']=='RETURN_TO_CALLER' and p['exit']['completedBoundary'] is True
                 and p['outcome']['kind']=='RETURN' and p['outcome']['type']=='bool' and type(p['outcome']['value']) is bool
                 and set(p['before'])==set(p['after'])=={'readerCount','retiredNonempty'}
                 and p['Rminus']==plus['rows']==[p['relationRef']] and plus['carrierClosed'] is True
                 and plus['kind']=='EXACT_ONLY_ON_DECLARED_CONDITIONAL_POINT' and p['journal']
                 and all(j['anchor'] in anchors and (j['access']=='EXIT' or j.get('locationRef') in locs) for j in p['journal']),
                 'CPP_METHOD_COMPLETION_PORT')
            h=histories.get(p['pointRef'])
            need(h is None or (h['relationRef']==p['relationRef'] and h['before']==p['before']
                               and h['after']==p['after'] and h['outcome']==p['outcome']),'CPP_METHOD_HISTORICAL_SCOPE')
            out.append({**base,'status':'EXACT_CONDITIONAL_COMPLETION','after':p['after'],'outcome':p['outcome'],
                        'journal':p['journal'],'journalRef':digest(p['journal']),'completedClock':1,'relationRef':p['relationRef'],
                        'branch':p['branch'],'sourceAnchors':[j['anchor'] for j in p['journal']],'priorRow':p['priorRow'],
                        'evidenceClass':h['qualification'] if h is not None else 'CONDITIONAL_SOURCE_ONLY',
                        'effectEvidenceClass':EFFECT,'historicalEvidence':h})
        else:
            need(b is None and p['status']=='UNKNOWN' and plus['kind']=='OPEN' and plus['carrierClosed'] is False
                 and p['Rminus']==[] and all(p[k] is None for k in ('after','outcome','exit','journal')),'CPP_METHOD_OPEN_PORT')
            out.append({**base,'status':'OPEN','after':None,'outcome':None,'journal':None,'journalRef':None,'completedClock':None,
                        'relationRef':None,'branch':None,'reason':p['reason'],'sourceAnchors':anchors,'priorRow':None,
                        'evidenceClass':'UNQUALIFIED_OPEN','effectEvidenceClass':'UNQUALIFIED_OPEN','historicalEvidence':None})
    return {**{k:r[k] for k in IDENTITY},'clock':scope['clockKind'],'policyFiltered':r['policyFiltered'],
            'composition':r['composition'],'actualRuntime':r['actualRuntime'],'mayPromoteLive':r['mayPromoteLive'],
            'declaredPoints':points,'semanticRosterClosed':closed,'sourceRosterAnchors':anchors,'rows':out}


def issue(request):
    p,c=load_provider();pins=tools(p);r=bind(request,p,c)
    history=p['historical']['rows'] if request['source']['case']==CASE_IDS[0] else []
    rr=ingest(r,history);req=request['requirement'];q=roster.assess(req,rr);status=q['primaryStatus']
    src={**{k:r[k] for k in IDENTITY},'case':request['source']['case'],'stage':None,'provider':PROVIDER,
         'providerReceiptSeal':p['seal'],'providerReceiptSHA':PROOF_SHA,'sourceSHA':r['request']['source']['sha256'],
         'sourceScope':r['scope'],'authority':r['authority'],'outsideCarrier':r['outsideCarrier'],'lineage':r['lineage'],
         'unfilteredRows':len(rr['rows']),'knownRows':sum(x['status']=='EXACT_CONDITIONAL_COMPLETION' for x in rr['rows']),
         'unknownRows':sum(x['status']=='OPEN' for x in rr['rows']),'declaredInputRoster':rr['declaredPoints'],
         'semanticBranchRoster':r['controlCoverage'],'semanticRosterClosed':rr['semanticRosterClosed'],
         'sourceAnchors':r['anchors'],'locations':r['locations'],'policyFiltered':False,
         'actualSourceAdequacy':AUTHORITY,'liveRuntime':'UNKNOWN'}
    step={'sourceRelation':src,'monitor':{'independentRequirementRef':digest(req),'goal':req['goal'],'predicate':req['forbidden'],
           'clock':req['clock'],'observation':req['observation'],'outcomeDecoration':'raw outcome plus ordered projected journal',
           'classifications':q['classified'],'counts':q['counts']},
          'abstraction':{'route':'IDENTITY_ON_DECLARED_SINGLE_METHOD_BEFORE_PARAMS_POINTS','policyFiltered':False,
                         'analysisStateNotRuntimeReadAuthority':True,'composition':'NOT_QUALIFIED'},
          'certificate':{'primaryGoal':req['goal'],'primaryStatus':status,'nativeProviderChecked':True,
                         'nonemptyDeclaredDomain':q['nonemptyDeclaredDomain'],'allDeclaredCompletionsQualified':q['allDeclaredCompletionsQualified'],
                         'knownBadWitnesses':q['qualifiedBadWitnesses'],'multiInvocationHorizon':q['multiInvocationHorizon'],
                         'actualRuntime':'UNKNOWN','mayPromoteLive':False},
          'gapPlan':{'primaryStatus':status,'candidatePoints':q['frontier'],'unknownDoesNotConsumeCompletionClock':True,
                     'actualProbeExecuted':False,'completeAlternativeProbeSearchClaim':False}}
    report={'format':'sbs.assessment-report/1','sourceRequestRef':digest(request['source']),'independentRequirementRef':digest(req),
            'primaryGoal':req['goal'],'primaryStatus':status,'stopReason':{'SAT':'PRIMARY_PROVED_ON_DECLARED_SINGLE_METHODS',
            'UNSAT':'PRIMARY_REFUTED_ON_DECLARED_SINGLE_METHODS','UNKNOWN':'UNKNOWN_SOURCE_OR_MONITOR_GAP'}[status],
            'stages':[step],'rebind':None,'approvedArchiveStages':[],'admittedStages':[],
            'sourceAcquisitionMode':'CHECKED_QUALIFICATION_RECEIPT_ONLY','actualProbeExecuted':False,'actualRuntime':'UNKNOWN','mayPromoteLive':False,
            'unproved':['live owner/environment and control/observation authority','method composition, concurrency, physical time and actual inner events',
                        'unrestricted source carrier, destruction, allocation failure and global exceptions','outside projected states and unsupported publish']}
    need(tools(p)==pins,'CPP_METHOD_PROVIDER_OR_TOOL_DRIFT')
    body={'format':'sbs.assessment-method-proof/1','request':request,'tools':pins,'providerReceiptSeal':p['seal'],
          'providerChecked':c['checked'],'roster':rr,'report':report,'liveRuntime':'UNKNOWN','mayPromoteLive':False}
    return {**body,'seal':digest(body)}


def check(request,candidate):
    need(type(candidate) is dict and candidate.get('seal')==digest({k:v for k,v in candidate.items() if k!='seal'}),'CPP_METHOD_PROOF_SEAL')
    expected=issue(request);need(canonical(expected)==canonical(candidate),'CPP_METHOD_PROOF_REPLAY')
    return summary(expected)


summary=qualified_calls.summary

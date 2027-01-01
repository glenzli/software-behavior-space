"""One real raw-current TS qualification bridge, not a general source runner.

The only eligible source entry is Paint's tools.ts/isSelectionTool under the
explicitly supplied workspace. A current independently verified raw receipt
is consumed in-process and cannot be supplied as a trusted boolean.
"""
from dataclasses import dataclass
from pathlib import Path
from tempfile import TemporaryDirectory
import json,subprocess
from ..feedback.runtime import ROOT,canonical,digest,files,sha
from ..obligation.machine import need
from scripts.evaluate import documents
from . import roster,typescript_calls as tc

PROVIDER='TYPESCRIPT_CURRENT_RAW_CALL'
SOURCE='src/ui/tools.ts'
ENTRY='isSelectionTool'
CHECKER='scripts/typescript_qualification.mjs'
# Pin the reviewed qualifier implementation, not the old suite/receipt/source.
QUALIFIER_PINS={
 'scripts/typescript_qualification.mjs':'c807e10036a4419f610b1775658cd392a19896a1f0e1022b5b1f29cdc141f6d9',
 'src/typescript_qualification/admission.mjs':'595b0d7e06b9a76bfa9e70ad39fe74fb75799707930cf335a56561761117cb06',
 'src/typescript_qualification/frontend.mjs':'0e047b09c6218e5d71aa77fbfa2f5e5aff4440197b47dac6baa61fa1a66f8507',
 'src/typescript_qualification/compile.mjs':'2455bae080446aa188865aeac61c5bb17940b9d7e45af55dc502c730855d6963',
 'src/typescript_qualification/archive.mjs':'a38c76854365cb281eb255639ecbdae0a941b9e56774d5d114c770f084edf8a9',
 'src/typescript_qualification/certificate.mjs':'ff2194966e738959031d5df967d54f9556b47bd16643cdd85bfbbe106178ea9e',
 'experiments/compile/ts/adapter.mjs':'05c6ef99344528e82b40fc69622082121142f35d51f966de3ed476c0a6c997c9',
 'src/compile/ir.mjs':'88579aa37087e1ddd178ef6465496ffebe90e9cfb517ac8fd57b8c456d7624b6',
 'src/transfer/challenge.mjs':'106f3ec7da43b766a65e3ff928ec9668c5abbb781c5648454cc2914920229719',
 'src/qualified_cut/admission.mjs':'c6047cfbe870872c1b6d304313508a853f24bab76eefcd940e6b23611748bb8c',
}


def tools():
    need(files(*QUALIFIER_PINS)==QUALIFIER_PINS,'ACTIVE_QUALIFIER_TOOL_DRIFT')
    return {**QUALIFIER_PINS,**files('scripts/sbs_assessment.py','src/assessment/raw_ts.py',
         'src/assessment/typescript_calls.py','src/assessment/roster.py','src/assessment/qualified_calls.py',
         'src/assessment/__init__.py','scripts/evaluate.py','src/feedback/runtime.py','src/feedback/monitor.py',
         'src/feedback/__init__.py','src/obligation/machine.py','src/obligation/__init__.py',
         'experiments/observation-certificates/python-vertical-slice/theory/pins.py',
         'experiments/observation-certificates/python-vertical-slice/theory/registry.py')}


def bounded(path,limit):
    need(path.is_file() and not path.is_symlink() and path.stat().st_size<=limit,'ACTIVE_FILE_LIMIT')
    with path.open('rb') as f:b=f.read(limit+1)
    need(0<len(b)<=limit,'ACTIVE_FILE_LIMIT')
    return b


def snapshot(workspace):
    # Root must be explicit. Only this fixed repo-relative file is read.
    need(type(workspace) is str and workspace.strip(),'ACTIVE_WORKSPACE_REQUIRED')
    base=Path(workspace).expanduser().resolve();p=base/SOURCE
    need(base.is_dir() and p.resolve().is_relative_to(base)
         and not any((base/q).is_symlink() for q in ('src','src/ui',SOURCE)),'ACTIVE_SOURCE_PATH')
    return bounded(p,262144)


def source_request(q,raw):
    need(type(q) is dict and set(q)=={'format','source','entry','caller'}
         and q['format']=='sbs.typescript-raw-qualification-request/1' and q['entry']==ENTRY,
         'ACTIVE_SOURCE_REQUEST')
    s=q['source'];c=q['caller']
    need(type(s) is dict and set(s)=={'language','file','sha256'} and s['language']=='TypeScript' and s['file']==SOURCE,
         'ACTIVE_SOURCE_SCOPE')
    need(s['sha256']==sha(raw),'ACTIVE_SOURCE_DRIFT')
    need(type(c) is dict and set(c)=={'id','contract','parameter','values'}
         and type(c['id']) is str and 0<len(c['id'])<=128 and c['contract']==tc.CONTRACT and c['parameter']=='tool'
         and type(c['values']) is list and 0<len(c['values'])<=256 and all(type(v) is str or v is None for v in c['values'])
         and len({canonical(v) for v in c['values']})==len(c['values']),'ACTIVE_CALLER_SCOPE')
    return q


def native_call(q,raw,receipt_bytes=None):
    # Exact bounded snapshots handed to the fixed existing qualifier/checker.
    # Data files are never executable and no app module is loaded.
    with TemporaryDirectory(prefix='sbs-ts-admission-') as d:
        b=Path(d);rq=b/'request.json';src=b/'source.ts'
        rq.write_text(canonical(q));src.write_bytes(raw)
        cmd=['node',str(ROOT/CHECKER),'--source',str(rq),str(src)]
        if receipt_bytes is not None:
            r=b/'receipt.json';r.write_bytes(receipt_bytes);cmd+=['--check',str(r)]
        p=subprocess.run(cmd,cwd=ROOT,capture_output=True,check=False,timeout=15)
        need(p.returncode==0 and 0<len(p.stdout)<=2_097_152,'ACTIVE_QUALIFICATION_REJECTED')
        return json.loads(p.stdout)


def bind_receipt(q,p):
    need(type(p) is dict and p.get('format')=='sbs.typescript-raw-qualification/1'
         and p.get('requestRef')==digest(q) and p.get('liveRuntime')=='UNKNOWN' and p.get('mayPromoteLive') is False,
         'ACTIVE_RECEIPT_SCOPE')
    need(p.get('seal')==digest({k:v for k,v in p.items() if k!='seal'}),'ACTIVE_RECEIPT_SEAL')
    r=p['relation'];need(canonical(r['request'])==canonical(q) and r['scope']['contract']==tc.CONTRACT
         and r['scope']['paramIdentity']['kind']==tc.PARAM and r['scope']['clockKind']==roster.CLOCK
         and r['authority']=='CONDITIONAL_ISOLATED_SOURCE_ONLY' and r['actualRuntime']=='UNKNOWN'
         and r['policyFiltered'] is False and r['composition']=='NOT_QUALIFIED' and r['mayPromoteLive'] is False,
         'ACTIVE_RECEIPT_RELATION_SCOPE')
    return r


def qualify(workspace,q):
    pins=tools();raw=snapshot(workspace);source_request(q,raw)
    p=native_call(q,raw);bind_receipt(q,p)
    need(snapshot(workspace)==raw and tools()==pins,'ACTIVE_SOURCE_OR_TOOL_DRIFT')
    # Issuance of a native source receipt only; assess independently rechecks.
    return p


@dataclass(frozen=True)
class VerifiedQualification:
    """Produced only inside checked_current; not a wire format/trusted input."""
    receipt:dict
    relation:dict
    receipt_sha:str
    source_sha:str
    native_check:dict


def checked_current(workspace,q,receipt_path,pins):
    raw=snapshot(workspace);source_request(q,raw)
    f=Path(receipt_path);b=bounded(f,2_097_152);p=documents(f,2_097_152)
    need(bounded(f,2_097_152)==b,'ACTIVE_RECEIPT_DRIFT')
    r=bind_receipt(q,p)
    c=native_call(q,raw,b)
    need(c.get('checked') is True and c.get('seal')==p['seal'] and c.get('sourceRef')==r['sourceRef']
         and c.get('status')==r['status'] and c.get('counts')==r['counts']
         and c.get('actualRuntime')=='UNKNOWN' and c.get('mayPromoteLive') is False,
         'ACTIVE_QUALIFICATION_NOT_CHECKED')
    need(snapshot(workspace)==raw and bounded(f,2_097_152)==b and tools()==pins,'ACTIVE_SOURCE_OR_TOOL_DRIFT')
    return VerifiedQualification(p,r,sha(b),sha(raw),c)


def issue(workspace,request,receipt_path):
    need(type(request) is dict and set(request)=={'format','provider','qualificationRequest','requirement'}
         and request['format']=='sbs.assessment-current-raw/1' and request['provider']==PROVIDER,'ACTIVE_ASSESS_REQUEST')
    req=roster.requirement(request['requirement']);q=request['qualificationRequest'];pins=tools()
    h=checked_current(workspace,q,receipt_path,pins)
    r=h.relation;rr=tc.ingest(r,[]) # No old history is acquired or imported.
    result=roster.assess(req,rr);status=result['primaryStatus']
    scope={**{k:r[k] for k in tc.IDENTITY},'provider':PROVIDER,'scopeKind':'FINITE_SINGLE_TS_CALL_COMPLETION',
           'sourceFile':SOURCE,'sourceSHA':h.source_sha,'sourceRequestRef':digest(q),'independentRequirementRef':digest(req),
           'qualificationReceiptSHA':h.receipt_sha,'qualificationReceiptSeal':h.receipt['seal'],
           'callerContract':tc.CONTRACT,'parameterType':tc.PARAM,'goal':req['goal'],'clock':req['clock'],
           'observation':req['observation'],'authorityScope':r['authority'],'actualRuntime':'UNKNOWN','mayPromoteLive':False}
    src={**{k:r[k] for k in tc.IDENTITY},'provider':PROVIDER,'case':ENTRY,'stage':None,'sourceSHA':h.source_sha,
         'sourceScope':r['scope'],'authority':r['authority'],'qualificationReceiptSeal':h.receipt['seal'],
         'qualificationReceiptSHA':h.receipt_sha,'unfilteredRows':len(rr['rows']),
         'knownRows':sum(x['status']=='EXACT_CONDITIONAL_COMPLETION' for x in rr['rows']),
         'unknownRows':sum(x['status']=='OPEN' for x in rr['rows']),'declaredInputRoster':rr['declaredPoints'],
         'semanticBranchRoster':r['controlCoverage'],'semanticRosterClosed':rr['semanticRosterClosed'],'sourceAnchors':r['anchors'],
         'policyFiltered':False,'outsideCarrier':r['outsideCarrier'],'actualSourceAdequacy':'CONDITIONAL_CURRENT_RAW_SOURCE_ONLY',
         'historicalEvidenceImported':False,'liveRuntime':'UNKNOWN'}
    step={'sourceRelation':src,'monitor':{'independentRequirementRef':digest(req),'goal':req['goal'],'predicate':req['forbidden'],
           'clock':req['clock'],'observation':req['observation'],'classifications':result['classified'],'counts':result['counts']},
          'abstraction':{'route':'IDENTITY_ON_DECLARED_SINGLE_INVOCATION_POINTS','policyFiltered':False,
                         'analysisStateNotRuntimeReadAuthority':True,'composition':'NOT_QUALIFIED'},
          'certificate':{'primaryGoal':req['goal'],'primaryStatus':status,'nativeProviderChecked':True,
                         'nonemptyDeclaredDomain':result['nonemptyDeclaredDomain'],
                         'allDeclaredCompletionsQualified':result['allDeclaredCompletionsQualified'],
                         'knownBadWitnesses':result['qualifiedBadWitnesses'],'multiInvocationHorizon':'NOT_QUALIFIED',
                         'actualRuntime':'UNKNOWN','mayPromoteLive':False},
          'gapPlan':{'primaryStatus':status,'candidatePoints':result['frontier'],'unknownDoesNotConsumeCompletionClock':True,
                     'actualProbeExecuted':False,'completeAlternativeProbeSearchClaim':False}}
    report={'format':'sbs.assessment-report/1','sourceRequestRef':digest(q),'independentRequirementRef':digest(req),
            'primaryGoal':req['goal'],'primaryStatus':status,'stopReason':{'SAT':'PRIMARY_PROVED_ON_DECLARED_SINGLE_CALLS',
              'UNSAT':'PRIMARY_REFUTED_ON_DECLARED_SINGLE_CALLS','UNKNOWN':'UNKNOWN_SOURCE_OR_MONITOR_GAP'}[status],
            'stages':[step],'rebind':None,'approvedArchiveStages':[],'admittedStages':[],
            'sourceAcquisitionMode':'CHECKED_CURRENT_RAW_QUALIFICATION_RECEIPT','actualProbeExecuted':False,
            'actualRuntime':'UNKNOWN','mayPromoteLive':False,
            'unproved':['actual live module, caller and control/observation authority','composition, repeated calls and wall time',
                        'outside declared caller carrier, unqualified OPEN tails and runtime effects']}
    need(sha(snapshot(workspace))==h.source_sha and sha(bounded(Path(receipt_path),2_097_152))==h.receipt_sha
         and tools()==pins,'ACTIVE_SOURCE_OR_TOOL_DRIFT')
    body={'format':'sbs.assessment-active-proof/1','request':request,'typedScope':scope,'tools':pins,
          'qualifierCheck':h.native_check,'sourceQualification':h.receipt,'qualifiedRoster':rr,
          'report':report,'qualificationRechecksInThisIssue':1,'actualRuntime':'UNKNOWN','mayPromoteLive':False,
          'actualProbeExecuted':False}
    return {**body,'seal':digest(body)}


def check(workspace,request,receipt_path,candidate):
    need(type(candidate) is dict and candidate.get('format')=='sbs.assessment-active-proof/1'
         and canonical(candidate.get('request'))==canonical(request)
         and candidate.get('seal')==digest({k:v for k,v in candidate.items() if k!='seal'}),'ACTIVE_PROOF_SCOPE')
    # One explicit current qualifier check then existing typed monitor.
    expected=issue(workspace,request,receipt_path)
    need(canonical(candidate)==canonical(expected),'ACTIVE_PROOF_REPLAY')
    return summary(expected)


def summary(p):
    return {'format':'sbs.assessment-entry-report/1','checked':True,'seal':p['seal'],'typedScope':p['typedScope'],
            'dependencyRef':digest({'tools':p['tools'],'sourceSHA':p['typedScope']['sourceSHA'],
                                    'qualificationReceiptSHA':p['typedScope']['qualificationReceiptSHA'],
                                    'sourceRequestRef':p['typedScope']['sourceRequestRef']}),'nativeProofRef':None,'assessmentProofRef':digest(p),
            'qualificationReceiptRef':digest(p['sourceQualification']),
            'report':{'checked':True,'seal':p['seal'],**p['report']},'actualRuntime':'UNKNOWN','mayPromoteLive':False,
            'actualProbeExecuted':False}

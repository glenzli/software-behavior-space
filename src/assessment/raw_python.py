"""Current bounded Shadow Python raw admission; no application execution."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json,subprocess,re
from ..feedback.runtime import ROOT,canonical,digest,files,sha
from ..obligation.machine import need
from scripts.evaluate import documents,unique
from . import roster,qualified_calls as qc

PROVIDER='PYTHON_CURRENT_RAW_CALL'
DESCRIPTOR='src/assessment/providers/PYTHON_CURRENT_RAW_CALL.json'
DESCRIPTOR_SHA='ca6c89269cd99234052d9857d75deaf5d502ace2de5e67ff1d4443f345d6a198'
SOURCE='tools/raw-highlight-oracle/research_dng.py'
ENTRIES={'_orientation':'libraw_orientation','_camera_matrix':'mosaic'}
CONTRACT='ISOLATED_STANDARD_PYTHON_3_14_EXACT_INT_CALL_V1'
PARAM='EXACT_BUILTIN_PYTHON_INT'
CHECKER='scripts/python_qualification.mjs'
QUALIFIER_PINS={
 'src/python_qualification/admission.mjs':'d67a74b50cf7605dfd757a180d2936dba0572e21c511eac9c87a78ec839f18d0',
 'src/python_qualification/frontend.py':'1f85012618deb7ab54e5b5af009cb6f9a4ae832bf82d6eb3c7daab524d23f2bb',
 'src/python_qualification/compile.mjs':'04a10bc05aa5b1c9b7ea16915d8dd338d4b599256bdd5a5c4669db68719ea21a',
 'src/python_qualification/archive.mjs':'2386595060a7c82cb2b8b3d391a80404dedb571a65f9fb35e17a337ead227738',
 'src/python_qualification/certificate.mjs':'bdf0abc6c4784687c485de3c2726b9041e2ef87489c86407374fe9a156b5e5ce',
 CHECKER:'8bdbfa7495595181327ae5dd7c0655fbc94ab6c9c1714e924b97cdfa2f324b8d',
 'experiments/compile/python/frontend.py':'5f459b2c20337cb51826d0747824f2bd3c305874fbe6f3692b747ffa9b983c60',
 'experiments/compile/python/adapter.mjs':'77cfef3943ea5b87b59116ba97aa0189d831447e6226c05c813477e2b9bc64f8',
 'src/compile/ir.mjs':'88579aa37087e1ddd178ef6465496ffebe90e9cfb517ac8fd57b8c456d7624b6',
 'src/transfer/challenge.mjs':'106f3ec7da43b766a65e3ff928ec9668c5abbb781c5648454cc2914920229719',
 'src/qualified_cut/admission.mjs':'c6047cfbe870872c1b6d304313508a853f24bab76eefcd940e6b23611748bb8c',
}


def bounded(path,limit):
    need(path.is_file() and not path.is_symlink() and path.stat().st_size<=limit,'CURRENT_PY_FILE_LIMIT')
    with path.open('rb') as f:b=f.read(limit+1)
    need(0<len(b)<=limit,'CURRENT_PY_FILE_LIMIT')
    return b


def descriptor():
    p=ROOT/DESCRIPTOR
    need(not any(q.is_symlink() for q in (p,p.parent,p.parent.parent)),'CURRENT_PY_DESCRIPTOR_PATH')
    raw=bounded(p,4096)
    need(sha(raw)==DESCRIPTOR_SHA,'CURRENT_PY_DESCRIPTOR_DRIFT')
    return json.loads(raw,object_pairs_hook=unique)


def tools():
    descriptor()
    need(files(*QUALIFIER_PINS)==QUALIFIER_PINS,'CURRENT_PY_QUALIFIER_DRIFT')
    # The route-only dispatcher and unrelated descriptors do not participate.
    return {**QUALIFIER_PINS,**files(DESCRIPTOR,'src/assessment/raw_python.py',
            'src/assessment/qualified_calls.py','src/assessment/roster.py','src/assessment/__init__.py',
            'scripts/evaluate.py','src/feedback/runtime.py','src/feedback/monitor.py','src/feedback/__init__.py',
            'src/obligation/machine.py','src/obligation/__init__.py',
            'experiments/observation-certificates/python-vertical-slice/theory/pins.py',
            'experiments/observation-certificates/python-vertical-slice/theory/registry.py')}


def snapshot(workspace):
    need(type(workspace) is str and workspace.strip(),'CURRENT_PY_WORKSPACE_REQUIRED')
    base=Path(workspace).expanduser().resolve();p=base/SOURCE
    need(base.is_dir() and p.resolve().is_relative_to(base)
         and not any((base/q).is_symlink() for q in ('tools','tools/raw-highlight-oracle',SOURCE)), 'CURRENT_PY_SOURCE_PATH')
    return bounded(p,262144)


def source_request(q,raw):
    need(type(q) is dict and set(q)=={'format','source','entry','caller'} and
         q['format']=='sbs.python-raw-qualification-request/1' and type(q['entry']) is str
         and q['entry'] in ENTRIES,'CURRENT_PY_SOURCE_REQUEST')
    s=q['source'];c=q['caller']
    need(type(s) is dict and set(s)=={'language','file','sha256'} and s['language']=='Python'
         and s['file']==SOURCE,'CURRENT_PY_SOURCE_SCOPE')
    need(s['sha256']==sha(raw),'CURRENT_PY_SOURCE_DRIFT')
    need(type(c) is dict and set(c)=={'id','contract','parameter','values'}
         and type(c['id']) is str and re.fullmatch(r'[A-Za-z_][A-Za-z0-9_.:-]{0,95}',c['id'])
         and c['contract']==CONTRACT and c['parameter']==ENTRIES[q['entry']]
         and type(c['values']) is list and 0<len(c['values'])<=128
         and all(type(v) is int and -(2**53-1)<=v<=2**53-1 for v in c['values'])
         and len(set(c['values']))==len(c['values']),'CURRENT_PY_CALLER_SCOPE')
    return q


def native_call(q,raw,receipt_bytes=None):
    with TemporaryDirectory(prefix='sbs-py-admission-') as d:
        b=Path(d);rq=b/'request.json';src=b/'source.py'
        rq.write_text(canonical(q));src.write_bytes(raw)
        cmd=['node','--max-old-space-size=192',str(ROOT/CHECKER),'--source',str(rq),str(src)]
        if receipt_bytes is not None:
            r=b/'receipt.json';r.write_bytes(receipt_bytes);cmd+=['--check',str(r)]
        p=subprocess.run(cmd,cwd=ROOT,capture_output=True,check=False,timeout=15)
        need(p.returncode==0 and 0<len(p.stdout)<=2_097_152,'CURRENT_PY_QUALIFICATION_REJECTED')
        return json.loads(p.stdout,object_pairs_hook=unique)


def bind(q,p):
    need(type(p) is dict and p.get('format')=='sbs.python-raw-qualification/1'
         and p.get('requestRef')==digest(q) and p.get('liveRuntime')=='UNKNOWN'
         and p.get('mayPromoteLive') is False,'CURRENT_PY_RECEIPT_SCOPE')
    need(p.get('seal')==digest({k:v for k,v in p.items() if k!='seal'}),'CURRENT_PY_RECEIPT_SEAL')
    r=p['relation'];s=r['scope']
    need(canonical(r['request'])==canonical(q) and r['format']=='sbs.python-qualified-call-relation/1'
         and s['contract']==CONTRACT and s['paramIdentity']['kind']==PARAM and s['clockKind']==roster.CLOCK
         and r['authority']=='CONDITIONAL_ISOLATED_SOURCE_ONLY' and r['actualRuntime']=='UNKNOWN'
         and r['policyFiltered'] is False and r['composition']=='NOT_QUALIFIED' and r['mayPromoteLive'] is False,
         'CURRENT_PY_RECEIPT_RELATION_SCOPE')
    return r


def qualify(workspace,q):
    pins=tools();raw=snapshot(workspace);source_request(q,raw)
    p=native_call(q,raw);bind(q,p)
    need(snapshot(workspace)==raw and tools()==pins,'CURRENT_PY_SOURCE_OR_TOOL_DRIFT')
    return p


def check_qualification(workspace,q,receipt_path,pins):
    raw=snapshot(workspace);source_request(q,raw)
    f=Path(receipt_path);b=bounded(f,2_097_152);p=documents(f,2_097_152)
    need(bounded(f,2_097_152)==b,'CURRENT_PY_RECEIPT_DRIFT')
    r=bind(q,p);c=native_call(q,raw,b)
    need(c.get('checked') is True and c.get('seal')==p['seal'] and c.get('sourceRef')==r['sourceRef']
         and c.get('status')==r['status'] and c.get('counts')==r['counts']
         and c.get('actualRuntime')=='UNKNOWN' and c.get('mayPromoteLive') is False,'CURRENT_PY_QUALIFICATION_NOT_CHECKED')
    need(snapshot(workspace)==raw and bounded(f,2_097_152)==b and tools()==pins,'CURRENT_PY_SOURCE_OR_TOOL_DRIFT')
    # Local, checked relation only; never accept a wire "checked" boolean.
    return p,r,c,sha(raw),sha(b)


def ingest_checked(r):
    """Old finite consumer expects nonempty occupied branch groups only.
    A checked source can explicitly qualify a source branch with no declared
    points. Keep its full source roster in proof/report; pass the occupied
    point partition to the old consumer, not a fake covered branch status.
    """
    c=r['controlCoverage']
    if c['kind']!='EXACT_CONDITIONAL_AST_BRANCH_ROSTER_ON_DECLARED_DOMAIN':
        return qc.ingest(r,[])
    sr=c['sourceRoster']
    need(sr['completeness']=='EXACT_CONDITIONAL_AST_TEMPLATE_ROSTER','CURRENT_PY_BRANCH_ROSTER')
    by={b['id']:b for b in sr['branches']}
    branches=c['branches']
    need(len(by)==len(sr['branches'])==len(branches)
         and {b['id'] for b in branches}==set(by),'CURRENT_PY_BRANCH_ROSTER')
    occupied=[]
    for b in branches:
        a=by[b['id']]
        need(type(b['guardValue']) is bool and b['guardValue']==a['when']
             and b['exitKind']==a['exitKind'] and type(b['pointRefs']) is list,'CURRENT_PY_BRANCH_PORT')
        if b['status']=='NO_POINTS_IN_EXACT_DECLARED_DOMAIN_NOT_GLOBAL_UNREACHABILITY':
            need(not b['pointRefs'],'CURRENT_PY_EMPTY_BRANCH')
        else:
            need(b['status']=='QUALIFIED_ALL_MATCHING_DECLARED_POINTS' and b['pointRefs'],'CURRENT_PY_BRANCH_PORT')
            occupied.append(b)
    return qc.ingest({**r,'controlCoverage':{**c,'branches':occupied}},[])


def issue(workspace,request,receipt_path):
    need(type(request) is dict and set(request)=={'format','provider','qualificationRequest','requirement'}
         and request['format']=='sbs.assessment-current-raw/1' and request['provider']==PROVIDER,'CURRENT_PY_ASSESS_REQUEST')
    req=roster.requirement(request['requirement']);q=request['qualificationRequest'];pins=tools()
    p,r,c,source_sha,receipt_sha=check_qualification(workspace,q,receipt_path,pins)
    rr=ingest_checked(r);result=roster.assess(req,rr);status=result['primaryStatus']
    identity={k:r[k] for k in qc.IDENTITY}
    scope={**identity,'provider':PROVIDER,'scopeKind':'FINITE_SINGLE_PYTHON_CALL_COMPLETION',
           'sourceFile':SOURCE,'sourceSHA':source_sha,'sourceRequestRef':digest(q),'independentRequirementRef':digest(req),
           'qualificationReceiptSHA':receipt_sha,'qualificationReceiptSeal':p['seal'],'providerDescriptorSHA':DESCRIPTOR_SHA,
           'callerContract':CONTRACT,'parameterType':PARAM,'goal':req['goal'],'clock':req['clock'],
           'observation':req['observation'],'authorityScope':r['authority'],'actualRuntime':'UNKNOWN','mayPromoteLive':False}
    src={**identity,'provider':PROVIDER,'case':q['entry'],'stage':None,'sourceSHA':source_sha,
         'sourceScope':r['scope'],'authority':r['authority'],'qualificationReceiptSeal':p['seal'],
         'qualificationReceiptSHA':receipt_sha,'unfilteredRows':len(rr['rows']),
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
    need(sha(snapshot(workspace))==source_sha and sha(bounded(Path(receipt_path),2_097_152))==receipt_sha
         and tools()==pins,'CURRENT_PY_SOURCE_OR_TOOL_DRIFT')
    body={'format':'sbs.assessment-active-proof/1','request':request,'typedScope':scope,'tools':pins,
          'qualifierCheck':c,'sourceQualification':p,'qualifiedRoster':rr,'report':report,
          'qualificationRechecksInThisIssue':1,'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False}
    return {**body,'seal':digest(body)}


def check(workspace,request,receipt_path,candidate):
    need(type(candidate) is dict and candidate.get('format')=='sbs.assessment-active-proof/1'
         and canonical(candidate.get('request'))==canonical(request)
         and candidate.get('seal')==digest({k:v for k,v in candidate.items() if k!='seal'}),'CURRENT_PY_PROOF_SCOPE')
    expected=issue(workspace,request,receipt_path)
    need(canonical(candidate)==canonical(expected),'CURRENT_PY_PROOF_REPLAY')
    return summary(expected)


def summary(p):
    return {'format':'sbs.assessment-entry-report/1','checked':True,'seal':p['seal'],'typedScope':p['typedScope'],
            'dependencyRef':digest({'tools':p['tools'],'sourceSHA':p['typedScope']['sourceSHA'],
                                    'qualificationReceiptSHA':p['typedScope']['qualificationReceiptSHA'],
                                    'sourceRequestRef':p['typedScope']['sourceRequestRef']}),'nativeProofRef':None,'assessmentProofRef':digest(p),
            'qualificationReceiptRef':digest(p['sourceQualification']),
            'report':{'checked':True,'seal':p['seal'],**p['report']},'actualRuntime':'UNKNOWN','mayPromoteLive':False,
            'actualProbeExecuted':False}

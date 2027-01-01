"""Current byte-matched Wave retained serial pair. Stage72 checks source; no app."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json,subprocess
from ..feedback.runtime import ROOT,canonical,digest,files,sha
from ..obligation.machine import need
from scripts.evaluate import unique
from . import wave_chain_roster as roster

PROVIDER='CPP_CURRENT_WAVE_SERIAL_PAIR'
DESCRIPTOR='src/assessment/providers/CPP_CURRENT_WAVE_SERIAL_PAIR.json'
DESCRIPTOR_SHA='2e3cea48398a12cee889157df73349b946e70835a4f1662396626930c413b56e'
SOURCE='apps/desktop/src/playback_session_handoff.hpp'
TEST='apps/desktop/tests/playback_session_handoff_test.cpp'
SOURCE_SHA='639210ea0fb3bff98c36f75cf378796ca79344388be4780fa89bae55968c83ec'
TEST_SHA='a35ddd45ac8bb2671fc69eecad5cb5ad1107436b25f5ab1d9c3e1fc07d347335'
QUALIFIER='scripts/raii_release.mjs'
SOURCE_REQUEST='experiments/raii-release/request.json'
QUALIFICATION_SEAL='2b7d746c7c208b404b307926ae1e6001b086fcb28d8f2a6e01236c3c145f8d2c'
RECEIPT_LIMIT=8_388_608
PROOF_LIMIT=4_194_304
SOURCE_LIMIT=65_536
FORMAT='sbs.assessment-wave-pair-proof/1'
QUALIFIER_PINS={
  "experiments/cpp-qualification/receipts/proof.json": "69c315c0f3ab255c2655096927fd89600737091e0ce343039030adbbaa269bcb",
  "experiments/raii-release/archive/playback_session_handoff_test.cpp.txt": "a35ddd45ac8bb2671fc69eecad5cb5ad1107436b25f5ab1d9c3e1fc07d347335",
  "experiments/raii-release/request.json": "56ecc15a7744d712919336635f9df2146626cba5a189ea63cd0a04918b8f8d79",
  "experiments/state-erasure/archive/ast.raw.jsonseq.gz": "cf0af57d8b156d762ed4894fb6360d2e09b0d7f362e384cfe1e928b3b6c24dcc",
  "experiments/state-erasure/archive/echo/audio/playback_stream.hpp": "eda5c16e2b139ff51c73a51c463b7e19d8c6cd64fbb1e40f6fb65f4a5bfc8d9c",
  "experiments/state-erasure/archive/graph.json.gz": "d10309fcca12ebecf65db30bd345d13697392f73d879095e7155129cb57bd78b",
  "experiments/state-erasure/archive/original.hpp": "639210ea0fb3bff98c36f75cf378796ca79344388be4780fa89bae55968c83ec",
  "experiments/state-erasure/archive/probe.cpp": "0a496cfec95a17a701b31f5b78d5428501d6925e953f8264856bd5f20078ad53",
  "experiments/state-erasure/archive/source-ir.json": "ac4d782dd7e0252c7e679693f4fe07228044c951cda08ca5bb453b09bda63768",
  "experiments/state-erasure/receipts/proof.json": "45338b934e291928c8f98309046ba1b3ea0bf4512a7861613fb32a5ea321a82b",
  "scripts/raii_release.mjs": "e37f25f2d4fc93a8129d65ed93a2f76221fe25d9de497ee5819727a6269e7cbb",
  "src/behavior/clang.mjs": "26e1435561826182f87e775df3a12d7f891b2bf4ec9d0ab2707ec5763bdd1f86",
  "src/behavior/difference.mjs": "2f216bb83665cb1c221b86f724fdcacb232a2c015561adad7862b4f474f1796c",
  "src/behavior/ir.mjs": "4b967c8c81815d60caa431374947b6d599751931e00b19a8d741852858a55910",
  "src/compile/ir.mjs": "88579aa37087e1ddd178ef6465496ffebe90e9cfb517ac8fd57b8c456d7624b6",
  "src/contracts/quotient.mjs": "55da0d196962042230d6ff6a8f7e14103334f4cd10c36c7786f95e9611c2d4da",
  "src/cpp_qualification/admission.mjs": "8810b00e2a86752dc54fa5cd563bc6e103acd0ea4919dfad752c57fed9947f9c",
  "src/cpp_qualification/frontend.mjs": "91a1d2cb3352024e902c529f30ae53f425d8ce9aba70ffd05032935a00bcf65c",
  "src/qualified_cut/admission.mjs": "c6047cfbe870872c1b6d304313508a853f24bab76eefcd940e6b23611748bb8c",
  "src/qualified_cut/compile.mjs": "7e6493dee40450cdea31d9965d6721c2c4960ccb5cf541cd42f37ff666062b2f",
  "src/qualified_cut/frontends.mjs": "7bcbc2d64c3c5a222190a635bc93b3aaddb08974eab4732dfe532b19fe03aaa4",
  "src/raii_release/admission.mjs": "f26753589a9bf0a91f74345ec24b8cb30ce53f56ecff69b7d5c607ce89b92537",
  "src/raii_release/certificate.mjs": "420deea30226642722695d8eb52b0581c5eaf936133896fa083cabb9346479fd",
  "src/raii_release/frontend.mjs": "4142f264acaf7f6678bddbc2e267dee4f32116045b6814e4f5923f61bce0e354",
  "src/raii_release/history.mjs": "06e5a2bde2b5c45d38907b04c63db023a1cfc974eec270521ccfabad6ab7be7e",
  "src/raii_release/relation.mjs": "64d85db573add3bc40394f2b5e41a009c858a7ceedf404981ada247fb44ea44a",
  "src/state_erasure/admission.mjs": "2caf73db663d929ceffb4230fd2fce7393ca2f0bf941ea387dcbf10524115da3",
  "src/state_erasure/certificate.mjs": "f6c622768332bac2fb116067df94b4df2d0758d85e746626623c3d25a27508dc",
  "src/state_erasure/finite.mjs": "72d1490a599a0ac690f027b0260650d220a9960edc739c0a2604dd434b93927d",
  "src/state_erasure/projections.mjs": "465d20543c5c5f1efb2f612c2005f1d789f7b714c407391816dc56a8332ecd96",
  "src/state_erasure/source.mjs": "80a3b10490cb25f720a5126af472f36ec1696b12df5e76f65ec7b2c044d64119",
  "src/transfer/challenge.mjs": "106f3ec7da43b766a65e3ff928ec9668c5abbb781c5648454cc2914920229719"
}


def _bounded(p,limit):
    need(p.is_file() and not p.is_symlink() and p.stat().st_size<=limit,'CURRENT_WAVE_FILE_LIMIT')
    with p.open('rb') as stream:b=stream.read(limit+1)
    need(0<len(b)<=limit,'CURRENT_WAVE_FILE_LIMIT')
    return b


def _decode(b):
    def reject(_):raise ValueError('CURRENT_WAVE_NON_INTEGER')
    return json.loads(b.decode('utf-8'),object_pairs_hook=unique,parse_float=reject,parse_constant=reject)


def _descriptor():
    p=ROOT/DESCRIPTOR
    need(not any(x.is_symlink() for x in (p,p.parent,p.parent.parent)),'CURRENT_WAVE_DESCRIPTOR_PATH')
    b=_bounded(p,4096);need(sha(b)==DESCRIPTOR_SHA,'CURRENT_WAVE_DESCRIPTOR_DRIFT')
    return _decode(b)


def tools():
    _descriptor();need(files(*QUALIFIER_PINS)==QUALIFIER_PINS,'CURRENT_WAVE_QUALIFIER_DRIFT')
    return {**QUALIFIER_PINS,**files(DESCRIPTOR,'src/assessment/raw_wave_pair.py','src/assessment/wave_chain_roster.py',
        'scripts/evaluate.py','src/assessment/__init__.py','src/feedback/__init__.py','src/feedback/runtime.py',
        'src/feedback/monitor.py','src/obligation/__init__.py','src/obligation/machine.py',
        'experiments/observation-certificates/python-vertical-slice/theory/pins.py',
        'experiments/observation-certificates/python-vertical-slice/theory/registry.py')}


def snapshot(workspace):
    need(type(workspace) is str and workspace.strip(),'CURRENT_WAVE_WORKSPACE_REQUIRED')
    base=Path(workspace).expanduser().resolve()
    need(base.is_dir(),'CURRENT_WAVE_WORKSPACE')
    result=[]
    for name in (SOURCE,TEST):
        p=base/name
        need(p.resolve().is_relative_to(base) and not any(x.is_symlink() for x in (p,*p.parents) if x!=base and x.is_relative_to(base)),
             'CURRENT_WAVE_SOURCE_PATH')
        result.append(_bounded(p,SOURCE_LIMIT))
    return tuple(result)


def source_request(q,raw):
    b=_bounded(ROOT/SOURCE_REQUEST,65_536);need(sha(b)==QUALIFIER_PINS[SOURCE_REQUEST],'CURRENT_WAVE_REQUEST_DRIFT')
    need(type(q) is dict and canonical(q)==canonical(_decode(b)),'CURRENT_WAVE_SOURCE_REQUEST')
    need(sha(raw[0])==SOURCE_SHA==q['source']['sha256'] and sha(raw[1])==TEST_SHA==q['testCaller']['sha256'],
         'CURRENT_WAVE_SOURCE_DRIFT')
    return q


def native_call(raw,receipt=None):
    # Fixed Stage72 static qualifier, not dynamic source execution. Exact
    # bounded byte snapshots avoid reopening arbitrary source/user paths.
    with TemporaryDirectory(prefix='sbs-wave-pair-') as td:
        root=Path(td);header=root/'header.hpp';test=root/'test.cpp'
        header.write_bytes(raw[0]);test.write_bytes(raw[1])
        cmd=['node','--max-old-space-size=192',str(ROOT/QUALIFIER),'--source',str(header),str(test)]
        if receipt is not None:
            p=root/'receipt.json';p.write_bytes(receipt);cmd+=['--check',str(p)]
        pr=subprocess.run(cmd,cwd=ROOT,capture_output=True,check=False,timeout=20)
        need(pr.returncode==0 and 0<len(pr.stdout)<=RECEIPT_LIMIT,'CURRENT_WAVE_QUALIFICATION_REJECTED')
        return _decode(pr.stdout)


def bind(q,p):
    need(type(p) is dict and p.get('format')=='sbs.raii-release-source-qualification/1'
         and p.get('requestRef')==digest(q) and p.get('requestSHA')==QUALIFIER_PINS[SOURCE_REQUEST]
         and p.get('seal')==QUALIFICATION_SEAL==digest({k:v for k,v in p.items() if k!='seal'})
         and p.get('actualRuntime')=='UNKNOWN' and p.get('mayPromoteLive') is False
         and p.get('newActualSourceRows')==0,'CURRENT_WAVE_RECEIPT_SCOPE')
    r=p['relation']
    need(r['scope']['caller']==q['caller'] and r['scope']['source']==q['source'] and r['scope']['clockKind']==roster.CLOCK
         and r['scope']['authority']=='CONDITIONAL_FIXED_SERIAL_FIXTURE_SOURCE_AND_DECLARED_CARRIER'
         and r['composition']==roster.SCOPE and r['priorCollectComposition']=='NOT_QUALIFIED'
         and p['testCallerFrontier']['status']==p['productionCallerFrontier']['status']=='UNKNOWN'
         and p['sourceIntake']['testCallerAST']=='ABSENT' and p['sourceIntake']['fixtureCallerAST']=='ABSENT'
         and r['actualRuntime']=='UNKNOWN' and r['mayPromoteLive'] is False and r['newActualSourceRows']==0,
         'CURRENT_WAVE_RECEIPT_RELATION_SCOPE')
    return r


def qualify(workspace,q):
    pins=tools();raw=snapshot(workspace);source_request(q,raw);p=native_call(raw);bind(q,p)
    need(len(canonical(p).encode())+1<=RECEIPT_LIMIT,'CURRENT_WAVE_RECEIPT_OUTPUT_LIMIT')
    need(snapshot(workspace)==raw and tools()==pins,'CURRENT_WAVE_SOURCE_OR_TOOL_DRIFT')
    return p


def check_qualification(workspace,q,receipt_path,pins):
    raw=snapshot(workspace);source_request(q,raw)
    path=Path(receipt_path);b=_bounded(path,RECEIPT_LIMIT);p=_decode(b);r=bind(q,p)
    c=native_call(raw,b)
    need(c.get('checked') is True and c.get('seal')==p['seal'] and c.get('sourceRef')==r['sourceRef']
         and c.get('scopeRef')==r['scopeRef'] and c.get('qualificationRef')==r['qualificationRef']
         and c.get('counts')==r['counts'] and c.get('carrier')==252 and c.get('qualifiedRelease')==352
         and c.get('openFixture')==152 and c.get('clock')==2 and c.get('composition')==roster.SCOPE
         and c.get('actualRuntime')=='UNKNOWN' and c.get('newActualSourceRows')==0 and c.get('mayPromoteLive') is False,
         'CURRENT_WAVE_QUALIFICATION_NOT_CHECKED')
    need(snapshot(workspace)==raw and _bounded(path,RECEIPT_LIMIT)==b and tools()==pins,'CURRENT_WAVE_SOURCE_OR_TOOL_DRIFT')
    return p,r,c,raw,b


def issue(workspace,request,receipt_path):
    need(type(request) is dict and set(request)=={'format','provider','qualificationRequest','requirement'}
         and request['format']=='sbs.assessment-current-raw/1' and request['provider']==PROVIDER,'CURRENT_WAVE_ASSESS_REQUEST')
    req=roster.requirement(request['requirement']);q=request['qualificationRequest'];pins=tools()
    p,r,c,raw,b=check_qualification(workspace,q,receipt_path,pins)
    result=roster.assess(req,r);status=result['primaryStatus'];ref=digest(req)
    identity={k:r[k] for k in ('sourceRef','scopeRef','semanticRef','qualificationRef','ownerRef','epochRef','joinRef')}
    qualification={'byteSHA':sha(b),'seal':p['seal'],'jsonRef':digest(p),'relationRef':digest(r),
                   'byteLimit':RECEIPT_LIMIT,'externalReceiptRequiredForCheck':True}
    scope={**identity,'provider':PROVIDER,'scopeKind':'FINITE_SERIAL_WAVE_PAIR_COMPLETION',
           'sourceFile':SOURCE,'sourceSHA':sha(raw[0]),'diagnosticTestFile':TEST,'diagnosticTestSHA':sha(raw[1]),
           'sourceRequestRef':digest(q),'independentRequirementRef':ref,'qualificationReceiptSHA':sha(b),
           'qualificationReceiptSeal':p['seal'],'providerDescriptorSHA':DESCRIPTOR_SHA,
           'callerContract':r['scope']['contract'],'goal':req['goal'],'clock':req['clock'],'observation':req['observation'],
           'authorityScope':r['scope']['authority'],'actualRuntime':'UNKNOWN','mayPromoteLive':False}
    source={**identity,'provider':PROVIDER,'case':'wave-retained-serial-release-collect','stage':None,
            'sourceSHA':sha(raw[0]),'diagnosticTestSHA':sha(raw[1]),'sourceScope':r['scope'],
            'qualificationReceiptSeal':p['seal'],'qualificationReceiptSHA':sha(b),'carrierRef':digest(r['carrier']),
            'unfilteredRows':504,'knownRows':352,'unknownRows':152,'completePointCatalogue':True,
            'qualifiedOfferedPairsClosed':True,'semanticRosterClosed':False,'sourceRoster':r['sourceRoster'],
            'policyFiltered':False,'outsideCarrier':r['outsideCarrier'],'historicalEvidenceImported':False,
            'actualSourceAdequacy':'CONDITIONAL_CURRENT_HEADER_ARCHIVED_AST_AND_FIXED_RETAINED_SERIAL_CALLER',
            'testCallerStatus':'UNKNOWN','productionCallerStatus':'UNKNOWN','liveRuntime':'UNKNOWN'}
    stage={'sourceRelation':source,
           'monitor':{'independentRequirementRef':ref,'goal':req['goal'],'where':req['where'],'slots':req['slots'],
                      'predicate':req['forbidden'],'additionalCollects':req['additionalCollects'],'clock':req['clock'],
                      'observation':req['observation'],'classifications':result['classified'],'counts':result['counts'],
                      'selectedPoints':result['selectedPoints'],'notSelectedPoints':result['notSelectedPoints']},
           'abstraction':{'route':'IDENTITY_ON_DECLARED_FULL_PROJECTED_PAIR_POINT_ROSTER',
                          'policyFiltered':False,'analysisStateNotRuntimeReadAuthority':True,
                          'composition':roster.SCOPE,'repeatedCollectComposition':'NOT_QUALIFIED'},
           'certificate':{'primaryGoal':req['goal'],'primaryStatus':status,'nativeProviderChecked':True,
                          'nonemptyDeclaredDomain':result['nonemptyDeclaredDomain'],
                          'allDeclaredCompletionsQualified':result['allDeclaredCompletionsQualified'],
                          'witnessCount':result['witnessCount'],'knownBadWitnesses':result['knownBadWitnesses'],
                          'knownBadPointRefs':result['knownBadPointRefs'],'qualifiedPairCompletionClock':2,
                          'qualifiedRequestedCompletionCount':result['qualifiedRequestedCompletionCount'],
                          'multiInvocationHorizon':'ONLY_DECLARED_RESET_THEN_COLLECT_PAIR','actualRuntime':'UNKNOWN','mayPromoteLive':False},
           'gapPlan':{'primaryStatus':status,'candidatePoints':result['frontier'] if status=='UNKNOWN' else [],
                      'unresolvedPointCount':len(result['frontier']),'unknownDoesNotConsumeCompletionClock':True,
                      'actualProbeExecuted':False,'completeAlternativeProbeSearchClaim':False}}
    report={'format':'sbs.assessment-report/1','sourceRequestRef':digest(q),'independentRequirementRef':ref,
            'primaryGoal':req['goal'],'primaryStatus':status,'stopReason':{'SAT':'PRIMARY_PROVED_ON_DECLARED_PAIR_SCOPE',
             'UNSAT':'PRIMARY_REFUTED_ON_DECLARED_PAIR_OR_OFFER_SCOPE','UNKNOWN':'UNKNOWN_SOURCE_OFFER_OR_MONITOR_GAP'}[status],
            'stages':[stage],'rebind':None,'approvedArchiveStages':[],'admittedStages':[],
            'sourceAcquisitionMode':'CHECKED_CURRENT_WAVE_PAIR_EXTERNAL_RECEIPT','actualProbeExecuted':False,
            'actualRuntime':'UNKNOWN','mayPromoteLive':False,
            'unproved':['actual live caller and control/observation authority',
                        'test and production caller source/completion, last-owner destruction',
                        'repeated collect or other action composition, outside declared retained carrier']}
    need(snapshot(workspace)==raw and _bounded(Path(receipt_path),RECEIPT_LIMIT)==b and tools()==pins,
         'CURRENT_WAVE_SOURCE_OR_TOOL_DRIFT')
    body={'format':FORMAT,'request':request,'typedScope':scope,'tools':pins,
          'qualifierCheck':c,'qualificationReceiptRef':qualification,'report':report,
          'qualificationRechecksInThisIssue':1,'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False}
    proof={**body,'seal':digest(body)}
    need(len(canonical(proof).encode())+1<=PROOF_LIMIT,'CURRENT_WAVE_PROOF_OUTPUT_LIMIT')
    return proof


def check(workspace,request,receipt_path,candidate):
    need(type(candidate) is dict and candidate.get('format')==FORMAT
         and canonical(candidate.get('request'))==canonical(request)
         and candidate.get('seal')==digest({k:v for k,v in candidate.items() if k!='seal'}),
         'CURRENT_WAVE_PROOF_SCOPE')
    expected=issue(workspace,request,receipt_path)
    need(canonical(candidate)==canonical(expected),'CURRENT_WAVE_PROOF_REPLAY')
    return summary(expected)


def summary(p):
    return {'format':'sbs.assessment-entry-report/1','checked':True,'seal':p['seal'],'typedScope':p['typedScope'],
            'dependencyRef':digest({'tools':p['tools'],'typedScope':p['typedScope'],'qualificationReceiptRef':p['qualificationReceiptRef']}),
            'nativeProofRef':None,'assessmentProofRef':digest(p),'qualificationReceiptRef':p['qualificationReceiptRef']['jsonRef'],
            'report':{'checked':True,'seal':p['seal'],**p['report']},'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False}

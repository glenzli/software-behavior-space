// Exact previously captured two synthetic TU archives. Offline typed syntax
// lowering and separate independent conditional math interpretation; no Clang.
import {readFileSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,digest,sha,same,need} from '../qualified_cut/admission.mjs';
import {lowerCapturedSyntax} from './clang_statement_frontend.mjs';
import {deriveSynthetic,SUBSET} from './statements.mjs';
import {catalogueRef} from './tape.mjs';
export const DIR='experiments/clang-statement/archive/';
const OLD='experiments/ssa-statement/';
const CAP=DIR+'CAPTURE/';
export const CAPTURE_SEAL='30c940637dd482da86049b781acce69b9e15766449f556654aaa21e2ac22731d';
const EMPTY_SHA='e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const captureFiles={
 [DIR+'inline.cpp']:'1926b91002195d1e067bf3a7b64c9a887c418fa17d3d90178868d90da3fc1763',
 [DIR+'cached.cpp']:'f73a143eca19ba6693b06ce6115f10af5b079d0267211142729420339d0206cb',
 [DIR+'BOUNDARY.md']:'7526c9bae86efe773e272f58a71510dc031b2a3d8f984e755217fc185e0cb5c1',
 [DIR+'capture.py']:'2f9f6a5e08d808713843962485dc1bf10f92f5aa96541e5d60ffc8fead2d6a39',
 [DIR+'RETRY.md']:'a07ab2dc9b5b5f837de3c13dd899ad39acbfdca4017ea76de112b671b22434da',
 [DIR+'CAPTURE-MANIFEST.sha256']:'48d3f81ec814a903446d3777b1cf1fbefe44f14e29485ba1e31c712af77cbda6',
 [CAP+'capture.json']:'d071d2e80ef565b989e758bde35d48ba98cba8c38aed30f1c8b1d6545ca1ab6a',
 [CAP+'inline.ast.jsonseq']:'e56c36c52bb5dff6c953f65ce9afe287a65ccf486b3b01a242e932159020e870',
 [CAP+'cached.ast.jsonseq']:'752a9de276ed9fd0f555c30349bba1d91e6453c116d2e7caeb3453eced62e691',
 [CAP+'inline.d']:'4a5a1bf7defd73eb3678bdf840d2339a97d94cba297769b4e1e52006bebc6ebd',
 [CAP+'cached.d']:'f902a59a32ad2c22f56597443f431b4d68e47624dbf33d4b8d500cf2589596c5',
 [CAP+'inline.diagnostics.txt']:EMPTY_SHA,[CAP+'cached.diagnostics.txt']:EMPTY_SHA,
};
const syntaxPins={...captureFiles,'src/behavior/clang.mjs':'26e1435561826182f87e775df3a12d7f891b2bf4ec9d0ab2707ec5763bdd1f86',
 'src/behavior/ir.mjs':'4b967c8c81815d60caa431374947b6d599751931e00b19a8d741852858a55910',
 'src/qualified_cut/admission.mjs':'c6047cfbe870872c1b6d304313508a853f24bab76eefcd940e6b23611748bb8c',
 'src/transfer/challenge.mjs':'106f3ec7da43b766a65e3ff928ec9668c5abbb781c5648454cc2914920229719',
 'src/primitive_effect/tape.mjs':'2bb23451f9549bd8fd75f70f068c9448f6eb2eb33c1e2b74608306d3559bfec7',
 'src/primitive_effect/statements.mjs':'3d02aa3112349b9c2e277c358155238cecd9b5629c2c4f19720014c2a69457a7'};
const effectPins={...syntaxPins,
 [OLD+'archive/SUBSET.md']:SUBSET,
 [OLD+'archive/FIXTURES.json']:'304168992942f9919e5c82af8bb76a63f7aa615639a9ab6febad2c59e3f7c2fb',
 [OLD+'archive/ORACLE.json']:'f4278ad663f9a33cabf2e55d312fb35691134885ffacd90edea8ea98647219d4',
 [OLD+'receipts/proof.json']:'7f8932f45ed2230546940227dc9f75f6b16af4c833bd83863f179134a193d134'};
const own=['src/primitive_effect/clang_statement_frontend.mjs','src/primitive_effect/clang_statement_certificate.mjs','scripts/clang_statement_fixture.mjs'];
function bytes(p,limit=4*1024*1024){
 const f=join(ROOT,p),s=lstatSync(f);need(s.isFile()&&!s.isSymbolicLink()&&s.size<=limit,'CLANG_STMT_ARCHIVE_BOUND');
 const b=readFileSync(f);need(b.length<=limit,'CLANG_STMT_ARCHIVE_BOUND');return b;
}
function fixed(pins,p){const b=bytes(p);need(Object.hasOwn(pins,p)&&sha(b)===pins[p],'CLANG_STMT_FIXED_DRIFT');return b;}
const json=(pins,p)=>JSON.parse(fixed(pins,p));
const seals=(p)=>{need(p.seal===digest(Object.fromEntries(Object.entries(p).filter(([k])=>k!=='seal'))),'CLANG_STMT_RECEIPT_SEAL');};
const finish=body=>({...body,seal:digest(body)});
const ownPins=()=>Object.fromEntries(own.map(x=>[x,sha(bytes(x,262144))]));
const sources=['inline.cpp','cached.cpp'];
export function archive(){
 for(const p of Object.keys(syntaxPins))fixed(syntaxPins,p);
 const capture=json(syntaxPins,CAP+'capture.json');seals(capture);
 const c=capture.compiler,sdk='/Library/Developer/CommandLineTools/SDKs/MacOSX27.0.sdk';
 need(capture.seal===CAPTURE_SEAL&&capture.format==='sbs.synthetic-isolated-clang-typed-syntax-capture/1'&&
  capture.mode==='CXX20_SYNTAX_ONLY_FILTERED_AST_NO_APP_NO_EXECUTION_NO_LINK'&&capture.actualRuntime==='UNKNOWN'&&
  capture.actualSourceRows===0&&capture.primitiveNormalResponseAuthority==='NOT_ESTABLISHED_BY_CAPTURE'&&
  capture.typedCallerAST==='ABSENT'&&capture.ambientHeaderOverridesRemoved===true&&capture.sdk.root===sdk&&
  c.binarySHA==='1590ac950a3d627817d09ade5cb60b2115f17a72182a3141e010b4bcc482a0c9'&&
  c.target==='arm64-apple-darwin27.0.0'&&c.version.startsWith('Apple clang version 21.0.0 (clang-2100.3.34.2)\n')&&
  same(Object.keys(capture.captures).sort(),['cached.cpp','inline.cpp']),'CLANG_STMT_ARCHIVED_CAPTURE_SCOPE');
 const flags=[c.invoked,'-isysroot',sdk,'-stdlib=libc++','-isystem',sdk+'/usr/include/c++/v1','-std=c++20','-x','c++',
  '-fsyntax-only','-fno-color-diagnostics','-Xclang','-ast-dump=json','-Xclang','-ast-dump-filter=SbsTypedStatementFixture','-MD'];
 const items=sources.map(source=>{
  const z=capture.captures[source],name=source.slice(0,-4),src=fixed(syntaxPins,DIR+source),raw=fixed(syntaxPins,CAP+name+'.ast.jsonseq'),
   dep=fixed(syntaxPins,CAP+name+'.d'),err=fixed(syntaxPins,CAP+name+'.diagnostics.txt');
  need(z.exitCode===0&&same(z.argv,[...flags,'-MF','CAPTURE/'+name+'.d','-MT','sbs-synthetic-ast',source])&&
   z.astFile===name+'.ast.jsonseq'&&z.depFile===name+'.d'&&z.diagnosticsFile===name+'.diagnostics.txt'&&
   z.diagnosticsBytes===err.length&&err.length===0&&z.diagnosticsSHA===sha(err)&&z.depSHA===sha(dep)&&
   z.sourceSHA===sha(src)&&z.sourceBytes===src.length&&z.astSHA===sha(raw)&&z.astBytes===raw.length&&
   capture.sourceIdentity[source]===z.sourceSHA&&raw.length<=4*1024*1024&&
   Object.keys(z.dependencies).length===917&&z.dependencies[source].byteSHA===z.sourceSHA&&
   z.observation==='POST_CAPTURE_HEADER_DIGESTS_NOT_A_LOCKED_TOOLCHAIN_SNAPSHOT','CLANG_STMT_CAPTURE_RECORD');
  return {source,src,raw,dependencies:z.dependencies};
 });
 const common=Object.keys(items[0].dependencies).filter(k=>Object.hasOwn(items[1].dependencies,k));
 need(common.length===916&&common.every(k=>same(items[0].dependencies[k],items[1].dependencies[k])),'CLANG_STMT_SHARED_TOOLCHAIN_HEADER_CAPTURE');
 return {capture,items,sharedHeaderCount:common.length};
}
export function issueSyntax(){
 const pins=ownPins(),a=archive();
 const typed=a.items.map(x=>lowerCapturedSyntax(x.src,x.raw,a.capture,x.source));
 const body={format:'sbs.synthetic-clang-statement-syntax-proof/1',tools:pins,readPins:syntaxPins,
  captureSeal:CAPTURE_SEAL,typedSyntax:typed,sharedHeaderCount:a.sharedHeaderCount,
  authority:'FIXED_ACTUAL_SYNTHETIC_CLANG_TYPED_SYNTAX_CAPTURE_NOT_CURRENT_WAVE_SOURCE',
  compilerInvocationsInThisCheck:0,currentSourceVerifierInvocations:0,externalPrimitiveResponseAuthority:'NOT_ESTABLISHED',
  actualRuntime:'UNKNOWN',actualRminus:[],actualRplus:{kind:'OPEN',carrierClosed:false},newActualRows:0,mayPromoteLive:false};
 need(same(pins,ownPins()),'CLANG_STMT_TOOL_DRIFT');
 return finish(body);
}
// Attach an explicit *synthetic premise contract* to an independently
// captured typed syntax receipt. The syntax checker does not grant these.
function attach(syntax,template){
 const sourceFixture={format:'sbs.synthetic-normalized-typed-statement-fixture/1',
  fixtureName:'clang-typed-'+syntax.sourceSHA,subsetRef:SUBSET,
  authority:'DECLARED_SYNTHETIC_TYPED_STATEMENT_MATH_FIXTURE_NOT_ACTUAL_CLANG_AST_OR_CPP_QUALIFICATION',
  method:structuredClone(syntax.tree),actualRuntime:'UNKNOWN'};
 function visit(x){
  if(x.kind==='PrimitiveRead'||x.kind==='PrimitiveWrite'){
   need(x.typedReceiverRole==='DIRECT_THIS_FIELD_CHECKED','CLANG_STMT_MATH_TYPED_ROLE');
   delete x.typedReceiverRole;x.receiverRole='SAME_DECLARED_OWNER';
   x.normalPrimitiveResponse='ASSUMED_INDEPENDENT_SYNTHETIC_CONTRACT';
  }
  if(x.kind==='Declare')visit(x.initializer);
  if(x.kind==='If'){visit(x.condition.operand);x.then.forEach(visit);}
  if(x.kind==='Return')visit(x.expression);
 }
 sourceFixture.method.statements.forEach(visit);
 const sourceRef=digest(sourceFixture);
 // Reuse explicitly declared Stage82 synthetic mathematical assumptions as
 // assumptions only; not old complete physical or source proof.
 const scope={...structuredClone(template.scope),sourceRef},scopeRef=digest(scope);
 const fixture={sourceFixture,sourceRef,scope,scopeRef,
  ownerPatternRef:digest({scopeRef,role:'declaredSyntheticOwner'}),
  epochPatternRef:digest({scopeRef,role:'declaredSyntheticEpoch'}),
  locationRoles:Object.fromEntries(['readerCount','retiredVector','slots'].map(role=>[role,digest({scopeRef,role})]))};
 const premise={kind:'EXPLICIT_SYNTHETIC_CONDITIONAL_PRIMITIVE_FRAME_CALLER_CONTRACT_NOT_DERIVED_FROM_AST',
  syntaxRef:syntax.syntaxRef,sourceSHA:syntax.sourceSHA,sourceRef,scopeRef,primitiveCatalogueRef:catalogueRef,
  assumptions:scope.assumptions,actualRuntime:'UNKNOWN',externalLibraryBodiesQualified:false,actualCallerQualified:false};
 return {fixture,premise:finish(premise)};
}
function eventSemantics(x){
 // Ignore only new synthetic provenance/binding IDs. Preserve operation,
 // role, ordered payload value/SSA meaning and memory order.
 const keys=['primitive','role','type','value','vectorAtRead','memoryOrder','before','after','old','new','argument',
  'oldDiscarded','slot','engaged','engagedAfter','postSlots'];
 return Object.fromEntries(keys.filter(k=>Object.hasOwn(x,k)).map(k=>[k,x[k]]));
}
function transitionTerms(d){
 return {reset:{pre:d.reset.pre,post:d.reset.post,guard:d.reset.guard,completedClock:d.reset.completedClock,
  events:d.reset.primitiveEvents.map(eventSemantics)},
  paths:d.paths.map(p=>({path:p.path,guards:p.guards,status:p.status,post:p.post,outcome:p.outcome,
   methodClock:p.methodClock,collectClock:p.collectClock,clearExpressionCount:p.clearExpressionCount,
   roleMap:p.roleMap,mayRead:p.mayRead,mayWrite:p.mayWrite,framePreserved:p.framePreserved,
   primitiveEvents:p.primitiveEvents.map(eventSemantics)}))};
}
export function issueEffect(){
 const pins=ownPins();for(const p of Object.keys(effectPins))if(!p.startsWith(OLD+'receipts/')&&p!==OLD+'archive/ORACLE.json')fixed(effectPins,p);
 // Rebuild syntax first. No oracle nor old generated path values consumed
 // while deriving new normalized source+terms.
 const syntax=issueSyntax(),templates=json(effectPins,OLD+'archive/FIXTURES.json');
 const common=t=>Object.fromEntries(Object.entries(t.scope).filter(([k])=>k!=='sourceRef'));
 need(same(common(templates.baseline),common(templates.variant)),'CLANG_STMT_COMMON_SYNTHETIC_PREMISES');
 const items=syntax.typedSyntax.map(e=>{
  const x=attach(e.syntax,templates.baseline);
  return {syntaxRef:e.syntax.syntaxRef,sourceFile:e.syntax.sourceFile,premise:x.premise,derived:deriveSynthetic(x.fixture),
   normalizedFixture:x.fixture};
 });
 const old=json(effectPins,OLD+'receipts/proof.json'),oracle=json(effectPins,OLD+'archive/ORACLE.json');seals(old);
 need(old.sourceASTQualification==='ABSENT_SYNTHETIC_NORMALIZED_FIXTURE_ONLY'&&old.actualRuntime==='UNKNOWN'&&
  oracle.authority==='INDEPENDENT_ARITHMETIC_PREDICTION_IN_DECLARED_SYNTHETIC_FIXTURE_ONLY','CLANG_STMT_OLD_MATH_SCOPE');
 const transport=items.map((x,i)=>{
  const prior=[old.derived.baseline,old.derived.variant][i],d=x.derived;
  need(d.sourceRef!==prior.sourceRef&&d.scopeRef!==prior.scopeRef&&d.ownerPatternRef!==prior.ownerPatternRef&&
   d.epochPatternRef!==prior.epochPatternRef,'CLANG_STMT_NO_SCOPE_REUSE');
  const terms=transitionTerms(d),previous=transitionTerms(prior);
  need(same(terms,previous),'CLANG_STMT_INDEPENDENT_GENERATED_TERM_COMPARISON');
  return {sourceFile:x.sourceFile,newSyntheticSourceRef:d.sourceRef,oldSyntheticSourceRefCalibrationOnly:prior.sourceRef,
   newScopeRef:d.scopeRef,oldScopeRefCalibrationOnly:prior.scopeRef,transitionTermProjectionRef:digest(terms),
   allGuardsOrderedEffectPayloadsStoreReturnClockEqual:true,pointOrPhysicalIdentityTransported:false};
 });
 need(same(old.comparison.delta,oracle.delta)&&same(old.comparison.events,oracle.totalOldNewPrimitiveEvents)&&
  same(old.comparison.conditionalGoalFormulaCalibration,oracle.conditionalGoals),'CLANG_STMT_INDEPENDENT_OLD_ORACLE_MATCH');
 const body={format:'sbs.synthetic-clang-statement-conditional-effect-proof/1',tools:pins,readPins:effectPins,
  syntaxProofSeal:syntax.seal,syntaxRefs:items.map(x=>x.syntaxRef),captureSeal:CAPTURE_SEAL,items,
  comparison:{authority:'SYMBOLIC_TERM_EQUALITY_TO_PRIOR_INDEPENDENTLY_CALIBRATED_SYNTHETIC_MATH_SCOPE',
   priorProofSeal:old.seal,transport,templateCountsReusedByTermEquality:{known:old.comparison.known,open:old.comparison.open},
   deltaReusedByTermEquality:old.comparison.delta,primitiveEventCountsReusedByTermEquality:old.comparison.events,
   conditionalGoalCalibrationReusedByTermEquality:old.comparison.conditionalGoalFormulaCalibration,
   newConcreteTemplatedPointRowsGenerated:0,newIndependentGoalMonitorInvocations:0,
   actualOrSourceIdentityTransported:false},
  declaredContractAuthority:'PREMISES_EXPLICIT_INDEPENDENT_SYNTHETIC_ONLY_NOT_TYPED_AST_RESPONSE_AUTHORITY',
  compilerInvocationsInThisCheck:0,currentSourceVerifierInvocations:0,actualRuntime:'UNKNOWN',actualRminus:[],
  actualRplus:{kind:'OPEN',carrierClosed:false},newActualRows:0,mayPromoteLive:false};
 need(same(pins,ownPins()),'CLANG_STMT_TOOL_DRIFT');return finish(body);
}
export function check(candidate,kind){
 seals(candidate);const expected=kind==='syntax'?issueSyntax():issueEffect();
 need(same(candidate,expected),'CLANG_STMT_OFFLINE_PROOF_REPLAY');
 return {format:'sbs.synthetic-clang-statement-check/1',checked:true,kind,seal:expected.seal,
  captureSeal:CAPTURE_SEAL,compilerInvocationsInThisCheck:0,currentSourceVerifierInvocations:0,actualRuntime:'UNKNOWN',newActualRows:0};
}

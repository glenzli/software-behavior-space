// Current byte-matched header intake, anchored to the previously qualified
// filtered Clang declaration AST. New Clang/app/runtime execution is excluded.
import {readFileSync,statSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sha,digest,same,span,need} from '../qualified_cut/admission.mjs';
import {archive,PINS as OLD,RAW as RAW_OLD,SOURCE,SHA} from '../state_erasure/admission.mjs';
import {declarations} from '../behavior/clang.mjs';
export {sha,digest,same,span,need,SOURCE,SHA};
export const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
export const AST_SHA=RAW_OLD['ast.raw.jsonseq.gz'],GRAPH_SHA=RAW_OLD['graph.json.gz'];
export const TEST_FILE='apps/desktop/tests/playback_session_handoff_test.cpp',TEST_ARCHIVE='experiments/raii-release/archive/playback_session_handoff_test.cpp.txt',
 TEST_SHA='a35ddd45ac8bb2671fc69eecad5cb5ad1107436b25f5ab1d9c3e1fc07d347335',
 PROBE_FILE='experiments/state-erasure/archive/probe.cpp',PROBE_SHA=OLD['probe.cpp'];
export const PINS={
 'experiments/state-erasure/receipts/proof.json':'45338b934e291928c8f98309046ba1b3ea0bf4512a7861613fb32a5ea321a82b',
 'experiments/cpp-qualification/receipts/proof.json':'69c315c0f3ab255c2655096927fd89600737091e0ce343039030adbbaa269bcb',
 'src/cpp_qualification/frontend.mjs':'91a1d2cb3352024e902c529f30ae53f425d8ce9aba70ffd05032935a00bcf65c',
 'src/cpp_qualification/admission.mjs':'8810b00e2a86752dc54fa5cd563bc6e103acd0ea4919dfad752c57fed9947f9c',
 'src/state_erasure/admission.mjs':'2caf73db663d929ceffb4230fd2fce7393ca2f0bf941ea387dcbf10524115da3',
 'src/state_erasure/finite.mjs':'72d1490a599a0ac690f027b0260650d220a9960edc739c0a2604dd434b93927d',
 'src/behavior/clang.mjs':'26e1435561826182f87e775df3a12d7f891b2bf4ec9d0ab2707ec5763bdd1f86',
 'src/qualified_cut/admission.mjs':'c6047cfbe870872c1b6d304313508a853f24bab76eefcd940e6b23611748bb8c',
 'src/transfer/challenge.mjs':'106f3ec7da43b766a65e3ff928ec9668c5abbb781c5648454cc2914920229719',
 [TEST_ARCHIVE]:TEST_SHA,
};
export const ARCHIVE_PINS={header:SHA,astCompressed:OLD['ast.raw.jsonseq.gz'],astRaw:AST_SHA,sourceIR:OLD['source-ir.json'],
 stub:OLD['echo/audio/playback_stream.hpp'],probe:PROBE_SHA,carrierCompressed:OLD['graph.json.gz'],carrierRaw:GRAPH_SHA};
export function bounded(path,max=1048576){const s=statSync(path);need(s.isFile()&&s.size>0&&s.size<=max,'RAII_RELEASE_FILE_LIMIT');const b=readFileSync(path);need(b.length<=max,'RAII_RELEASE_FILE_LIMIT');return b;}
export function bytes(p,max=1048576){return bounded(join(ROOT,p),max);}
function pin(p){need(Object.hasOwn(PINS,p),'RAII_RELEASE_UNKNOWN_PIN');const b=bytes(p);need(sha(b)===PINS[p],'RAII_RELEASE_PIN_DRIFT: '+p);return b;}
export function header(){return archive('original.hpp');}
export function testBytes(){return pin(TEST_ARCHIVE);}
export function load(raw,test){
 for(const p of Object.keys(PINS))pin(p);
 need(Buffer.isBuffer(raw)&&sha(raw)===SHA&&raw.equals(header()),'RAII_RELEASE_CURRENT_HEADER_DRIFT');
 need(Buffer.isBuffer(test)&&sha(test)===TEST_SHA&&test.equals(testBytes()),'RAII_RELEASE_CURRENT_TEST_DRIFT');
 const ast=archive('ast.raw.jsonseq.gz'),ir=JSON.parse(archive('source-ir.json')),probe=archive('probe.cpp'),
  graph=JSON.parse(archive('graph.json.gz')); // carrier, not native evidence in routine check
 need(sha(ast)===AST_SHA&&ir.sourceSHA===SHA&&ir.path===SOURCE&&ir.producer.stubSHA===ARCHIVE_PINS.stub&&
  ir.genericLower.status==='UNKNOWN'&&sha(probe)===PROBE_SHA&&graph.source===SHA&&graph.irSHA===ARCHIVE_PINS.sourceIR,
  'RAII_RELEASE_ARCHIVE_BINDING');
 const old=JSON.parse(pin('experiments/state-erasure/receipts/proof.json')),
  cpp=JSON.parse(pin('experiments/cpp-qualification/receipts/proof.json'));
 const {seal,...body}=cpp;
 need(old.seal==='a928438a3ed96f0c1b0a12c14f71bdfaaa66e159b92dda7cf19ea8b27a197ca5'&&old.liveRuntime==='UNKNOWN'&&
  old.scope.sourceSHA===SHA&&old.scope.ownerCount===1&&old.scope.readerSlots===2&&old.scope.publicationFuel===3&&old.scope.retainedExternalOwners===true&&
  old.scope.graphSHA===GRAPH_SHA&&old.result.finite.states===252&&graph.full.states.length===252&&
  seal==='dc9fa2d9c6ff84a24c44331850b0e4f9608a455528275dba6a336c3b11f9a235'&&digest(body)===seal&&cpp.liveRuntime==='UNKNOWN'&&cpp.mayPromoteLive===false,
  'RAII_RELEASE_OLD_RECEIPT_SCOPE');
 const collect=cpp.relations.find(c=>c.id==='wave-collect-six-cells')?.relation;
 need(collect?.status==='QUALIFIED_CONDITIONAL'&&collect.rows.length===6&&collect.scopeRef==='df01b05e4579645bc554bf3be54fa8ddae2aaeaac1a2750c8126096f0b8df7e4'&&
  collect.sourceRef==='6c67e118a3eb2589bd24c56c9d876a0ca228d038ddfc629ed4082de721de39d7'&&collect.composition==='NOT_QUALIFIED'&&collect.actualRuntime==='UNKNOWN',
  'RAII_RELEASE_OLD_COLLECT_SCOPE');
 return {raw,test,probe,ast:declarations(ast.toString()),ir,graph,old,collect,oldCollectSeal:seal,
  parser:{producer:ir.producer.clang,astRawSHA:AST_SHA,stubSHA:ARCHIVE_PINS.stub,
   mode:'ARCHIVED_TYPED_DECLARATION_AST_EXACT_SUPPLIED_HEADER_BYTES_NO_NEW_CLANG',testCallerAST:'ABSENT',fixtureCallerAST:'ABSENT',
   externalLibraryBodies:'NOT_CAPTURED'}};
}

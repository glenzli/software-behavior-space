// Fixed archived source/AST intake. No clang invocation, live application,
// arbitrary header or candidate-provided AST is admitted.
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFileSync,statSync} from 'node:fs';
import {sha,digest,same,span,need} from '../qualified_cut/admission.mjs';
import {archive,PINS as OLD_ARCHIVE,RAW as OLD_RAW,SOURCE,SHA} from '../state_erasure/admission.mjs';
import {wave} from '../qualified_cut/frontends.mjs';
import {compileCut} from '../qualified_cut/compile.mjs';
import {declarations} from '../behavior/clang.mjs';
export {sha,digest,same,span,need,SOURCE,SHA};
export const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
export const AST_SHA=OLD_RAW['ast.raw.jsonseq.gz'];
export const ARCHIVE={
 source:OLD_ARCHIVE['original.hpp'],astCompressed:OLD_ARCHIVE['ast.raw.jsonseq.gz'],astRaw:AST_SHA,
 sourceIR:OLD_ARCHIVE['source-ir.json'],stub:OLD_ARCHIVE['echo/audio/playback_stream.hpp'],
 graph:OLD_RAW['graph.json.gz'],native:OLD_RAW['native.json.gz'],
 capturePlan:OLD_ARCHIVE['capture-plan.json'],staticManifest:OLD_ARCHIVE['static-manifest.sha256'],
 captureManifest:OLD_ARCHIVE['capture-manifest.sha256'],
};
export const PINS={
 'experiments/state-erasure/receipts/proof.json':'45338b934e291928c8f98309046ba1b3ea0bf4512a7861613fb32a5ea321a82b',
 'experiments/qualified-cut/receipts/proof.json':'bbc33f4b4c54812491781414166e4b225496a653cbbe0c1f0b8da34c0ab1e025',
 'src/state_erasure/admission.mjs':'2caf73db663d929ceffb4230fd2fce7393ca2f0bf941ea387dcbf10524115da3',
 'src/state_erasure/source.mjs':'80a3b10490cb25f720a5126af472f36ec1696b12df5e76f65ec7b2c044d64119',
 'src/state_erasure/certificate.mjs':'f6c622768332bac2fb116067df94b4df2d0758d85e746626623c3d25a27508dc',
 'src/state_erasure/finite.mjs':'72d1490a599a0ac690f027b0260650d220a9960edc739c0a2604dd434b93927d',
 'src/state_erasure/projections.mjs':'465d20543c5c5f1efb2f612c2005f1d789f7b714c407391816dc56a8332ecd96',
 'scripts/state_erasure.mjs':'62d6ea33232b9ca2ca8691e8a9a2ce13a47bc077344f6438fd89b16f69996189',
 'src/qualified_cut/admission.mjs':'c6047cfbe870872c1b6d304313508a853f24bab76eefcd940e6b23611748bb8c',
 'src/qualified_cut/frontends.mjs':'7bcbc2d64c3c5a222190a635bc93b3aaddb08974eab4732dfe532b19fe03aaa4',
 'src/qualified_cut/compile.mjs':'7e6493dee40450cdea31d9965d6721c2c4960ccb5cf541cd42f37ff666062b2f',
 'src/qualified_cut/certificate.mjs':'3f439fa7804188c1f6d6189e6063404add7e2458b97affbf3f2500f3bfec8fef',
 'scripts/qualified_cut.mjs':'14e3826898870359486800b0b067cedb14db499b39cc8a5db97d79b5c2fda9b0',
 'src/behavior/clang.mjs':'26e1435561826182f87e775df3a12d7f891b2bf4ec9d0ab2707ec5763bdd1f86',
 'src/compile/ir.mjs':'88579aa37087e1ddd178ef6465496ffebe90e9cfb517ac8fd57b8c456d7624b6',
 'src/transfer/challenge.mjs':'106f3ec7da43b766a65e3ff928ec9668c5abbb781c5648454cc2914920229719',
};
export function bytes(path,max=8*1024*1024){
 const p=join(ROOT,path),s=statSync(p);need(s.isFile()&&s.size<=max,'CPPQUAL_ARCHIVE_LIMIT');return readFileSync(p);
}
function pin(path){
 need(Object.hasOwn(PINS,path),'CPPQUAL_UNKNOWN_PIN');
 const b=bytes(path);need(sha(b)===PINS[path],'CPPQUAL_INPUT_DRIFT: '+path);return b;
}
export function sourceBytes(){return archive('original.hpp');}
export function load(raw){
 for(const p of Object.keys(PINS))pin(p);
 need(Buffer.isBuffer(raw)&&sha(raw)===SHA&&raw.equals(sourceBytes()),'CPPQUAL_ARCHIVED_SOURCE_DRIFT');
 const ast=archive('ast.raw.jsonseq.gz'),ir=JSON.parse(archive('source-ir.json'));
 need(sha(ast)===AST_SHA&&ir.sourceSHA===SHA&&ir.path===SOURCE&&ir.producer.stubSHA===ARCHIVE.stub&&
  ir.authority==='REVIEWED_TYPED_FRAGMENT'&&ir.genericLower.status==='UNKNOWN','CPPQUAL_ARCHIVED_AST_BINDING');
 const old=JSON.parse(pin('experiments/qualified-cut/receipts/proof.json'));
 const {seal,...body}=old;
 need(old.format==='sbs.qualified-cut-certificate/1'&&seal==='af43e8cb0969c4e83c7b9e1a07e229815df74aed28b77adf2a003c72583d07a1'&&
  digest(body)===seal&&old.liveRuntime==='UNKNOWN'&&old.mayPromoteLive===false,'CPPQUAL_OLD_CUT_SEAL');
 // Reuse only the prior Wave frontend/checker; it independently replays the
 // entire fixed Stage38 archive then projects all actual collect rows.
 // No Rust invocation or whole-project assertion is needed here.
 const w=wave(),results=w.plans.map(compileCut);
 for(const [i,p] of w.plans.entries()){
  const a=old.plans.filter(c=>c.action.id===p.action.id),b=old.results.filter(r=>r.action.id===p.action.id);
  need(a.length===1&&b.length===1&&same(p,a[0])&&same(results[i],b[0]),'CPPQUAL_OLD_WAVE_PLAN_OR_RESULT');
 }
 need(same(w.coverage,old.coverage.wave)&&same(w.expectations,old.comparison.wave.cellEvidence)&&
  w.coverage.actualCollectRows===252&&w.coverage.projectedCells===6&&
  w.expectations.reduce((n,x)=>n+x.count,0)===252,'CPPQUAL_OLD_WAVE_HISTORY');
 return {raw,ast:declarations(ast.toString()),ir,oldSeal:seal,oldPlans:w.plans,oldResults:results,
  history:w.expectations,coverage:w.coverage,archiveAuthority:'PINNED_STAGE38_CAPTURE_AND_STAGE42_TYPED_CUT_NOT_LIVE',
  parserConfig:{producer:ir.producer.clang,stubSHA:ARCHIVE.stub,sourceIRSHA:ARCHIVE.sourceIR,astRawSHA:AST_SHA,
   astCompressedSHA:ARCHIVE.astCompressed,sourceSHA:SHA,mode:'archived filtered Clang JSON declaration AST; no current parser invocation',
   genericLower:ir.genericLower,externalLibraryBody:'NOT_IN_CAPTURED_DECLARATION_AST'}};
}

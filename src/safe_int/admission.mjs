import {readFileSync,statSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {sha,digest,same,need,span} from '../qualified_cut/admission.mjs';
import {check as checkPy} from '../python_qualification/certificate.mjs';
import {pyTape} from '../symbolic_roster/tape.mjs';
export {sha,digest,same,need,span};
export const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
export const FILE='tools/raw-highlight-oracle/research_dng.py',SHA='19cfee436df2a68f8acf497e06f0a4ef5c43dc02ed84ab346c9505a0386d3ed4';
export const PY='experiments/python-qualification/receipts/proof.json',SYM='experiments/symbolic-roster/receipts/proof.json',
 ARCHIVE='experiments/python-qualification/archive/research_dng.py.txt';
export const PINS={
 [ARCHIVE]:SHA,[PY]:'76c36fbf1bb2d8a6be2264dcb8cc71a9dc0daa56dc8cc9eee37112fab1252efc',
 [SYM]:'a325ae1b2d8df60e2f1aa312c1ecabde1bf15edf01cdf308f9244c54d0a9a959',
 'src/python_qualification/admission.mjs':'d67a74b50cf7605dfd757a180d2936dba0572e21c511eac9c87a78ec839f18d0',
 'src/python_qualification/frontend.py':'1f85012618deb7ab54e5b5af009cb6f9a4ae832bf82d6eb3c7daab524d23f2bb',
 'src/python_qualification/compile.mjs':'04a10bc05aa5b1c9b7ea16915d8dd338d4b599256bdd5a5c4669db68719ea21a',
 'src/python_qualification/archive.mjs':'2386595060a7c82cb2b8b3d391a80404dedb571a65f9fb35e17a337ead227738',
 'src/python_qualification/certificate.mjs':'bdf0abc6c4784687c485de3c2726b9041e2ef87489c86407374fe9a156b5e5ce',
 'scripts/python_qualification.mjs':'8bdbfa7495595181327ae5dd7c0655fbc94ab6c9c1714e924b97cdfa2f324b8d',
 'src/symbolic_roster/tape.mjs':'23ee7c9089c8882a58a640f4a4acca4e8fdfc3c1e9ada5cd6569ca2dc9e6af26',
 'src/symbolic_roster/admission.mjs':'1abd3534c6458d15aeaa2fd2e0d411cb67734f16a8c982344c426073d71ca034',
 'src/compile/ir.mjs':'88579aa37087e1ddd178ef6465496ffebe90e9cfb517ac8fd57b8c456d7624b6',
 'src/transfer/challenge.mjs':'106f3ec7da43b766a65e3ff928ec9668c5abbb781c5648454cc2914920229719',
 'src/qualified_cut/admission.mjs':'c6047cfbe870872c1b6d304313508a853f24bab76eefcd940e6b23611748bb8c',
};
export function bytes(p,max=8*1024*1024){
 const f=join(ROOT,p),s=statSync(f);need(s.isFile()&&s.size<=max,'SAFEINT_FILE_LIMIT');return readFileSync(f);
}
function pin(p){need(Object.hasOwn(PINS,p),'SAFEINT_UNKNOWN_PIN');const b=bytes(p);need(sha(b)===PINS[p],'SAFEINT_INPUT_DRIFT: '+p);return b;}
export function load(){
 for(const p of Object.keys(PINS))pin(p);
 const raw=pin(ARCHIVE),old=JSON.parse(pin(PY)),sym=JSON.parse(pin(SYM)),check=checkPy(old),{seal,...body}=sym;
 need(check.checked&&check.seal==='18440f5a27f8887302a2761eb6424ca0abbb2d63feebaad1fd6e8e18dd313721'&&
   old.liveRuntime==='UNKNOWN'&&old.mayPromoteLive===false&&sym.liveRuntime==='UNKNOWN'&&sym.mayPromoteLive===false&&
   sym.format==='sbs.finite-symbolic-branch-roster/1'&&seal==='62a510efb27fb92454ecf0f54cc77f2b582382cc23c64bd0c12afc8a4fbb272c'&&
   seal===digest(body),'SAFEINT_OLD_SOURCE_RECEIPTS');
 const r=old.relations.find(c=>c.id==='shadow-orientation')?.relation,unknown=old.relations.find(c=>c.id==='shadow-matrix-unsupported')?.relation,
  symbolic=sym.relations.find(c=>c.id==='shadow-orientation');
 need(r?.status==='QUALIFIED_CONDITIONAL'&&r.counts.qualified===8&&r.counts.raised===4&&r.request.source.sha256===SHA&&
  r.request.entry==='_orientation'&&unknown?.status==='UNKNOWN'&&unknown.rows.length===1&&
  symbolic?.identity.sourceRelationDigest===digest(r)&&symbolic.identity.scopeRef===r.scopeRef,'SAFEINT_OLD_SCOPE');
 const oldTape=pyTape(r);need(same(oldTape,symbolic.tape),'SAFEINT_OLD_TAPE_DRIFT');
 const p=spawnSync('python3',['-I','-S','-B',join(ROOT,'src/safe_int/frontend.py')],{
  input:JSON.stringify({source:raw.toString('utf8'),parserConfig:r.frontend.parserConfig}),encoding:'utf8',timeout:5000,maxBuffer:1<<20});
 need(p.status===0&&!p.error,'SAFEINT_INDEPENDENT_AST: '+(p.stderr??'').slice(-350));
 const source=JSON.parse(p.stdout);
 need(source.status==='QUALIFIED_ABSTRACT_GUARDED_INT_TABLE_AST_GRAMMAR'&&source.sourceSHA===SHA&&
  same(source.parserConfig,r.frontend.parserConfig)&&source.parameter===r.frontend.parameter&&
  source.messagePrefix===r.frontend.analysis.rejection.messagePrefix&&same(source.table,r.frontend.analysis.table)&&
  same(source.anchors,r.frontend.anchors)&&same(source.branches,r.frontend.sourceRoster.branches.map(b=>({
    id:b.id,guardValue:b.when,exitKind:b.exitKind,events:b.events}))), 'SAFEINT_INDEPENDENT_AST_OLD_BINDING');
 const anchors=Object.fromEntries(Object.entries(source.anchors).map(([name,a])=>[name,span(raw,FILE,a.start,a.end,a)]));
 need(same(anchors,r.anchors),'SAFEINT_INDEPENDENT_BYTE_SPANS');
 return {source:{...source,anchors,annotationSpans:Object.fromEntries(Object.entries(source.annotationSpans).map(([name,a])=>[name,span(raw,FILE,a.start,a.end,a)]))},
  r,unknown,old,oldSymbolicSeal:sym.seal,oldTape,raw};
}

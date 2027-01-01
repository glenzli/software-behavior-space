// Fixed Stage54 source/parser and Stage60 tape evidence. No application code,
// module initialization, TypeScript transpile/emit, native or live evaluation.
import {readFileSync,statSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sha,digest,same,need,span} from '../qualified_cut/admission.mjs';
import {check as checkTS} from '../typescript_qualification/certificate.mjs';
import {parser,PARSER} from '../typescript_qualification/admission.mjs';
import {tsTape} from '../symbolic_roster/tape.mjs';
export {sha,digest,same,need,span,PARSER};
export const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
export const FILE='src/ui/tools.ts';
export const TS='experiments/typescript-qualification/receipts/proof.json';
export const SYM='experiments/symbolic-roster/receipts/proof.json';
export const ARCHIVE='experiments/typescript-qualification/archive/tools.ts.txt';
export const SHA='414a3f1e5a298022df530d62b6e4bdc1a9f643305f96ff317fa8c1003715afae';
export const PINS={
 [ARCHIVE]:SHA,[TS]:'e7a018673ec2d13f1cfa445a77ad3aa70606ab8cd07a12ee05a42fd16b9d0124',
 [SYM]:'a325ae1b2d8df60e2f1aa312c1ecabde1bf15edf01cdf308f9244c54d0a9a959',
 'src/typescript_qualification/admission.mjs':'595b0d7e06b9a76bfa9e70ad39fe74fb75799707930cf335a56561761117cb06',
 'src/typescript_qualification/frontend.mjs':'0e047b09c6218e5d71aa77fbfa2f5e5aff4440197b47dac6baa61fa1a66f8507',
 'src/typescript_qualification/compile.mjs':'2455bae080446aa188865aeac61c5bb17940b9d7e45af55dc502c730855d6963',
 'src/typescript_qualification/archive.mjs':'a38c76854365cb281eb255639ecbdae0a941b9e56774d5d114c770f084edf8a9',
 'src/typescript_qualification/certificate.mjs':'ff2194966e738959031d5df967d54f9556b47bd16643cdd85bfbbe106178ea9e',
 'scripts/typescript_qualification.mjs':'c807e10036a4419f610b1775658cd392a19896a1f0e1022b5b1f29cdc141f6d9',
 'src/symbolic_roster/tape.mjs':'23ee7c9089c8882a58a640f4a4acca4e8fdfc3c1e9ada5cd6569ca2dc9e6af26',
 'src/symbolic_roster/roster.mjs':'d05490d6674bd8d0df49cfc373a4c0eb371682cd4878563f8c03c634eb877289',
 'src/symbolic_roster/admission.mjs':'1abd3534c6458d15aeaa2fd2e0d411cb67734f16a8c982344c426073d71ca034',
 'src/symbolic_roster/certificate.mjs':'61a5184c37c676489b3b3a8205b1ac4e0f244e8a33c8b9cabfcf405fc7b08435',
 'src/compile/ir.mjs':'88579aa37087e1ddd178ef6465496ffebe90e9cfb517ac8fd57b8c456d7624b6',
 'src/transfer/challenge.mjs':'106f3ec7da43b766a65e3ff928ec9668c5abbb781c5648454cc2914920229719',
 'src/qualified_cut/admission.mjs':'c6047cfbe870872c1b6d304313508a853f24bab76eefcd940e6b23611748bb8c',
};
export function bytes(path,max=8*1024*1024){
 const p=join(ROOT,path),s=statSync(p);need(s.isFile()&&s.size<=max,'ERASEDSTR_FILE_LIMIT');return readFileSync(p);
}
function pin(path){
 need(Object.hasOwn(PINS,path),'ERASEDSTR_UNKNOWN_PIN');const b=bytes(path);need(sha(b)===PINS[path],'ERASEDSTR_INPUT_DRIFT: '+path);return b;
}
export function load(){
 for(const p of Object.keys(PINS))pin(p);
 const raw=pin(ARCHIVE),old=JSON.parse(pin(TS)),s=JSON.parse(pin(SYM)),check=checkTS(old),{seal,...body}=s;
 need(check.checked&&check.seal==='e41d77ee0dcd50047e7aff9281fc0793f68c23aa4a64b06aeb416a7742e5498e'&&
  old.liveRuntime==='UNKNOWN'&&old.mayPromoteLive===false&&s.liveRuntime==='UNKNOWN'&&s.mayPromoteLive===false&&
  s.format==='sbs.finite-symbolic-branch-roster/1'&&seal==='62a510efb27fb92454ecf0f54cc77f2b582382cc23c64bd0c12afc8a4fbb272c'&&seal===digest(body),
  'ERASEDSTR_OLD_SOURCE_RECEIPTS');
 const r=old.relations.find(c=>c.id==='paint-selection')?.relation,mixed=old.relations.find(c=>c.id==='paint-mixed-carrier')?.relation,
  symbolic=s.relations.find(c=>c.id==='paint-selection');
 need(r?.status==='QUALIFIED_CONDITIONAL'&&r.counts.qualified===19&&r.request.source.sha256===SHA&&r.request.entry==='isSelectionTool'&&
  mixed?.status==='PARTIAL_CONDITIONAL'&&mixed.rows.filter(x=>x.status==='UNKNOWN').length===2&&
  symbolic?.identity.sourceRelationDigest===digest(r)&&symbolic.identity.scopeRef===r.scopeRef,
  'ERASEDSTR_OLD_SOURCE_SCOPE');
 const tape=tsTape(r);need(same(tape,symbolic.tape),'ERASEDSTR_OLD_TAPE_DRIFT');
 const ts=parser();need(ts,'ERASEDSTR_PINNED_PARSER_REQUIRED');
 const text=raw.toString('utf8');need(Buffer.from(text).equals(raw),'ERASEDSTR_SOURCE_UTF8');
 const ast=ts.createSourceFile(FILE,text,ts.ScriptTarget.ES2022,true,ts.ScriptKind.TS);
 need(ast.parseDiagnostics.length===0,'ERASEDSTR_SOURCE_PARSE');
 return {raw,text,ast,ts,r,old,mixed,symbolic,tape,oldSymbolicSeal:s.seal};
}

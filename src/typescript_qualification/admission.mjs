// Existing pinned TypeScript parser; raw application bytes are parsed only.
import {readFileSync,statSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve,join,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sha,span,need} from '../qualified_cut/admission.mjs';
import {canonicalJSON as canonical,jsonDigest as digest} from '../transfer/challenge.mjs';
export {sha,span,need,canonical,digest};
export const eq=(a,b)=>canonical(a)===canonical(b);
export const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
export const COMPILER={version:'6.0.3',sha256:'569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39'};
export const PARSER={...COMPILER,target:'ES2022',scriptKind:'TS',setParentNodes:true,admission:'createSourceFile syntax AST, not type checker/transpile/execute'};
export const PINS={
 'experiments/compile/ts/adapter.mjs':'05c6ef99344528e82b40fc69622082121142f35d51f966de3ed476c0a6c997c9',
 'src/compile/ir.mjs':'88579aa37087e1ddd178ef6465496ffebe90e9cfb517ac8fd57b8c456d7624b6',
 'src/transfer/challenge.mjs':'106f3ec7da43b766a65e3ff928ec9668c5abbb781c5648454cc2914920229719',
 'src/qualified_cut/admission.mjs':'c6047cfbe870872c1b6d304313508a853f24bab76eefcd940e6b23611748bb8c',
};
export const ARCHIVE_PINS={
 'experiments/typescript-qualification/archive/tools.ts.txt':'414a3f1e5a298022df530d62b6e4bdc1a9f643305f96ff317fa8c1003715afae',
 'experiments/compile/evidence/freeze.json':'64bfd1040cd301b26cbde0ccf83fb31877ddcd30c4b9824d847589de073216bb',
 'experiments/compile/evidence/plan.json':'18f48543a899bc2c7dfbd6a9a0a432d9fac31919e5b84fcb91e06d55efbcd600',
 'experiments/compile/evidence/run.json':'40fcc2f287e9793c638804aa064ac44137a9f9e6156455422ec3adff635c9819',
 'experiments/compile/evidence/audit.json':'c7ba3fb25612a6d8ae94416ac08611e4800c755a5cbdf5a058036b992d92ccab',
};
export function bytes(path,max=8*1024*1024){
 const p=join(ROOT,path),s=statSync(p);need(s.isFile()&&s.size<=max,'TSQUAL_ARCHIVE_LIMIT');return readFileSync(p);
}
export function pinned(path,pins={...PINS,...ARCHIVE_PINS}){
 need(Object.hasOwn(pins,path),'TSQUAL_UNKNOWN_PIN');const b=bytes(path);need(sha(b)===pins[path],'TSQUAL_INPUT_DRIFT: '+path);return b;
}
const require=createRequire(import.meta.url);
// Resolution follows the pinned Stage15 installation, with an explicit offline
// path override for portable replay. No network, project package execution or imports.
export function parser(){
 for(const p of Object.keys(PINS))pinned(p,PINS);
 const override=process.env.SBS_COMPILE_TYPESCRIPT??process.env.SBS_PROSPECTIVE_TYPESCRIPT;
 if(override&&!isAbsolute(override))return null;
 const search=[ROOT,resolve(ROOT,'../paint'),resolve(ROOT,'../storybook-co-editor/app'),resolve(process.env.HOME??'','lab/paint'),
  resolve(process.env.HOME??'','lab/storybook-co-editor/app')];
 const paths=override?[override]:search.flatMap(folder=>{try{return [require.resolve('typescript',{paths:[folder]})];}catch{return [];}});
 for(const file of paths){
  try{
   const s=statSync(file);if(!s.isFile()||s.size>16*1024*1024||sha(readFileSync(file))!==COMPILER.sha256)continue;
   const ts=require(file);if(ts.version===COMPILER.version)return ts;
  }catch{}
 }
 return null;
}

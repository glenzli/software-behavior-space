import {readFileSync,statSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {canonicalJSON as canonical,jsonDigest as digest} from '../transfer/challenge.mjs';
import {span} from '../qualified_cut/admission.mjs';
export {canonical,digest,span};
export const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
export const sha=x=>createHash('sha256').update(x).digest('hex');
export const eq=(a,b)=>canonical(a)===canonical(b);
export function need(ok,reason){if(!ok)throw Error(reason);}
export const PINS={
 'experiments/compile/python/frontend.py':'5f459b2c20337cb51826d0747824f2bd3c305874fbe6f3692b747ffa9b983c60',
 'experiments/compile/python/adapter.mjs':'77cfef3943ea5b87b59116ba97aa0189d831447e6226c05c813477e2b9bc64f8',
 'src/compile/ir.mjs':'88579aa37087e1ddd178ef6465496ffebe90e9cfb517ac8fd57b8c456d7624b6',
 'src/transfer/challenge.mjs':'106f3ec7da43b766a65e3ff928ec9668c5abbb781c5648454cc2914920229719',
 'src/qualified_cut/admission.mjs':'c6047cfbe870872c1b6d304313508a853f24bab76eefcd940e6b23611748bb8c',
};
export const ARCHIVE_PINS={
 'experiments/python-qualification/archive/research_dng.py.txt':'19cfee436df2a68f8acf497e06f0a4ef5c43dc02ed84ab346c9505a0386d3ed4',
 'experiments/compile/evidence/freeze.json':'64bfd1040cd301b26cbde0ccf83fb31877ddcd30c4b9824d847589de073216bb',
 'experiments/compile/evidence/plan.json':'18f48543a899bc2c7dfbd6a9a0a432d9fac31919e5b84fcb91e06d55efbcd600',
 'experiments/compile/evidence/run.json':'40fcc2f287e9793c638804aa064ac44137a9f9e6156455422ec3adff635c9819',
 'experiments/compile/evidence/audit.json':'c7ba3fb25612a6d8ae94416ac08611e4800c755a5cbdf5a058036b992d92ccab',
 'experiments/compile/projection/control-plan.json':'a3f0c9af53c487f1660a52a31d6bb54a211d40c86c91d93877902ea3d867ea60',
 'experiments/compile/projection/python-boundary.json':'f5d351e7aec0b11685ac9d8e857b1f1ac7c491d5b81e44904424c3e373887b1b',
};
export function bytes(path,max=8*1024*1024){
 const p=join(ROOT,path),s=statSync(p);need(s.isFile()&&s.size<=max,'PYQUAL_ARCHIVE_LIMIT');return readFileSync(p);
}
export function pinned(path,pins={...PINS,...ARCHIVE_PINS}){
 need(Object.hasOwn(pins,path),'PYQUAL_UNKNOWN_PIN');const b=bytes(path);need(sha(b)===pins[path],'PYQUAL_INPUT_DRIFT: '+path);return b;
}
export function typedFrontend(raw,entry){
 for(const f of Object.keys(PINS))pinned(f,PINS);
 need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=262144,'PYQUAL_SOURCE_LIMIT');
 const text=raw.toString('utf8');need(Buffer.from(text,'utf8').equals(raw),'PYQUAL_SOURCE_UTF8');
 const r=spawnSync('python3',['-I','-S','-B',join(ROOT,'src/python_qualification/frontend.py')],{
   input:JSON.stringify({source:text,sourceSHA:sha(raw),entry}),encoding:'utf8',timeout:5000,maxBuffer:1<<20,
 });
 if(r.error||r.status!==0){
  return {python:null,parserConfig:null,frontendSHA:PINS['experiments/compile/python/frontend.py'],execution:'AST_ONLY_NO_APPLICATION_EXECUTION',ok:false,
   reason:'ast-tool-unavailable-or-unqualified',anchors:{},analysis:null,sourceRoster:{completeness:'OPEN_NO_SEMANTIC_ROSTER',branches:[],syntaxSites:[],syntaxTruncated:false}};
 }
 const out=JSON.parse(r.stdout);
 need(out.frontendSHA===PINS['experiments/compile/python/frontend.py']&&out.execution==='AST_ONLY_NO_APPLICATION_EXECUTION'&&
      typeof out.ok==='boolean'&&out.anchors&&out.sourceRoster,'PYQUAL_FRONTEND_RECEIPT');
 return out;
}

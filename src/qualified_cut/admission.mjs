// Source evidence roots are independent of a candidate action cut.
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {jsonDigest as digest,canonicalJSON} from '../transfer/challenge.mjs';

export const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
export const sha=x=>createHash('sha256').update(x).digest('hex');
export const same=(a,b)=>canonicalJSON(a)===canonicalJSON(b);
export {digest};
export function need(ok,reason){if(!ok)throw Error(reason);}
export const RUST='experiments/observation-certificates/shadow-preview-cas';
export const PINS={
 'experiments/state-erasure/receipts/proof.json':'45338b934e291928c8f98309046ba1b3ea0bf4512a7861613fb32a5ea321a82b',
 [RUST+'/MANIFEST.json']:'05f9b39f482c8404c222942d4fd8a89986b9964efcf5a79417b5c55520c68195',
 [RUST+'/evidence.json']:'b430a18dd3003f64d06c6852a5b2ce453ca34a68a0c1fda6fa4bfd2f7f01414c',
 [RUST+'/qualify-cas-portable.mjs']:'6fd2ffcd08455eb83b3dcac7979d567d8985be922c657d7ff7b573397950badc',
 [RUST+'/portable-qualification-result.json']:'2c0cebe1d1e188fe883492852e60009349c7aea9dd59b5b7f000c6b2d092f109',
 [RUST+'/verify-seal.mjs']:'5e33860d7e0128bd091cf1c9844a7127aa428faa2332f793a894b3c4b6b884ab',
 [RUST+'/registry.rs']:'415da987fd3480a452e979398ca6f2c62869cc8beb28284dfb4f3bd185375c5d',
 [RUST+'/claim-ast.json']:'61149fd16a68c648fab26c18f25c0434df3ec0359811521c794939f8234aa6f5',
 [RUST+'/cancel-ast.json']:'394852a4760188375c4e9068608451c92ac634156c0e599289d76d0ebf2d61f0',
 [RUST+'/source-boundary.json']:'289ab14ebcec2ae8cce24aeb6f5bc9c844b3119d02cd71d4420914623c0da9ee',
 [RUST+'/typed-cas-ledger.json']:'bcc476975c33fbaa90d21bbc8d1b4ed0ab3b203210b560ff033c4b5f6f8ea1ae',
 'src/compile/ir.mjs':'88579aa37087e1ddd178ef6465496ffebe90e9cfb517ac8fd57b8c456d7624b6',
 'src/transfer/challenge.mjs':'106f3ec7da43b766a65e3ff928ec9668c5abbb781c5648454cc2914920229719',
};
export function pinned(name){
 need(Object.hasOwn(PINS,name),'CUT_UNKNOWN_PIN');
 const path=join(ROOT,name),s=statSync(path);
 need(s.isFile()&&s.size<=8388608,'CUT_ARCHIVE_LIMIT');const b=readFileSync(path);
 need(sha(b)===PINS[name],'CUT_SOURCE_OR_TOOL_DRIFT');return b;
}
export function verifyPins(){for(const name of Object.keys(PINS))pinned(name);}
export function rustOffline(){
 // Exact reviewed read-only Node scripts. They consume only sealed AST,
 // source and receipt files; do not run the old build or native probe commands.
 const run=file=>{
  pinned(RUST+'/'+file);
  const p=spawnSync(process.execPath,['--max-old-space-size=96',file],{cwd:join(ROOT,RUST),encoding:'utf8',timeout:10000,maxBuffer:1048576});
  need(p.status===0&&!p.error,'CUT_OLD_RUST_CHECK '+(p.stderr??'').slice(-500));return JSON.parse(p.stdout);
 };
 const manifest=run('verify-seal.mjs'),qualification=run('qualify-cas-portable.mjs');
 need(manifest.integrity==='PASS'&&manifest.binaries===0&&same(qualification,JSON.parse(pinned(RUST+'/portable-qualification-result.json')))&&
      qualification.qualification==='PASS'&&qualification.fullApplication==='UNKNOWN','CUT_RUST_ARCHIVE_SCOPE');
 return {manifest,qualification};
}

export function span(bytes,file,start,end,expected={}){
 const sourceSHA=sha(bytes);
 need(Buffer.isBuffer(bytes)&&typeof file==='string'&&Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&end>start&&end<=bytes.length,'CUT_SPAN_BOUNDS');
 const slice=bytes.subarray(start,end),text=slice.toString('utf8');
 need(Buffer.from(text).equals(slice),'CUT_SPAN_ENCODING');
 const startLine=bytes.subarray(0,start).toString('utf8').split('\n').length,endLine=bytes.subarray(0,end-1).toString('utf8').split('\n').length;
 const out={file,sourceSHA,start,end,startLine,endLine,sha256:sha(slice)};
 for(const [k,v] of Object.entries(expected)){
  if(k==='text')need(v===text,'CUT_SPAN_TEXT');
  else if(k==='line')need(v===startLine,'CUT_SPAN_LINE');
  else if(Object.hasOwn(out,k))need(out[k]===v,'CUT_SPAN_DRIFT');
 }
 return {...out,ref:digest(out)};
}
export function lineSpan(bytes,file,line){
 const lines=bytes.toString('utf8').match(/[^\n]*\n|[^\n]+$/g);
 need(Number.isInteger(line)&&line>=1&&line<=lines.length,'CUT_DECLARATION_LINE');
 const start=Buffer.byteLength(lines.slice(0,line-1).join('')),end=start+Buffer.byteLength(lines[line-1]);
 return span(bytes,file,start,end,{line});
}

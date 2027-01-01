// Fixed archived synthetic statement math check; no external fixture/source.
import {readFileSync,lstatSync} from 'node:fs';
import {issue,check} from '../src/primitive_effect/statement_certificate.mjs';
try{
 const a=process.argv.slice(2);
 if(!a.length)console.log(JSON.stringify(issue()));
 else if(a.length===2&&a[0]==='--check'){
  const s=lstatSync(a[1]);if(!s.isFile()||s.isSymbolicLink()||s.size<=0||s.size>4*1024*1024)throw Error('SSA_PROOF_BOUND');
  console.log(JSON.stringify(check(JSON.parse(readFileSync(a[1],'utf8')))));
 }else throw Error('SSA_FIXED_OFFLINE_ROUTE');
}catch(e){console.log(JSON.stringify({checked:false,reason:e.message,actualRuntime:'UNKNOWN',mayPromoteLive:false}));process.exitCode=2;}

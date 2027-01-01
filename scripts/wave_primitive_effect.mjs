// Offline only: derive/check a fixed archived source primitive theorem.
import {readFileSync,lstatSync} from 'node:fs';
import {issue,check} from '../src/primitive_effect/wave.mjs';
try{
 const args=process.argv.slice(2);
 if(args.length===0)console.log(JSON.stringify(issue()));
 else if(args.length===2&&args[0]==='--check'){
  const f=args[1],s=lstatSync(f);
  if(!s.isFile()||s.isSymbolicLink()||s.size<=0||s.size>4*1024*1024)throw Error('WAVE_TAPE_INPUT_LIMIT');
  console.log(JSON.stringify(check(JSON.parse(readFileSync(f,'utf8')))));
 }else throw Error('WAVE_TAPE_FIXED_OFFLINE_ROUTE');
}catch(e){
 console.log(JSON.stringify({checked:false,reason:e.message,actualRuntime:'UNKNOWN',mayPromoteLive:false}));process.exitCode=2;
}

// Frozen, isolated, method-boundary Wave state-elimination receipt.
import {readFileSync,statSync} from 'node:fs';
import {issue,check,checkSource} from '../src/state_erasure/certificate.mjs';
const args=process.argv.slice(2);
let value;
try{
 if(args.length===1&&args[0]==='--proof')value=issue();
 else if(args.length===2&&args[0]==='--check'){
  const s=statSync(args[1]);if(!s.isFile()||s.size>8388608)throw Error('ERASURE_CERT_LIMIT');
  value=check(JSON.parse(readFileSync(args[1],'utf8')));
 }else if(args.length===2&&args[0]==='--source')value=checkSource(args[1]);
 else throw Error('usage: state_erasure.mjs --proof | --check FILE | --source EXACT_HEADER');
 process.stdout.write(JSON.stringify(value)+'\n');
}catch(e){process.stderr.write(String(e.message)+'\n');process.exitCode=2;}

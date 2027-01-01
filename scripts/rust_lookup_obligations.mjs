import {readFileSync,statSync} from 'node:fs';
import {issue,check} from '../src/rust_lookup_obligations/certificate.mjs';
import {need} from '../src/qualified_cut/admission.mjs';
const args=process.argv.slice(2);
try{
 if(args.length===0)console.log(JSON.stringify(issue()));
 else if(args.length===2&&args[0]==='--check'){
  const st=statSync(args[1]);need(st.isFile()&&st.size<=4194304,'RUSTLOOKUP_RECEIPT_LIMIT');
  console.log(JSON.stringify(check(JSON.parse(readFileSync(args[1],'utf8')))));
 }else throw Error('rust_lookup_obligations.mjs [--check proof.json]');
}catch(e){console.error(e.message);process.exitCode=1;}

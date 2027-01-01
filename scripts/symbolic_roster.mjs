import {readFileSync,statSync} from 'node:fs';
import {issue,check} from '../src/symbolic_roster/certificate.mjs';
try{
 const a=process.argv.slice(2);
 if(a.length===1&&a[0]==='--issue')console.log(JSON.stringify(issue()));
 else if(a.length===2&&a[0]==='--check'){
  const s=statSync(a[1]);if(!s.isFile()||s.size>8*1024*1024)throw Error('SYMROSTER_FILE_LIMIT');
  console.log(JSON.stringify(check(JSON.parse(readFileSync(a[1])))));
 }else throw Error('Use --issue or --check proof.json');
}catch(e){console.error(e.message);process.exitCode=1;}

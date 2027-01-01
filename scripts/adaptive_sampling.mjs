import {readFileSync,statSync} from 'node:fs';
import {issue,check} from '../src/adaptive_sampling/certificate.mjs';
try{
 const a=process.argv.slice(2);
 if(a.length===1&&a[0]==='--issue')console.log(JSON.stringify(issue()));
 else if(a.length===2&&a[0]==='--check'&&statSync(a[1]).isFile()&&statSync(a[1]).size<=8*1024*1024)
  console.log(JSON.stringify(check(JSON.parse(readFileSync(a[1],'utf8')))));
 else throw Error('Use --issue or --check proof.json');
}catch(e){console.error(e.stack);process.exitCode=1;}

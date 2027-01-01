import {readFileSync,statSync} from 'node:fs';
import {issue,check} from '../src/persistent_observer/certificate.mjs';
try{
 const args=process.argv.slice(2);
 if(args.length===1&&args[0]==='--issue')console.log(JSON.stringify(issue()));
 else if(args.length===2&&args[0]==='--check'&&statSync(args[1]).isFile()&&statSync(args[1]).size<=8*1024*1024)
  console.log(JSON.stringify(check(JSON.parse(readFileSync(args[1],'utf8')))));
 else throw Error('Use --issue or --check proof.json');
}catch(e){console.error(e.message);process.exitCode=1;}

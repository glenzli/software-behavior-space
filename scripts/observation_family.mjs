import {readFileSync,statSync} from 'node:fs';
import {catalog,issue,check} from '../src/observation_family/certificate.mjs';
import {need,checkWaveSource} from '../src/observation_family/admission.mjs';
function read(path,max=8388608){
 const s=statSync(path);need(s.isFile()&&s.size<=max,'FAMILY_FILE_LIMIT');return JSON.parse(readFileSync(path,'utf8'));
}
const args=process.argv.slice(2);
function usage(){throw Error('Use --catalog, --request file [--check proof], or --wave-source file');}
try{
 if(args.length===1&&args[0]==='--catalog')console.log(JSON.stringify(catalog()));
 else if(args.length===2&&args[0]==='--wave-source')console.log(JSON.stringify(checkWaveSource(args[1])));
 else if(args[0]==='--request'&&[2,4].includes(args.length)){
  const request=read(args[1],262144);
  if(args.length===2)console.log(JSON.stringify(issue(request)));
  else if(args[2]==='--check')console.log(JSON.stringify(check(request,read(args[3]))));
  else usage();
 }else usage();
}catch(error){console.error(error.message);process.exitCode=1;}

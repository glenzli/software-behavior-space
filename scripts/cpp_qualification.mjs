import {readFileSync,statSync} from 'node:fs';
import {issue,check,single,checkSingle} from '../src/cpp_qualification/certificate.mjs';
function read(p,max){
 const s=statSync(p);if(!s.isFile()||s.size>max)throw Error('CPPQUAL_FILE_LIMIT');return readFileSync(p);
}
try{
 const a=process.argv.slice(2);
 if(a.length===1&&a[0]==='--issue')console.log(JSON.stringify(issue()));
 else if(a.length===2&&a[0]==='--check')console.log(JSON.stringify(check(JSON.parse(read(a[1],8*1024*1024)))));
 else if(a[0]==='--source'&&[3,5].includes(a.length)){
  const request=JSON.parse(read(a[1],262144)),source=read(a[2],65536);
  if(a.length===3)console.log(JSON.stringify(single(request,source)));
  else if(a[3]==='--check')console.log(JSON.stringify(checkSingle(request,source,JSON.parse(read(a[4],8*1024*1024)))));
  else throw Error('Use --source request.json exact_header.hpp [--check proof.json]');
 }else throw Error('Use --issue, --check proof.json, or --source request.json exact_header.hpp [--check proof.json]');
}catch(e){console.error(e.message);process.exitCode=1;}

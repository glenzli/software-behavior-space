// Replay exact synthetic typed AST capture only. Never call Clang here.
import {readFileSync,lstatSync} from 'node:fs';
import {issueSyntax,issueEffect,check} from '../src/primitive_effect/clang_statement_certificate.mjs';
try{
 const a=process.argv.slice(2);
 if(a.length===1&&['syntax','effect'].includes(a[0]))console.log(JSON.stringify(a[0]==='syntax'?issueSyntax():issueEffect()));
 else if(a.length===3&&a[0]==='--check'&&['syntax','effect'].includes(a[1])){
  const s=lstatSync(a[2]);if(!s.isFile()||s.isSymbolicLink()||s.size<=0||s.size>4*1024*1024)throw Error('CLANG_STMT_PROOF_BOUND');
  console.log(JSON.stringify(check(JSON.parse(readFileSync(a[2],'utf8')),a[1])));
 }else throw Error('CLANG_STMT_FIXED_OFFLINE_ENTRY');
}catch(e){console.log(JSON.stringify({checked:false,reason:e.message,actualRuntime:'UNKNOWN',newActualRows:0}));process.exitCode=2;}

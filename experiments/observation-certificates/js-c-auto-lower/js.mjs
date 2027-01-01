import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const compiler=path.join(process.env.HOME,'lab/storybook-co-editor/app/node_modules/typescript/lib/typescript.js');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
assert.equal(sha(fs.readFileSync(compiler)),'569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39');
const ts=require(compiler), file='flush.js';
assert.equal(ts.version,'6.0.3');
const need=(x,why)=>{if(!x)throw Error(why)};
function parse(source){
 need(Buffer.byteLength(source)<=8192,'size cap');
 const ast=ts.createSourceFile(file,source,ts.ScriptTarget.ES2022,true,ts.ScriptKind.JS);
 need(ast.parseDiagnostics.length===0&&ast.statements.length===1,'one JS function');
 const f=ast.statements[0];need(ts.isFunctionDeclaration(f)&&f.name&&f.body&& !f.asteriskToken&&!f.type&&!f.typeParameters&&!f.modifiers?.length,'ordinary synchronous JS');
 need(f.parameters.length===3&&f.parameters.every(p=>ts.isIdentifier(p.name)&&!p.type&&!p.questionToken&&!p.dotDotDotToken&&!p.initializer&&!p.modifiers?.length),'three plain JS parameters; input contract exact bool');
 const names=f.parameters.map(p=>p.name.text);need(new Set(names).size===3,'unique parameters');
 let count=0;const walk=n=>{need(++count<=256,'node cap');ts.forEachChild(n,walk)};walk(ast);
 const span=n=>{const a=n.getStart(ast),b=n.getEnd();return {bytes:[Buffer.byteLength(source.slice(0,a)),Buffer.byteLength(source.slice(0,b))],sha256:sha(source.slice(a,b)),ast:ts.SyntaxKind[n.kind]}};
 return {ast,f,names,span};
}
function lower(source){
 const {ast,f,names,span}=parse(source);let journal=null;
 function E(n,scope){
  const o={type:'bool',source:span(n)};
  if(ts.isIdentifier(n)){need(scope.has(n.text),'read not known bool');return {...o,op:'read',name:n.text}}
  if(n.kind===ts.SyntaxKind.TrueKeyword||n.kind===ts.SyntaxKind.FalseKeyword)return {...o,op:'literal',value:n.kind===ts.SyntaxKind.TrueKeyword};
  if(ts.isPrefixUnaryExpression(n)&&n.operator===ts.SyntaxKind.ExclamationToken)return {...o,op:'not',arg:E(n.operand,scope)};
  if(ts.isBinaryExpression(n)&&[ts.SyntaxKind.AmpersandAmpersandToken,ts.SyntaxKind.BarBarToken].includes(n.operatorToken.kind))
   return {...o,op:n.operatorToken.kind===ts.SyntaxKind.AmpersandAmpersandToken?'and':'or',args:[E(n.left,scope),E(n.right,scope)]};
  throw Error('unsupported expression '+ts.SyntaxKind[n.kind]);
 }
 function B(nodes,scope,top=false){
  const code=[];scope=new Set(scope);
  for(const [i,n] of [...nodes].entries()){
   const o={source:span(n)};
   if(ts.isVariableStatement(n)){
    need(top&&(n.declarationList.flags&ts.NodeFlags.Const)!==0&&n.declarationList.declarations.length===1&&!n.modifiers?.length,'only top fresh const list');
    const d=n.declarationList.declarations[0];need(ts.isIdentifier(d.name)&&!d.type&&d.initializer&&ts.isArrayLiteralExpression(d.initializer)&&!d.initializer.elements.length&&journal===null&&!scope.has(d.name.text),'fresh unaliased list');
    journal=d.name.text;code.push({...o,op:'fresh_list',name:journal,type:'list_bool',rhs_source:span(d.initializer)});
   }else if(ts.isIfStatement(n)){
    need(ts.isBlock(n.thenStatement)&&(!n.elseStatement||ts.isBlock(n.elseStatement)),'explicit blocks');
    code.push({...o,op:'if',test:E(n.expression,scope),then:B(n.thenStatement.statements,scope),else:n.elseStatement?B(n.elseStatement.statements,scope):[]});
   }else if(ts.isExpressionStatement(n)){
    const x=n.expression;
    if(ts.isBinaryExpression(x)){
     need(x.operatorToken.kind===ts.SyntaxKind.EqualsToken&&ts.isIdentifier(x.left)&&scope.has(x.left.text),'only existing bool assignment');
     code.push({...o,op:'assign',name:x.left.text,type:'bool',value:E(x.right,scope)});
    }else{
     need(ts.isCallExpression(x)&&!x.questionDotToken&&ts.isPropertyAccessExpression(x.expression)&&!x.expression.questionDotToken&&
          ts.isIdentifier(x.expression.expression)&&x.expression.expression.text===journal&&x.expression.name.text==='push'&&x.arguments.length===1&&!x.typeArguments,'fresh list push only');
     code.push({...o,op:'append_local',name:journal,value:E(x.arguments[0],scope),call_source:span(x),effect:'local-returned-data'});
    }
   }else if(ts.isEmptyStatement(n)){code.push({...o,op:'pass'})}
   else if(ts.isReturnStatement(n)){
    need(top&&i===nodes.length-1&&n.expression&&ts.isArrayLiteralExpression(n.expression)&&n.expression.elements.length===3,'terminal product return');
    const [tag,state,log]=n.expression.elements;
    need(ts.isStringLiteral(tag)&&tag.text==='OK'&&ts.isArrayLiteralExpression(state)&&state.elements.length===names.length&&
         state.elements.every((x,i)=>ts.isIdentifier(x)&&x.text===names[i])&&ts.isIdentifier(log)&&log.text===journal,'known return shape');
    code.push({...o,op:'return',tag:tag.text,fields:[...state.elements].map(x=>E(x,scope)),journal,type:['atom',['tuple_bool',3],'list_bool']});
   }else throw Error('unsupported statement '+ts.SyntaxKind[n.kind]);
  }
  return code;
 }
 const code=B(f.body.statements,new Set(names),true);need(journal&&code.at(-1)?.op==='return','missing result');
 return {language:'JavaScript',source_sha256:sha(source),function:f.name.text,params:names.map(name=>({name,type:'bool'})),code,parser:{version:ts.version,scriptKind:'JS',sha256:sha(fs.readFileSync(compiler))}};
}
// Independent checker consults the parser AST and the claimed typed IR,
// never calls lower(). Every supported statement and expression must align.
function check(source,ir){
 const {f,names,span}=parse(source);
 assert.equal(ir.language,'JavaScript');assert.equal(ir.source_sha256,sha(source));assert.equal(ir.function,f.name.text);
 assert.deepEqual(ir.params,names.map(name=>({name,type:'bool'})));
 assert.deepEqual(ir.parser,{version:ts.version,scriptKind:'JS',sha256:sha(fs.readFileSync(compiler))});
 let journal=null;
 const A=(n,c)=>assert.deepEqual(c.source,span(n));
 function E(n,c){
  A(n,c);assert.equal(c.type,'bool');
  if(c.op==='literal'){assert([ts.SyntaxKind.TrueKeyword,ts.SyntaxKind.FalseKeyword].includes(n.kind));assert.equal(c.value,n.kind===ts.SyntaxKind.TrueKeyword)}
  else if(c.op==='read'){assert(ts.isIdentifier(n)&&names.includes(n.text)&&c.name===n.text)}
  else if(c.op==='not'){assert(ts.isPrefixUnaryExpression(n)&&n.operator===ts.SyntaxKind.ExclamationToken);E(n.operand,c.arg)}
  else if(c.op==='and'||c.op==='or'){assert(ts.isBinaryExpression(n)&&n.operatorToken.kind===(c.op==='and'?ts.SyntaxKind.AmpersandAmpersandToken:ts.SyntaxKind.BarBarToken)&&c.args.length===2);E(n.left,c.args[0]);E(n.right,c.args[1])}
  else throw Error('forged expression');
 }
 function B(nodes,code,top=false){
  assert.equal(nodes.length,code.length);
  for(const [i,n] of [...nodes].entries()){
   const c=code[i];A(n,c);
   if(c.op==='fresh_list'){
    assert(top&&journal===null&&ts.isVariableStatement(n)&&(n.declarationList.flags&ts.NodeFlags.Const)!==0&&n.declarationList.declarations.length===1&&!n.modifiers?.length);
    const d=n.declarationList.declarations[0];assert(ts.isIdentifier(d.name)&&!d.type&&c.name===d.name.text&&!names.includes(c.name)&&ts.isArrayLiteralExpression(d.initializer)&&d.initializer.elements.length===0);
    assert.equal(c.type,'list_bool');assert.deepEqual(c.rhs_source,span(d.initializer));journal=c.name;
   }else if(c.op==='assign'){
    assert(ts.isExpressionStatement(n)&&ts.isBinaryExpression(n.expression));let x=n.expression;
    assert(ts.isIdentifier(x.left)&&names.includes(x.left.text)&&x.left.text===c.name&&x.operatorToken.kind===ts.SyntaxKind.EqualsToken&&c.type==='bool');E(x.right,c.value);
   }else if(c.op==='if'){
    assert(ts.isIfStatement(n)&&ts.isBlock(n.thenStatement)&&(!n.elseStatement||ts.isBlock(n.elseStatement)));E(n.expression,c.test);B(n.thenStatement.statements,c.then);B(n.elseStatement?.statements??[],c.else);
   }else if(c.op==='append_local'){
    assert(ts.isExpressionStatement(n)&&ts.isCallExpression(n.expression));let x=n.expression;
    assert(!x.questionDotToken&&!x.typeArguments&&ts.isPropertyAccessExpression(x.expression)&&!x.expression.questionDotToken&&ts.isIdentifier(x.expression.expression)&&x.expression.expression.text===journal&&c.name===journal&&x.expression.name.text==='push'&&x.arguments.length===1&&c.effect==='local-returned-data');assert.deepEqual(c.call_source,span(x));E(x.arguments[0],c.value);
   }else if(c.op==='pass'){assert(ts.isEmptyStatement(n))}
   else if(c.op==='return'){
    assert(top&&i===nodes.length-1&&ts.isReturnStatement(n)&&ts.isArrayLiteralExpression(n.expression)&&n.expression.elements.length===3);
    const [tag,states,log]=n.expression.elements;assert(ts.isStringLiteral(tag)&&tag.text==='OK'&&c.tag==='OK'&&ts.isArrayLiteralExpression(states)&&states.elements.length===names.length&&c.fields.length===names.length&&ts.isIdentifier(log)&&log.text===journal&&c.journal===journal);
    for(let j=0;j<names.length;j++){assert(ts.isIdentifier(states.elements[j])&&states.elements[j].text===names[j]);E(states.elements[j],c.fields[j])}
    assert.deepEqual(c.type,['atom',['tuple_bool',3],'list_bool']);
   }else throw Error('forged instruction');
  }
 }
 B(f.body.statements,ir.code,true);assert(journal&&ir.code.at(-1).op==='return');return true;
}
function denied(fn){try{fn()}catch{return true}throw Error('forgery accepted')}
const source=fs.readFileSync(new URL('flush.js',import.meta.url),'utf8');
const variants={original:source,'omit-append':source.replace('journal.push(draft);',';'),'wrong-guard':source.replace('if (dirty)','if (draft)'),'sequential-read-after-write':source.replace('parity = !parity;','parity = dirty;'),'two-appends-order':source.replace('journal.push(draft);','journal.push(draft);\n    journal.push(!draft);')};
const points=[false,true].flatMap(d=>[false,true].flatMap(b=>[false,true].map(p=>[d,b,p])));
const records={};
for(const [name,code] of Object.entries(variants)){
 const ir=lower(code);assert(check(code,ir));
 // Only exact self-created accepted subset, pristine isolated VM realm.
 const output=JSON.parse(vm.runInNewContext(code+'\nJSON.stringify('+JSON.stringify(points)+'.map(x=>flush(...x)))',Object.create(null),{timeout:1000}));
 records[name]={ir,rows:output};
}
const rejects={
 'alias':source.replace('if (dirty)','const alias = journal;\n  if (dirty)'),
 'subscript':source.replace('journal.push(draft)','journal.push(draft[0])'),
 'prototype-write':source.replace('if (dirty)','Array.prototype.push = function(){};\n  if (dirty)'),
 'dynamic-call':source.replace('journal.push(draft)','mystery(draft)'),
 'untyped-TS-syntax':source.replace('draft, dirty','draft: boolean, dirty'),
 'exception':source.replace('journal.push(draft);','try {journal.push(draft);} catch {}'),
};
for(const [id,s] of Object.entries(rejects))assert(denied(()=>lower(s)),id);
const bad=structuredClone(records.original.ir);bad.code[1].then=[];assert(denied(()=>check(source,bad)));
const bad2=structuredClone(records.original.ir);bad2.source_sha256=sha(variants['wrong-guard']);assert(denied(()=>check(variants['wrong-guard'],bad2)));
console.log(JSON.stringify({records,unsupported:Object.keys(rejects),forged_rejected:2,inputs:points},null,2));

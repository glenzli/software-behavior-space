// Syntax-only adapter. The only loaded JavaScript is the exact reviewed compiler.
import {readFileSync,lstatSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url);
const hash=b=>createHash('sha256').update(b).digest('hex');
const MAX_SOURCE=8192,MAX_NODES=512,MAX_COMPILER=16*1024*1024;
export const COMPILER={version:'6.0.3',sha256:'569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39',target:'ES2022',scriptKind:'TS',setParentNodes:true};
class OpenSyntax extends Error{}
const admit=(ok,reason)=>{if(!ok)throw new OpenSyntax(reason);};
export function inspect(raw,entry,compilerPath){
 let parser=null;
 try{
  admit(typeof compilerPath==='string'&&isAbsolute(compilerPath),'TS_SCALAR_PARSER_UNQUALIFIED');
  try{
   const s=lstatSync(compilerPath);admit(s.isFile()&&s.size<=MAX_COMPILER,'TS_SCALAR_PARSER_UNQUALIFIED');
   const b=readFileSync(compilerPath);admit(b.length<=MAX_COMPILER&&hash(b)===COMPILER.sha256,'TS_SCALAR_PARSER_UNQUALIFIED');
  }catch(e){if(e instanceof OpenSyntax)throw e;throw new OpenSyntax('TS_SCALAR_PARSER_UNQUALIFIED');}
  let ts;try{ts=require(compilerPath);admit(ts.version===COMPILER.version&&hash(readFileSync(compilerPath))===COMPILER.sha256,'TS_SCALAR_PARSER_UNQUALIFIED');}catch{throw new OpenSyntax('TS_SCALAR_PARSER_UNQUALIFIED');}parser=COMPILER;
  const text=raw.toString('utf8');
  admit(raw.length>0&&raw.length<=MAX_SOURCE&&Buffer.from(text,'utf8').equals(raw)&&!text.startsWith('\ufeff')&&!text.includes('\x00')&&!text.replaceAll('\r\n','').includes('\r'),'TS_SCALAR_SOURCE_ENCODING');
  const ast=ts.createSourceFile('declared_scalar.ts',text,ts.ScriptTarget.ES2022,true,ts.ScriptKind.TS);
  admit(ast.parseDiagnostics.length===0,'TS_SCALAR_PARSE');
  let count=0;function countNodes(n){admit(++count<=MAX_NODES,'TS_SCALAR_AST_BUDGET');ts.forEachChild(n,countNodes);}countNodes(ast);
  function span(n){const start=Buffer.byteLength(text.slice(0,n.getStart(ast)),'utf8');const end=Buffer.byteLength(text.slice(0,n.getEnd()),'utf8');admit(0<=start&&start<end&&end<=raw.length,'TS_SCALAR_SPAN');return {start,end,sha256:hash(raw.subarray(start,end))};}
  function hint(n){if(!n)return null;admit(n.kind===ts.SyntaxKind.NumberKeyword||n.kind===ts.SyntaxKind.BooleanKeyword,'TS_SCALAR_ANNOTATION');return n.kind===ts.SyntaxKind.NumberKeyword?'int':'bool';}
  function literal(n,spelling){admit(/^(?:0|-?[1-9][0-9]*)$/.test(spelling),'TS_SCALAR_INTEGER_LITERAL');const value=Number(spelling);admit(Number.isSafeInteger(value)&&!Object.is(value,-0),'TS_SCALAR_INTEGER_LITERAL');return {op:'lit',value,anchor:span(n)};}
  const binary=new Map([[ts.SyntaxKind.PlusToken,'add'],[ts.SyntaxKind.MinusToken,'sub'],[ts.SyntaxKind.LessThanToken,'lt'],[ts.SyntaxKind.LessThanEqualsToken,'le'],[ts.SyntaxKind.GreaterThanToken,'gt'],[ts.SyntaxKind.GreaterThanEqualsToken,'ge'],[ts.SyntaxKind.EqualsEqualsEqualsToken,'eq'],[ts.SyntaxKind.ExclamationEqualsEqualsToken,'ne'],[ts.SyntaxKind.AmpersandAmpersandToken,'and'],[ts.SyntaxKind.BarBarToken,'or']]);
  function expr(n,depth=0){
   admit(depth<=48,'TS_SCALAR_EXPRESSION_BUDGET');
   if(ts.isParenthesizedExpression(n))return expr(n.expression,depth+1);
   if(ts.isIdentifier(n))return {op:'var',name:n.text,anchor:span(n)};
   if(n.kind===ts.SyntaxKind.TrueKeyword||n.kind===ts.SyntaxKind.FalseKeyword)return {op:'lit',value:n.kind===ts.SyntaxKind.TrueKeyword,anchor:span(n)};
   if(ts.isNumericLiteral(n))return literal(n,n.getText(ast));
   if(ts.isPrefixUnaryExpression(n)&&n.operator===ts.SyntaxKind.MinusToken&&ts.isNumericLiteral(n.operand))return literal(n,n.getText(ast));
   let op,kids;
   if(ts.isBinaryExpression(n)){op=binary.get(n.operatorToken.kind);kids=[n.left,n.right];}
   else if(ts.isPrefixUnaryExpression(n)&&n.operator===ts.SyntaxKind.ExclamationToken){op='not';kids=[n.operand];}
   else if(ts.isConditionalExpression(n)){op='if';kids=[n.condition,n.whenTrue,n.whenFalse];}
   admit(op,'TS_SCALAR_EXPRESSION_UNSUPPORTED');return {op,args:kids.map(x=>expr(x,depth+1)),anchor:span(n)};
  }
  function list(n){return ts.isBlock(n)?[...n.statements]:[n];}
  function terminal(stmts,depth=0){
   admit(stmts.length>0&&depth<=16,'TS_SCALAR_TERMINAL_REQUIRED');const n=stmts[0];
   if(ts.isReturnStatement(n)){admit(stmts.length===1&&n.expression,'TS_SCALAR_TERMINAL_REQUIRED');return {kind:'return',expr:expr(n.expression),anchor:span(n)};}
   admit(ts.isIfStatement(n),'TS_SCALAR_TERMINAL_REQUIRED');
   if(n.elseStatement)admit(stmts.length===1,'TS_SCALAR_TERMINAL_REQUIRED');
   return {kind:'branch',test:expr(n.expression),yes:terminal(list(n.thenStatement),depth+1),no:terminal(n.elseStatement?list(n.elseStatement):stmts.slice(1),depth+1),anchor:span(n)};
  }
  admit(ast.statements.length===1&&ts.isFunctionDeclaration(ast.statements[0]),'TS_SCALAR_SINGLE_DECLARATION');const f=ast.statements[0];
  admit(f.name&&f.name.text===entry&&f.body&&!f.asteriskToken&&!f.typeParameters?.length&&!f.modifiers?.length,'TS_SCALAR_FUNCTION');
  const params=f.parameters.map(p=>{admit(ts.isIdentifier(p.name)&&!p.initializer&&!p.dotDotDotToken&&!p.questionToken&&!p.modifiers?.length,'TS_SCALAR_PARAMETERS');return {name:p.name.text,hint:hint(p.type),anchor:span(p)};});
  const body=[...f.body.statements],bindings=[];
  while(body.length&&ts.isVariableStatement(body[0])){
   const b=body.shift(),d=b.declarationList;admit(bindings.length<4&&!b.modifiers?.length&&(d.flags&ts.NodeFlags.Const)!==0&&d.declarations.length===1,'TS_SCALAR_BINDING');
   const a=d.declarations[0];admit(ts.isIdentifier(a.name)&&a.initializer&&!a.exclamationToken,'TS_SCALAR_BINDING');bindings.push({name:a.name.text,hint:hint(a.type),expr:expr(a.initializer),anchor:span(b)});
  }
  const tree={entry:span(f),params,returnHint:hint(f.type),bindings,terminal:terminal(body)};
  try{admit(hash(readFileSync(compilerPath))===COMPILER.sha256,'TS_SCALAR_PARSER_UNQUALIFIED');}catch{throw new OpenSyntax('TS_SCALAR_PARSER_UNQUALIFIED');}
  return {ok:true,reason:null,parser,tree};
 }catch(e){if(e instanceof OpenSyntax)return {ok:false,reason:e.message,parser,tree:null};throw e;}
}

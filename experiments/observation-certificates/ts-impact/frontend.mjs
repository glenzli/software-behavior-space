/** Lightweight TypeScript source AST/index + finite guard IR. No Program, tsc,
 * app import, compilation or execution in this module. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
export const SRC=process.env.SBS_PAINT_SRC||'/Users/g4i/lab/paint/src';
const compiler=path.join(path.dirname(SRC),'node_modules/typescript/lib/typescript.js');
export const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
export const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export const digest=x=>sha(stable(x));export const check=(b,m)=>{if(!b)throw Error(m)};
check(sha(fs.readFileSync(compiler))==='569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39','pinned TS syntax parser');
export const ts=require(compiler);
const K=ts.SyntaxKind;
export const rootFile='editor/image-size.ts';
const pngFile='editor/png16.ts';
export const roots=['MAX_EDGE','MAX_PIXELS','checkImageSize'];
export function snapshot(){
 function files(p){return fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(e=>e.isDirectory()?files(path.join(p,e.name)):/\.tsx?$/.test(e.name)?[path.join(p,e.name)]:[])}
 return new Map(files(SRC).map(p=>[path.relative(SRC,p).replaceAll(path.sep,'/'),fs.readFileSync(p,'utf8')]));
}
export function parseAll(texts,previous=null){
 let parsed=0,reused=0;const map=new Map();
 for(const [f,text] of texts){
  if(previous?.has(f)&&previous.get(f).text===text){map.set(f,previous.get(f));reused++;continue}
  const sf=ts.createSourceFile(f,text,ts.ScriptTarget.Latest,true,f.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  check(!sf.parseDiagnostics.length,'source syntax diagnostic '+f);map.set(f,sf);parsed++;
 }return {map,parsed,reused};
}
function recurse(n,fn){fn(n);ts.forEachChild(n,k=>recurse(k,fn))}
function pos(sf,n){const a=n.getStart(sf),b=n.getEnd(),text=sf.text.slice(a,b);return {byteStart:Buffer.byteLength(sf.text.slice(0,a)),byteEnd:Buffer.byteLength(sf.text.slice(0,b)),sha256:sha(text),text}}
export function overlay(texts,graph,facet){
 const out=new Map(texts);let file,node,replace;
 if(facet==='limit') {file=rootFile;node=graph.rootAst.constants.MAX_EDGE.initializer;replace='4096'}
 else if(facet==='png_multiplier'){
  file=pngFile;const item=graph.ports.find(x=>x.file===pngFile&&x.function==='encodeProfiledRgba16'&&x.symbol==='checkImageSize');
  check(item,'actual PNG caller');let c;
  recurse(item.nextPrefix[0],n=>{if(ts.isNumericLiteral(n)&&n.text==='4'){check(!c,'unique PNG guard literal');c=n}});
  check(c,'PNG multiplier literal');node=c;replace='3'
 }else if(facet==='comment') {file=rootFile;node=graph.rootAst.guard;replace='// private nonsemantic comment\n'+node.getText(graph.map.get(file))}
 else if(facet==='unknown_alias'){
  file=pngFile;const item=graph.ports.find(x=>x.file===pngFile&&x.function==='encodeProfiledRgba16'&&x.symbol==='checkImageSize');
  node=item.statement;replace='const sizeGuardAlias = checkImageSize;\n  sizeGuardAlias(width, height);'
 }else if(facet==='unknown_control'){
  file=pngFile;const item=graph.ports.find(x=>x.file===pngFile&&x.function==='encodeProfiledRgba16'&&x.symbol==='checkImageSize');
  node=item.statement;replace='if (premultiplied) checkImageSize(width, height);'
 }else throw Error('facet');
 const sf=graph.map.get(file),a=node.getStart(sf),b=node.getEnd(),before=out.get(file);
 out.set(file,before.slice(0,a)+replace+before.slice(b));
 check([...out].filter(([f,t])=>t!==texts.get(f)).length===1,'localized overlay');
 return {texts:out,change:{file,beforeFile:sha(before),afterFile:sha(out.get(file)),sourceBefore:pos(sf,node),replacement:replace}};
}
function resolveFile(map,f,rel){
 if(!rel.startsWith('.'))return null;
 const b=path.posix.normalize(path.posix.join(path.posix.dirname(f),rel));
 return [b,b+'.ts',b+'.tsx',b+'/index.ts',b+'/index.tsx'].find(k=>map.has(k))||null;
}
function ancestor(n,p){for(let x=n.parent;x;x=x.parent){if(p(x))return x}return null}
function owner(n){
 const fn=ancestor(n,ts.isFunctionLike);
 if(!fn)return ['<module>',null];
 const cls=ancestor(fn,ts.isClassLike);
 const local=fn.name&&ts.isIdentifier(fn.name)?fn.name.text:ts.isConstructorDeclaration(fn)?'constructor':ts.isVariableDeclaration(fn.parent)&&ts.isIdentifier(fn.parent.name)?fn.parent.name.text:'<anonymous>';
 return [cls?.name?cls.name.text+'.'+local:local,fn];
}
function nameShadow(fn,alias){
 if(!fn)return false;let same=false;
 recurse(fn,n=>{if((ts.isParameter(n)||ts.isVariableDeclaration(n)||ts.isBindingElement(n)||ts.isFunctionDeclaration(n))&&n.name&&ts.isIdentifier(n.name)&&n.name.text===alias)same=true});
 return same;
}
function moduleIndex(map){
 const mods=new Map();
 for(const [f,sf] of map){
  const imports=new Map(),reexports=new Map(),decl=new Map(),unresolved=[];
  for(const n of sf.statements){
   if(ts.isImportDeclaration(n)&&ts.isStringLiteral(n.moduleSpecifier)){
    const from=resolveFile(map,f,n.moduleSpecifier.text),b=n.importClause?.namedBindings;
    if(b&&ts.isNamedImports(b)){for(const e of b.elements)if(!e.isTypeOnly&&!n.importClause.isTypeOnly)imports.set(e.name.text,{from,source:e.propertyName?.text||e.name.text,span:pos(sf,e)});}
    else if(b&&ts.isNamespaceImport(b)&&from)unresolved.push({kind:'namespace',from,span:pos(sf,n)});
   }else if(ts.isExportDeclaration(n)){
    const from=n.moduleSpecifier&&ts.isStringLiteral(n.moduleSpecifier)?resolveFile(map,f,n.moduleSpecifier.text):null;
    if(n.exportClause&&ts.isNamedExports(n.exportClause)){for(const e of n.exportClause.elements)if(!n.isTypeOnly&&!e.isTypeOnly)reexports.set(e.name.text,{from,source:e.propertyName?.text||e.name.text,span:pos(sf,e)});}
    else if(from)unresolved.push({kind:'export-star-or-namespace',from,span:pos(sf,n)});
   }else if(ts.isFunctionDeclaration(n)&&n.name&&n.modifiers?.some(m=>m.kind===K.ExportKeyword))decl.set(n.name.text,n);
   else if(ts.isVariableStatement(n)&&n.modifiers?.some(m=>m.kind===K.ExportKeyword))for(const v of n.declarationList.declarations)if(ts.isIdentifier(v.name))decl.set(v.name.text,v);
  }
  mods.set(f,{imports,reexports,decl,unresolved});
 }
 function origin(f,name,seen=new Set()){
  if(!f||!mods.has(f))return null;const k=f+'#'+name;if(seen.has(k))return null;const next=new Set(seen).add(k),m=mods.get(f);
  if(f===rootFile&&roots.includes(name)&&m.decl.has(name))return {symbol:name,route:[k]};
  const e=m.reexports.get(name);
  if(!e)return null;
  const i=e.from?e:m.imports.get(e.source);
  if(!i)return null;const o=origin(i.from,i.source,next);return o?{...o,route:[k,...o.route]}:null;
 }
 return {mods,origin};
}
export function graph(parsed){
 const {map}=parsed,{mods,origin}=moduleIndex(map),ports=[],unknown=[],aliases=[],exports=[];
 for(const [f,m] of mods){
  const sf=map.get(f),lookup=new Map();
  for(const [alias,i] of m.imports){const o=origin(i.from,i.source);if(o){lookup.set(alias,o);aliases.push({file:f,alias,...o,span:i.span})}}
  for(const [name,e] of m.reexports){const o=origin(f,name);if(o)exports.push({file:f,name,...o,span:e.span})}
  for(const u of m.unresolved){if(roots.some(r=>origin(u.from,r)))unknown.push({file:f,kind:u.kind,source:u.from,span:u.span})}
  let index=0;
  recurse(sf,n=>{
   if(ts.isCallExpression(n)&&n.expression.kind===K.ImportKeyword&&n.arguments[0]&&ts.isStringLiteral(n.arguments[0])){
    const from=resolveFile(map,f,n.arguments[0].text);if(roots.some(r=>origin(from,r)))unknown.push({file:f,kind:'dynamic-import',from,span:pos(sf,n)});
   }
   if(!ts.isIdentifier(n)||!lookup.has(n.text))return;
   if(ancestor(n,x=>ts.isImportDeclaration(x)||ts.isExportDeclaration(x)))return;
   if((ts.isPropertyAccessExpression(n.parent)&&n.parent.name===n)||(ts.isPropertyAssignment(n.parent)&&n.parent.name===n))return;
   const o=lookup.get(n.text),[func,fn]=owner(n),span=pos(sf,n);
   if(nameShadow(fn,n.text)){unknown.push({file:f,function:func,symbol:o.symbol,kind:'possible lexical shadow',span});return}
   if(o.symbol==='checkImageSize'){
    if(!ts.isCallExpression(n.parent)||n.parent.expression!==n){unknown.push({file:f,function:func,symbol:o.symbol,kind:'function value escape/alias',span});return}
    const call=n.parent;
    const statement=ts.isExpressionStatement(call.parent)?call.parent:null;
    // An if-body call still has standalone expression, but its control is not
    // the direct function body. Scope explicitly conditional on reaching it.
    const directBody=!!fn&&statement?.parent===fn.body;
    let nextPrefix=[];
    if(directBody&&ts.isBlock(statement.parent)){
     const ss=statement.parent.statements,i=ss.indexOf(statement);
     nextPrefix=ss.slice(i+1,i+3);
    }
    ports.push({id:f+'#'+func+'#call'+(++index),file:f,function:func,symbol:o.symbol,route:o.route,alias:n.text,
      callSpan:pos(sf,call),argumentSource:call.arguments.map(a=>a.getText(sf)),directFunctionBody:directBody,
      conditionalControl:directBody?'top-level direct call; earlier statements may reject':'nested/unanalysed branch; reachability unknown',
      argumentScope:'exact numeric argument values after evaluation; dynamic getters/header/earlier calls not qualified',
      call,statement,fn,nextPrefix});
   }else ports.push({id:f+'#'+func+'#constant'+(++index),file:f,function:func,symbol:o.symbol,route:o.route,alias:n.text,
      callSpan:span,conditionalControl:'direct imported constant read, unlowered consumer control/effect; UNKNOWN',kind:'constant-read',node:n});
  });
 }
 const rm=mods.get(rootFile),guard=rm.decl.get('checkImageSize'),constants=Object.fromEntries(roots.slice(0,2).map(k=>[k,rm.decl.get(k)]));
 check(guard&&Object.values(constants).every(Boolean),'root source declarations');
 return {map,ports,unknown,aliases,exports,rootAst:{guard,constants}};
}
const binOps=new Map([[K.BarBarToken,'or'],[K.AmpersandAmpersandToken,'and'],[K.LessThanToken,'lt'],[K.GreaterThanToken,'gt'],[K.LessThanEqualsToken,'le'],[K.GreaterThanEqualsToken,'ge'],[K.EqualsEqualsEqualsToken,'eq'],[K.ExclamationEqualsEqualsToken,'neq'],[K.AsteriskToken,'mul'],[K.PlusToken,'add'],[K.MinusToken,'sub']]);
function lowerExpr(n,env){
 if(ts.isParenthesizedExpression(n))return lowerExpr(n.expression,env);
 if(ts.isNumericLiteral(n))return ['literal-number',Number(n.text.replaceAll('_',''))];
 if(ts.isIdentifier(n)){check(env.has(n.text),'unqualified identifier '+n.text);return ['read',env.get(n.text)]}
 if(ts.isPropertyAccessExpression(n)){const key=n.expression.getText()+'.'+n.name.text;check(env.has(key),'unknown property '+key);return ['read',env.get(key)]}
 if(ts.isPrefixUnaryExpression(n)&&n.operator===K.ExclamationToken)return ['not',lowerExpr(n.operand,env)];
 if(ts.isBinaryExpression(n)){const op=binOps.get(n.operatorToken.kind);check(op,'unsupported binary operator');return [op,lowerExpr(n.left,env),lowerExpr(n.right,env)]}
 if(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)&&n.expression.expression.getText()==='Number'&&n.expression.name.text==='isInteger'&&n.arguments.length===1)return ['Number.isInteger',lowerExpr(n.arguments[0],env)];
 throw Error('unqualified expression '+ts.SyntaxKind[n.kind]);
}
function irType(ir){
 const [op,...a]=ir;
 if(op==='read'||op==='literal-number'){if(op==='literal-number')check(Number.isFinite(a[0]),'finite literal');return 'number'}
 if(op==='not'){check(irType(a[0])==='bool','not type');return 'bool'}
 if(op==='Number.isInteger'){check(irType(a[0])==='number','integer input');return 'bool'}
 if(['and','or'].includes(op)){check(a.every(x=>irType(x)==='bool'),'bool operator');return 'bool'}
 if(['lt','gt','le','ge','eq','neq'].includes(op)){check(a.every(x=>irType(x)==='number'),'numeric comparison');return 'bool'}
 if(['mul','add','sub'].includes(op)){check(a.every(x=>irType(x)==='number'),'numeric arithmetic');return 'number'}
 throw Error('unknown IR op '+op)
}
function guardRule(n,env){
 check(ts.isIfStatement(n)&&!n.elseStatement,'unqualified guard shape');const t=ts.isBlock(n.thenStatement)?n.thenStatement.statements:[n.thenStatement];
 check(t.length===1&&ts.isThrowStatement(t[0])&&ts.isNewExpression(t[0].expression)&&t[0].expression.expression.getText()==='Error'&&t[0].expression.arguments?.length===1&&ts.isStringLiteral(t[0].expression.arguments[0]),'unqualified throw');
 const test=lowerExpr(n.expression,env);check(irType(test)==='bool','guard not bool');return {test,terminal:['THROW',t[0].expression.arguments[0].text]}
}
function refs(ir,set=new Set()){
 if(Array.isArray(ir)){if(ir[0]==='read')set.add(ir[1]);else for(const v of ir)refs(v,set)}
 else if(ir&&typeof ir==='object')for(const v of Object.values(ir))refs(v,set);
 return [...set].sort()
}
export function qualify(graph){
 const sf=graph.map.get(rootFile),root=graph.rootAst,env=new Map([['width','width'],['height','height']]),consts={};
 for(const [k,n] of Object.entries(root.constants)){
  check(ts.isNumericLiteral(n.initializer),'unqualified exported constant');
  consts[k]={value:Number(n.initializer.text.replaceAll('_','')),source:pos(sf,n),semantic:['literal-number',Number(n.initializer.text.replaceAll('_',''))]};env.set(k,k)
 }
 check(root.guard.parameters.length===2&&root.guard.parameters.every((p,i)=>ts.isIdentifier(p.name)&&p.name.text===['width','height'][i]&&p.type?.kind===K.NumberKeyword&&!p.initializer&&!p.dotDotDotToken&&!p.questionToken)&&root.guard.body?.statements.length===1,'guard typed signature/body');
 const g=guardRule(root.guard.body.statements[0],env);
 const png=graph.ports.find(p=>p.file===pngFile&&p.function==='encodeProfiledRgba16'&&p.symbol==='checkImageSize');
 check(png&&png.directFunctionBody&&png.argumentSource.join(',')==='width,height'&&png.fn.body.statements[0]===png.statement,'PNG direct call/control not qualified');
 const pRule=guardRule(png.nextPrefix[0],new Map([['width','width'],['height','height'],['rgba.length','length']]));
 const pSf=graph.map.get(pngFile);
 const pNext=png.nextPrefix[1];check(pNext&&ts.isVariableStatement(pNext),'unknown cutoff changed');
 return {constants:consts,guard:{rule:g,source:pos(sf,root.guard),dependencyReads:refs(g),semanticKey:digest(g),scope:'exact number arguments, pristine Number.isInteger, Error, no coercion/interference; return undefined or typed throw'},
  png:{localRule:pRule,source:pos(pSf,png.nextPrefix[0]),call:png.callSpan,dependencyReads:refs(pRule),semanticKey:digest(pRule),
    after:'UNKNOWN/stop before unmodeled allocation and async compression; exact observed numeric rgba.length only',nextSource:pos(pSf,pNext),owner:png.id}}
}
export function semanticKeys(g,q){
 const constantKeys=Object.fromEntries(Object.entries(q.constants).map(([k,v])=>[k,digest(v.semantic)]));
 const guardKey=digest({rule:q.guard.rule,constants:Object.fromEntries(q.guard.dependencyReads.filter(k=>q.constants[k]).map(k=>[k,q.constants[k].value])),scope:q.guard.scope});
 const localKey=digest({rule:q.png.localRule,scope:q.png.after});
 const portKeys=Object.fromEntries(g.ports.map(p=>[p.id,digest({origin:p.symbol==='checkImageSize'?guardKey:constantKeys[p.symbol],route:p.route,argumentSource:p.argumentSource??null,control:p.conditionalControl})]));
 return {constantKeys,guardKey,localKey,pngPrefixKey:digest([guardKey,localKey]),portKeys};
}
export function serialGraph(g){
 return {ports:g.ports.map(({call,statement,fn,nextPrefix,node,...p})=>p),unknown:g.unknown,aliases:g.aliases,exports:g.exports};
}

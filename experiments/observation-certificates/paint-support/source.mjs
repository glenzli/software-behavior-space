import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';import crypto from 'node:crypto';import vm from 'node:vm';import assert from 'node:assert/strict';
const require=createRequire(import.meta.url),home=process.env.HOME,repo=path.join(home,'lab/paint'),file='src/editor/geometry.ts';
const compiler=path.join(home,'lab/storybook-co-editor/app/node_modules/typescript/lib/typescript.js');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
assert.equal(sha(fs.readFileSync(compiler)),'569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39');const ts=require(compiler);
const git=(...a)=>execFileSync('git',['-C',repo,...a]);
const rev=git('rev-parse','HEAD').toString().trim();assert.equal(rev,'6f740969ae0c6188e6845a9d62995f7890981669');
const bytes=git('show',rev+':'+file);assert(bytes.equals(fs.readFileSync(path.join(repo,file))));
const source=bytes.toString('utf8'),ast=ts.createSourceFile(file,source,ts.ScriptTarget.ES2022,true,ts.ScriptKind.TS);
assert.equal(ast.parseDiagnostics.length,0);
 // Conservative module-wide binding check for the standard undefined value.
 // Actual helpers have no other global value dependencies; imported geometry
 // types vanish under isolated transpilation. Unknown accesses rejected.
 function bindsUndefined(n){
   if(ts.isIdentifier(n))return n.text==='undefined';
   if(ts.isObjectBindingPattern(n)||ts.isArrayBindingPattern(n))return n.elements.some(e=>ts.isBindingElement(e)&&bindsUndefined(e.name));
   return false;
 }
 function scan(n){
   if(ts.isVariableDeclaration(n)||ts.isParameter(n)||ts.isFunctionDeclaration(n)||ts.isImportClause(n)||ts.isImportSpecifier(n)||ts.isNamespaceImport(n)||ts.isBindingElement(n)){
     if(n.name)assert(!bindsUndefined(n.name),'shadowed undefined value unsupported');
   }
   ts.forEachChild(n,scan);
 }
 scan(ast);
const need=(x,why)=>{if(!x)throw Error(why)};
const span=n=>{const a=n.getStart(ast),b=n.getEnd();return {bytes:[Buffer.byteLength(source.slice(0,a)),Buffer.byteLength(source.slice(0,b))],sha256:sha(source.slice(a,b)),ast:ts.SyntaxKind[n.kind]}};
const iface=name=>{const a=ast.statements.filter(n=>ts.isInterfaceDeclaration(n)&&n.name.text===name);assert.equal(a.length,1);return a[0]};
const fn=name=>{const a=ast.statements.filter(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name);assert.equal(a.length,1);return a[0]};
const fields=n=>[...n.members].map(m=>{
 need(ts.isPropertySignature(m)&&ts.isIdentifier(m.name)&&m.type&&!m.modifiers?.length,'data property only');
 return {name:m.name.text,optional:!!m.questionToken,type:m.type.getText(ast),source:span(m)};
});
const point=iface('Point'),placement=iface('Placement');
assert.equal(placement.heritageClauses.length,1);assert.equal(placement.heritageClauses[0].types[0].expression.getText(ast),'Point');
const schema=[...fields(point),...fields(placement)];
assert.deepEqual(schema.map(x=>[x.name,x.type,x.optional]),[
 ['x','number',false],['y','number',false],['turn','number',false],['flipX','boolean',false],['flipY','boolean',false],
 ['angle','number',true],['scale','number',true],['scaleY','number',true],['perspective','Quad',true],['mesh','Mesh',true],['puppet','PuppetWarp',true]
]);
const targets=['placementScale','placementScaleY','withLayerScales'],fns=Object.fromEntries(targets.map(n=>[n,fn(n)]));
function signature(f,helper){
 need(!f.asteriskToken&&!f.typeParameters&&f.body?.statements.length===1&&ts.isReturnStatement(f.body.statements[0]),'single return pure function only');
 const p=f.parameters;need(p.length===(helper?1:3)&&p.every(a=>ts.isIdentifier(a.name)&&a.type&&!a.initializer&&!a.dotDotDotToken&&!a.questionToken),'plain parameters');
 need(p[0].name.text==='place'&&p[0].type.getText(ast)==='Placement','record parameter');
 if(!helper)need(p[1].name.text==='x'&&p[2].name.text==='y'&&p[1].type.getText(ast)==='number'&&p[2].type.getText(ast)==='number','numeric action parameters');
 return f.body.statements[0].expression;
}
function lowerExpr(n,helper){
 const o={source:span(n)};
 if(ts.isNumericLiteral(n)){const v=Number(n.text);need(Number.isSafeInteger(v),'integer literal only');return {...o,op:'literal',value:v,type:'num'}}
 if(ts.isIdentifier(n)){
  if(n.text==='undefined')return {...o,op:'literal',value:'UNDEF',type:'opt_num'};
  need(!helper&&['x','y'].includes(n.text),'unknown identifier');return {...o,op:'arg',name:n.text==='x'?'sx':'sy',type:'num'};
 }
 if(ts.isPropertyAccessExpression(n)&&!n.questionDotToken){
  need(helper&&ts.isIdentifier(n.expression)&&n.expression.text==='place','direct record getter');
  const f=schema.find(x=>x.name===n.name.text);need(f?.type==='number'&&f.optional,'only optional numeric helper read');
  return {...o,op:'field',name:f.name,type:'opt_num'};
 }
 if(ts.isConditionalExpression(n)){const test=lowerExpr(n.condition,helper),a=lowerExpr(n.whenTrue,helper),b=lowerExpr(n.whenFalse,helper);
  need(test.type==='bool'&&[a.type,b.type].every(t=>t==='num'||t==='opt_num'),'typed conditional');
  return {...o,op:'ite',test,then:a,else:b,type:a.type===b.type?a.type:'opt_num'};
 }
 if(ts.isBinaryExpression(n)){
  const a=lowerExpr(n.left,helper),b=lowerExpr(n.right,helper);
  if(n.operatorToken.kind===ts.SyntaxKind.EqualsEqualsEqualsToken){need(a.type==='num'&&b.type==='num','numeric strict equality');return {...o,op:'eq',args:[a,b],type:'bool'}}
  if(n.operatorToken.kind===ts.SyntaxKind.QuestionQuestionToken){need(a.type==='opt_num'&&b.type==='num','nullish optional fallback');return {...o,op:'coalesce',args:[a,b],type:'num'}}
 }
 if(ts.isCallExpression(n)){
  need(helper&&!n.questionDotToken&&!n.typeArguments&&ts.isIdentifier(n.expression)&&n.expression.text==='placementScale'
       &&n.arguments.length===1&&ts.isIdentifier(n.arguments[0])&&n.arguments[0].text==='place','helper call whitelist');
  return {...o,op:'helper',name:'placementScale',type:'num'};
 }
 throw Error('unsupported expr '+ts.SyntaxKind[n.kind]);
}
function lower(){
 const helpers={};for(const k of targets.slice(0,2)){const f=fns[k];helpers[k]=lowerExpr(signature(f,true),true);need(helpers[k].type==='num','helper returns number')}
 const expr=signature(fns.withLayerScales,false);need(ts.isObjectLiteralExpression(expr),'record return');
 const [first,...ows]=expr.properties;need(ts.isSpreadAssignment(first)&&ts.isIdentifier(first.expression)&&first.expression.text==='place','first spread exact input record');
 const overrides={};
 for(const a of ows){need(ts.isPropertyAssignment(a)&&ts.isIdentifier(a.name)&&['scale','scaleY'].includes(a.name.text)&&!Object.hasOwn(overrides,a.name.text),'override unique admitted optional numeric');
 const v=lowerExpr(a.initializer,false);need(v.type==='opt_num'||v.type==='num','numeric override');overrides[a.name.text]={value:v,source:span(a)}}
 assert.deepEqual(Object.keys(overrides).sort(),['scale','scaleY']);
 return {schema,helpers,transition:{frame:'plain-data-spread',spread:span(first),overrides,return_source:span(expr)},target_spans:Object.fromEntries(targets.map(k=>[k,span(fns[k])]))};
}
// Independent AST/claimed-IR lockstep checker, not call lower().
function check(ir){
 assert.deepEqual(ir.schema,schema);
 function E(n,c,helper){
  assert.deepEqual(c.source,span(n));
  switch(c.op){
   case 'literal': if(c.value==='UNDEF'){assert(ts.isIdentifier(n)&&n.text==='undefined'&&c.type==='opt_num')}else assert(ts.isNumericLiteral(n)&&Number(n.text)===c.value&&Number.isSafeInteger(c.value)&&c.type==='num');break;
   case 'arg':assert(!helper&&ts.isIdentifier(n)&& (n.text==='x'?'sx':n.text==='y'?'sy':'?')===c.name&&c.type==='num');break;
   case 'field':assert(helper&&ts.isPropertyAccessExpression(n)&&!n.questionDotToken&&ts.isIdentifier(n.expression)&&n.expression.text==='place'&&n.name.text===c.name&&c.type==='opt_num');assert(schema.some(f=>f.name===c.name&&f.optional&&f.type==='number'));break;
   case 'eq':case 'coalesce':
    assert(ts.isBinaryExpression(n)&&n.operatorToken.kind===(c.op==='eq'?ts.SyntaxKind.EqualsEqualsEqualsToken:ts.SyntaxKind.QuestionQuestionToken)&&c.args.length===2);
    E(n.left,c.args[0],helper);E(n.right,c.args[1],helper);assert.deepEqual([c.args[0].type,c.args[1].type,c.type],c.op==='eq'?['num','num','bool']:['opt_num','num','num']);break;
   case 'ite':assert(ts.isConditionalExpression(n));E(n.condition,c.test,helper);E(n.whenTrue,c.then,helper);E(n.whenFalse,c.else,helper);
    assert.equal(c.test.type,'bool');assert([c.then.type,c.else.type].every(t=>['num','opt_num'].includes(t)));assert.equal(c.type,c.then.type===c.else.type?c.then.type:'opt_num');break;
   case 'helper':assert(helper&&ts.isCallExpression(n)&&ts.isIdentifier(n.expression)&&n.expression.text==='placementScale'&&c.name==='placementScale'&&!n.questionDotToken&&!n.typeArguments&&n.arguments.length===1&&ts.isIdentifier(n.arguments[0])&&n.arguments[0].text==='place'&&c.type==='num');break;
   default:throw Error('unknown edge');
  }
 }
 for(const k of targets.slice(0,2)){E(signature(fns[k],true),ir.helpers[k],true);assert.equal(ir.helpers[k].type,'num')}
 const val=signature(fns.withLayerScales,false);assert(ts.isObjectLiteralExpression(val)&&val.properties.length===3);
 const [first,...rest]=val.properties;assert(ts.isSpreadAssignment(first)&&ts.isIdentifier(first.expression)&&first.expression.text==='place'&&ir.transition.frame==='plain-data-spread');
 assert.deepEqual(ir.transition.spread,span(first));assert.deepEqual(ir.transition.return_source,span(val));
 const seen=new Set();for(const p of rest){assert(ts.isPropertyAssignment(p)&&ts.isIdentifier(p.name)&&!seen.has(p.name.text));seen.add(p.name.text);const c=ir.transition.overrides[p.name.text];assert.deepEqual(c.source,span(p));E(p.initializer,c.value,false);assert(['num','opt_num'].includes(c.value.type))}
 assert.deepEqual([...seen].sort(),['scale','scaleY']);assert.deepEqual(Object.keys(ir.transition.overrides).sort(),['scale','scaleY']);
 for(const k of targets)assert.deepEqual(ir.target_spans[k],span(fns[k]));
 return true;
}
const ir=lower();assert(check(ir));
const forged=structuredClone(ir);forged.transition.overrides.scaleY.value.test.args[1].name='sx';let rejected=0;
try{check(forged)}catch{rejected++}assert.equal(rejected,1);
const transSource=targets.map(k=>fns[k].getText(ast)).join('\n');
const compiled=ts.transpileModule(transSource,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},reportDiagnostics:true});
assert.equal(compiled.diagnostics.length,0);
const context=vm.createContext({exports:{}});vm.runInContext(compiled.outputText,context,{timeout:1000});
const F=context.exports,domain=JSON.parse(fs.readFileSync(new URL('domain.json',import.meta.url),'utf8'));
const keys=Object.keys(domain.state),actionKeys=Object.keys(domain.action);
function* product(object){const es=Object.entries(object);function* step(i,o){if(i===es.length){yield o;return}const [k,values]=es[i];for(const v of values)yield* step(i+1,{...o,[k]:v})}yield* step(0,{})}
const quad=[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}];Object.freeze(quad);
const prepare=p=>{const o={};for(const k of keys){const v=p[k];if(v!=='ABSENT')o[k]=v==='UNDEF'?undefined:v==='QUAD'?quad:v}return o};
const encode=o=>keys.map(k=>!Object.hasOwn(o,k)?'ABSENT':o[k]===undefined?'UNDEF':o[k]===quad?'QUAD':o[k]);
const hash=crypto.createHash('sha256');let points=0;
for(const s of product(domain.state))for(const a of product(domain.action)){
 const input=prepare(s),before=encode(input),out=F.withLayerScales(input,a.sx,a.sy);
 assert.notEqual(out,input);assert.deepEqual(encode(input),before);
 const post=encode(out),ex=keys.map(k=>k==='scale'?(a.sx===1?'UNDEF':a.sx):k==='scaleY'?(a.sx===a.sy?'UNDEF':a.sy):s[k]);
 assert.deepEqual(post,ex);const eff=[F.placementScale(out),F.placementScaleY(out)];assert.deepEqual(eff,[a.sx,a.sy]);
 hash.update(JSON.stringify([keys.map(k=>s[k]),actionKeys.map(k=>a[k]),post,eff])+'\n');points++;
}
console.log(JSON.stringify({revision:rev,file,blob:git('rev-parse',rev+':'+file).toString().trim(),source_sha256:sha(bytes),fixed_head_live_equal:true,
 compiler:{version:ts.version,sha256:sha(fs.readFileSync(compiler))},ir,forged_source_ir_rejected:rejected,
 isolated_source_sha256:sha(transSource),native_points:points,native_relation_sha256:hash.digest('hex'),
 scope:'actual isolated source functions, synthetic finite plain record inputs only; no product runtime/geometry/Proxy or dynamic effect claim'},null,2));

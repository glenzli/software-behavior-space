import fs from 'node:fs';import path from 'node:path';import {createRequire} from 'node:module';import crypto from 'node:crypto';import assert from 'node:assert/strict';import vm from 'node:vm';
const require=createRequire(import.meta.url), lab=process.env.SBS_LAB||'/Users/g4i/lab', repo=path.join(lab,'rhythm');
const pins={source:['src/music/midiCapture.ts','a280da21fc3235dec3f6589a0c7b445074b78eac3b17f63c160c6866a5f20448'],test:['src/music/midiCapture.test.ts','213d54d6b3a7165df5707d2deed344687facb1d3c0d7087fcb070552ae65b67a'],caller:['src/components/MidiRecordingDialog.tsx','053284982ba93729d852b2430496c5f46b0fd7f63ccf5f6b26cc25e782861876'],compiler:['storybook-co-editor/app/node_modules/typescript/lib/typescript.js','569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39']};
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
function pinned(key){const [f,h]=pins[key];const b=fs.readFileSync(path.join(key==='compiler'?lab:repo,f));assert.equal(sha(b),h,'pin drift '+f);return b}
pinned('compiler');const ts=require(path.join(lab,pins.compiler[0]));
const source=pinned('source').toString('utf8'), tests=pinned('test').toString('utf8'),caller=pinned('caller').toString('utf8');
function parse(text,file=pins.source[0],tsx=false){
 const opts={noLib:true,noResolve:true,types:[],target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext};
 const ast=ts.createSourceFile(file,text,opts.target,true,tsx?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 assert.equal(ast.parseDiagnostics.length,0,'parse diagnostics');
 // Restricted source-only host: local symbol binding without importing the app or TS lib.
 const host={getSourceFile:n=>n===file?ast:undefined,readFile:()=>undefined,fileExists:n=>n===file,getDefaultLibFileName:()=>'',getCurrentDirectory:()=>'',getCanonicalFileName:n=>n,useCaseSensitiveFileNames:()=>true,getNewLine:()=>'\n',writeFile:()=>{}};
 return {ast,check:ts.createProgram([file],opts,host).getTypeChecker(),text};
}
function inventory(text,classname){
 const {ast,check}=parse(text);
 const classes=ast.statements.filter(n=>ts.isClassDeclaration(n)&&n.name?.text===classname);
 assert.equal(classes.length,1);const klass=classes[0];
 const need=(q,m)=>{if(!q)throw Error(m)}; 
 const span=n=>{const a=n.getStart(ast),b=n.getEnd();return {bytes:[Buffer.byteLength(text.slice(0,a)),Buffer.byteLength(text.slice(0,b))],lines:[ast.getLineAndCharacterOfPosition(a).line+1,ast.getLineAndCharacterOfPosition(b).line+1],sha256:sha(text.slice(a,b)),kind:ts.SyntaxKind[n.kind]}};
 const mod=(n,k)=>n.modifiers?.some(m=>m.kind===k)||false;
 const name=n=>{need(n&&ts.isIdentifier(n),'static named members only');return n.text};
 const fields={},methods={},symIds=new Map(),nodes=new Map(),parent=new Map(),edges=[],unresolved=[];
 function addField(n,origin){
  const nm=name(n.name);need(!fields[nm],'duplicate field');
  const init=n.initializer;
  let kind=n.type?.getText(ast)||'inferred';
  if(init&&ts.isArrayLiteralExpression(init))kind='array-aggregate';
  if(init&&ts.isNewExpression(init)&&ts.isIdentifier(init.expression)&&init.expression.text==='Map')kind='map-aggregate';
  if(init&&ts.isNumericLiteral(init)&&!n.type)kind='number-inferred-literal';
  fields[nm]={name:nm,origin,type_syntax:n.type?.getText(ast)||null,storage_candidate_kind:kind,readonly:mod(n,ts.SyntaxKind.ReadonlyKeyword),private_ts:mod(n,ts.SyntaxKind.PrivateKeyword),initializer:init?.getText(ast)||null,source:span(n),runtime_ownership:'unproved'};
 }
 for(const m of klass.members){
  if(ts.isPropertyDeclaration(m)){addField(m,'field-declaration');continue}
  if(ts.isConstructorDeclaration(m)){for(const p of m.parameters)if(ts.isParameterPropertyDeclaration(p,m)){addField(p,'parameter-property-implicit-write')} }
  if(!(ts.isConstructorDeclaration(m)||ts.isMethodDeclaration(m)||ts.isGetAccessorDeclaration(m)))throw Error('unsupported member kind');
  const id=ts.isConstructorDeclaration(m)?'<constructor>':name(m.name);
  methods[id]={kind:ts.SyntaxKind[m.kind],source:span(m),private_ts:mod(m,ts.SyntaxKind.PrivateKeyword),parameters:m.parameters.map(p=>({name:name(p.name),type:p.type?.getText(ast)||null})),direct:[],closure_captures:[]};nodes.set(id,m);
 }
 function nearestCallable(n){for(let k=n;k;k=k.parent)if(ts.isMethodDeclaration(k)||ts.isGetAccessorDeclaration(k)||ts.isConstructorDeclaration(k)||ts.isArrowFunction(k)||ts.isFunctionExpression(k)||ts.isFunctionDeclaration(k))return k;return null}
 function collect(node,id){
  if(ts.isArrowFunction(node)||ts.isFunctionExpression(node)||ts.isFunctionDeclaration(node)){
   const binding=ts.isVariableDeclaration(node.parent)?node.parent.name:node.name;
   const nm=binding&&ts.isIdentifier(binding)?binding.text:'<callback>';
   const child=id+'/'+nm+'@'+span(node).bytes[0];methods[child]={kind:ts.SyntaxKind[node.kind],source:span(node),private_ts:false,parameters:node.parameters.map(p=>({name:ts.isIdentifier(p.name)?p.name.text:'<pattern>',type:p.type?.getText(ast)||null})),direct:[],closure_captures:[]};
   nodes.set(child,node);parent.set(child,id);const symbol=binding&&check.getSymbolAtLocation(binding);if(symbol)symIds.set(symbol,child);
   ts.forEachChild(node,k=>collect(k,child));return;
  }
  ts.forEachChild(node,k=>collect(k,id));
 }
 for(const [id,m] of [...nodes])if(m.body)collect(m.body,id);
 const nodeId=new Map([...nodes].map(([id,n])=>[n,id]));
 function thisPath(n){
  if(n.kind===ts.SyntaxKind.ThisKeyword)return [];
  if(ts.isPropertyAccessExpression(n)){const a=thisPath(n.expression);return a===null?null:[...a,n.name.text]}
  if(ts.isElementAccessExpression(n)){const a=thisPath(n.expression);return a===null?null:[...a,'<computed>']}
  return null;
 }
 function rec(id,kind,n,where,extra={}){methods[id].direct.push({kind,source:span(n),controls:where,...extra})}
 function captureThis(id){if(parent.has(id)&&!methods[id].closure_captures.some(c=>c.name==='this'))methods[id].closure_captures.push({name:'this',owner:parent.get(id),binding:span(nodes.get(parent.get(id)))})}
 function fieldOp(id,kind,node,where,p,extra={}){
  captureThis(id);
  if(!p||!p.length||!fields[p[0]]) {rec(id,'unknown-this-location',node,where,{path:p});return}
  rec(id,kind,node,where,{field:p[0],path:p,...extra});
 }
 const arithmetic=new Set(['min','max','floor']);
 const bareCalls=new Set(['Boolean']); // currently no class use; generic intrinsic annotation only
 const agg={array:{push:'aggregate-write'},map:{get:'aggregate-read',keys:'aggregate-iterator',values:'aggregate-iterator',set:'aggregate-write',delete:'aggregate-write',has:'aggregate-read'}};
 function visit(n,id,controls=[]){
  // Nested callable body belongs to its own graph, not outer direct effects.
  if(nodeId.has(n)&&nodeId.get(n)!==id)return;
  if(ts.isIdentifier(n)&&parent.has(id)){
   if(!(ts.isPropertyAccessExpression(n.parent)&&n.parent.name===n)&&!(ts.isPropertyAssignment(n.parent)&&n.parent.name===n)){
    const s=check.getSymbolAtLocation(n);if(s)for(const d of s.declarations||[]){const owner=nearestCallable(d);if(owner&&owner!==nodes.get(id)&&nodeId.has(owner)){const k={name:n.text,owner:nodeId.get(owner),binding:span(d)};if(!methods[id].closure_captures.some(c=>c.name===k.name&&c.owner===k.owner))methods[id].closure_captures.push(k)}} 
   }
  }
  if(n.kind===ts.SyntaxKind.ThisKeyword)captureThis(id);
  if(ts.isIfStatement(n)){
   visit(n.expression,id,controls);
   visit(n.thenStatement,id,[...controls,{kind:'if-true',condition:span(n.expression)}]);
   if(n.elseStatement)visit(n.elseStatement,id,[...controls,{kind:'if-false',condition:span(n.expression)}]);return;
  }
  if(ts.isForOfStatement(n)){
   rec(id,'iteration-cut',n,controls,{iterable:span(n.expression),obligation:'iterator semantics; mutation during iteration and termination/owner assumptions'});
   visit(n.expression,id,controls);visit(n.initializer,id,controls);visit(n.statement,id,[...controls,{kind:'for-of-body',iterable:span(n.expression)}]);return;
  }
  if(ts.isBinaryExpression(n)&&n.operatorToken.kind>=ts.SyntaxKind.FirstAssignment&&n.operatorToken.kind<=ts.SyntaxKind.LastAssignment){
   const p=thisPath(n.left);
   if(p&&p.length){
    fieldOp(id,p.length===1?'slot-write':'unknown-nested-write',n,controls,p,{rhs:span(n.right),operator:n.operatorToken.getText(ast)});
    if(n.operatorToken.kind!==ts.SyntaxKind.EqualsToken)fieldOp(id,'slot-read',n.left,controls,p);
    visit(n.right,id,controls);return;
   }
   // Unknown arbitrary assignment target is not silently pure.
   rec(id,'assignment-unqualified',n,controls,{lhs:span(n.left)});
  }
  if((ts.isPrefixUnaryExpression(n)||ts.isPostfixUnaryExpression(n))&&[ts.SyntaxKind.PlusPlusToken,ts.SyntaxKind.MinusMinusToken].includes(n.operator)){
   const p=thisPath(n.operand);if(p&&p.length){fieldOp(id,'slot-read',n,controls,p);fieldOp(id,p.length===1?'slot-write':'unknown-nested-write',n,controls,p,{operator:ts.SyntaxKind[n.operator]});return}
   rec(id,'assignment-unqualified',n,controls,{unknown:'unary update target'});
  }
  if(ts.isAwaitExpression(n)||ts.isYieldExpression(n)||ts.isThrowStatement(n)||ts.isTryStatement(n)||ts.isSwitchStatement(n)||ts.isWhileStatement(n)||ts.isForStatement(n)||ts.isForInStatement(n)||ts.isDoStatement(n)||ts.isConditionalExpression(n)){
   rec(id,'unqualified-control',n,controls,{obligation:'control/evaluation/terminal semantics not established'});
  }
  if(ts.isCallExpression(n)){
   const cal=n.expression,p=thisPath(cal);if(p)captureThis(id);let kind='unknown-call',extra={callee:cal.getText(ast)};
   if(p&&p.length===1&&methods[p[0]]){
    kind='intra-class-call';extra.target=p[0];extra.obligation='dispatch and receiver identity';
    edges.push({from:id,to:p[0],source:span(n),kind:'class-dispatch-conditional',controls});
   }else if(p&&p.length>=2&&fields[p[0]]){
    const fk=fields[p[0]].storage_candidate_kind;
    const table=fk==='array-aggregate'?agg.array:fk==='map-aggregate'?agg.map:{};
    kind=p.length===2&&table[p[1]]?table[p[1]]:'unknown-aggregate-call';
    extra={...extra,field:p[0],path:p,obligation:'standard builtin, alias/ownership, no replacement or reentrant overrides'};
    rec(id,'slot-read',cal.expression,controls,{field:p[0],path:[p[0]],role:'aggregate-handle'});
   }else if(ts.isIdentifier(cal)&&symIds.has(check.getSymbolAtLocation(cal))){
    kind='local-closure-call';extra.target=symIds.get(check.getSymbolAtLocation(cal));edges.push({from:id,to:extra.target,source:span(n),kind:'lexical-symbol-resolved',controls});
   }else if(ts.isPropertyAccessExpression(cal)&&ts.isIdentifier(cal.expression)&&cal.expression.text==='Math'&&arithmetic.has(cal.name.text)){
    kind='conditional-intrinsic';extra.obligation='standard Math and admitted numeric types (no NaN/coercion)';
   }else if(ts.isPropertyAccessExpression(cal)&&ts.isIdentifier(cal.expression)&&cal.expression.text==='Array'&&cal.name.text==='from'){
    kind='conditional-intrinsic';extra.obligation='standard Array.from and iterator/callback/evaluation semantics';
    for(const a of n.arguments){if(nodeId.has(a)){edges.push({from:id,to:nodeId.get(a),source:span(n),kind:'callback-conditional',controls});extra.callback=nodeId.get(a)}}
   }else if(ts.isIdentifier(cal)&&bareCalls.has(cal.text)){kind='conditional-intrinsic';extra.obligation='standard global binding';}
   rec(id,kind,n,controls,extra);
   if(kind.startsWith('unknown'))unresolved.push({method:id,source:span(n),reason:'unsupported call target or receiver'});
   for(const a of n.arguments)if(!nodeId.has(a))visit(a,id,controls);
   // For unrecognized callable expression, traverse as well so computed receiver/args not omitted.
   if(kind==='unknown-call')visit(cal,id,controls);
   return;
  }
  if(ts.isPropertyAccessExpression(n)||ts.isElementAccessExpression(n)){
   const p=thisPath(n);
   if(p&&p.length){
    if(fields[p[0]])fieldOp(id,p.includes('<computed>')?'unknown-computed-read':'slot-read',n,controls,p);
    else if(!methods[p[0]])rec(id,'unknown-this-location',n,controls,{path:p});
    if(ts.isElementAccessExpression(n)&&n.argumentExpression)visit(n.argumentExpression,id,controls);
    return;
   }
  }
  if(ts.isReturnStatement(n)&&n.expression){
   const refs=[];function collectRefs(x){const p=thisPath(x);if(p&&p.length&&fields[p[0]])refs.push(p[0]);ts.forEachChild(x,collectRefs)}
   collectRefs(n.expression);rec(id,'return-cut',n,controls,{direct_this_field_candidates:[...new Set(refs)].sort(),obligation:'object/iterator return alias and exit behavior; structural read not ownership proof'});
  }
  if(ts.isSpreadElement(n)||ts.isSpreadAssignment(n)){
   rec(id,'spread-shallow',n,controls,{value:span(n.expression),obligation:'shallow alias/iteration/accessors under JS runtime semantics'});
  }
  if(ts.isNewExpression(n))rec(id,'allocation-unqualified',n,controls,{callee:n.expression.getText(ast)});
  ts.forEachChild(n,k=>visit(k,id,controls));
 }
 for(const [id,n] of nodes){
  if(!n.body)continue;if(id==='<constructor>'){
   for(const f of Object.values(fields))
    methods[id].direct.push({kind:'slot-init-candidate',field:f.name,source:f.source,controls:[],initializer:f.initializer,obligation:'TS field definition, implicit undefined/initializer or parameter property lowering order; constructor assignment and allocation/alias semantics remain separate'});
  }
  visit(n.body,id);
 }
 // Transitive MAY effects by least fixed point over known same-class/local-call edges.
 // Conditional call edges included as possible. No path proof, no claim unknown calls are pure.
 const rw=Object.fromEntries(Object.entries(methods).map(([id,m])=>[id,{reads:new Set(m.direct.filter(e=>e.kind==='slot-read'||e.kind==='aggregate-read'||e.kind==='aggregate-iterator').map(e=>e.field)),writes:new Set(m.direct.filter(e=>['slot-write','aggregate-write','slot-init-candidate'].includes(e.kind)).map(e=>e.field))}]));
 let changed=true;while(changed){changed=false;for(const e of edges)for(const k of ['reads','writes'])for(const v of rw[e.to][k])if(!rw[e.from][k].has(v)){rw[e.from][k].add(v);changed=true}}
 for(const [id,x] of Object.entries(rw))methods[id].known_may={reads:[...x.reads].sort(),writes:[...x.writes].sort(),authority:'conditional source occurrence/call closure, not complete effect proof'};
 return {ast,check,klass,fields,methods,nodes,edges,unresolved,span,thisPath};
}
function lowerScalar(inv,id){
 const {nodes,fields,span,thisPath,check,ast}=inv;const m=nodes.get(id);
 const require=(b,msg)=>{if(!b)throw Error(msg)};
 require(m&&ts.isMethodDeclaration(m),'supported method only');
 const args=m.parameters.map(p=>{require(ts.isIdentifier(p.name)&&p.type?.getText(ast)==='number','typed integer premise');return p.name.text});
 const scalars=new Set(Object.keys(fields).filter(k=>['number | undefined','number','number-inferred-literal'].includes(fields[k].storage_candidate_kind)));
 const assumptions=['ordinary exact supplied JS integers; option undefined independent','actual receiver and standard globals Math.min/max unmodified; no accessor override, proxy or arbitrary external mutation during method','no claim JS numbers beyond admitted finite integer box'];
 function ex(n){
  const p=thisPath(n);
  if(p&&p.length===1&&scalars.has(p[0]))return ['state',p[0]];
  if(ts.isIdentifier(n)){if(n.text==='undefined'&&!(check.getSymbolAtLocation(n)?.declarations?.length))return ['undefined'];if(args.includes(n.text))return ['arg',n.text];throw Error('unsupported identifier')}
  if(ts.isNumericLiteral(n)){const v=Number(n.text);require(Number.isSafeInteger(v),'integer literal');return ['int',v]}
  if(ts.isBinaryExpression(n)&&[ts.SyntaxKind.EqualsEqualsEqualsToken,ts.SyntaxKind.MinusToken].includes(n.operatorToken.kind))return [n.operatorToken.kind===ts.SyntaxKind.MinusToken?'sub':'eq',ex(n.left),ex(n.right)];
  if(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)&&ts.isIdentifier(n.expression.expression)&&n.expression.expression.text==='Math'&&!(check.getSymbolAtLocation(n.expression.expression)?.declarations?.length)&&['min','max'].includes(n.expression.name.text)&&n.arguments.length===2)return [n.expression.name.text,...n.arguments.map(ex)];
  throw Error('unsupported expression '+ts.SyntaxKind[n.kind]);
 }
 function statement(n){
  if(ts.isReturnStatement(n)&&n.expression)return {op:'return',value:ex(n.expression),source:span(n)};
  if(ts.isIfStatement(n)&&!n.elseStatement)return {op:'if',cond:ex(n.expression),then:ts.isBlock(n.thenStatement)?n.thenStatement.statements.map(statement):[statement(n.thenStatement)],source:span(n)};
  if(ts.isExpressionStatement(n)&&ts.isBinaryExpression(n.expression)&&n.expression.operatorToken.kind===ts.SyntaxKind.EqualsToken){
   const p=thisPath(n.expression.left);require(p&&p.length===1&&scalars.has(p[0]),'unsupported target/alias/computed write');
   return {op:'assign',field:p[0],value:ex(n.expression.right),source:span(n)};
  }
  throw Error('unsupported statement '+ts.SyntaxKind[n.kind]);
 }
 return {format:'SBS.OwnedScalar.BIL.1',method:id,source:span(m),args,assumptions,program:m.body.statements.map(statement)};
}
const inv=inventory(source,'MidiCapture');
assert.deepEqual(Object.keys(inv.fields).sort(),['held','last','limitMs','notes','pedal','pedalDown','startedAt']);
const bil=lowerScalar(inv,'position');
const unknowns={};
for(const k of ['keys','sustain','finish','noteCount']){
 try{lowerScalar(inv,k);unknowns[k]='ADMITTED'}catch(e){unknowns[k]='UNKNOWN: '+e.message}
}
assert(Object.values(unknowns).every(s=>s.startsWith('UNKNOWN')));
for(const [k,text] of [
 ['computed_target',source.replace('this.last = Math.min','this["last"] = Math.min')],
 ['shadowed_accessor',source.replace('Math.min(this.limitMs','unknownMath.min(this.limitMs')],
 ['shadowed_math_parameter',source.replace('position(timeMs: number)', 'position(timeMs: number, Math: number)')],
 ['impure_callback',source.replace('return this.last;','return callback(this.last);')]
]){
 try{lowerScalar(inventory(text,'MidiCapture'),'position');unknowns[k]='BAD_ADMISSION'}catch(e){unknowns[k]='UNKNOWN: '+e.message}
 assert(unknowns[k].startsWith('UNKNOWN'));
}
const extraFixtures={
 computed:inventory(source.replace('this.last = Math.min','this["last"] = Math.min'),'MidiCapture'),
 update:inventory(source.replace('return this.last;','this.last++; return this.last;'),'MidiCapture'),
 alias:inventory(source.replace('this.notes.push({ ...note, end: time });','const alias = this.notes; alias.push({ ...note, end: time });'),'MidiCapture')
};
assert(extraFixtures.computed.methods.position.direct.some(e=>e.kind==='unknown-this-location'||e.kind==='unknown-nested-write'));
assert(extraFixtures.update.methods.position.direct.some(e=>e.operator==='PlusPlusToken'&&e.kind==='slot-write'));
assert(extraFixtures.alias.unresolved.some(e=>e.method.includes('keys/finish')));
const mutationInventory={
 computed_assignment_marks_unknown:true,increment_records_slot_read_write:true,
 alias_indirect_call_explicit_unknown:true,
 alias_unknown_note:'read of alias handle observed, arbitrary alias mutation is not silently frame'
};
// Check independent AST structural expectation derived from source review; precise named local closure and caller cuts.
const local=Object.keys(inv.methods).find(x=>x.startsWith('keys/finish@'));
assert(local);assert.deepEqual(inv.methods[local].known_may.writes,['held','notes']);assert(inv.methods[local].closure_captures.some(x=>x.name==='time'));assert(inv.methods[local].closure_captures.some(x=>x.name==='this'));
assert.deepEqual(inv.methods.position.known_may.writes,['last']);assert.deepEqual(inv.methods.finish.known_may.writes,['last']);
assert.deepEqual(inv.methods.keys.known_may.writes,['held','last','notes','pedal','startedAt']);
assert.deepEqual(inv.methods.sustain.known_may.writes,['last','pedal','pedalDown']);
// Caller inventory uses real AST spans and does not assert whole-react async behavior.
const cp=parse(caller,pins.caller[0],true), callerFns={};
function find(n){if(ts.isFunctionDeclaration(n)&&['finish','receive','arm','stop'].includes(n.name?.text)){
 const occurrence=[];function scan(x){if(ts.isCallExpression(x))occurrence.push({kind:'call',callee:x.expression.getText(cp.ast),optional:!!x.questionDotToken||x.expression.getText(cp.ast).includes('?.'),text:x.getText(cp.ast).slice(0,140),start:cp.ast.getLineAndCharacterOfPosition(x.getStart(cp.ast)).line+1});if(ts.isBinaryExpression(x)&&x.operatorToken.kind===ts.SyntaxKind.EqualsToken)occurrence.push({kind:'write-candidate',target:x.left.getText(cp.ast),text:x.getText(cp.ast).slice(0,140),start:cp.ast.getLineAndCharacterOfPosition(x.getStart(cp.ast)).line+1});ts.forEachChild(x,scan)}
 scan(n.body);callerFns[n.name.text]={line:cp.ast.getLineAndCharacterOfPosition(n.getStart(cp.ast)).line+1,sha256:sha(n.getText(cp.ast)),occurrence};
}ts.forEachChild(n,find)}find(cp.ast);
assert(callerFns.finish&&callerFns.finish.occurrence.some(x=>x.callee==='capture.current?.finish')&&callerFns.finish.occurrence.some(x=>x.target==='capture.current'&&x.text==='capture.current = null'));
assert(callerFns.arm?.occurrence.some(x=>x.target==='capture.current'&&x.text.includes('new MidiCapture')));
const compiled=ts.transpileModule(inv.klass.getText(inv.ast),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},reportDiagnostics:true});
assert.equal(compiled.diagnostics.length,0);const context=vm.createContext({exports:{}});vm.runInContext(compiled.outputText,context,{timeout:1000});const Class=context.exports.MidiCapture;
const native=[];
for(let limit=0;limit<=3;limit++)for(const start of [undefined,0,1,2])for(let last=0;last<=limit;last++)for(let t=0;t<=5;t++){
 const c=new Class(false,limit);c.startedAt=start;c.last=last;
 const r=c.position(t);
 native.push({input:{startedAt:start??null,last,limitMs:limit,timeMs:t},return:r,post:{last:c.last,startedAt:c.startedAt??null,limitMs:c.limitMs,pedalDown:c.pedalDown,notes:c.notes.length,pedal:c.pedal.length,held:c.held.size}});
}
function seed(){const c=new Class(false,100);c.keys({kind:'on',channel:0,pitch:60,velocity:1},100);return c}
const a=seed(),b=seed();const snapshot=a.finish(110);assert.equal(a.noteCount,b.noteCount);assert.equal(a.held.size,b.held.size);const before=[a.last,b.last];a.keys({kind:'off',channel:0,pitch:60,velocity:0},105);b.keys({kind:'off',channel:0,pitch:60,velocity:0},105);
const ta=a.finish(105),tb=b.finish(105);assert.equal(ta.notes[0].end,10);assert.equal(tb.notes[0].end,5);
const alias=seed();alias.keys({kind:'off',channel:0,pitch:60,velocity:0},105);const first=alias.finish(105);const share=first.notes[0]===alias.notes[0];first.notes[0].velocity=7;assert.equal(alias.finish(105).notes[0].velocity,7);assert(share);
const synthetic={finish_advances_time:{before,note_count_equal:1,first_snapshot_end:snapshot.end,same_future_action_time:105,post_note_end:[ta.notes[0].end,tb.notes[0].end]},shallow_completed_note_alias:{direct_reference_equal:share,after_mutating_returned_synthetic_item:alias.finish(105).notes[0].velocity,scope:'direct isolated caller mutation not authorized app behavior or current production reachability'}};
pinned('source');pinned('caller');pinned('test');pinned('compiler');
console.log(JSON.stringify({schema:'SBS.TS.StateInventory.1',pins,compiler:ts.version,method_inventory:inv.methods,state_candidates:inv.fields,call_edges:inv.edges,unresolved_calls:inv.unresolved,scalar_bil:bil,unsupported:unknowns,mutation_inventory_controls:mutationInventory,caller_cut_inventory:callerFns,native_source_sha256:sha(inv.klass.getText(inv.ast)),isolated_js_sha256:sha(compiled.outputText),native_rows:native,synthetic,limitations:['occurrence inventory not CFG-complete semantics','no alias analysis for arbitrary JS','no React, timer, external calls, audio or MIDI device runtime','private/readonly TS erased and not ownership evidence']},null,2));

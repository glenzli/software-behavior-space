/* Narrow AST/frame checker on frozen Storybook. No app build or general JS interpreter. */
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const repo=path.join(process.env.HOME,'lab/storybook-co-editor');
const rev='9e3353d39418f1577248dfe74d986099ebd4e16f';
const tsPath=path.join(repo,'app/node_modules/typescript/lib/typescript.js');
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(readFileSync(tsPath)),'569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39');
const ts=createRequire(import.meta.url)(tsPath);assert.equal(ts.version,'6.0.3');
const K=ts.SyntaxKind;
const git=(file)=>execFileSync('git',['--no-replace-objects','-C',repo,'show',rev+':'+file],
 {env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0'}});
const pins={
 'app/src/project/nativeSync.ts':'55ab7fa3a56e5190cad78df96620df8f09bf8e8acbe0f89cb59967fc54ab4b5d',
 'app/src/ProjectContext.tsx':'ce0c7a85b101595e16e3e0637555ba54bdd923e7d9cff647951ba0d2c394d6a5',
 'app/src/project/history.ts':'aafbf4a53cac688ce641afd496586c083b66680df117d29002250b2bcfcf3e98'
};
const src={},sourceBinding={};
for(const [file,pin] of Object.entries(pins)){
 const b=git(file);assert.equal(sha(b),pin);src[file]=b.toString('utf8');
 sourceBinding[file]={sha256:pin,liveSame:sha(readFileSync(path.join(repo,file)))===pin};
}
const native=src['app/src/project/nativeSync.ts'],provider=src['app/src/ProjectContext.tsx'];
const sf=(text,name='nativeSync.ts')=>{
 const f=ts.createSourceFile(name,text,ts.ScriptTarget.ES2022,true);
 assert.equal(f.parseDiagnostics.length,0,'TS parse');return f;
};
const id=(n,x)=>!!n&&ts.isIdentifier(n)&&n.text===x;
const prop=n=>ts.isIdentifier(n)?n.text:ts.isPropertyAccessExpression(n)&&!n.questionDotToken?prop(n.expression)+'.'+n.name.text:null;
const bin=(n,op,l,r)=>!!n&&ts.isBinaryExpression(n)&&n.operatorToken.kind===op&&prop(n.left)===l&&prop(n.right)===r;
const call=(n,callee,args)=>!!n&&ts.isCallExpression(n)&&!n.questionDotToken&&prop(n.expression)===callee&&n.arguments.length===args.length&&args.every((a,i)=>prop(n.arguments[i])===a);
const not=(n,name)=>ts.isPrefixUnaryExpression(n)&&n.operator===K.ExclamationToken&&prop(n.operand)===name;
const ret=(n,name)=>ts.isReturnStatement(n)&&(name===null?!n.expression:prop(n.expression)===name);
const retNull=n=>ts.isReturnStatement(n)&&n.expression?.kind===K.NullKeyword;
const block=n=>ts.isBlock(n)?Array.from(n.statements):[n];
function variable(st,name,initializer=null){
 assert.ok(ts.isVariableStatement(st));assert.equal(st.declarationList.declarations.length,1);
 const d=st.declarationList.declarations[0];assert.ok(id(d.name,name)&&d.initializer);
 if(initializer!==null)assert.equal(prop(d.initializer),initializer);
 return d.initializer;
}
function assignment(st,left,right){
 assert.ok(ts.isExpressionStatement(st)&&bin(st.expression,K.EqualsToken,left,right),left+'='+right);
}
function func(f,name){
 const a=f.statements.filter(n=>ts.isFunctionDeclaration(n)&&id(n.name,name));
 assert.equal(a.length,1);assert.ok(a[0].body);return a[0];
}
function sliceHash(n){return sha(n.getText());}
function range(n,f){return [f.getLineAndCharacterOfPosition(n.getStart(f)).line+1,
 f.getLineAndCharacterOfPosition(n.end).line+1]}
function oneDecl(root,name){
 const hits=[];const visit=n=>{if(ts.isVariableDeclaration(n)&&id(n.name,name))hits.push(n);ts.forEachChild(n,visit);};visit(root);
 assert.equal(hits.length,1,name);return hits[0];
}

function earlierContract(f){
 const d=func(f,'isEarlierRevision');assert.equal(d.parameters.length,2);
 assert.ok(id(d.parameters[0].name,'incoming')&&id(d.parameters[1].name,'current'));
 assert.equal(d.body.statements.length,1);const st=d.body.statements[0],e=st.expression;
 assert.ok(ts.isReturnStatement(st)&&ts.isBinaryExpression(e)&&e.operatorToken.kind===K.LessThanToken);
 assert.ok(call(e.left,'Date.parse',['incoming'])&&call(e.right,'Date.parse',['current']));
 // Still depends on intrinsic Date.parse with actual primitive strings; type annotations alone not evidence.
 return {sliceSha:sliceHash(d),lines:range(d,f),reads:['incoming','current'],writes:[],requires:['C-plain-revision','C-Date-intrinsic']};
}
// Conservative AST effect collector for *this* statement fragment. Unknown expressions/aliases
// are rejected, not assigned empty effects. Property access is permitted only with C-data contract.
function collect(branch){
 const reads=new Set(),writes=new Set(),locals=new Set(['project','update','undefined']);
 const inspect=e=>{
  if(ts.isIdentifier(e)){assert.ok(locals.has(e.text),'unbound '+e.text);return;}
  if(e.kind===K.NullKeyword||e.kind===K.TrueKeyword||e.kind===K.FalseKeyword)return;
  if(ts.isPropertyAccessExpression(e)&&!e.questionDotToken){inspect(e.expression);reads.add(prop(e));return;}
  if(ts.isPrefixUnaryExpression(e)&&e.operator===K.ExclamationToken){inspect(e.operand);return;}
  if(ts.isBinaryExpression(e)){
   if(e.operatorToken.kind===K.EqualsToken){
    assert.ok(ts.isPropertyAccessExpression(e.left)&&id(e.left.expression,'project')&&!e.left.questionDotToken,'non-owned write '+e.left.getText());
    inspect(e.right);writes.add(prop(e.left));return;
   }
   assert.ok([K.BarBarToken,K.ExclamationEqualsEqualsToken,K.EqualsEqualsEqualsToken,K.LessThanToken].includes(e.operatorToken.kind),'unsupported operator');
   inspect(e.left);inspect(e.right);return;
  }
  if(ts.isCallExpression(e)){
   assert.ok(call(e,'isEarlierRevision',['update.state.last_modified','deferred.state.last_modified']),'unknown call '+e.getText());
   for(const a of e.arguments)inspect(a);return;
  }
  throw Error('unsupported expr '+e.getText());
 };
 const ins=s=>{
  if(ts.isBlock(s)){for(const x of s.statements)ins(x);return;}
  if(ts.isVariableStatement(s)){
   assert.ok(s.declarationList.flags&ts.NodeFlags.Const);for(const d of s.declarationList.declarations){
    assert.ok(ts.isIdentifier(d.name)&&!locals.has(d.name.text)&&d.initializer);inspect(d.initializer);locals.add(d.name.text);
   }return;
  }
  if(ts.isIfStatement(s)){inspect(s.expression);ins(s.thenStatement);if(s.elseStatement)ins(s.elseStatement);return;}
  if(ts.isReturnStatement(s)){assert.ok(retNull(s),'non-null return in deferral');return;}
  if(ts.isExpressionStatement(s)){inspect(s.expression);return;}
  throw Error('unsupported statement '+s.getText());
 };
 ins(branch);return {reads:[...reads].sort(),writes:[...writes].sort()};
}
function deferProof(f){
 const helper=earlierContract(f),d=func(f,'reconcileNativeSnapshot'),a=d.body.statements;
 assert.ok(id(d.parameters[0].name,'project')&&id(d.parameters[1].name,'update'));
 const mismatch=a[0],gate=a[1];
 assert.ok(ts.isIfStatement(mismatch)&&!mismatch.elseStatement&&bin(mismatch.expression,K.ExclamationEqualsEqualsToken,'update.workspace_id','project.workspaceId')&&retNull(mismatch.thenStatement));
 assert.ok(ts.isIfStatement(gate)&&!gate.elseStatement&&prop(gate.expression)==='project.publishing'&&ts.isBlock(gate.thenStatement));
 const b=gate.thenStatement.statements;assert.ok(retNull(b[b.length-1]));
 const footprint=collect(gate.thenStatement);
 const protects=['project.publishing','project.nativeState'];
 return {helper,sourceSliceSha:sha(mismatch.getText()+'\n'+gate.getText()),lines:[range(mismatch,f)[0],range(gate,f)[1]],
  writes:footprint.writes,reads:footprint.reads,
  guard:'truthy(project.publishing)',returns:'null',
  preservesNativeRef:!footprint.writes.includes('project.nativeState'),
  preservesGuard:!footprint.writes.includes('project.publishing'),
  closedFrame:protects.every(x=>!footprint.writes.includes(x)),protected:protects,
  requires:['C-data','C-plain-revision','C-Date-intrinsic']};
}
function providerProof(f){
 // Check lexical import of the exact function used in this prefix.
 let bindings=0;
 for(const x of f.statements)if(ts.isImportDeclaration(x)&&ts.isStringLiteral(x.moduleSpecifier)&&
   x.moduleSpecifier.text==='./project/nativeSync'&&x.importClause?.namedBindings&&ts.isNamedImports(x.importClause.namedBindings))
  for(const el of x.importClause.namedBindings.elements)if(id(el.name,'reconcileNativeSnapshot')&&(!el.propertyName||id(el.propertyName,'reconcileNativeSnapshot')))bindings++;
 assert.equal(bindings,1);
 const decl=oneDecl(f,'acceptNativeUpdate'),cb=decl.initializer;
 assert.ok(ts.isCallExpression(cb)&&id(cb.expression,'useCallback'));
 const fn=cb.arguments[0];assert.ok(ts.isArrowFunction(fn)&&ts.isBlock(fn.body)&&id(fn.parameters[0].name,'project')&&id(fn.parameters[1].name,'update'));
 const a=fn.body.statements;
 assert.ok(ts.isIfStatement(a[0])&&!a[0].elseStatement&&bin(a[0].expression,K.ExclamationEqualsEqualsToken,'active.current','project')&&ret(a[0].thenStatement,null));
 assert.ok(call(variable(a[1],'result'),'reconcileNativeSnapshot',['project','update']));
 assert.ok(ts.isIfStatement(a[2])&&!a[2].elseStatement&&not(a[2].expression,'result')&&ret(a[2].thenStatement,null));
 return {lines:[range(a[0],f)[0],range(a[2],f)[1]],sliceSha:sha(a.slice(0,3).map(x=>x.getText()).join('\n')),
  callee:'reconcileNativeSnapshot(project,update)',onNull:'return before suffix',ownPrefixWrites:[],
  requires:['C-data','callee-null-frame']};
}
function directProof(f){
 const d=func(f,'synchronizeProject'),loops=d.body.statements.filter(ts.isForStatement);
 assert.equal(loops.length,1);const a=loops[0].statement.statements;
 // Verify exact statements around the same local lexical captures and try/finally.
 const i=a.findIndex(s=>ts.isTryStatement(s));assert.equal(i,7);
 variable(a[2],'state','project.state');variable(a[3],'expected','project.nativeState');
 variable(a[4],'versionKind','project.versionKind');assignment(a[5],'project.publishing','state');
 assert.equal(variable(a[6],'written').kind,K.FalseKeyword);
 const tr=a[i],b=tr.tryBlock.statements;
 assert.ok(ts.isExpressionStatement(b[0])&&ts.isAwaitExpression(b[0].expression)&&ts.isCallExpression(b[0].expression.expression)&&id(b[0].expression.expression.expression,'invoke'));
 assert.ok(ts.isExpressionStatement(b[1])&&call(b[1].expression,'verifyWorkspace',[]));
 assert.ok(ts.isExpressionStatement(b[2])&&ts.isBinaryExpression(b[2].expression)&&
   b[2].expression.operatorToken.kind===K.EqualsToken&&id(b[2].expression.left,'written')&&b[2].expression.right.kind===K.TrueKeyword);
 assert.equal(b.length,4);assert.ok(ts.isIfStatement(b[3])&&!b[3].elseStatement&&bin(b[3].expression,K.EqualsEqualsEqualsToken,'project.nativeState','expected'));
 const c=block(b[3].thenStatement);assert.equal(c.length,3);
 assignment(c[0],'project.nativeState','state');
 assert.ok(ts.isExpressionStatement(c[1])&&ts.isBinaryExpression(c[1].expression)&&c[1].expression.operatorToken.kind===K.EqualsToken&&prop(c[1].expression.left)==='project.needsMigration'&&c[1].expression.right.kind===K.FalseKeyword);
 assert.ok(ts.isIfStatement(c[2])&&!c[2].elseStatement&&bin(c[2].expression,K.EqualsEqualsEqualsToken,'project.state','state'));
 assignment(c[2].thenStatement,'project.versionKind','undefined');
 const fin=tr.finallyBlock.statements;assert.equal(fin.length,4);
 assignment(fin[0],'project.publishing','undefined');variable(fin[1],'deferred','project.deferredNativeUpdate');
 assignment(fin[2],'project.deferredNativeUpdate','undefined');
 const fi=fin[3];assert.ok(ts.isIfStatement(fi)&&!fi.elseStatement&&ts.isBinaryExpression(fi.expression)&&fi.expression.operatorToken.kind===K.AmpersandAmpersandToken&&
 id(fi.expression.left,'deferred')&&call(fi.expression.right,'isActive',[])&&ts.isExpressionStatement(fi.thenStatement)&&call(fi.thenStatement.expression,'receiveNativeUpdate',['deferred']));
 const done=a[i+1];assert.ok(ts.isIfStatement(done)&&id(done.expression,'written')&&!done.elseStatement);
 const p=block(done.thenStatement);assert.equal(p.length,2);
 assert.ok(ts.isIfStatement(p[0])&&bin(p[0].expression,K.EqualsEqualsEqualsToken,'project.nativeState','state')&&ret(p[0].thenStatement,'state')&&ts.isContinueStatement(p[1]));
 // No calls after actual guard on this chosen path; unknown invoke/verify before it can mutate freely.
 return {sliceSha:sha(a.slice(2,i+2).map(x=>x.getText()).join('\n')),lines:[range(a[2],f)[0],range(done,f)[1]],
  dynamicPath:['await/verifyWorkspace completed normally','observe nativeState reference N before equality guard','finally local deferred is falsy'],
  exactImmediateReturnCondition:'N===expected || N===captured_state',
  exactNativeReferenceAfterGuard:'N===expected ? captured_state : N',
  effectsAfterGuard:['nativeState=state','needsMigration=false','conditional versionKind clear','publishing clear','deferred clear'],
  excludesCallsByShortCircuit:['isActive','receiveNativeUpdate'],conclusion:'directly returns captured state iff either identity comparison holds; otherwise continues this attempt loop',
  requires:['C-sync-data-semantics','C-no-interleave-between-sync-statements','D-path-observations']};
}
const df=deferProof(sf(native)),pf=providerProof(sf(provider,'ProjectContext.tsx')),dp=directProof(sf(native));
assert.equal(df.closedFrame,true);

// Deterministic private source variant: guard frame invalidated while nativeState local frame remains.
const old='        return null;\n    }\n    const incoming = migrateProjectState(update.state);';
assert.equal(native.split(old).length,2);
const changed=native.replace(old,'        project.publishing = undefined;\n'+old);
const md=deferProof(sf(changed)),mp=directProof(sf(changed));
assert.equal(md.preservesNativeRef,true);assert.equal(md.preservesGuard,false);assert.equal(md.closedFrame,false);
assert.equal(dp.sliceSha,mp.sliceSha,'direct guard-path AST changed unexpectedly');
assert.notEqual(df.sourceSliceSha,md.sourceSliceSha);

// Extra conservative negative-control: unrecognized function call cannot be certified no-effect.
const unknown=native.replace(old,'        unknownExternal(project);\n'+old);
let rejectedUnknown=false;try{deferProof(sf(unknown));}catch{rejectedUnknown=true;}
assert.ok(rejectedUnknown);

// Execute only actual pure frontend source slices with explicit mocks, not full React/native.
function wrap(text,file){
 const r=ts.transpileModule(text,{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(r.diagnostics.filter(x=>x.category===ts.DiagnosticCategory.Error).length,0);
 return new Function('require','module','exports',r.outputText);
}
const hm={exports:{}};wrap(src['app/src/project/history.ts'],'history.ts')(()=>{throw Error('unexpected history import')},hm,hm.exports);
function run2(text){
 const m={exports:{}};
 const deps={'@tauri-apps/api/core':{invoke(){throw Error('unexpected native call');}},
  './migrate':{migrateProjectState:x=>({...x})},'./history':hm.exports,
  './reconcile':{reconcileExternalProject:(_prior,_local,incoming)=>({state:incoming,conflict:false}),nextProjectRevision:x=>x}};
 wrap(text,'nativeSync.ts')(s=>{assert.ok(s in deps,s);return deps[s]},m,m.exports);
 const t=v=>new Date(Date.UTC(2026,11,15)+v).toISOString(),base={last_modified:t(0)},submitted={last_modified:t(2)};
 const p={workspaceId:'W',state:submitted,nativeState:base,publishing:submitted,needsMigration:false};
 const observations=[];
 for(const v of [3,4]){
  const update={workspace_id:'W',state:{last_modified:t(v)},source:'fixture',token:'d'+v};
  const r=m.exports.reconcileNativeSnapshot(p,update);
  observations.push({delivery:update.token,returnedNull:r===null,baseReferenceUnchanged:p.nativeState===base,publishingTruthy:!!p.publishing,
   deferred:p.deferredNativeUpdate?.token??null});
 }
 return observations;
}
const actual=run2(native),mutant=run2(changed);
async function runDirect(text,choice){
 const m={exports:{}},t=v=>new Date(Date.UTC(2026,11,15)+v).toISOString();
 const base={last_modified:t(0),canvas_width:640},submitted={last_modified:t(2),canvas_width:700},other={last_modified:t(1),canvas_width:900};
 const p={workspaceId:'W',state:submitted,nativeState:base,needsMigration:false,versionKind:'raw'};
 const calls=[];let resume;
 const deps={'@tauri-apps/api/core':{invoke(cmd){calls.push(cmd);if(calls.length===1)return new Promise(r=>resume=r);
  return Promise.reject(Error('STOP_AFTER_FIRST_ATTEMPT'));}},
  './migrate':{migrateProjectState:x=>({...x})},'./history':hm.exports,
  './reconcile':{reconcileExternalProject:(_prior,_local,incoming)=>({state:incoming,conflict:false}),nextProjectRevision:x=>x}};
 wrap(text,'nativeSync.ts')(s=>{assert.ok(s in deps,s);return deps[s]},m,m.exports);
 const op=m.exports.synchronizeProject(p,()=>true,()=>{throw Error('unexpected recovery')});
 assert.equal(calls[0],'update_project_state');assert.ok(resume);
 p.nativeState=other; // actual interfering reference change in every fixture
 if(choice==='expected')p.nativeState=base;
 if(choice==='submitted')p.nativeState=submitted;
 const nEqE=p.nativeState===base,nEqS=p.nativeState===submitted;
 resume(undefined);let exit;
 try{assert.equal(await op,submitted);exit='return_submitted';}
 catch(e){assert.equal(e.message,'STOP_AFTER_FIRST_ATTEMPT');exit='continued_to_next_external_call';}
 assert.equal(exit==='return_submitted',nEqE||nEqS);
 return {choice,nEqE,nEqS,hadInterferingReferenceChange:true,exit,versionKind:p.versionKind??null,calls};
}
const dynamicDirect=[];
for(const choice of ['expected','submitted','other'])dynamicDirect.push(await runDirect(native,choice));
assert.deepEqual(dynamicDirect.map(x=>x.versionKind),[null,'raw','raw']);

assert.deepEqual(actual.map(x=>[x.returnedNull,x.baseReferenceUnchanged,x.publishingTruthy]),[[true,true,true],[true,true,true]]);
assert.deepEqual(mutant.map(x=>[x.returnedNull,x.baseReferenceUnchanged,x.publishingTruthy]),[[true,true,false],[false,false,false]]);
// Tiny typed obligation DAG: premise types are not conflated; scope-specific dynamic facts
// are conditions, not globally established observations.
const contractLeaves={
 'C-data':{type:'capability-contract',subject:['project','update','deferred','active.current'],
  predicates:['ordinary_data_records_no_proxy_accessor_or_coercion_hook','read_paths_nonthrowing_when_reached','owned_direct_slot_writes_nonthrowing_no_hidden_effect'],
  coverage:'restricted path semantics; not universal app runtime claim'},
 'C-plain-revision':{type:'value-contract',subject:['update.state.last_modified','deferred.state.last_modified when read'],predicates:['primitive_string']},
 'C-Date-intrinsic':{type:'callee-effect-contract',subject:'Date.parse',predicates:['original_intrinsic','primitive_string_argument'],writesToProtectedSlots:[]},
 'C-sync-data-semantics':{type:'capability-contract',subject:['project','captured E','captured S','local deferred'],
  predicates:['ordinary_data_slots','no_hidden_callbacks_or_throw_on_access_and_direct_assign','strict_reference_comparison','undefined_binding_normal']},
 'C-no-interleave-between-sync-statements':{type:'scheduler-contract',subject:'verified straight-line synchronous suffix',predicates:['no_suspension','no_unmodeled_reentry']},
 'D-path-observations':{type:'guard-cut',subject:'same first attempt A',predicates:[
  {op:'normal_completion',node:'await invoke and verifyWorkspace'},
  {op:'observe_reference_equalities',cut:'just before nativeState guard',values:['N===E','N===S']},
  {op:'falsy',cut:'finally captured local deferred',path:'deferred'}]},
 'D-initial-publishing-and-baseline':{type:'initial-domain',subject:'same protected project object',predicates:[
  {op:'truthy',path:'project.publishing'},{op:'equal_reference',path:'project.nativeState',value:'E'}]},
 'E-all-other-interferers-covered-and-frame-preserving':{type:'unclosed-environment-contract',subject:'all admissible transitions during the await interval',
  predicates:[{op:'complete_family_coverage'},{op:'forall_transition_preserve',fields:['project.nativeState reference','truthiness(project.publishing)']}],
  status:'unknown; local callback path and syncTail alone insufficient'}
};
const nodes={
 'A-deferral':{kind:'AST',status:'closed',deps:[]},
 'A-provider-prefix':{kind:'AST',status:'closed',deps:[]},
 'A-sync-path':{kind:'AST',status:'closed',deps:[]},
 'C-data':{kind:'contract',status:'conditional',deps:[]},
 'C-plain-revision':{kind:'contract',status:'conditional',deps:[]},
 'C-Date-intrinsic':{kind:'contract',status:'conditional',deps:[]},
 'C-sync-data-semantics':{kind:'contract',status:'conditional',deps:[]},
 'C-no-interleave-between-sync-statements':{kind:'contract',status:'conditional',deps:[]},
 'D-path-observations':{kind:'dynamic-guard',status:'conditional',deps:[]},
 'D-initial-publishing-and-baseline':{kind:'initial-domain',status:'conditional',deps:[]},
 'E-all-other-interferers-covered-and-frame-preserving':{kind:'missing-global-ownership',status:'unknown',deps:[]},
 'F-deferral-native-reference':{kind:'guarded-frame',status:df.preservesNativeRef?'derived':'unsupported',deps:['A-deferral',...df.requires]},
 'F-deferral-native-and-guard':{kind:'guarded-frame',status:df.closedFrame?'derived':'unsupported',deps:['A-deferral',...df.requires]},
 'F-provider-native-and-guard':{kind:'composed-frame',status:'derived',deps:['A-provider-prefix','C-data','F-deferral-native-and-guard']},
 'T-known-callback-prefix':{kind:'induction',status:'derived',deps:['D-initial-publishing-and-baseline','F-provider-native-and-guard']},
 'T-all-await-interleavings':{kind:'closed-family-induction',status:'derived',deps:['T-known-callback-prefix','E-all-other-interferers-covered-and-frame-preserving']},
 'T-guard-revalidated-return':{kind:'path-transition',status:'derived',deps:['A-sync-path',...dp.requires]},
};
for(const [name,n] of Object.entries(nodes))if(['conditional','unknown'].includes(n.status))assert.ok(contractLeaves[name],name);
function obligations(graph,target){
 const seen=new Set(),stack=new Set(),missing=new Set(),conditions=new Set();
 function visit(x){
  if(stack.has(x))throw Error('cycle without induction proof '+x);
  if(seen.has(x))return;assert.ok(graph[x],x);stack.add(x);
  const n=graph[x];
  if(['unknown','unsupported'].includes(n.status))missing.add(x);
  if(n.status==='conditional')conditions.add(x);
  for(const y of n.deps)visit(y);stack.delete(x);seen.add(x);
 }
 visit(target);
 return {status:missing.size?'UNKNOWN':conditions.size?'CONDITIONAL':'CLOSED',dependencyClosure:[...seen].sort(),conditions:[...conditions].sort(),missing:[...missing].sort()};
}
const targets=['F-deferral-native-reference','F-deferral-native-and-guard','F-provider-native-and-guard','T-known-callback-prefix','T-all-await-interleavings','T-guard-revalidated-return'];
const graphResults=Object.fromEntries(targets.map(x=>[x,obligations(nodes,x)]));
assert.equal(graphResults['T-all-await-interleavings'].status,'UNKNOWN');
assert.equal(graphResults['T-guard-revalidated-return'].status,'CONDITIONAL');
assert.ok(!graphResults['T-guard-revalidated-return'].dependencyClosure.includes('E-all-other-interferers-covered-and-frame-preserving'));
const mutatedNodes=structuredClone(nodes);
mutatedNodes['F-deferral-native-and-guard'].status='unsupported';
const mutationResults=Object.fromEntries(targets.map(x=>[x,obligations(mutatedNodes,x)]));
assert.equal(mutationResults['F-deferral-native-reference'].status,'CONDITIONAL');
assert.equal(mutationResults['T-known-callback-prefix'].status,'UNKNOWN');
assert.deepEqual(mutationResults['T-guard-revalidated-return'],graphResults['T-guard-revalidated-return']);
let cycleRejected=false;try{const g=structuredClone(nodes);g['A-deferral'].deps=['F-deferral-native-and-guard'];obligations(g,'F-deferral-native-and-guard')}catch{cycleRejected=true;}
assert.ok(cycleRejected);
console.log(JSON.stringify({revision:rev,sourceBinding,tsSha:sha(readFileSync(tsPath)),ast:{deferral:df,providerPrefix:pf,directReturn:dp},
 contractLeaves,graph:nodes,graphResults,virtualMutation:{sourceSha:sha(changed),deferral:md,directReturn:mp,mutationResults,
 actualTwoDeliveryOriginal:actual,actualTwoDeliveryVirtualMutant:mutant},
 dynamicGuardOriginalFixture:dynamicDirect,
 negativeControls:{unknownCallRejected:rejectedUnknown,cyclicJustificationRejected:cycleRejected},
 scope:'narrow frozen AST paths; plain data/intrinsic contracts conditional, no global writer closure; fixture mocks only, no React/native/app reachability'},null,2));

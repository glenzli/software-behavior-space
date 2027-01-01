// Narrow replay of archived typed C++ fragment; not a general C++ translator.
import assert from 'node:assert/strict';
import { declarations, lower } from '../behavior/clang.mjs';
import { SHA,SOURCE,PINS,RAW,KERNEL,sha,need } from './admission.mjs';

const ops={
 acquire:['incReadersSC','borrowCallbackSC'],
 release:['decReadersSC'],
 peek:['returnBorrowedPointer'],
 collect:['ifReaderCountZero','clearRetired','returnRetiredEmpty'],
 publish:['ifDifferentPointer','ifCurrentNonNull','retireCurrentMove','assignCurrentMove','storeCurrentSC','callCollect'],
};
const outerTypes={
 readers_:'std::atomic<std::uint32_t>', callback_:'std::atomic<echo::audio::PlaybackStream *>',
 current_:'std::shared_ptr<echo::audio::PlaybackStream>', retired_:'std::vector<std::shared_ptr<echo::audio::PlaybackStream>>',
};
const readTypes={owner_:'PlaybackSessionHandoff &',session_:'echo::audio::PlaybackStream *'};
function descend(root) { return [root,...(root.inner??[]).flatMap(descend)]; }
function typedFields(root,expected){
 const ns=root.inner.filter(n=>n.kind==='FieldDecl');
 assert.deepEqual(Object.fromEntries(ns.map(n=>[n.name,n.type.qualType])),expected,'ERASURE_AST_FIELDS');return ns;
}
function flatten(ops){return ops.flatMap(x=>[x,...flatten(x.then??[])]);}
const shape=xs=>xs.map(x=>x.then?[x.op,shape(x.then)]:x.op);
const branchShape={acquire:ops.acquire,release:ops.release,peek:ops.peek,
 collect:[['ifReaderCountZero',['clearRetired']],'returnRetiredEmpty'],
 publish:[['ifDifferentPointer',[['ifCurrentNonNull',['retireCurrentMove']],'assignCurrentMove','storeCurrentSC']],'callCollect']};
export function qualify({source,ast,ir,graph}){
 need(sha(source)===SHA&&ir.sourceSHA===SHA&&graph.source===SHA&&ir.path===SOURCE&&ir.liveRuntime==='UNKNOWN'&&
      ir.format==='sbs.experimental-sc-boundary-ops/1'&&ir.authority==='REVIEWED_TYPED_FRAGMENT'&&graph.irSHA===PINS['source-ir.json'],'ERASURE_IR_BINDING');
 const scope='single owner, two reader slots, no overlap between whole methods, external shared owners A/B retained, stable distinct pointer identity, 3 publish calls maximum';
 need(ir.scope===scope&&graph.scope===scope&&graph.applicability.completeClosure==='FINITE_FIXED_THREE_PUBLISH_FUEL_AND_TWO_RAII_SLOTS','ERASURE_SOURCE_SCOPE');
 need(Object.keys(ir.producer.dependencies).sort().join(',')==='src/behavior/clang.mjs,src/behavior/difference.mjs,src/contracts/quotient.mjs','ERASURE_DEPENDENCY_DOMAIN');
 const actual=Object.fromEntries(Object.keys(ir.producer.dependencies).map(k=>[k,KERNEL[k]]));
 assert.deepEqual(ir.producer.dependencies,actual,'ERASURE_IR_DEPENDENCIES');
 assert.deepEqual(graph.independentKernel,actual,'ERASURE_GRAPH_DEPENDENCIES');
 need(ir.producer.stubSHA===PINS['echo/audio/playback_stream.hpp']&&ir.aliases.owner==='reference to same owner; CXXCtorInitializer resolves owner parameter'&&
      ir.aliases.pointerIdentity==='get returns current_.get; one stable object per symbol A/B','ERASURE_IDENTITY_SCOPE');
 const roots=declarations(ast);const root=roots.find(x=>x.kind==='CXXRecordDecl'&&x.name==='PlaybackSessionHandoff'&&x.completeDefinition);
 need(root,'ERASURE_AST_ROOT');
 const inner=root.inner.find(x=>x.name==='Read'&&x.completeDefinition);
 need(inner,'ERASURE_AST_READ');
 const fields=[...typedFields(root,outerTypes),...typedFields(inner,readTypes)];
 const fieldIDs=new Map(fields.map(f=>[f.id,f.name]));
 const constructor=inner.inner.find(x=>x.kind==='CXXConstructorDecl'&&x.inner?.some(y=>y.kind==='CompoundStmt'));
 const p=constructor.inner.find(x=>x.kind==='ParmVarDecl'&&x.name==='owner');
 const init=constructor.inner.find(x=>x.kind==='CXXCtorInitializer'&&fieldIDs.get(x.anyInit.id)==='owner_');
 need(init&&p&&init.inner[0].kind==='DeclRefExpr'&&init.inner[0].referencedDecl.id===p.id,'ERASURE_ALIAS_AST');
 const nodes=descend(root);
 const bySpan=new Map();
 for(const n of nodes){
  const b=n.range?.begin,e=n.range?.end;
  if(!Number.isInteger(b?.offset)||!Number.isInteger(e?.offset)||!Number.isInteger(e?.tokLen))continue;
  const k=b.offset+':'+(e.offset+e.tokLen);
  if(!bySpan.has(k))bySpan.set(k,[]);bySpan.get(k).push(n);
 }
 function verifySpan(a){
  need(Number.isInteger(a.start)&&Number.isInteger(a.end)&&a.start>=0&&a.start<a.end&&a.end<=source.length&&
       source.subarray(0,a.start).toString().split('\n').length===a.line&&sha(source.subarray(a.start,a.end))===a.sha256,'ERASURE_SOURCE_ANCHOR');
  const at=bySpan.get(a.start+':'+a.end);
  need(at?.length,'ERASURE_AST_ANCHOR');return at;
 }
 assert.deepEqual(ir.fields.map(f=>[f.name,f.type]),fields.slice(0,4).map(f=>[f.name,f.type.qualType]),'ERASURE_FIELD_BINDING');
 for(const f of ir.fields)need(verifySpan(f.source).some(x=>x.kind==='FieldDecl'&&x.name===f.name),'ERASURE_FIELD_ANCHOR');
 need(Object.keys(ir.ops).sort().join(',')===Object.keys(ops).sort().join(','),'ERASURE_OPERATION_DOMAIN');
 let checks=0;
 for(const [name,tree] of Object.entries(ir.ops)){
  assert.deepEqual(shape(tree),branchShape[name],'ERASURE_BRANCH_SHAPE');
  const sequence=flatten(tree);assert.deepEqual(sequence.map(x=>x.op),ops[name],'ERASURE_OPERATION_ORDER');
  for(const step of sequence){
   const at=verifySpan(step.source);
   need(at.some(n=>{const ids=new Set(descend(n).filter(m=>m.kind==='MemberExpr').map(m=>fieldIDs.get(m.referencedMemberDecl)));
                   return step.readsAndWrites.every(f=>ids.has(f));}),'ERASURE_FIELD_REFERENCE');
   checks++;
  }
 }
 // The exact operation/branch tree is pinned. The AST checks are a narrow
 // lexical/binding corroboration, not a proof of arbitrary C++ semantics.
 let generic='SUPPORTED';
 try{lower(ast,source.toString(),'PlaybackSessionHandoff');}catch(e){generic=String(e.message);}
 need(ir.genericLower.status==='UNKNOWN'&&generic===ir.genericLower.reason,'ERASURE_GENERIC_BOUNDARY');
 return {sourceRef:SHA,typedFields:fields.length,operationAnchors:checks,alias:'same owner reference',
         genericLower:ir.genericLower,liveRuntime:'UNKNOWN'};
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {declarations} from '../src/behavior/clang.mjs';
import {digest} from '../src/qualified_cut/admission.mjs';
import {inspectSyntax,lowerCapturedSyntax} from '../src/primitive_effect/clang_statement_frontend.mjs';
import {archive,issueSyntax,issueEffect,check} from '../src/primitive_effect/clang_statement_certificate.mjs';
import {deriveSynthetic} from '../src/primitive_effect/statements.mjs';
const a=archive(),copy=structuredClone;
const docs=x=>declarations(x.raw.toString('utf8'));
const nodes=(n)=>[n,...(n.inner??[]).flatMap(nodes)];
const method=ds=>ds[0].inner.find(x=>x.kind==='CXXMethodDecl'&&x.name==='collectRetired');
const body=ds=>method(ds).inner[0].inner;
const item=a.items.find(x=>x.source==='cached.cpp');
const syntax=i=>inspectSyntax(i.src,docs(i),i.source);
function altered(cb,x=item){
 const ds=docs(x);cb(ds);return ()=>inspectSyntax(x.src,ds,x.source);
}

test('actual archived capture separately binds exact synthetic sources and two real typed AST shapes',()=>{
 const p=issueSyntax();assert.equal(p.compilerInvocationsInThisCheck,0);
 assert.equal(p.externalPrimitiveResponseAuthority,'NOT_ESTABLISHED');assert.equal(p.actualRuntime,'UNKNOWN');
 const [old,variant]=p.typedSyntax.map(x=>x.syntax);
 assert.deepEqual(old.tree.statements.map(x=>x.kind),['If','Return']);
 assert.deepEqual(variant.tree.statements.map(x=>x.kind),['Declare','Declare','If','Return']);
 const [r,b,i,ret]=variant.tree.statements;
 assert.equal(r.initializer.primitive,'LoadSC');assert.equal(b.initializer.primitive,'ReadEmpty');
 assert.equal(i.condition.operand.binderRef,r.binderRef);assert.equal(ret.expression.binderRef,b.binderRef);
 assert.equal(i.then[0].primitive,'ClearOrdered');assert.notEqual(old.sourceSHA,variant.sourceSHA);
 assert.equal(old.tree.statements[1].expression.primitive,'ReadEmpty');
 assert(!JSON.stringify(p.typedSyntax).includes('ASSUMED_INDEPENDENT_SYNTHETIC_CONTRACT'));
 for(const q of [old,variant])assert.equal(new Set(q.ledger.map(x=>x.site)).size,q.ledger.length);
});

test('consistent process-local Clang pointer ID renumbering preserves normalized syntax/binder identity in internal matcher',()=>{
 for(const x of a.items){
  const orig=syntax(x),ds=docs(x),m=new Map();let j=1;
  function renumber(y){
   if(typeof y==='string'&&/^0x[0-9a-f]+$/i.test(y)){
    if(!m.has(y))m.set(y,'0x'+(j++ + 0x100).toString(16));return m.get(y);
   }
   if(Array.isArray(y))return y.map(renumber);
   if(y&&typeof y==='object')return Object.fromEntries(Object.entries(y).map(([k,v])=>[k,renumber(v)]));
   return y;
  }
  const changed=renumber(ds);
  assert.notDeepEqual(changed,ds);
  assert.deepEqual(inspectSyntax(x.src,changed,x.source),orig);
  assert.throws(()=>lowerCapturedSyntax(x.src,Buffer.from(changed.map(y=>JSON.stringify(y)).join('\n')),a.capture,x.source),/CAPTURE_BINDING/);
 }
});

test('independently typed local, receiver/order, guard and complete body evidence reject mutated capture structure',()=>{
 const find=(ds,f)=>nodes(method(ds)).find(f);
 const tests=[
  [ds=>{const a=body(ds)[3].inner[0].inner[0];a.referencedDecl.id='0xwrong';},/LOCAL_DEF_USE/],
  [ds=>{body(ds)[1].inner[0].type.qualType='volatile const bool';},/IMMUTABLE_LOCAL_DECL/],
  [ds=>{body(ds)[1].inner[0].type.qualType='bool';},/IMMUTABLE_LOCAL_DECL/],
  [ds=>{body(ds)[1].inner.push(copy(body(ds)[1].inner[0]));},/DECL_STATEMENT/],
  [ds=>{body(ds)[3].inner[0].castKind='NoOp';},/LOCAL_VALUE_CAST/],
  [ds=>{find(ds,n=>n.kind==='MemberExpr'&&n.name==='readers_').referencedMemberDecl='0xwrong';},/DIRECT_FIELD_IDENTITY/],
  [ds=>{find(ds,n=>n.kind==='CXXThisExpr').type.qualType='Other *';},/DIRECT_THIS/],
  [ds=>{find(ds,n=>n.kind==='ImplicitCastExpr'&&n.castKind==='UncheckedDerivedToBase').castKind='NoOp';},/RECEIVER_CAST/],
  [ds=>{find(ds,n=>n.kind==='DeclRefExpr'&&n.referencedDecl?.name==='memory_order_seq_cst').referencedDecl.name='memory_order_relaxed';},/SEQ_CST_DECL/],
  [ds=>{find(ds,n=>n.kind==='IntegerLiteral').value='1';},/TYPED_ZERO/],
  [ds=>{body(ds)[2].hasElse=true;},/IF_SHAPE/],
  [ds=>{body(ds)[2].inner[1].inner[0].name='unknown';},/MEMBER_ROLE/],
  [ds=>{const r=body(ds)[1].range.begin;r.expansionLoc={...r};},/PHYSICAL_SOURCE_RANGE/],
  [ds=>{const b=body(ds);[b[0],b[1]]=[b[1],b[0]];},/BODY_SOURCE_ORDER/],
 ];
 for(const [cb,re] of tests)assert.throws(altered(cb),re);
 // Public capture binding also refuses an edited source or incomplete AST
 // even if one tried to reuse the frozen typed syntax checker.
 assert.throws(()=>lowerCapturedSyntax(Buffer.concat([item.src,Buffer.from('\n')]),item.raw,a.capture,item.source),/CAPTURE_BINDING/);
});

test('conditional effect proof independently derived from new AST syntax and explicit synthetic response premises, not old row output',()=>{
 const p=issueEffect();assert.equal(p.actualRuntime,'UNKNOWN');assert.equal(p.newActualRows,0);
 assert.equal(p.compilerInvocationsInThisCheck,0);
 assert.equal(p.comparison.newConcreteTemplatedPointRowsGenerated,0);
 assert.equal(p.comparison.newIndependentGoalMonitorInvocations,0);
 assert(p.comparison.transport.every(x=>x.allGuardsOrderedEffectPayloadsStoreReturnClockEqual&&!x.pointOrPhysicalIdentityTransported));
 const old=p.items[0],cached=p.items[1];
 assert.notEqual(old.derived.sourceRef,cached.derived.sourceRef);
 assert.equal(cached.premise.kind,'EXPLICIT_SYNTHETIC_CONDITIONAL_PRIMITIVE_FRAME_CALLER_CONTRACT_NOT_DERIVED_FROM_AST');
 assert.equal(cached.premise.externalLibraryBodiesQualified,false);
 const z=x=>x.derived.paths.find(y=>y.path[0]===true);
 assert.deepEqual(z(old).post,z(cached).post);assert.notDeepEqual(z(old).outcome,z(cached).outcome);
 assert.equal(p.comparison.deltaReusedByTermEquality.changed,72);
 assert.equal(p.comparison.deltaReusedByTermEquality.newTrue,88);
 const s=cached.normalizedFixture.sourceFixture.method.statements[2].then[0].site,
  unqualified=deriveSynthetic(cached.normalizedFixture,[s]);
 const open=unqualified.paths.find(x=>x.path[0]===true);
 assert.equal(open.status,'OPEN');assert.equal(open.outcome,null);assert.equal(open.methodClock,null);
 assert.equal(open.knownConditionalResetClock,1);
 const tamper=copy(p);tamper.items[1].derived.paths[0].outcome=['lit',true];delete tamper.seal;tamper.seal=digest(tamper);
 assert.throws(()=>check(tamper,'effect'),/OFFLINE_PROOF_REPLAY/);
});

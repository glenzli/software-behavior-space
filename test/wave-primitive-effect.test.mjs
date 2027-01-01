import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,digest,sha,same} from '../src/raii_release/admission.mjs';
import {inspectRelease} from '../src/raii_release/frontend.mjs';
import {inspect as cppInspect} from '../src/cpp_qualification/frontend.mjs';
import {sourceInputs,derive,calibrate,issue,check} from '../src/primitive_effect/wave.mjs';
import {interpret,operation,initial,value,instantiate} from '../src/primitive_effect/tape.mjs';

const input=sourceInputs(),d=derive(input),copy=structuredClone;
const raw=readFileSync(join(ROOT,'experiments/wave-primitive-effect/archive/independent-negative-oracle.json'));
assert.equal(sha(raw),'59dbe77ef564d6c09828a89e97a7937b951c938ed223a65c222af5b6c05cf884');
const oracle=JSON.parse(raw),w=oracle.witnesses,c=d.context,zero=d.collectPaths.find(x=>x.branch==='zero'),
 nonzero=d.collectPaths.find(x=>x.branch==='nonzero');
const state=id=>w[String(id)].before;
function thenReset(id=25){
 const st=state(id),r=instantiate(d.reset.post,st,0);return {before:st,middle:r};
}
test('mechanical ordered source summary and existing scalar projection agree before observation selection',()=>{
 const r=calibrate(input,d);
 assert.deepEqual(r.branchCounts,{zero:104,nonzero:248});assert.equal(r.sourceJournalEvents,2216);
 assert.equal(r.sixProjectedCellsCompared,6);assert.equal(r.unofferedOriginalOpen,152);
 assert.deepEqual(d.local[0].guards[0],['eq',['var','readerCount'],['lit',0]]);
 assert.deepEqual(d.composed[0].guard,['eq',['sub',['var','readerCount'],['lit',1]],['lit',0]]);
 assert.deepEqual(d.composed[0].controlBindings[0].predicateSSA,['eq',['reg','r0'],['lit',0]]);
 assert.deepEqual(d.composed[0].observedSSARegisters.r0,['sub',['var','readerCount'],['lit',1]]);
 assert.equal(d.composed[0].controlBindings[0].sourceReadReused,true);
 assert.deepEqual(d.composed[0].roleMap.jointVectorEquality,['isEmpty',['orderedInput','retired']]);
 assert.deepEqual(d.composed[1].roleMap.jointVectorEquality,['lit',true]);
 assert.equal(d.derivation,undefined);assert.equal(d.actualRuntime,'UNKNOWN');
 assert.equal(d.destructorPrimitiveOnly.completedClock,null);
});

test('all fifteen independent AST mutation descriptors reject at the old typed recognizers',()=>{
 assert.equal(oracle.astMutationControls.length,15);
 for(const a of oracle.astMutationControls){
  const ast=copy(input.D.ast),root=ast[0];let n=root;
  for(const i of a.astInnerPath)n=n.inner[i];
  assert.equal(n.kind,a.originalNodeKind,a.id);
  assert.equal(digest(n),a.originalNodeDigest,a.id);
  let target=n;for(const k of a.mutationPropertyPath.slice(0,-1))target=target[k];
  const k=a.mutationPropertyPath.at(-1);
  if(a.id==='body_return_before_if')target[k]=[target[k][1],target[k][0]];
  else if(a.id==='dtor_effect_omitted')target[k]=[];
  else target[k]=copy(a.newValue);
  assert.equal(digest(n),a.syntheticMutatedNodeDigest,a.id);
  const D={...input.D,ast};
  assert.throws(()=>a.expectedLegacyPredicate.startsWith('CPPQUAL_')?cppInspect(D,'collectRetired'):inspectRelease(D),
   new RegExp(a.expectedLegacyPredicate),a.id);
 }
});
test('same endpoint but wrong event order: empty-before-clear symbolic return differs',()=>{
 const {before}=thenReset(25),tape=copy(zero.tape);
 const i=tape.findIndex(x=>x.primitive==='ClearOrdered'),j=tape.findIndex(x=>x.primitive==='ReadEmpty');
 [tape[i],tape[j]]=[tape[j],tape[i]];
 const x=interpret(c,tape,d.reset.post);
 assert.equal(value(x.outcome,before,0),false);assert.equal(value(d.composed[0].outcome,before,0),true);
 assert.deepEqual(instantiate(x.post,before,0),instantiate(d.composed[0].post,before,0));
 assert.deepEqual(x.post.retiredVector,['orderedEmpty']);
 assert.equal(x.clearExpressionCount,1);
 // The old typed roster/certificate cannot accept this value/word.
 const y=copy(d);y.composed[0].post=x.post;y.composed[0].outcome=x.outcome;
 assert.throws(()=>calibrate(input,y),/WAVE_TAPE_COMPOSED_FULL_FRAME_RESULT/);
});
test('empty vector clear occurrence cannot be erased, and endpoint quotient loses clear count',()=>{
 const a=state(1),b=state(6);
 const x=interpret(c,zero.tape.filter(x=>x.primitive!=='ClearOrdered'),d.reset.post);
 assert.deepEqual(instantiate(x.post,a,0),instantiate(d.composed[0].post,a,0));
 assert.equal(value(x.outcome,a,0),true);assert.equal(x.clearExpressionCount,0);
 assert.equal(d.composed[0].clearExpressionCount,1);
 assert.equal(value(d.composed[1].outcome,b,0),true);assert.equal(d.composed[1].clearExpressionCount,0);
 const changed=copy(d);
 changed.composed[0].orderedEvents=changed.composed[0].orderedEvents.filter(x=>x.primitive!=='ClearOrdered');
 assert.throws(()=>calibrate(input,changed),/WAVE_TAPE_ORDERED_JOURNAL_AGREEMENT/);
});
test('unknown primitiveness, interference, hidden alias/frame and cleanup never fabricate complete response or footprint',()=>{
 const assertOpen=x=>{
  assert.equal(x.status,'OPEN');assert.equal(x.completedClock,null);assert.equal(x.post,null);
  assert.equal(x.outcome,null);assert.equal(x.exit,null);assert.equal(x.framePreserved,null);
  assert.equal(x.footprintComplete,false);assert.deepEqual(x.Rminus,[]);
  assert.deepEqual(x.Rplus,{kind:'OPEN',carrierClosed:false});assert.equal(x.actualRuntime,'UNKNOWN');
 };
 for(const field of ['serialNoInterference','completeProjectedFrame','standardResponses','lifetimeAliasRetained'])
  assertOpen(interpret({...c,[field]:false},zero.tape));
 for(const [path,frag] of [[zero,'ClearOrdered'],[nonzero,'ReadEmpty'],[zero,'NormalReturn']]){
  const t=copy(path.tape),i=t.findIndex(x=>x.primitive===frag);
  t[i].primitive='UNQUALIFIED_EXTERNAL_OR_CLEANUP';
  const x=interpret(c,t);assertOpen(x);
  assert(x.knownConditionalPrefix.events.length>0);
  assert(!x.knownConditionalPrefix.events.some(e=>e.primitive==='NormalReturn'));
 }
 const t=copy(zero.tape);t[0].ownerRef='SYNTHETIC_OTHER_OWNER';
 assertOpen(interpret(c,t));
 const m=copy(zero.tape);m[0].fieldAnchorRef=c.locations.retiredVector.fieldAnchorRef;
 assertOpen(interpret(c,m));
 // An arbitrary may-write hint cannot establish a closed havoc upper bound.
 const unknown=copy(zero.tape);unknown[2]={...unknown[2],primitive:'OPAQUE',mayWrite:['retiredVector']};
 assertOpen(interpret(c,unknown));
});
test('dtor body not reset completion; no-wrap/engaged precondition independently gates old absent slot',()=>{
 const x=interpret(c,d.resetTape.slice(0,2),initial(),'RESET');
 assert.equal(x.status,'OPEN');assert.equal(x.completedClock,null);assert.equal(x.post,null);
 assert.equal(x.knownConditionalPrefix.events.at(-1).primitive,'RMWUnitSubtractSC');
 assert.equal(x.knownConditionalPrefix.events.some(e=>e.primitive==='QualifiedResetBoundary'),false);
 assert.equal(d.reset.guards.every(t=>value(t,state(0),0)===true),false);
 const alter=copy(d.resetTape);alter[1].argument=2;
 assert.equal(interpret(c,alter,initial(),'RESET').status,'OPEN');
});
test('source roster cannot omit a branch; separate worlds cannot fabricate ordered diagonal',()=>{
 const bad={...input,ports:{...input.ports,collectPaths:[zero]}};
 assert.throws(()=>derive(bad),/WAVE_TAPE_BRANCH_COVERAGE/);
 const a=state(148),b=state(152);
 const x=instantiate(d.composed[1].post,a,0),y=instantiate(d.composed[1].post,b,0);
 assert.deepEqual(a.retired,x.retired);assert.deepEqual(b.retired,y.retired);
 assert.notDeepEqual(x.retired,y.retired);
 assert.deepEqual([...x.retired].sort(),[...y.retired].sort());
 assert.equal(value(d.composed[1].roleMap.jointVectorEquality,a,0),true);
 assert.equal(value(d.composed[1].roleMap.jointVectorEquality,b,0),true);
 const mutant=copy(input.parent.relation.known);const first=mutant[0];
 first.collect.ownerRef='OTHER_OWNER';const fake={...input,parent:{...input.parent,relation:{...input.parent.relation,known:mutant}}};
 assert.throws(()=>calibrate(fake,d),/WAVE_TAPE_QUALIFIED_SAME_WORLD_BRIDGE/);
});
test('publish remains syntax-only and receipt selfseal cannot reassign response authority',()=>{
 const p=issue();assert.equal(p.publish.status,'OPEN');assert.equal(p.publish.syntaxSites.length,12);
 assert.equal(p.publish.semanticRows,0);assert.equal(p.publish.footprintComplete,false);assert.equal(p.publish.completedClock,null);
 assert.equal(p.qualifications.newSourceQualificationIssued,false);assert.equal(p.qualifications.currentSourceVerifierInvocations,0);
 const m=copy(p);m.publish.status='CONDITIONAL_COMPLETE';m.seal=digest(Object.fromEntries(Object.entries(m).filter(([k])=>k!=='seal')));
 assert.throws(()=>check(m),/WAVE_TAPE_RECEIPT_REPLAY/);
 const b=copy(p);b.derivation.composed[0].roleMap.methodClock=['lit',7];
 b.seal=digest(Object.fromEntries(Object.entries(b).filter(([k])=>k!=='seal')));
 assert.throws(()=>check(b),/WAVE_TAPE_RECEIPT_REPLAY/);
});

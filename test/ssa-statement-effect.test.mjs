import test from 'node:test';
import assert from 'node:assert/strict';
import {digest} from '../src/qualified_cut/admission.mjs';
import {value,instantiate} from '../src/primitive_effect/tape.mjs';
import {bindSyntheticFixture,deriveSynthetic} from '../src/primitive_effect/statements.mjs';
import {fixtureInputs,issue,check} from '../src/primitive_effect/statement_certificate.mjs';
const f=fixtureInputs();
const copy=structuredClone;
function rebind(z){
 z.sourceRef=digest(z.sourceFixture);z.scope.sourceRef=z.sourceRef;z.scopeRef=digest(z.scope);
 z.ownerPatternRef=digest({scopeRef:z.scopeRef,role:'declaredSyntheticOwner'});
 z.epochPatternRef=digest({scopeRef:z.scopeRef,role:'declaredSyntheticEpoch'});
 z.locationRoles=Object.fromEntries(Object.keys(z.locationRoles).map(k=>[k,digest({scopeRef:z.scopeRef,role:k})]));
 return z;
}
const body=z=>z.sourceFixture.method.statements;
const mutate=(cb,z=f.variant)=>{const x=copy(z);cb(body(x),x);return rebind(x);};
const a=deriveSynthetic(f.baseline),b=deriveSynthetic(f.variant);
const sample={readers:1,retired:['A','B'],slots:['N','X'],fuel:1,current:'A',callback:'N'};
const zbranch=d=>d.paths.find(p=>p.path[0]===true);
const nzbranch=d=>d.paths.find(p=>p.path[0]===false);

test('separately scoped normalized fixtures generate primitive state and SSA result from statement order',()=>{
 assert.notEqual(a.sourceRef,b.sourceRef);assert.notEqual(a.scopeRef,b.scopeRef);
 assert.notEqual(a.ownerPatternRef,b.ownerPatternRef);
 assert.equal(a.roster.syntacticPaths,2);assert.equal(b.roster.syntacticPaths,2);
 assert.equal(a.roster.localBindings.length,0);assert.equal(b.roster.localBindings.length,2);
 assert.deepEqual(zbranch(a).post,zbranch(b).post);
 assert.deepEqual(nzbranch(a).post,nzbranch(b).post);
 assert.equal(value(zbranch(a).outcome,sample,0),true);
 assert.equal(value(zbranch(b).outcome,sample,0),false);
 assert.deepEqual(zbranch(a).primitiveEvents.map(x=>x.primitive),['LoadSC','ClearOrdered','ReadEmpty','NormalReturn']);
 assert.deepEqual(zbranch(b).primitiveEvents.map(x=>x.primitive),['LoadSC','ReadEmpty','ClearOrdered','NormalReturn']);
 const p=zbranch(b),q=p.trace;
 assert(q.findIndex(x=>x.primitive==='ReadEmpty')<q.findIndex(x=>x.kind==='GUARD'));
 assert(q.findIndex(x=>x.kind==='GUARD')<q.findIndex(x=>x.primitive==='ClearOrdered'));
 const cached=q.find(x=>x.kind==='SSA_BIND'&&x.type==='bool');
 assert.equal(p.returnRegisterRef,cached.registerRef);
 assert.deepEqual(cached.resolvedTerm,['isEmpty',['orderedInput','retired']]);
 assert.deepEqual(p.post.retiredVector,['orderedEmpty']);
 assert.equal(p.sourceASTQualification,undefined);
 assert.equal(b.sourceASTQualification,'ABSENT_SYNTHETIC_NORMALIZED_FIXTURE_ONLY');
 assert.equal(b.newActualRows,0);
});

test('fresh local copy and unused later read work independently of binder spelling or fixed register names',()=>{
 const x=mutate(xs=>{
  // A second typed bool read after the if, then a copy of the old cached
  // value. The return must still reference the cache, not the later read.
  const old=xs[1],newBind='synthetic/alternate/second-bool',copyBind='synthetic/alternate/copied-old';
  xs.splice(-1,0,
   {...copy(old),site:'synthetic/alternate/decl-second',binderRef:newBind,
    initializer:{...copy(old.initializer),site:'synthetic/alternate/second-empty-read'}},
   {kind:'Declare',site:'synthetic/alternate/decl-copy',binderRef:copyBind,type:'bool',const:true,
    initializer:{kind:'Use',site:'synthetic/alternate/use-cache-in-copy',binderRef:old.binderRef,type:'bool'}});
  xs.at(-1).expression.binderRef=copyBind;
 });
 const d=deriveSynthetic(x),p=zbranch(d);
 assert.equal(p.primitiveEvents.filter(e=>e.primitive==='ReadEmpty').length,2);
 const reads=p.primitiveEvents.filter(e=>e.primitive==='ReadEmpty');
 assert.notEqual(reads[0].registerRef,reads[1].registerRef);
 assert.deepEqual(reads[0].vectorAtRead,['orderedInput','retired']);
 assert.deepEqual(reads[1].vectorAtRead,['orderedEmpty']);
 assert.equal(value(p.outcome,sample,0),false);
 assert.deepEqual(instantiate(p.post,sample,0),instantiate(zbranch(a).post,sample,0));
 assert.equal(p.returnRegisterRef,p.trace.find(e=>e.kind==='SSA_BIND'&&e.binderRef==='synthetic/alternate/copied-old').registerRef);
});

test('another admitted syntax: post-if local cache, no-if body, no semantic hardcoding to original guard or return positions',()=>{
 const x=mutate(xs=>{const cache=xs.splice(1,1)[0];xs.splice(-1,0,cache);});
 const d=deriveSynthetic(x);assert.equal(value(zbranch(d).outcome,sample,0),true);
 assert.deepEqual(zbranch(d).primitiveEvents.map(e=>e.primitive),zbranch(a).primitiveEvents.map(e=>e.primitive));
 const noif=mutate(xs=>xs.splice(0,1),f.baseline);
 const n=deriveSynthetic(noif);
 assert.equal(n.roster.syntacticPaths,1);assert.equal(n.paths.length,1);
 assert.deepEqual(n.paths[0].guards,[]);assert.equal(n.paths[0].clearExpressionCount,0);
 assert.equal(value(n.paths[0].outcome,sample,0),false);
});

test('independent lexical and typed primitive admission rejects malformed or unsupported normalized statements even if rehashed',()=>{
 const tests=[
  [xs=>{xs[1].const=false;},/IMMUTABLE_SCALAR_DECL/],
  [xs=>{xs[1].type='bool&';},/IMMUTABLE_SCALAR_DECL/],
  [xs=>{xs[1].volatile=true;},/IMMUTABLE_SCALAR_DECL/],
  [xs=>{xs[1].binderRef=xs[0].binderRef;},/IMMUTABLE_SCALAR_DECL/],
  [xs=>{xs[1].initializer.site=xs[0].initializer.site;},/SITE_IDENTITY/],
  [xs=>{xs.at(-1).expression.binderRef='synthetic/other/binder-cache';},/UNBOUND_OR_WRONG_TYPE_USE/],
  [xs=>{xs.at(-1).expression.binderRef=xs[0].binderRef;},/UNBOUND_OR_WRONG_TYPE_USE/],
  [xs=>{const cache=xs.splice(1,1)[0];xs.splice(0,0,{...cache,initializer:{kind:'Use',site:'synthetic/bad/read-before-def',binderRef:cache.binderRef,type:'bool'}});},/UNBOUND_OR_WRONG_TYPE_USE/],
  [xs=>{xs[0].initializer.memoryOrder='Relaxed';},/PRIMITIVE_TYPE_OR_RESOURCE/],
  [xs=>{xs[1].initializer.receiverRole='OTHER_OWNER';},/PRIMITIVE_TYPE_OR_RESOURCE/],
  [xs=>{xs[1].initializer.declaredLocationRole='readerCount';},/PRIMITIVE_TYPE_OR_RESOURCE/],
  [xs=>{xs[2].condition.zeroType='bool';},/GUARD_TYPE/],
  [xs=>{xs[2].else=[copy(xs[2].then[0])];},/ONLY_ONE_NARROW_IF/],
  [xs=>{xs[2].then.push(copy(xs[2].then[0]));},/ONLY_ONE_NARROW_IF/],
  [xs=>{xs.splice(-1,0,{kind:'Assignment',site:'synthetic/other/mutate'});},/ONLY_ONE_NARROW_IF/],
  [xs=>{xs.push(copy(xs.at(-1)));},/RETURN_SHAPE/],
  [xs=>{xs.at(-1).expression={kind:'CallExpr',site:'synthetic/other/opaque'};},/UNBOUND_OR_WRONG_TYPE_USE/],
 ];
 for(const [bad,reason] of tests)assert.throws(()=>bindSyntheticFixture(mutate(bad)),reason);
 const stale=copy(f.variant);stale.sourceFixture.method.statements.reverse();
 assert.throws(()=>bindSyntheticFixture(stale),/FIXTURE_IDENTITY/);
 const wrong=copy(f.variant);wrong.locationRoles.retiredVector=f.baseline.locationRoles.retiredVector;
 assert.throws(()=>bindSyntheticFixture(wrong),/SCOPE_RESOURCE/);
});

test('missing primitive normal response leaves complete method unknown despite already saved return value',()=>{
 const site=body(f.variant)[2].then[0].site,d=deriveSynthetic(f.variant,[site]),p=zbranch(d);
 assert.equal(p.status,'OPEN');assert.equal(p.knownConditionalResetClock,1);
 assert.equal(p.outcome,null);assert.equal(p.post,null);assert.equal(p.methodClock,null);
 assert.equal(p.collectClock,null);assert.equal(p.projectedFootprintComplete,false);
 assert.deepEqual(p.actualRminus,[]);assert.deepEqual(p.actualRplus,{kind:'OPEN',carrierClosed:false});
 assert.equal(p.ssaRegisters.some(x=>x.type==='bool'),true);
 assert.equal(p.primitiveEvents.some(x=>x.primitive==='NormalReturn'),false);
 assert.equal(nzbranch(d).status,'COMPLETE_SYNTHETIC_CONDITIONAL_RESPONSE');
 const early=deriveSynthetic(f.variant,[body(f.variant)[1].initializer.site]);
 assert.equal(early.paths.length,1);assert.equal(early.paths[0].status,'OPEN');
 assert.deepEqual(early.paths[0].guards,[]);
 assert.equal(early.paths[0].primitiveEvents.some(x=>x.primitive==='NormalReturn'),false);
});

test('all 1008 distinct synthetic points, source-calibration counts, old vs new goal formula golden controls and no actual source promotion',()=>{
 const p=issue(),c=p.comparison;
 assert.equal(p.newSourceQualificationIssued,false);assert.equal(p.newActualRows,0);
 assert.equal(p.currentSourceVerifierInvocations,0);assert.equal(p.clangInvocations,0);
 assert.equal(p.actualRuntime,'UNKNOWN');assert.deepEqual(p.actualRminus,[]);
 assert.deepEqual(p.actualRplus,{kind:'OPEN',carrierClosed:false});
 const rows=[...p.syntheticRows.baseline,...p.syntheticRows.variant];
 assert.equal(rows.length,1008);assert.equal(new Set(rows.map(x=>x.pointRef)).size,1008);
 assert.equal(rows.filter(x=>x.status==='OPEN_UNOFFERED_SYNTHETIC_TEMPLATE').length,304);
 assert.equal(rows.filter(x=>x.status==='COMPLETE_SYNTHETIC_CONDITIONAL_TEMPLATE').length,704);
 const original=new Set([...c.matchedKnown,...c.matchedOpen].map(x=>x.oldPointRefCalibrationOnly));
 assert(rows.every(x=>!original.has(x.pointRef)));
 assert.deepEqual(c.delta,{oldTrue:160,newTrue:88,changed:72,clear:104,endpointUnchanged:352,
  primitiveOrderChanged:104,emptyReadChangedValue:72,sameOutputButReordered:32});
 assert.deepEqual(c.conditionalGoalFormulaCalibration.G1Old,{PASS:72,OUTSIDE_ENTERED_DOMAIN:72});
 assert.deepEqual(c.conditionalGoalFormulaCalibration.G1New,{BAD:72,OUTSIDE_ENTERED_DOMAIN:72});
 assert.equal(c.repeatedSeam,'OPEN');
 const tamper=copy(p);tamper.derived.variant.paths[0].outcome=['lit',true];
 delete tamper.seal;tamper.seal=digest(tamper);
 assert.throws(()=>check(tamper),/SSA_PROOF_REPLAY/);
});

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {bytes,header,testBytes,load,digest,same,sha} from '../src/raii_release/admission.mjs';
import {inspectRelease,fixtureCaller,testFrontier} from '../src/raii_release/frontend.mjs';
import {derive,requestShape} from '../src/raii_release/relation.mjs';
import {check,issue,PROOF} from '../src/raii_release/certificate.mjs';
import {checkHistory,FILE} from '../src/raii_release/history.mjs';
const proof=JSON.parse(bytes(PROOF,8388608)),history=JSON.parse(bytes(FILE,8388608));
const resign=p=>{const {seal,...body}=p;return {...body,seal:digest(body)};};
function astRoot(D){return D.ast.find(x=>x.kind==='CXXRecordDecl'&&x.name==='PlaybackSessionHandoff'&&x.completeDefinition);}
const readClass=D=>astRoot(D).inner.find(x=>x.name==='Read'&&x.completeDefinition);
const ctor=D=>readClass(D).inner.find(x=>x.kind==='CXXConstructorDecl'&&x.type.qualType==='void (PlaybackSessionHandoff &)');
const dtor=D=>readClass(D).inner.find(x=>x.kind==='CXXDestructorDecl');
const rmw=D=>dtor(D).inner[0].inner[0];

test('static archive check with qualified complete reset and same-owner join',()=>{
 const s=check(proof);assert.equal(s.checked,true);assert.equal(s.qualifiedRelease,352);assert.equal(s.openFixture,152);assert.equal(s.clock,2);
 assert.equal(s.testCaller,'UNKNOWN');assert.equal(s.productionCaller,'UNKNOWN');assert.equal(s.oldSourceQualificationsReplayed,false);
 assert.equal(s.priorCollectComposition,'NOT_QUALIFIED');assert.equal(s.newActualSourceRows,0);assert.equal(s.actualRuntime,'UNKNOWN');
});
test('source relation does not read old graph edges or native evidence; current header/test drift fail closed',()=>{
 const D=load(header(),testBytes()),front=inspectRelease(D),caller=fixtureCaller(D);D.graph.full.rows=[];D.graph.requests=[];
 assert.ok(same(derive(D,requestShape(),front,caller),proof.relation));
 assert.throws(()=>issue(Buffer.concat([header(),Buffer.from('\n')]),testBytes()),/RAII_RELEASE_CURRENT_HEADER_DRIFT/);
 assert.throws(()=>issue(header(),Buffer.concat([testBytes(),Buffer.from('\n')])),/RAII_RELEASE_CURRENT_TEST_DRIFT/);
 const req=requestShape();req.caller.slots=[0,1,2];assert.throws(()=>derive(D,req,front,caller),/RAII_RELEASE_INDEPENDENT_REQUEST_SCOPE/);
});
test('typed destructor binding mutations rejected, no accepted macro/alias/decrement drift',()=>{
 const original=load(header(),testBytes()),ops={
  wrongCallee:D=>rmw(D).inner[0].name='fetch_add',
  wrongOne:D=>rmw(D).inner[1].inner[0].value='2',
  wrongOrder:D=>rmw(D).inner[2].inner[0].referencedDecl.name='memory_order_relaxed',
  wrongOuterField:D=>rmw(D).inner[0].inner[0].inner[0].referencedMemberDecl='fake',
  wrongOwnerField:D=>rmw(D).inner[0].inner[0].inner[0].inner[0].referencedMemberDecl='fake',
  wrongCtorBinding:D=>ctor(D).inner[1].inner[0].referencedDecl.id='fake',
  unsafeCopy:D=>readClass(D).inner.find(x=>x.kind==='CXXConstructorDecl'&&x.explicitlyDeleted).explicitlyDeleted=false,
  fakeMove:D=>readClass(D).definitionData.moveCtor={exists:true},
  dtorExtra:D=>dtor(D).inner[0].inner.push(structuredClone(rmw(D))),
  fakeException:D=>dtor(D).type.qualType='void ()',
  wrongCast:D=>rmw(D).inner[0].inner[0].castKind='NoOp',
  macroRange:D=>rmw(D).range.begin.expansionLoc={offset:778},
 };
 for(const [name,mutate] of Object.entries(ops)){const D={...original,ast:structuredClone(original.ast)};mutate(D);assert.throws(()=>inspectRelease(D),undefined,name);}
});
test('full frame, occupied null slot, disabled offer and clear event including empty',()=>{
 const r=proof.relation,states=new Map(r.carrier.map(x=>[x.stateRef,x.state]));
 for(const w of r.known){const a=w.release,b=w.collect,s=states.get(a.stateRef),m=states.get(a.afterStateRef),t=states.get(b.afterStateRef),i=a.params.slot;
  assert.equal(a.offer.offered,true);assert.notEqual(s.slots[i],'X');assert.ok(s.readers>0);assert.equal(m.readers,s.readers-1);assert.equal(m.slots[i],'X');
  assert.deepEqual(m.retired,s.retired);assert.deepEqual(m.slots[1-i],s.slots[1-i]);assert.equal(a.completedClock,1);assert.equal(b.completedClock,1);assert.equal(w.bridge.completedClock,2);
  assert.equal(a.epochRef,b.epochRef);assert.equal(a.ownerRef,b.ownerRef);assert.equal(a.afterStateRef,b.stateRef);
  assert.equal(b.outcome.value,s.retired.length===0||s.readers===1);assert.equal(t.retired.length>0,s.retired.length>0&&s.readers>1);
  assert.equal(b.journal.some(j=>j.operation==='vector clear'),m.readers===0);
 }
 assert.equal(r.known.filter(w=>states.get(w.release.stateRef).slots[w.release.params.slot]==='N').length,152);
 assert.equal(r.known.filter(w=>states.get(w.release.stateRef).readers===1&&states.get(w.release.stateRef).retired.length>0).length,72);
 for(const x of r.open){assert.equal(x.offer.offered,false);assert.equal(x.completedClock,null);assert.equal(x.outcome,null);assert.equal(x.Rplus.kind,'OPEN');assert.deepEqual(x.Rminus,[]);}
 const last=r.known.find(w=>w.release.oldStateIndex===25&&w.release.params.slot===0),other=r.known.find(w=>w.release.oldStateIndex===59&&w.release.params.slot===0);
 assert.equal(last.collect.outcome.value,true);assert.deepEqual(states.get(last.release.afterStateRef).retired,['A']);assert.deepEqual(states.get(last.collect.afterStateRef).retired,[]);
 assert.equal(other.collect.outcome.value,false);assert.deepEqual(states.get(other.collect.afterStateRef).retired,['A']);
});
test('resealed false frame/clock/offer/scope/test promotion rejected',()=>{
 const ops={
  owner:p=>p.relation.known[0].collect.ownerRef='other',
  epoch:p=>p.relation.known[0].bridge.epochRef='other',
  frame:p=>p.relation.known[0].release.frame='retired may clear',
  dtorClock:p=>p.relation.known[0].release.completedClock=2,
  fakeJoin:p=>p.relation.known[0].bridge.intermediateStateRef='other',
  omitRmw:p=>p.relation.known[0].release.journal.splice(1,1),
  falseOffer:p=>p.relation.open[0].offer.offered=true,
  disabledReject:p=>p.relation.open[0].Rplus={kind:'EXACT_REJECTED',carrierClosed:true},
  forceOldComp:p=>p.relation.priorCollectComposition='QUALIFIED',
  fakeVectorFrame:p=>p.relation.known[0].collect.journal=p.relation.known[0].collect.journal.filter(e=>e.operation!=='vector clear'),
  testPromote:p=>p.testCallerFrontier.status='QUALIFIED',
  actualJoint:p=>p.newActualSourceRows=1,
 };
 for(const [name,mutate] of Object.entries(ops)){const p=structuredClone(proof);mutate(p);assert.throws(()=>check(resign(p)),undefined,name);}
});
test('optional old history separately matches full release rows and independent collect records',()=>{
 const s=checkHistory(history);assert.equal(s.checked,true);assert.equal(s.releaseRecords,352);assert.equal(s.distinctIndependentCollectRecords,128);
 assert.equal(s.historicalArchiveRowsChecked,1402);assert.equal(s.newActualJointExecutions,0);
 const p=structuredClone(history);p.newActualJointExecutions=352;assert.throws(()=>checkHistory(resign(p)),/RAII_RELEASE_HISTORY_REPLAY/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../src/weak_cut/admission.mjs';
import {initial,materialize,step,creditTransfer} from '../src/weak_cut/model.mjs';
import {issue,verify} from '../src/weak_cut/lift.mjs';
import {controls,languageReference} from '../src/weak_cut/controls.mjs';
import {check} from '../src/weak_cut/certificate.mjs';
import {digest,same} from '../src/qualified_cut/admission.mjs';

const d=load(),{fine,macro,mapping}=materialize(d),p=issue(d.scope,fine,macro,mapping);
const copy=x=>JSON.parse(JSON.stringify(x));

test('source rebind and exact all-fiber visible language',()=>{
 const q=verify(d.scope,fine,macro,mapping,p);
 assert.deepEqual([q.fineStates,q.fineEdges,q.macroStates,q.macroEdges,q.hiddenStutterChecks,q.visibleUpperChecks,q.finiteWitnessLifts],
  [31,66,16,32,12,54,66]);
 assert.equal(q.monitorTransferElementChecks,864);
 assert.deepEqual(creditTransfer(d.rows['claim1:1']),[0,1,2,3,4,5]);
 const w=languageReference(fine,macro,mapping);assert.equal(w.checkedFibers,31);assert.equal(w.initialDistinctVisiblePrefixes,65);
});

test('mapping, visible edge and finite lift cannot be self supplied',()=>{
 const bad=copy(p);bad.lifts[0].path=[];
 assert.throws(()=>verify(d.scope,fine,macro,mapping,bad),/WEAK_LIFT_SHAPE/);
 const wrong=copy(mapping);wrong[fine.initial]=macro.states[1].id;
 assert.throws(()=>verify(d.scope,fine,macro,wrong,{...p,mapping:wrong}),/WEAK_MAPPING_DOMAIN/);
 const m=copy(macro);m.edges[0].label[3]='METHOD_COMPLETION';
 assert.throws(()=>verify(d.scope,fine,m,mapping,{...p,macroRef:digest(m)}),/WEAK_VISIBLE_UPPER/);
 const lift=copy(p);lift.lifts.pop();
 assert.throws(()=>verify(d.scope,fine,macro,mapping,lift),/WEAK_LIFT_COVERAGE/);
});

test('one-shot same-occurrence token survives only admitted interposition',()=>{
 let s=step(d,initial(d),'gate0').target;s=step(d,s,'claim0').target;
 const prior=copy(s.claims[0].prior);
 s=step(d,s,'claim1').target;s=step(d,s,'claim1').target;
 assert.equal(s.lifecycle,2);assert.deepEqual(s.claims[0].prior,prior);
 const finished=step(d,s,'claim0');assert.equal(finished.event.action,'claim2');
 assert.equal(finished.event.result,'TerminalAlreadyClaimed');assert.equal(finished.target.claims[0].prior,null);
 assert.throws(()=>step(d,finished.target,'claim0'),/WEAK_INVOCATION_ALREADY_SELECTED/);
 const stale=copy(s);stale.claims[0].prior.lineageOccurrence='new';assert.throws(()=>step(d,stale,'claim0'),/WEAK_PRIOR_TOKEN/);
});

test('stronger monitor, unsupported authority and OPEN frontier remain separate',()=>{
 const r=controls(d,fine,macro,mapping,p);
 assert.ok(Object.values(r.negative).every(Boolean));assert.equal(r.negativeObserver.first.events.length,5);assert.equal(r.negativeObserver.second.events.length,4);
 assert.ok(!same(r.negativeObserver.first.fromFreshResidual,r.negativeObserver.second.fromFreshResidual));
 assert.equal(r.negativeObserver.sameVisibleWord[0][3],'PREFIX_BOUNDARY');
 for(const k of ['lookup','cancel-tail']){
  assert.equal(d.gaps[k].Rplus.kind,'OPEN');assert.equal(d.gaps[k].Rplus.carrierClosed,false);
  assert.deepEqual(d.gaps[k].completedMethodWitnessLower,[]);assert.equal(d.gaps[k].actualMethodCompletion,'UNKNOWN');
 }
});

test('resealed fabricated source graph or authority does not qualify',()=>{
 const x=JSON.parse(readFileSync(new URL('../experiments/weak-cut/receipts/proof.json',import.meta.url),'utf8'));
 const stale=copy(x);stale.fine.edges.pop();delete stale.seal;stale.seal=digest(stale);
 assert.throws(()=>check(stale),/WEAK_CERT_BINDING/);
 const fake=copy(x);fake.scope.actualMethodCompletion='EXACT';delete fake.seal;fake.seal=digest(fake);
 assert.throws(()=>check(fake),/WEAK_CERT_BINDING/);
});

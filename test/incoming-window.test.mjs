import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {paired,targets,incoming} from '../src/incoming_window/pairs.mjs';
import {issueRank,verifyRank,reference} from '../src/incoming_window/rank.mjs';
import {controls,suppliedLagMemory} from '../src/incoming_window/controls.mjs';
import {verifyMemory} from '../src/incoming_window/memory.mjs';
import {digest,ROOT} from '../src/incoming_window/admission.mjs';
import {check} from '../src/incoming_window/certificate.mjs';
const c=controls(),copy=structuredClone;
function prep(name){const g=paired(c[name].relation),t=targets(g,c[name].targets[0]);return {g,t,r:issueRank(g,t)};}

test('lag ranks agree with independent descending images; witnessed minimum',()=>{
 for(let k=1;k<=3;k++){
  const {g,t,r}=prep('lag'+k),v=verifyRank(g,t,r);
  assert.equal(v.minimumUniformWindow,k);assert.equal(reference(g,t).minimumUniformWindow,k);
  assert.equal(v.certificate.longestBadLength,k-1);assert.equal(v.certificate.witness.rows.length,k-1);
 }
});
test('rank and ancestor proof cannot omit a missing predecessor or claim shorter minimum',()=>{
 const {g,t,r}=prep('lag3');
 const removed=copy(r),d=removed.records.find(z=>!t.bad.has(z[0]));removed.records=removed.records.filter(z=>z[0]!==d[0]);
 assert.throws(()=>verifyRank(g,t,removed),/WINDOW_ANCESTOR_NOT_REVERSE_CLOSED|WINDOW_NOT_ANCESTOR/);
 const rank=copy(r);rank.records[0][2]++;assert.throws(()=>verifyRank(g,t,rank),/WINDOW_LONGEST_RANK/);
 const length=copy(r);length.priorActions--;assert.throws(()=>verifyRank(g,t,length),/WINDOW_MINIMUM_RANK/);
 const wrong=copy(r);wrong.witness.steps[0][1]='not-a-real-action';assert.throws(()=>verifyRank(g,t,wrong),/WINDOW_PATH_EDGE/);
});
test('cycle plus nonempty tail, no finite suffix, rejects fabricated edge or cut before conflict',()=>{
 const {g,t,r}=prep('tailCycle'),v=verifyRank(g,t,r);
 assert.equal(v.minimumUniformWindow,'NO_FINITE_WINDOW');assert.equal(r.cycle.length,1);assert.equal(r.tail.length,1);
 assert.equal(r.tail[0][1],'go');assert.equal(reference(g,t).minimumUniformWindow,'NO_FINITE_WINDOW');
 const forged=copy(r);forged.cycle[0][1]='go';assert.throws(()=>verifyRank(g,t,forged),/WINDOW_PATH_EDGE/);
 const short=copy(r);short.tail=[];assert.throws(()=>verifyRank(g,t,short),/WINDOW_NOT_LASSO/);
});
test('noncongruent preq+a fails while genuinely observed postq restores',()=>{
 const {g,t,r}=prep('postQ');assert.equal(g.congruent,false);assert.equal(incoming(g,t).oneStepIncoming,false);
 assert.equal(verifyRank(g,t,r).minimumUniformWindow,1);
});
test('one-bit initialized observer persists over idle despite infinite sliding window',()=>{
 const {g,t,r}=prep('idleLag'),m=suppliedLagMemory(c.idleLag);
 assert.equal(verifyRank(g,t,r).minimumUniformWindow,'NO_FINITE_WINDOW');const result=verifyMemory(g,t,m);
 assert.equal(result.minimumMemoryStates,2);assert.equal(result.edgeChecks,12);
 const wrongInit=copy(m);wrongInit.initial=1;assert.throws(()=>verifyMemory(g,t,wrongInit),/WINDOW_MEMORY_WRONG_READOUT/);
 const wrongUpdate=copy(m);const e=wrongUpdate.update.find(([u])=>u[2]==='idle');e[1]=1-e[1];assert.throws(()=>verifyMemory(g,t,wrongUpdate),/WINDOW_MEMORY_WRONG_READOUT/);
 const missing=copy(m);missing.update.pop();assert.throws(()=>verifyMemory(g,t,missing),/WINDOW_MEMORY_MISSING_UPDATE/);
});
test('unknown source read and open or unqualified relation fail closed',()=>{
 const {g}=prep('lag1'),p=copy(c.lag1.targets[0]);p.labels[0].label={status:'UNKNOWN',reason:'not observed'};
 assert.equal(targets(g,p).status,'UNKNOWN');
 for(const mutate of [r=>r.scope.carrierClosed=false,r=>r.scope.mayPromoteLive=true,r=>r.scope.observed='RUNTIME',
  r=>r.scope.historyStart='ARBITRARY_UNQUALIFIED',r=>r.rows[0].set1.to=0]){
  const r=copy(c.lag1.relation);mutate(r);
  assert.throws(()=>paired(r),/WINDOW_OPEN_OR_UNQUALIFIED_SCOPE|WINDOW_UNREACHABLE_START/);
 }
 const missing=copy(c.lag1.targets[0]);missing.labels.pop();assert.throws(()=>targets(g,missing),/WINDOW_TARGET_COVERAGE/);
});
test('state vs edge readout have distinct clocks',()=>{
 const a=copy(c.lag1.relation);const g=paired(a);
 const labels=a.states.flatMap((s,state)=>Object.keys(a.rows[state]).map(action=>({state,action,label:{status:'KNOWN',value:state>=2}})));
 const t=targets(g,{kind:'edge',observer:{actions:['set0','set1']},labels});
 assert.equal(verifyRank(g,t,issueRank(g,t)).minimumUniformWindow,2);
 assert.equal(t.distinctConflicts,8);
});
test('frozen receipt rejects re-sealed source and unsupported-target promotion',()=>{
 const p=JSON.parse(readFileSync(ROOT+'/experiments/incoming-window/receipts/proof.json','utf8'));
 const reseal=x=>{const {seal,...body}=x;return {...body,seal:digest(body)};};
 const dirty=copy(p);dirty.archivePins['experiments/state-erasure/archive/native.json.gz']='0'.repeat(64);
 assert.throws(()=>check(reseal(dirty)),/WINDOW_PROOF_FORMAT_OR_INPUT_DRIFT/);
 const drift=copy(p);drift.proofs.storybook.graphRef='0'.repeat(64);
 assert.throws(()=>check(reseal(drift)),/WINDOW_GRAPH_OR_SCOPE_DRIFT/);
 const unknown=copy(p);unknown.proofs.wave.targets['unqualified-destructor'].status='KNOWN';
 assert.throws(()=>check(reseal(unknown)),/WINDOW_UNKNOWN_PROMOTION/);
});

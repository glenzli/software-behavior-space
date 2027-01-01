import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ROOT,admitted,digest} from '../src/adaptive_sampling/admission.mjs';
import {compile} from '../src/adaptive_sampling/model.mjs';
import {lower,upper,verify} from '../src/adaptive_sampling/bellman.mjs';
import {fixedSchedules} from '../src/adaptive_sampling/fixed.mjs';
import {verifyTradeoff} from '../src/adaptive_sampling/mode_tradeoff.mjs';
import {check} from '../src/adaptive_sampling/certificate.mjs';
const A=admitted(),copy=structuredClone;
function prep(name,mode='terminal'){
 const c=A.tables[name+'/'+mode];return {g:compile(A.models[name],c.stateOrder,c.H),c};
}
test('all sampled terminal/checkpoint/online outcomes checked with different deadlines',()=>{
 for(const [mode,value] of [['terminal',2],['checkpoint',4],['online',8]]){
  const {g,c}=prep('Storybook/current',mode),r=verify(g,c);
  assert.equal(r.minimumWorstReads,value);
  if(mode==='terminal')assert.equal(r.policyRows,14);
 }
});
test('Bellman lower cannot omit legal alternative or forge demand/child',()=>{
 const {g,c}=prep('Storybook/current');
 const wrong=copy(c);wrong.lowerTable[0].skip=0;assert.throws(()=>lower(g,wrong),/SAMPLING_BELLMAN_VALUE/);
 const missing=copy(c);missing.lowerTable=missing.lowerTable.filter(r=>!(r.remaining===1&&r.supportMask==='0x1'));
 assert.throws(()=>lower(g,missing),/SAMPLING_MISSING_LOWER_CHILD/);
 const root=copy(c);root.rootValue=1;assert.throws(()=>lower(g,root),/SAMPLING_ROOT_LOWER/);
});
test('actual-product policy rejects lost outcome, missing reached policy or raised price',()=>{
 const {g,c}=prep('Storybook/current'),x=copy(c);
 x.upperTable[0].nextSupports[0].pop();assert.throws(()=>upper(g,x),/SAMPLING_WRONG_OUTCOME_PARTITION/);
 const missing=copy(c);missing.upperTable.shift();assert.throws(()=>upper(g,missing),/SAMPLING_MISSING_REACHED_POLICY/);
 const cost=copy(c);cost.upperClosureChecks++;assert.throws(()=>upper(g,cost),/SAMPLING_POLICY_CLOSURE_COUNT/);
});
test('hidden action control, free q, unqualified clock or read, and early deadlock refused',()=>{
 const name='Storybook/current',{c}=prep(name);
 for(const change of [m=>m.scope.observerMayChooseOrBlockBaseAction=true,m=>m.scope.freeQ=true,m=>m.scope.carrierClosed=false,
  m=>m.scope.actualReadAuthority='LIVE',m=>m.scope.price.read=0,m=>m.scope.tick='WALL_CLOCK',m=>m.scope.qDelivery='READ_ALWAYS']){
  const m=copy(A.models[name]);change(m);assert.throws(()=>compile(m,c.stateOrder,c.H),/SAMPLING_UNQUALIFIED_SCOPE/);
 }
 const missing=copy(A.models[name]);missing.rows=missing.rows.filter(e=>e.from!=='state_0');
 assert.throws(()=>compile(missing,c.stateOrder,c.H),/SAMPLING_EARLY_DEADLOCK/);
 const order=copy(c.stateOrder);order[1]=order[0];assert.throws(()=>compile(A.models[name],order,c.H),/SAMPLING_MODEL_LIMIT|SAMPLING_STATE_ORDER/);
});
test('time-lift has no invented terminal loop; cumulative H8 beats fixed schedules even with early stop',()=>{
 for(const [n,value] of [[2,7],[3,6]]){
  const {g,c}=prep('Storybook/create>='+n);
  assert.equal(g.S.length,153);assert.ok(g.S.filter(s=>s.time===8).every(s=>g.edges[g.fromId(s.id)].length===0));
  assert.equal(verify(g,c).minimumWorstReads,value);
  for(const earlyStop of [false,true]){
   const r=fixedSchedules(g,'terminal',{earlyStop});assert.equal(r.minimumWorstReads,8);assert.equal(r.plansChecked,256);
  }
  const drift=copy(c);drift.lowerTable[0].remaining=2;assert.throws(()=>lower(g,drift),/SAMPLING_SUPPORT_CLOCK/);
 }
});
test('current and just-consumed event lift differs from cumulative output',()=>{
 const {g,c}=prep('Storybook/current-and-latest-event');
 assert.equal(g.S.length,13);assert.equal(verify(g,c).minimumWorstReads,3);
 const altered=copy(A.models['Storybook/counts']);
 altered.rows.push({from:altered.states.at(-1).id,to:altered.states.at(-1).id,action:'invented-idle',evidence:'none'});
 const d=A.tables['Storybook/counts/terminal'];assert.throws(()=>compile(altered,d.stateOrder,d.H),/SAMPLING_EDGE_CLOCK/);
});
test('sharp synthetic n modes, two reads, n+1 code values without free transcript',()=>{
 for(let n=3;n<=6;n++){
  const r=verifyTradeoff(n);assert.equal(r.fixed.minimumWorstReads,n);assert.equal(r.minimumAdaptiveReads,2);
  assert.equal(r.minimumRegisterValuesAtBudget2,n+1);assert.equal(r.upperClosure.attainedWorst,2);
  assert.equal(r.freeAccumulatedPrice,false);
 }
});
test('re-sealed archive drift or runtime promotion rejected; wrong computed value fails',()=>{
 const p=JSON.parse(readFileSync(ROOT+'/experiments/adaptive-sampling/receipts/proof.json','utf8'));
 const reseal=x=>{const {seal,...body}=x;return {...body,seal:digest(body)};};
 const source=copy(p);source.archivePins['experiments/adaptive-sampling/archive/astra-tables.json.gz']='0'.repeat(64);
 assert.throws(()=>check(reseal(source)),/SAMPLING_PROOF_SCOPE_OR_PIN/);
 const runtime=copy(p);runtime.mayPromoteLive=true;assert.throws(()=>check(reseal(runtime)),/SAMPLING_PROOF_SCOPE_OR_PIN/);
 const wrong=copy(p);wrong.result.result['Storybook/create>=2/terminal'].minimumWorstReads=6;
 assert.throws(()=>check(reseal(wrong)),/SAMPLING_PROOF_RESULT/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {bytes,load,digest,same} from '../src/symbolic_roster/admission.mjs';
import {buildRelation,expandQualified} from '../src/symbolic_roster/roster.mjs';
import {monitor} from '../src/symbolic_roster/monitor.mjs';
import {check} from '../src/symbolic_roster/certificate.mjs';
const proof=JSON.parse(bytes('experiments/symbolic-roster/receipts/proof.json'));
const providers=load(),all=new Map();
for(const p of providers)for(const c of p.receipt.relations)all.set(c.id,buildRelation(p,c.id,c.relation));
const find=id=>proof.relations.find(r=>r.id===id);
const py=find('shadow-orientation'),ts=find('paint-selection'),mixed=find('paint-mixed-carrier');
const reseal=c=>{const {seal,...body}=c;return {...body,seal:digest(body)};};
test('old qualifier checked, exact finite partition, all decorated row refs and history restored',()=>{
 assert.equal(check(proof).checked,true);
 assert.deepEqual(py.counts,{declared:8,qualified:8,open:0,nonemptyCells:5,tapeSlots:7,perCellTemplateSlots:25,expandedJournalEvents:40});
 assert.deepEqual(ts.counts,{declared:19,qualified:19,open:0,nonemptyCells:6,tapeSlots:18,perCellTemplateSlots:62,expandedJournalEvents:244});
 assert.deepEqual(py.cells.map(c=>c.cardinality),[1,1,1,1,4]);
 assert.deepEqual(ts.cells.map(c=>c.cardinality),[1,1,1,1,1,14]);
 assert.equal(py.historical.length,8);assert.equal(ts.historical.length,19);
 assert.equal(py.historical.filter(h=>h.qualification.startsWith('ARCHIVED_ISOLATED_NATIVE')).length,6);
 for(const S of all.values())for(const p of S.expanded){
  const old=S.relation.rows.find(x=>x.pointRef===p.pointRef);
  assert.ok(same(p,old));assert.equal(p.relationRef,old.relationRef);assert.equal(p.liveRuntime,'UNKNOWN');
 }
});
test('parameterized ordering and exact message data, not representative effect/evidence quotient',()=>{
 const P=all.get('shadow-orientation'),T=all.get('paint-selection');
 const a=P.expanded.find(x=>x.params.libraw_orientation===-1),b=P.expanded.find(x=>x.params.libraw_orientation===7);
 assert.equal(a.branch,b.branch);assert.notEqual(a.outcome.exception.message,b.outcome.exception.message);
 assert.notEqual(a.pointRef,b.pointRef);assert.notEqual(a.relationRef,b.relationRef);
 const x=T.expanded.find(x=>x.params.tool==='move'),y=T.expanded.find(x=>x.params.tool==='crop');
 assert.equal(x.branch,y.branch);assert.equal(x.outcome.value,y.outcome.value);assert.notDeepEqual(x.journal,y.journal);
 assert.notEqual(x.pointRef,y.pointRef);assert.notEqual(x.relationRef,y.relationRef);
 assert.equal(x.journal.filter(e=>e.kind==='LOCAL_CALL_RETURN').length,1);
 assert.equal(x.journal.find(e=>e.kind==='LOCAL_CALL_RETURN').completedOuterBoundary,false);
 assert.equal(x.exit.completedBoundary,true);
});
test('old scalar evaluator group work: finite exact string sets, integer sparse complement split without hull',()=>{
 assert.deepEqual(ts.bil.pointGuardOrReturn,{expressionVisits:328,modelSteps:19});
 assert.deepEqual(ts.bil.groupGuardOrReturn,{expressionVisits:81,modelSteps:6});
 assert.equal(ts.bil.groups.find(x=>x.cell==='complement').domain.values.length,14);
 assert.deepEqual(py.bil.pointGuardOrReturn,{expressionVisits:110,modelSteps:8});
 assert.deepEqual(py.bil.groupGuardOrReturn,{expressionVisits:94,modelSteps:7});
 assert.deepEqual(py.bil.pointNormal,{expressionVisits:40,modelSteps:4});
 assert.deepEqual(py.bil.groupNormal,{expressionVisits:40,modelSteps:4});
 assert.deepEqual(py.bil.groups.filter(g=>g.cell==='complement').map(g=>[g.domain.min,g.domain.max]),[[-1,-1],[1,2],[7,7]]);
});
test('independent monitor literal refinement uses old ordered monitor, weighted counts and source identity unchanged',()=>{
 const ms=new Map(proof.monitors.map(m=>[m.id,m]));
 const normal=ms.get('python-message-seven'),reversed=ms.get('python-message-first'),move=ms.get('paint-move');
 assert.equal(normal.refinedCells.length,6);assert.equal(reversed.refinedCells.length,6);assert.equal(move.refinedCells.length,7);
 assert.deepEqual(normal.counts,{PASS:7,BAD:1,UNKNOWN_OBSERVATION:0,OPEN_SOURCE:0});
 assert.deepEqual(reversed.counts,{PASS:3,BAD:1,UNKNOWN_OBSERVATION:4,OPEN_SOURCE:0});
 assert.deepEqual(move.counts,{PASS:18,BAD:1,UNKNOWN_OBSERVATION:0,OPEN_SOURCE:0});
 assert.equal(normal.qualifiedBadWitnesses[0].input,7);assert.equal(move.qualifiedBadWitnesses[0].input,'move');
 for(const x of [normal,reversed,move])assert.equal(x.conditionalStatus,'UNSAT');
 assert.equal(normal.sourceRelationDigest,py.identity.sourceRelationDigest);assert.equal(move.sourceRelationDigest,ts.identity.sourceRelationDigest);
 assert.equal(normal.work.groupMonitorCalls,6);assert.equal(normal.work.pointAuditMonitorCalls,8);
 assert.equal(move.work.groupMonitorCalls,7);assert.equal(move.work.pointAuditMonitorCalls,19);
});
test('literal preimage canonical decimal and type exact; new monitor can never upgrade source domain',()=>{
 const S=all.get('shadow-orientation'),req=proof.monitors[0].request;
 const msg=structuredClone(req);msg.id='noncanonical';msg.forbidden[2][2][1]='unsupported LibRaw orientation: 07';
 let r=monitor(msg,S);assert.equal(r.conditionalStatus,'SAT');assert.equal(r.refinedCells.length,5);
 const invalid=structuredClone(req);invalid.id='bool-not-int';invalid.forbidden=['eq',['read','params','libraw_orientation'],['lit',true]];
 r=monitor(invalid,S);assert.equal(r.conditionalStatus,'SAT');assert.equal(r.refinedCells.length,5);
 const unsupported=structuredClone(req);unsupported.forbidden=['eq',['read','before','x'],['lit',true]];
 assert.throws(()=>monitor(unsupported,S),/SYMROSTER_MONITOR_READ_FRAGMENT/);
 assert.throws(()=>expandQualified(S.relation,S.tape,4),/SYMROSTER_OUTSIDE_QUALIFIED_DECLARED_DOMAIN/);
 const T=all.get('paint-selection');
 assert.throws(()=>expandQualified(T.relation,T.tape,'not-tool'),/SYMROSTER_OUTSIDE_QUALIFIED_DECLARED_DOMAIN/);
});
test('mixed and unknown source preserve OPEN, no completed clock or semantic promotion',()=>{
 assert.equal(mixed.semanticRosterClosed,false);assert.equal(mixed.counts.open,2);assert.equal(mixed.counts.qualified,1);
 assert.deepEqual(mixed.openPoints.map(x=>x.input),['unknown-tool',null]);
 for(const o of mixed.openPoints){
  assert.equal(o.after,null);assert.equal(o.outcome,null);assert.equal(o.exit,null);assert.equal(o.journal,null);
  assert.deepEqual(o.Rminus,[]);assert.equal(o.Rplus.carrierClosed,false);
 }
 for(const id of ['shadow-matrix-unsupported','paint-dom-unsupported']){
  const r=find(id);assert.equal(r.tape,null);assert.equal(r.cells.length,0);assert.equal(r.openPoints.length,1);
 }
 const ms=new Map(proof.monitors.map(m=>[m.id,m]));
 assert.equal(ms.get('paint-mixed-tautology').conditionalStatus,'UNKNOWN');assert.equal(ms.get('paint-mixed-select').conditionalStatus,'UNSAT');
 assert.equal(ms.get('paint-mixed-select').counts.OPEN_SOURCE,2);
 for(const m of ms.values())for(const o of m.openPoints)assert.equal(o.completedClock,null);
 assert.equal(ms.get('python-unsupported-tautology').conditionalStatus,'UNKNOWN');assert.equal(ms.get('paint-dom-tautology').conditionalStatus,'UNKNOWN');
});
test('resealed missing complement point, wrong guard/rank/role, identity/history, source OPEN and monitor controls rejected',()=>{
 const mutations=[
  c=>c.relations[0].cells.at(-1).members.pop(),
  c=>c.relations[2].cells.at(-1).guard.excluded.pop(),
  c=>c.relations[2].tape.slots[1].guard.lo=2,
  c=>{const a=c.relations[2].tape.slots;[a[8],a[9]]=[a[9],a[8]];},
  c=>c.relations[0].tape.outcomes[0].outcome.exception.message.prefix='fake',
  c=>c.relations[2].cells[0].points[0].relationRef='0'.repeat(64),
  c=>c.relations[0].historical[0].recordRef='0'.repeat(64),
  c=>c.relations[3].openPoints[0].Rplus.carrierClosed=true,
  c=>c.monitors[1].counts.UNKNOWN_OBSERVATION=0,
  c=>c.monitors[0].refinedCells.at(-1).preimages[1].eqMembers=[1],
  c=>c.liveRuntime='PROVED',
 ];
 for(const mutate of mutations){const c=structuredClone(proof);mutate(c);assert.ok(!same(c,proof),'mutation must differ');assert.throws(()=>check(reseal(c)),/SYMROSTER_RECEIPT/);}
});

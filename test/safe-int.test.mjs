import test from 'node:test';
import assert from 'node:assert/strict';
import {bytes,load,digest,same} from '../src/safe_int/admission.mjs';
import {SORT,MIN,MAX,N,value,isValue,parseDecimal,partition,checkTemplates,cellFor,materialize,complementWitness} from '../src/safe_int/model.mjs';
import {assess} from '../src/safe_int/monitor.mjs';
import {check,profile,CONTRACT} from '../src/safe_int/certificate.mjs';
const proof=JSON.parse(bytes('experiments/safe-int/receipts/proof.json')),D=load(),P=partition(D,proof.identity.scopeRef);
const reseal=c=>{const {seal,...body}=c;return {...body,seal:digest(body)};};
test('independent AST shape, five structural templates, exact new scope and typed completed exits',()=>{
 const c=check(proof);assert.equal(c.checked,true);assert.equal(c.actualRuntime,'UNKNOWN');
 assert.equal(proof.independentSourceProof.status,'QUALIFIED_ABSTRACT_GUARDED_INT_TABLE_AST_GRAMMAR');
 assert.equal(Object.keys(proof.independentSourceProof.anchors).length,18);assert.equal(proof.independentSourceProof.branches.length,2);
 assert.equal(proof.identity.sourceRef,D.r.sourceRef);assert.notEqual(proof.identity.scopeRef,D.r.scopeRef);
 assert.notEqual(proof.identity.semanticRef,D.r.semanticRef);assert.notEqual(proof.identity.actionRef,D.r.actionRef);
 assert.equal(proof.relation.relation.physicalUpper,'OPEN');assert.equal(proof.relation.physicalObservations,0);
 assert.equal(P.guardedTape.slots.length,7);assert.equal(P.cells.length,5);
 assert.deepEqual(P.cells.map(x=>x.outcomeTemplate.kind),['RETURN','RETURN','RETURN','RETURN','RAISE']);
 assert.deepEqual(P.cells.slice(0,4).map(x=>x.outcomeTemplate.value.decimal),['1','3','8','6']);
 assert.equal(checkTemplates(D,P,proof.identity.scopeRef).checked.length,5);
 assert.ok(P.cells.every(c=>c.clockConsumption===1&&c.journalTemplate.length===5));
});
test('exact bound/canonical decimal, disjoint cardinalities by formula, no complement enumeration',()=>{
 assert.equal(N.toString(),'18014398509481983');assert.equal(P.proof.complementCount,'18014398509481979');
 assert.equal(P.proof.pairs.length,6);assert.equal(P.proof.enumeratedComplementForCoverage,0);
 assert.equal(P.cells.reduce((n,c)=>n+BigInt(c.cardinality),0n),N);
 assert.equal(parseDecimal(MIN.toString()),MIN);assert.equal(parseDecimal(MAX.toString()),MAX);
 for(const s of ['-0','+1','01','-01',' 1','1 ','١','１','1.0','1e0',true,1,null,MAX.toString()+'0',(MAX+1n).toString(),(MIN-1n).toString()]){
  assert.equal(parseDecimal(s),null);assert.equal(isValue({sort:SORT,decimal:s}),false);
 }
 assert.throws(()=>value(true),/SAFEINT_TYPED_INT/);assert.throws(()=>value(MAX+1n),/SAFEINT_BOUND_OR_CANONICAL/);
 assert.equal(cellFor(P,value(MIN)).id,'complement');assert.equal(cellFor(P,value(MAX)).id,'complement');
 assert.equal(cellFor(P,value(6)).id,'key3');assert.equal(cellFor(P,value(4)).id,'complement');
 assert.equal(complementWitness([value(MIN)]).decimal,(MIN+1n).toString());
});
test('parameterized RAISE message and identity, extreme safe ints, old observed projection not transported',()=>{
 const first=profile(P,value(MIN),CONTRACT),last=profile(P,value(MAX),CONTRACT);
 assert.equal(first.outcome.exception.message,'unsupported LibRaw orientation: -9007199254740991');
 assert.equal(last.outcome.exception.message,'unsupported LibRaw orientation: 9007199254740991');
 assert.equal(first.exit.kind,'RAISE_TO_CALLER');assert.equal(last.cell,first.cell);assert.notDeepEqual(first.outcome,last.outcome);
 assert.equal(profile(P,value(5),CONTRACT).outcome.value.decimal,'8');
 const old=proof.originalProjection;
 assert.equal(old.rows.length,8);assert.ok(old.rows.every(x=>x.projectionMatches&&x.historicalTransfer==='NONE_NEW_SCOPE_DISTINCT'));
 assert.equal(old.oldHistoricalObserved,6);assert.equal(old.newActualRows,0);assert.equal(old.oldOutsideGuardResult,'unknown');
 assert.notEqual(old.localityProjection.oldLocationRef,old.localityProjection.newLocationRef);
 assert.equal(old.localityProjection.physicalIdentity,'NOT_QUALIFIED');assert.equal(old.oldMatrixOpen[0].outer,'OPEN');
});
test('monitor exact bounded message preimage, guarded versus missing-read and exact weighted counts',()=>{
 const m=new Map(proof.monitors.map(x=>[x.id,x]));
 const a=m.get('guarded-message-seven'),b=m.get('unguarded-message-seven');
 assert.equal(a.refinedCells.length,6);assert.equal(b.refinedCells.length,6);
 assert.deepEqual(a.counts,{PASS:'18014398509481982',BAD:'1',UNKNOWN_OBSERVATION:'0'});
 assert.deepEqual(b.counts,{PASS:'18014398509481978',BAD:'1',UNKNOWN_OBSERVATION:'4'});
 assert.equal(b.status,'UNSAT_CONDITIONAL_ABSTRACT_UNIVERSAL');assert.equal(a.qualifiedBadSymbolicWitness.input.decimal,'7');
 for(const id of ['guarded-noncanonical-message','guarded-member-message','guarded-outside-message']){
  const x=m.get(id);assert.equal(x.status,'SAT_CONDITIONAL_ABSTRACT_UNIVERSAL');assert.equal(x.counts.PASS,N.toString());assert.equal(x.refinedCells.length,5);
 }
 assert.equal(m.get('param-max').qualifiedBadSymbolicWitness.input.decimal,MAX.toString());
 assert.equal(m.get('param-key-five').refinedCells.length,5);assert.equal(m.get('guarded-return-eight').qualifiedBadSymbolicWitness.input.decimal,'5');
 assert.equal(m.get('all-raise-forbidden').counts.BAD,P.proof.complementCount);
 const req=structuredClone(a.request);req.forbidden.literal='unsupported LibRaw orientation: -0';
 assert.equal(assess(P,req,proof.identity).status,'SAT_CONDITIONAL_ABSTRACT_UNIVERSAL');
 const u=structuredClone(req);u.forbidden.kind='UNGUARDED_RAISE_MESSAGE_EQ';
 const z=assess(P,u,proof.identity);assert.equal(z.status,'UNKNOWN');assert.equal(z.counts.UNKNOWN_OBSERVATION,'4');
});
test('wrong type, out-of-bound, dynamic builtin/env or bridge never acquires an abstract exact row',()=>{
 for(const e of proof.examples.slice(6)){
  assert.equal(e.profile.status,'UNKNOWN');assert.equal(e.profile.outcome,null);assert.equal(e.profile.exit,null);
  assert.equal(e.profile.Rplus.carrierClosed,false);
 }
 assert.equal(profile(P,{sort:SORT,decimal:'1',extra:true},CONTRACT).status,'UNKNOWN');
 for(const m of proof.monitors.filter(x=>['wrong-bool-literal','unsupported-monitor-bridge'].includes(x.id)))assert.equal(m.status,'UNKNOWN');
 const bad=structuredClone(proof.request.monitors[0]);bad.scopeContract='OLD_FINITE';
 assert.throws(()=>assess(P,bad,proof.identity),/SAFEINT_MONITOR_SCOPE/);
});
test('independent source branch/tape role checks reject omissions, altered literal or location',()=>{
 const p=structuredClone(P);p.cells[4].journalTemplate.pop();
 assert.throws(()=>checkTemplates(D,p,proof.identity.scopeRef),/SAFEINT_AST_TAPE_PATH_MISMATCH/);
 const z=structuredClone(P);z.guardedTape.locationRef=D.oldTape.locationRef;
 assert.throws(()=>checkTemplates(D,z,proof.identity.scopeRef),/SAFEINT_FRESH_TABLE_LOCATION/);
 const d={...D,source:structuredClone(D.source)};d.source.table[0].output=99;
 assert.throws(()=>partition(d,proof.identity.scopeRef),/SAFEINT_TABLE_IDENTITY/);
});
test('resealed scope/guard/core/source/decimal/monitor/history/runtime mutations reject',()=>{
 const mutations=[
  c=>c.scope.domain.max='9007199254740992',
  c=>c.identity.scopeRef=c.originalProjection.oldScopeRef,
  c=>c.independentSourceProof.messagePrefix='fake',
  c=>c.partition.cells.at(-1).guard.excluded.pop(),
  c=>c.partition.proof.complementCount='18014398509481980',
  c=>c.partition.guardedTape.slots[4].event.message.prefix='wrong',
  c=>c.partition.cells[4].journalTemplate.reverse(),
  c=>c.relation.relation.physicalUpper='EXACT',
  c=>c.originalProjection.rows[0].historicalTransfer='ACTUAL_NEW',
  c=>c.monitors[1].counts.UNKNOWN_OBSERVATION='0',
  c=>c.monitors[0].qualifiedBadSymbolicWitness.input.decimal='07',
  c=>c.examples.find(x=>x.name==='bool').profile.outcome={kind:'RETURN',type:'int',value:value(1)},
  c=>c.liveRuntime='PROVED',
 ];
 for(const mutate of mutations){const c=structuredClone(proof);mutate(c);assert.ok(!same(proof,c));assert.throws(()=>check(reseal(c)),/SAFEINT_RECEIPT/);}
});

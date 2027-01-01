import test from 'node:test';
import assert from 'node:assert/strict';
import {bytes,load,digest,same} from '../src/erased_string/admission.mjs';
import {verifyErasedSource,units,value,validUnits,equalUnits} from '../src/erased_string/erasure.mjs';
import {partition,checkRankTemplates,cellFor,boundedCorollary} from '../src/erased_string/partition.mjs';
import {assessMonitor} from '../src/erased_string/monitor.mjs';
import {check,conditionalProfile,CONTRACT} from '../src/erased_string/certificate.mjs';
const proof=JSON.parse(bytes('experiments/erased-string/receipts/proof.json'));
const D=load(),source=verifyErasedSource(D),P=partition(source,D.tape);
const reseal=c=>{const {seal,...body}=c;return {...body,seal:digest(body)};};
test('fresh erased AST scope and all abstract rank paths; old source identity retained, all authority separate',()=>{
 const c=check(proof);assert.equal(c.checked,true);assert.equal(c.actualRuntime,'UNKNOWN');assert.equal(c.newActualSourceRows,0);
 assert.equal(proof.scope.domain.kind,'ALL_FINITE_UTF16_CODE_UNIT_SEQUENCES');
 assert.equal(source.selected.length,2);assert.equal(source.leaves.length,5);assert.equal(source.structure.length,10);
 assert.equal(source.execution,'AST_ONLY_NO_APPLICATION_EXECUTION_OR_TRANSPILE');
 assert.equal(proof.identity.sourceRef,D.r.sourceRef);assert.notEqual(proof.identity.scopeRef,D.r.scopeRef);
 assert.notEqual(proof.identity.semanticRef,D.r.semanticRef);assert.notEqual(proof.identity.qualificationRef,D.r.qualificationRef);
 assert.notEqual(proof.identity.actionRef,D.r.actionRef);
 assert.equal(proof.relation.relation.physicalUpper,'OPEN');assert.equal(proof.relation.physicalObservations,0);
 assert.equal(P.guardedTape.slots.length,18);assert.equal(P.cells.length,6);
 assert.deepEqual(P.cells.map(c=>c.outcome.value),[true,true,true,true,true,false]);
 assert.deepEqual(P.cells.map(c=>c.activeSlots.length),[6,7,8,13,14,14]);
 assert.equal(checkRankTemplates(source,P,D.r).exactSymbolicPaths,6);
 assert.equal(P.proof.enumeratedComplementForCoverage,0);
});
test('set partition exact singleton pair witnesses and complement, count by formula not enumeration',()=>{
 assert.equal(P.proof.pairs.length,10);assert.equal(P.firstOccurrences.length,5);
 for(const c of P.cells)assert.equal(cellFor(P,c.nonemptyWitness).id,c.id);
 assert.deepEqual(P.cells.at(-1).nonemptyWitness.units,[]);
 assert.equal(P.cells.at(-1).cardinality,'COUNTABLY_INFINITE_ABSTRACT');
 assert.equal(P.proof.complementInfinitude.minLength,7);
 assert.deepEqual(boundedCorollary(P,0),{maxCodeUnits:0,mathematicalCount:'1',literalSingletons:'0',complementCount:'1',
  authority:'MATHEMATICAL_LENGTH_BOUNDED_COROLLARY_NOT_ENGINE_CAPACITY'});
 assert.equal(boundedCorollary(P,6).mathematicalCount,'79229371458530977775699951617');
 assert.equal(BigInt(boundedCorollary(P,6).mathematicalCount)-BigInt(boundedCorollary(P,6).complementCount),5n);
});
test('UTF16 exact transport: no Unicode scalar, normalization, surrogate or boxed coercion',()=>{
 assert.deepEqual(units('😀'),[0xd83d,0xde00]);assert.deepEqual(units('\ud800'),[0xd800]);
 assert.notDeepEqual(units('é'),units('e\u0301'));
 for(const a of [[0xd800],[0xdc00],[0xd83d,0xde00],[0xe9],[0x65,0x301],[]])assert.equal(cellFor(P,value(a)).id,'complement');
 assert.equal(equalUnits([0xd800],[0xd83d,0xde00]),false);assert.equal(equalUnits([0xe9],[0x65,0x301]),false);
 for(const bad of [[0x1f600],[-1],[65536],[true],[1.5],[-0],Array(1)])assert.equal(validUnits(bad),false);
 assert.throws(()=>value([0x1f600]),/ERASEDSTR_CODE_UNITS/);
 const boxed=conditionalProfile(P,{sort:'BOXED_JS_STRING',units:units('select')},CONTRACT);
 assert.equal(boxed.status,'UNKNOWN');assert.equal(boxed.outcome,null);assert.equal(boxed.Rplus.carrierClosed,false);
 for(const u of [null,{sort:'OBJECT'},{sort:'NULL'},'select',value(units('select'))]){
  const context=typeof u==='object'&&u?.sort==='EXACT_PRIMITIVE_STRING_CODE_UNITS'?'UNQUALIFIED_DYNAMIC_BINDING':CONTRACT;
  const p=conditionalProfile(P,u,context);assert.equal(p.status,'UNKNOWN');assert.equal(p.after,null);assert.equal(p.exit,null);
 }
 assert.equal(conditionalProfile(P,value(units('select')),CONTRACT).outcome.value,true);
});
test('Tool19 original full projected journals, no transport of old outside scope or historical observations',()=>{
 const c=proof.originalProjection;assert.equal(c.rows.length,19);assert.ok(c.rows.every(x=>x.projectionMatches&&x.historicalTransfer==='NONE_NEW_SCOPE_DISTINCT'));
 assert.equal(c.oldHistoricalObserved,19);assert.equal(c.newActualRows,0);assert.equal(c.oldOutsideBILResult,'unknown');
 assert.deepEqual(c.oldMixedOpen.map(x=>[x.input,x.outer]),[['unknown-tool','OPEN'],[null,'OPEN']]);
 assert.equal(proof.examples.find(e=>e.name==='old-unknown-tool-string-mathematical-only').profile.outcome.value,false);
 assert.notEqual(proof.identity.scopeRef,c.oldScopeRef);
});
test('typed param literal-preimages preserve source cells, distinguish lone and paired surrogates; JSON bridge OPEN',()=>{
 const [move,lone,pair,select,ret,unsupported,wrongType]=proof.monitors;
 for(const a of [move,lone,pair]){
  assert.equal(a.sourceCells,6);assert.equal(a.refinedCells.length,7);
  assert.equal(a.status,'UNSAT_CONDITIONAL_ABSTRACT_UNIVERSAL');assert.equal(a.qualifiedBadSymbolicWitness.qualification,'MATHEMATICAL_CONDITIONAL_INPUT_NOT_ACTUAL_INVOCATION');
  assert.equal(a.refinedCells.filter(c=>c.classification==='BAD').length,1);
 }
 assert.deepEqual(lone.qualifiedBadSymbolicWitness.input.units,[0xd800]);
 assert.deepEqual(pair.qualifiedBadSymbolicWitness.input.units,[0xd83d,0xde00]);
 assert.equal(select.refinedCells.length,6);assert.equal(ret.refinedCells.length,6);assert.equal(ret.refinedCells.filter(r=>r.classification==='BAD').length,5);
 for(const a of [unsupported,wrongType]){assert.equal(a.status,'UNKNOWN');assert.equal(a.refinedCells,null);}
 const req=structuredClone(proof.request.monitors[0]);req.scopeContract='OLD_TOOL_SCOPE';
 assert.throws(()=>assessMonitor(P,req,proof.identity),/ERASEDSTR_MONITOR_SCOPE/);
});
test('independently validate rank template order and reject changed literal/AST anchor evidence',()=>{
 const p=structuredClone(P);p.cells[5].journalTemplate.splice(1,1);
 assert.throws(()=>checkRankTemplates(source,p,D.r),/ERASEDSTR_RANK_WALK_TAPE_MISMATCH/);
 const r={...D.r,anchors:structuredClone(D.r.anchors)};r.anchors['root.expr.L.L.L.literal'].start++;
 assert.throws(()=>verifyErasedSource({...D,r}),/ERASEDSTR_SOURCE_ANCHOR/);
 const s=structuredClone(source);s.leaves[0].codeUnits[0]=0;
 assert.throws(()=>partition(s,D.tape),/ERASEDSTR_LITERAL_ENCODING/);
});
test('resealed widened scope, tape/rank, code-unit literals, monitor/from-old refs and runtime promotion rejected',()=>{
 const mutations=[
  c=>c.scope.domain.physicalRuntimeCarrier='CLOSED',
  c=>c.identity.scopeRef=c.originalProjection.oldScopeRef,
  c=>c.independentErasureProof.leaves[0].codeUnits[0]=0,
  c=>c.partition.cells.at(-1).guard.excluded.pop(),
  c=>c.partition.guardedTape.slots[1].guard.lo=2,
  c=>c.partition.cells[5].journalTemplate.reverse(),
  c=>c.relation.relation.physicalUpper='EXACT',
  c=>c.originalProjection.rows[0].historicalTransfer='ACTUAL_NEW',
  c=>c.monitors[1].qualifiedBadSymbolicWitness.input.units=[0xfffd],
  c=>c.monitors[5].status='SAT_CONDITIONAL_ABSTRACT_UNIVERSAL',
  c=>c.examples.find(e=>e.name==='null').profile.outcome={kind:'RETURN',type:'bool',value:false},
  c=>c.liveRuntime='PROVED',
 ];
 for(const mutate of mutations){const c=structuredClone(proof);mutate(c);assert.ok(!same(c,proof));assert.throws(()=>check(reseal(c)),/ERASEDSTR_RECEIPT/);}
});

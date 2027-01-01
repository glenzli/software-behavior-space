import test from 'node:test';
import assert from 'node:assert/strict';
import {load,sourceMatches,resource,digest,archive} from '../src/state_erasure/admission.mjs';
import {qualify} from '../src/state_erasure/source.mjs';
import {verifyFinite} from '../src/state_erasure/finite.mjs';
import {verifyProjections} from '../src/state_erasure/projections.mjs';
import {issue,check} from '../src/state_erasure/certificate.mjs';

const a=load(), finite=verifyFinite(a);
const reseal=p=>{const {seal,...body}=p;return {...body,seal:digest(body)};};
test('actual archived 1402 rows and minimal quotient',()=>{
 const q=qualify(a),p=verifyProjections(a,finite);
 assert.deepEqual([q.typedFields,q.operationAnchors,q.genericLower.status],[6,13,'UNKNOWN']);
 assert.deepEqual([finite.counts.states,finite.counts.edges,finite.counts.actualRows,finite.counts.disabledFixtureActions],[252,1402,1402,1118]);
 assert.deepEqual([p.minimal.states,p.minimal.edges],[164,1002]);
 assert.deepEqual(Object.fromEntries(Object.entries(p.projections).filter(([k,v])=>!v.valid).map(([k,v])=>[k,v.witness.nativeOutputs])),
  {forgetRetired:[true,false],forgetBorrowedIdentity:['N','A'],forgetCurrent:[false,true]});
});

test('frozen source drift and typed AST scope fail closed',()=>{
 assert.throws(()=>sourceMatches(Buffer.from(a.source.toString().replace('memory_order_seq_cst','memory_order_relaxed'))),/ERASURE_SOURCE_DRIFT/);
 const ir=structuredClone(a.ir);ir.ops.publish[0].source.sha256='0'.repeat(64);
 assert.throws(()=>qualify({...a,ir}),/ERASURE_SOURCE_ANCHOR/);
 const bad=structuredClone(a.ir);bad.ops.publish[0].then[0].then=[];
 assert.throws(()=>qualify({...a,ir:bad}),/ERASURE_BRANCH_SHAPE/);
 const x=structuredClone(a.ir);x.aliases.owner='different owner';
 assert.throws(()=>qualify({...a,ir:x}),/ERASURE_IDENTITY_SCOPE/);
});

test('actual raw capture omission and mismatched row fail closed',()=>{
 const n=structuredClone(a.native);n.results.pop();
 assert.throws(()=>verifyFinite({...a,native:n}),/ERASURE_CAPTURE_BINDING/);
 const raw=structuredClone(a.native);raw.results[0].out='forged';
 assert.throws(()=>verifyFinite({...a,native:raw}),/ERASURE_RAW_ROW_DRIFT/);
 // Forging both parsed JSON+raw log still fails independent actual/model check.
 const log=raw.results.map(x=>JSON.stringify(x)).join('\n')+'\n';
 assert.throws(()=>verifyFinite({...a,native:raw,rawNative:log}),/ERASURE_NATIVE_MISMATCH/);
 const req=structuredClone(a.graph);req.requests[1]=req.requests[0];
 assert.throws(()=>verifyFinite({...a,graph:req}),/ERASURE_CAPTURE_COVERAGE/);
});

test('wrong graph/fixture alphabet, reachability and formula fail closed',()=>{
 const g=structuredClone(a.graph);delete g.full.rows[0].edges.collect;
 assert.throws(()=>verifyFinite({...a,graph:g}),/ERASURE_CLOSURE/);
 const p=structuredClone(a.graph);p.paths[1]=[];
 assert.throws(()=>verifyFinite({...a,graph:p}),/ERASURE_REACHABILITY_WITNESS/);
 const b=structuredClone(a.graph);b.full.rows[0].edges.collect.out=false;
 assert.throws(()=>verifyFinite({...a,graph:b}),/ERASURE_WHOLE_ACTION_FORMULA/);
 const disabled=structuredClone(a.graph);disabled.full.rows[0].edges['peek:0']={to:0,out:'N'};
 assert.throws(()=>verifyFinite({...a,graph:disabled}),/ERASURE_DISABLED_ACTION|ERASURE_OBSERVATION_OR_ALPHABET/);
});

test('forged quotient and negative witness fail closed',()=>{
 const g=structuredClone(a.graph);g.candidates.valid.map[1]=g.candidates.valid.map[0];
 assert.throws(()=>verifyProjections({...a,graph:g},finite),/ERASURE_PROJECTION_MAP/);
 const bad=structuredClone(a.graph);bad.candidates.forgetRetired.ok=true;
 assert.throws(()=>verifyProjections({...a,graph:bad},finite),/ERASURE_PROJECTION_COUNTS/);
 const w=structuredClone(a.witnesses);w.forgetCurrent.nativeOutputs=[true,true];
 assert.throws(()=>verifyProjections({...a,witnesses:w},finite),/ERASURE_NATIVE_WITNESS_DRIFT/);
});

test('resource receipt and single invocation are essential',()=>{
 const r=JSON.parse(archive('resource.json')),old=JSON.parse(archive('initial-aborted-gate.json'));
 assert.equal(resource(r,old).compileInvocations,1);
 const q=structuredClone(r);q.compileInvocations=2;
 assert.throws(()=>resource(q,old),/ERASURE_CAPTURE_STATUS/);
 const x=structuredClone(r);x.samples[0].paging[0]++;
 assert.throws(()=>resource(x,old),/ERASURE_RESOURCE_DRIFT/);
});

test('sealed scope, clock, identity, source, concurrency, output claim tampering',()=>{
 const p=issue();assert.equal(check(p).liveRuntime,'UNKNOWN');
 for(const k of ['clock','sourceSHA','publicationFuel','identities','retainedExternalOwners','observation','excludes','mayPromoteLive']){
  const q=structuredClone(p);q.scope[k]='forged';assert.throws(()=>check(reseal(q)),/ERASURE_SCOPE_DRIFT/);
 }
 const q=structuredClone(p);q.result.projections.valid.map[1]=0;
 assert.throws(()=>check(reseal(q)),/ERASURE_CERT_RESULT/);
 const r=structuredClone(p);r.liveRuntime='SAT';
 assert.throws(()=>check(reseal(r)),/ERASURE_CERT_FORMAT/);
});

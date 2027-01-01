import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import {normalize,decode,mockWire,checkedPower} from './cut.mjs';
const root=process.env.SBS_REPO_ROOT??'/Users/g4i/lab/code-formalization';
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const read=p=>fs.readFileSync(root+'/'+p);
const pins=JSON.parse(fs.readFileSync(new URL('pins.json',import.meta.url)));
for(const [p,h] of Object.entries(pins))assert.equal(sha(read(p)),h,'pin changed '+p);
const imp=p=>import(pathToFileURL(root+'/'+p).href);
const {query}=await imp('experiments/behavior/query.mjs');
const {schema}=await imp('experiments/behavior/partition.mjs');
const {power}=await imp('src/behavior/powers.mjs');
const {erase}=await imp('src/behavior/erasure.mjs');
const {conditions}=await imp('src/behavior/difference.mjs');
const {checkQuotient}=await imp('src/contracts/quotient.mjs');
const {programs}=JSON.parse(gunzipSync(read('experiments/behavior/evidence/inputs.json.gz')));
const evidence=JSON.parse(read('experiments/behavior/evidence/manifest.json'));
assert.equal(pins['experiments/behavior/evidence/inputs.json.gz'],evidence.files['inputs.json.gz']);
const program=programs.store;
const sourceText=query.toString();
assert(read('experiments/behavior/query.mjs').toString().includes(sourceText),'native actual query body not source exact');
// Function source is unchanged; inject only dependency identities privately.
function actualQuery({er=erase,pw=power,cond=conditions,sch=schema}={}){
  return Function('assert','erase','power','conditions','schema','return ('+sourceText+')')(assert,er,pw,cond,sch)
}
// Separate algorithmic candidate: quotient pass preserves current values,
// legal labels, outputs and target commuting. Filter by the same labels;
// lift each quotient action one step at every source state. Full relation
// computation in query is solely a cross-check, not output data.
// Leave original query unchanged. Keep independent cross-check in rollout.
function projectedQuery(pw=power,er=erase){
  const old='const full = solve(graph),\n    compact = solve(q);';
  const check='for (const i of graph.rows.keys())\n    assert.deepEqual(new Set(full.from(i).map((j) => q.map[j])), new Set(compact.from(q.map[i])));';
  assert.equal(sourceText.split(old).length,2);assert.equal(sourceText.split(check).length,2);
  const text=sourceText.replace(old,'assert.ok(checkQuotient(graph,q)); const compact = solve(q);').replace(check,'');
  return Function('assert','erase','power','conditions','schema','checkQuotient','return ('+text+')')(assert,er,pw,conditions,schema,checkQuotient)
}
const queryCases=[{length:'3',choices:undefined},{length:'1000000000000',choices:undefined},{length:'1',choices:'S'},{length:'3',choices:'BTa'}];
const results=[];
for(const item of queryCases){
  const args=[program,item.length,item.choices],source=query(...args),events=[];
  const simulated=actualQuery({pw:(m,k)=>checkedPower(m,k,power,mockWire,events)})(...args);
  assert.deepEqual(source,simulated);
  assert.equal(source.shapes,48);assert.equal(source.classes,24);assert.equal(events.length,2);
  assert(events.every(x=>x.status==='BACKEND_OUTPUT_EXACTLY_CROSSCHECKED'));
  let projectedCalls=[];
  const single=projectedQuery((m,k)=>{projectedCalls.push(m.rows.length);return power(m,k)})(...args);
  assert.deepEqual(source,single);assert.deepEqual(projectedCalls,[24]);
  results.push({length:item.length,choices:item.choices??Object.keys(schema.actions).join(''),answer:source,events,
    quotient_only_proof_candidate:{computed_relation_call_domains:projectedCalls,exact_original_query_result:true}});
}
// Failure/unknown is at its own layer. A backend mismatch can fall back
// but a source qualification refusal must not call backend.
let invalidQuotientBackendCalls=0;
assert.throws(()=>projectedQuery((...args)=>{invalidQuotientBackendCalls++;return power(...args)},(...args)=>{
  const r=erase(...args);r.quotient.rows[0].value=!r.quotient.rows[0].value;return r;
})(program,'3'));
assert.equal(invalidQuotientBackendCalls,0);
const unknownEvents=[];
const sourceUnknown=actualQuery({sch:{...schema,observe:'autosaveSnapshotRevision'},pw:(m,k)=>checkedPower(m,k,power,mockWire,unknownEvents)})(program,'3');
assert.equal(sourceUnknown.kind,'unknown');assert.equal(unknownEvents.length,0);
const corrupt=raw=>{const o=mockWire(raw);o[24]^=1;return o};
const sink={rows:[{value:false,edges:{go:{to:1},stay:{to:0}}},{value:true,edges:{}}]};
const ev=[];
const fallback=checkedPower(sink,1n,power,corrupt,ev);
assert.deepEqual(fallback.from(0),power(sink,1n).from(0));
assert.deepEqual(ev.map(x=>x.status),['BACKEND_FAILURE','JS_EXACT_FALLBACK']);
const noFallback=[];
assert.equal(checkedPower(sink,1n,power,()=>{throw Error('backend unavailable')},noFallback,false),null);
const invalid=[],outside=[];
assert.throws(()=>checkedPower({rows:[{edges:{a:{to:2}}}]},1n,power,mockWire,invalid),/edge outside domain/);
const long=(1n<<1025n)+3n;
const exact=checkedPower(sink,long,power,mockWire,outside);
assert.deepEqual(exact.from(0),power(sink,long).from(0));assert.equal(outside[0].status,'BACKEND_UNADMITTED');
assert.throws(()=>checkedPower(sink,Number.MAX_SAFE_INTEGER+1,power,mockWire,[]),/inexact length/);
assert.throws(()=>checkedPower(sink,-1,power,mockWire,[]),/invalid length/);
const refUnavailable=[];let refCalls=0;
assert.equal(checkedPower(sink,1n,()=>{refCalls++;throw Error('independent reference budget')},mockWire,refUnavailable,false),null);
assert.equal(refCalls,1);assert.deepEqual(refUnavailable.map(x=>x.status),['REFERENCE_VERIFICATION_UNAVAILABLE']);
const goals=[];
for(const k of [0n,1n,2n,17n]){
 const req=normalize(sink,k),fac=decode(req,mockWire(req.raw),sink.rows),base=power(sink,k);
 const calls=[];const actual=fac.predecessors((r,i)=>{calls.push([r===sink.rows[i],i]);return r.value});
 assert.deepEqual(calls,[[true,0],[true,1]]);assert.deepEqual(actual,base.predecessors(r=>r.value));
 assert.deepEqual(fac.predecessors(r=>!r.value),base.predecessors(r=>!r.value));
 const list=fac.from(0);list.push(99);assert.deepEqual(fac.from(0),base.from(0));
 assert.throws(()=>fac.from(2),/start outside domain/);
 goals.push({length:String(k),positive:actual,negative:fac.predecessors(r=>!r.value)});
}
const deterministic={status:'SOURCE_QUERY_AND_MOCK_WIRE_PARITY',source_query_sha256:pins['experiments/behavior/query.mjs'],source_ir_archive_sha256:pins['experiments/behavior/evidence/inputs.json.gz'],
  dependency_graph:results,quotient_mutation_rejected_before_backend:invalidQuotientBackendCalls===0,unknown:{sourceUnknown,backend_calls:unknownEvents.length},fallback:ev,noFallback:{events:noFallback,result:'NO_MATHEMATICAL_ANSWER'},invalid,outside,refUnavailable:{events:refUnavailable,reference_calls:refCalls,result:'NO_MATHEMATICAL_ANSWER'},goals,
  authority:'ARCHIVED_IR_QUERY_SCOPED_PARITY; NO RUST EXECUTION; FULL JS RECOMPUTE IN CROSSCHECK MODE'};
const args=process.argv.slice(2);if(args.includes('--json'))console.log(JSON.stringify(deterministic,null,2));
if(args.includes('--profile')){
  assert(args.includes('--approved-timing-window'),'requires explicit new exclusive timing grant');
  // Lightweight only: actual 48/24 shape query in same node process,
  // 1 warmup + 3 repetitions. Wrapper caches nothing; no app/native/Rust.
  const profile=[];
  for(const item of queryCases){
    const a=[program,item.length,item.choices];query(...a);
    const samples=[];
    for(let trial=0;trial<3;trial++){
      const phases={erase_ms:0,power_setup_and_loop_ms:0,from_ms:0,predecessor_ms:0,conditions_ms:0,power_calls:0,from_calls:0,predecessor_calls:0};
      const timed=(k,f)=>{let t=performance.now();const r=f();phases[k]+=performance.now()-t;return r};
      const fn=actualQuery({er:(...x)=>timed('erase_ms',()=>erase(...x)),
        cond:(...x)=>timed('conditions_ms',()=>conditions(...x)),
        pw:(...x)=>{
          phases.power_calls++;const p=timed('power_setup_and_loop_ms',()=>power(...x));
          return {products:p.products,
            from:(i)=>{phases.from_calls++;return timed('from_ms',()=>p.from(i))},
            predecessors:g=>{phases.predecessor_calls++;return timed('predecessor_ms',()=>p.predecessors(g))}};
        }});
      const t=performance.now();const r=fn(...a);phases.query_wall_ms=performance.now()-t;
      assert.deepEqual(r,query(...a));
      phases.accounted_ms=['erase_ms','power_setup_and_loop_ms','from_ms','predecessor_ms','conditions_ms'].reduce((z,k)=>z+phases[k],0);
      phases.unaccounted_ms=phases.query_wall_ms-phases.accounted_ms;
      samples.push(phases);
    }
    profile.push({length:item.length,choices:item.choices??Object.keys(schema.actions).join(''),samples});
  }
  console.log(JSON.stringify({scope:'same process exact original query body; wrapped dependency clocks; archived IR; no startup, source capture, native, or Rust; 3 samples per case observational only',profile},null,2));
}

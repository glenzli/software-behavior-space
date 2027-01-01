// Check feature-selected deterministic quotients with the existing native
// checker. The smallest quotient is obtained by the existing quotient kernel,
// not by a new solver. Independently match actual distinguishing rows.
import assert from 'node:assert/strict';
import { checkQuotient, quotient } from '../contracts/quotient.mjs';
import { distinguish } from '../behavior/difference.mjs';
import { need } from './admission.mjs';

const valid=s=>({fuel:s.fuel,current:s.current,slots:s.slots,retired:s.retired.length>0});
const choices={
 valid,
 validWithDerivedFields:s=>({...valid(s),readers:s.readers,callback:s.callback}),
 forgetRetired:s=>({fuel:s.fuel,current:s.current,slots:s.slots}),
 forgetBorrowedIdentity:s=>({...valid(s),slots:s.slots.map(x=>x!=='X')}),
 forgetCurrent:s=>({fuel:s.fuel,slots:s.slots,retired:s.retired.length>0}),
};
function build(full,f){
 const ids=new Map(),map=full.states.map(s=>{
  const key=JSON.stringify(f(s));if(!ids.has(key))ids.set(key,ids.size);return ids.get(key);
 });
 const rows=[];
 for(let i=0;i<map.length;i++)if(!rows[map[i]]){
  const r=full.rows[i];rows[map[i]]={value:r.value,edges:Object.fromEntries(Object.entries(r.edges).map(([a,e])=>[a,{out:e.out,to:map[e.to]}]))};
 }
 return {initial:map[full.initial],rows,map};
}
const count=q=>q.rows.reduce((n,r)=>n+Object.keys(r.edges).length,0);
function equivalentPartitions(a,b){
 const A=new Map(),B=new Map();
 for(let i=0;i<a.length;i++){if(A.has(a[i])&&A.get(a[i])!==b[i]||B.has(b[i])&&B.get(b[i])!==a[i])return false;A.set(a[i],b[i]);B.set(b[i],a[i]);}
 return true;
}
export function verifyProjections({graph,witnesses},finite){
 const {full,captured}=finite;
 need(Object.keys(graph.candidates).sort().join(',')===Object.keys(choices).sort().join(','),'ERASURE_PROJECTION_DOMAIN');
 const minimal=quotient(full);
 need(checkQuotient(full,minimal),'ERASURE_MINIMUM_CHECK');
 const results={};
 for(const [name,f] of Object.entries(choices)){
  const q=build(full,f),claim=graph.candidates[name],ok=checkQuotient(full,q);
  assert.deepEqual(q.map,claim.map,'ERASURE_PROJECTION_MAP');
  need(claim.ok===ok&&claim.states===q.rows.length&&claim.rows===count(q),'ERASURE_PROJECTION_COUNTS');
  if(ok){
   need(claim.witness===null&&equivalentPartitions(q.map,minimal.map)&&q.rows.length===minimal.rows.length,'ERASURE_NOT_MINIMAL');
   results[name]={valid:true,states:q.rows.length,edges:count(q),map:q.map};
   continue;
  }
  const w=claim.witness;
  need(w&&w.indices.length===2&&w.suffix.length===1,'ERASURE_NEGATIVE_WITNESS');
  const [i,j]=w.indices,[a]=w.suffix;
  need(i!==j&&q.map[i]===q.map[j]&&full.rows[i].value===full.rows[j].value,'ERASURE_WITNESS_NOT_COARSENED');
  assert.deepEqual(w.prefixes,[graph.paths[i],graph.paths[j]],'ERASURE_WITNESS_PREFIX');
  assert.deepEqual(w.states,[full.states[i],full.states[j]],'ERASURE_WITNESS_STATES');
  assert.deepEqual(distinguish(full,full,i,j),w.suffix,'ERASURE_NOT_SHORTEST_WITNESS');
  const nativeRows=[captured.get(i+':'+a),captured.get(j+':'+a)];
  need(nativeRows.every(Boolean)&&nativeRows[0].out!==nativeRows[1].out,'ERASURE_NATIVE_NEGATIVE');
  const nativeOutputs=nativeRows.map(r=>r.out);
  const archived={prefixes:w.prefixes,suffix:w.suffix,nativeOutputs,nativeRows};
  assert.deepEqual(archived,witnesses[name],'ERASURE_NATIVE_WITNESS_DRIFT');
  results[name]={valid:false,states:q.rows.length,representativeEdges:count(q),map:q.map,
                 witness:{indices:w.indices,prefixes:w.prefixes,suffix:w.suffix,nativeOutputs}};
 }
 need(results.valid.valid&&results.validWithDerivedFields.valid&&!results.forgetRetired.valid&&
      !results.forgetBorrowedIdentity.valid&&!results.forgetCurrent.valid,'ERASURE_EXPECTED_PROJECTION_POLARITY');
 need(minimal.rows.length===164&&count(minimal)===1002&&graph.counts.states===full.states.length&&
      graph.counts.rows===finite.counts.edges&&graph.counts.quotientStates===minimal.rows.length&&
      graph.counts.quotientRows===count(minimal),'ERASURE_COUNT_BINDING');
 return {minimal:{states:minimal.rows.length,edges:count(minimal),refinementSizes:minimal.sizes},projections:results};
}

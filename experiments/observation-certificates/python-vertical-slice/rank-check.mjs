import fs from 'node:fs';import assert from 'node:assert/strict';
import {dir,repo,H,same,requests,derive,theory,checkProbe} from './bridge-core.mjs';
import {initialPartition,closeDistances,minimizeClosedDistances,directional,liftClosedBounds,terminals} from './quotient.mjs';
const {graphInput,queryInput}=await import(repo+'/src/region/input.mjs'),{solve,regionCertificate,projectDistances,describeDistances,supportsDistance}=await import(repo+'/src/region/solve.mjs'),{check}=await import(repo+'/src/region/check.mjs');
function expected(req,j){
 const d=derive(req),P=theory[j];assert.equal(P.requestId,req.id);assert.equal(P.propertyDigest,H(d.p));assert.equal(P.graphDigest,H(d.g));same(P.query,{scope:d.m.scope.id,property:'BOUNDED_SAFETY',unit:'action',H:req.H,role:d.p.role,initial:d.p.initial});same(P.theory.obligation,P.query);same(P.theory.proof.scope,d.m.scope);same(P.theory.proof.dependencies,d.m.scope.source_receipt);assert.equal(P.theory.proof.rule,'graph.dual-distance');checkProbe(req,d,P);return {d,P,m:graphInput(d.g)};
}
function build(){
 const rows=requests.map((req,j)=>{const {d,P,m}=expected(req,j);const seed=initialPartition(m),closed=closeDistances(m,seed),map=minimizeClosedDistances(m,seed,closed.map),f=directional(m,map),dense=liftClosedBounds(m,map,supportsDistance),D=Object.fromEntries(terminals.map(t=>[t,f.may[t]])),first=Object.fromEntries(terminals.map(t=>[t,dense[t].first]));
  const q={horizon:req.H,observe:[]},n=queryInput(m,q),dist=describeDistances(m,req.H,dense),certificate=regionCertificate(m,n,dist,projectDistances(m,n,dist));same(certificate,solve(d.g,q));assert(check(d.g,q,certificate));
  return {requestId:req.id,graphDigest:H(d.g),theoryDigest:H(P.theory),monitorDigest:H(d.p),map,levels:closed.levels,D,first,regionCertificateDigest:H(certificate),initial:d.p.initial}
 });return {format:'sbs.vertical-local-rank/1',rows};
}
function verify(x){
 assert.equal(x.format,'sbs.vertical-local-rank/1');assert.equal(x.rows.length,requests.length);const rows=[];
 for(const [j,req] of requests.entries()){
  const {d,P,m}=expected(req,j),r=x.rows[j];assert.equal(r.requestId,req.id);assert.equal(r.graphDigest,H(d.g));assert.equal(r.theoryDigest,H(P.theory));assert.equal(r.monitorDigest,H(d.p));same(r.initial,d.p.initial);
  assert.equal(r.map.length,m.rows.length);const n=1+Math.max(...r.map);assert(r.map.every(v=>Number.isInteger(v)&&v>=0&&v<n));assert.equal(new Set(r.map).size,n);let lower=0,descent=0,canonical=0;const dense={},ds={};
  for(const t of terminals){const rank=r.D[t];assert.equal(rank.length,n);assert(rank.every(x=>x===null||Number.isInteger(x)&&x>0&&x<=m.rows.length));const v=r.map.map(i=>rank[i]??Infinity);ds[t]=v;
   for(const [i,row] of m.rows.entries()){let first=null;for(const e of row.edges){const cost=e.kind===t?1:e.kind==='pass'?v[e.to]+1:Infinity;assert(v[i]<=cost,'lower');lower++;if(cost!==Infinity&&cost===v[i]&&first===null)first=e.action}
    if(Number.isFinite(v[i])){assert(first!==null,'descent');descent++}assert.equal(r.first[t][i],first);canonical++;}
   dense[t]={distance:Int32Array.from(v.map(x=>x===Infinity?0:x)),first:r.first[t]}
  }
  const pairs=new Set(r.map.map(b=>JSON.stringify([r.D.bad[b],r.D.unknown[b]])));assert.equal(pairs.size,n);
  const detail=P.theory.proof.detail;const distance={};
  for(const t of terminals){const initial=d.p.initial.map(id=>m.stateIndex.get(id));const wanted=Math.min(...initial.map(i=>ds[t][i]));distance[t]=Number.isFinite(wanted)?wanted:null;assert.equal(detail[t].distance,distance[t]);const word=detail[t].word;
   if(wanted===Infinity)assert.equal(word.length,0);else{assert.equal(word.length,wanted);let sid=d.p.initial[0];for(const [k,a] of word.entries()){const e=d.g.states.find(s=>s.id===sid).edges.find(e=>e.action===a);assert(e);if(k+1===word.length)assert.equal(e.kind,t);else{assert.equal(e.kind,'pass');sid=e.to;}}}
  }
  const status=distance.bad!==null&&distance.bad<=req.H?'MODEL_COUNTEREXAMPLE':distance.unknown!==null&&distance.unknown<=req.H?'UNKNOWN':'PROVED_ON_DECLARED_SCOPE';assert.equal(P.theory.proof.status,status);
  const q={horizon:req.H,observe:[]},nq=queryInput(m,q),dist=describeDistances(m,req.H,dense),cert=regionCertificate(m,nq,dist,projectDistances(m,nq,dist));assert(check(d.g,q,cert));assert.equal(H(cert),r.regionCertificateDigest);
  rows.push({requestId:req.id,status,distances:distance,classes:n,lower,descent,canonical});
 }
 return {format:'sbs.vertical-independent-rank-check/1',receiptDigest:H(x),rows};
}
let X;if(process.argv.includes('--build')){X=build();fs.writeFileSync(dir+'rank-results.json',JSON.stringify(X)+'\n');}else X=JSON.parse(fs.readFileSync(dir+'rank-results.json'));
const checked=verify(X);fs.writeFileSync(dir+'rank-validation.json',JSON.stringify(checked,null,2)+'\n');console.log(JSON.stringify(checked,null,2));

import fs from 'node:fs';import assert from 'node:assert/strict';
import {graph,properties,adapter,regionPins,dir,repo,digest,same,key} from './region-source.mjs';
const {graphInput,queryInput}=await import(repo+'/src/region/input.mjs'),{regionCertificate,projectDistances,describeDistances}=await import(repo+'/src/region/solve.mjs'),{check}=await import(repo+'/src/region/check.mjs');
const r=JSON.parse(fs.readFileSync(dir+'region-receipts.json'));assert.equal(r.format,'sbs.region-from-qualified-step/1');assert.equal(r.sourceArtifact,digest(adapter));same(r.regionPins,regionPins);same(r.horizons,[0,1,2,4,100]);
const terms=['bad','unknown'],counts=xs=>Object.fromEntries([...new Set(xs)].sort().map(k=>[k,xs.filter(x=>x===k).length]));const classify=xs=>{const m=new Map;return xs.map(x=>{let k=key(x);if(!m.has(k))m.set(k,m.size);return m.get(k)})};
const results=[];
for(const [i,c] of r.cases.entries()){
 const src=adapter.cases[i];assert.equal(c.name,src.name);same(c.monitor,properties[src.kind]);assert.equal(c.sourceReceiptDigest,digest(src.sourceReceipt));assert.equal(c.relationDigest,digest(src.relation));const g=graph(src);same(g,c.graph);assert.equal(digest(g),c.graphDigest);const m=graphInput(g);same(c.parts.map(p=>p.seedFields),[[],['hasOwner','hasIdentity']]);const stats=[];
 for(const p of c.parts){
  const seed=classify(m.rows.map(x=>p.seedFields.map(f=>x.values[m.fieldIndex.get(f)])));same(seed,p.seed);assert.equal(p.minMap.length,m.rows.length);const n=1+Math.max(...p.minMap);assert(new Set(p.minMap).size===n&&p.minMap.every(x=>Number.isInteger(x)&&x>=0&&x<n));
  let lower=0,descent=0,first=0;const dense={};
  for(const t of terms){const d=p.D[t];assert.equal(d.length,n);assert(d.every(x=>x===null||Number.isInteger(x)&&x>0&&x<=m.rows.length));const v=p.minMap.map(b=>d[b]??Infinity);for(const [i,row] of m.rows.entries()){let f=null;for(const e of row.edges){const cost=e.kind===t?1:e.kind==='pass'?v[e.to]+1:Infinity;assert(v[i]<=cost);lower++;if(cost!==Infinity&&cost===v[i]&&f===null)f=e.action;}if(v[i]!==Infinity){assert(f!==null);descent++;}assert.equal(p.first[t][i],f);first++}dense[t]={distance:Int32Array.from(v.map(x=>x===Infinity?0:x)),first:p.first[t]};}
  assert(new Set(classify(p.minMap.map((b,i)=>[seed[i],p.D.bad[b],p.D.unknown[b]]))).size===n);for(let i=0;i<seed.length;i++)for(let j=i+1;j<seed.length;j++)if(p.minMap[i]===p.minMap[j])assert.equal(seed[i],seed[j]);
  for(const h of r.horizons){const q={horizon:h,observe:['hasOwner','hasIdentity','identityConsistent']},nq=queryInput(m,q),dist=describeDistances(m,h,dense),cert=regionCertificate(m,nq,dist,projectDistances(m,nq,dist));assert(check(g,q,cert));assert.equal(digest(cert),p.receipts[h].digest);same(counts(dist.map(x=>x.verdict)),p.receipts[h].verdicts);}
  stats.push({classes:n,lower,descent,first});
 }results.push({name:c.name,graphDigest:c.graphDigest,stats});
}
assert.equal(results.length,adapter.cases.length);
const result={format:'sbs.region-step-independent-rank-check/1',receiptDigest:digest(r),results};fs.writeFileSync(dir+'region-check.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));

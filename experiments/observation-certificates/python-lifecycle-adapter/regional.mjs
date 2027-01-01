import fs from 'node:fs';import assert from 'node:assert/strict';
import {graph,properties,adapter,regionPins,dir,repo,digest,same} from './region-source.mjs';
import {initialPartition,closeDistances,minimizeClosedDistances,directional,liftClosedBounds,exact,terminals} from './quotient.mjs';
const {graphInput,queryInput}=await import(repo+'/src/region/input.mjs'),{solve,regionCertificate,projectDistances,describeDistances,supportsDistance}=await import(repo+'/src/region/solve.mjs'),{check}=await import(repo+'/src/region/check.mjs');
const count=xs=>Object.fromEntries([...new Set(xs)].sort().map(k=>[k,xs.filter(x=>x===k).length]));
const horizons=[0,1,2,4,100];
const cases=adapter.cases.map(c=>{
 const raw=graph(c),m=graphInput(raw),part=[];
 for(const seedFields of [[],['hasOwner','hasIdentity']]){
  const seed=initialPartition(m,r=>seedFields.map(f=>r.values[m.fieldIndex.get(f)])),closed=closeDistances(m,seed),map=minimizeClosedDistances(m,seed,closed.map),b=directional(m,map),dense=liftClosedBounds(m,map,supportsDistance),receipts={};
  const D=Object.fromEntries(terminals.map(t=>[t,b.may[t]])),first=Object.fromEntries(terminals.map(t=>[t,dense[t].first]));
  for(const horizon of horizons){const q={horizon,observe:['hasOwner','hasIdentity','identityConsistent']},n=queryInput(m,q),dist=describeDistances(m,horizon,dense),cert=regionCertificate(m,n,dist,projectDistances(m,n,dist));same(cert,solve(raw,q));assert(check(raw,q,cert));receipts[horizon]={digest:digest(cert),verdicts:count(dist.map(x=>x.verdict))}}
  part.push({seedFields,seed,minMap:map,levels:closed.levels,splits:closed.splits,closedMap:closed.map,D,first,receipts,labeledExact:exact(m,map,'labeled')});
 }
 const p=part[0];return {name:c.name,graph:raw,graphDigest:digest(raw),monitor:properties[c.kind],sourceReceiptDigest:digest(c.sourceReceipt),relationDigest:digest(c.relation),fine:{states:m.rows.length,actions:m.actions.length,edges:m.explicit,unknown:m.rows.flatMap(r=>r.edges).filter(e=>e.kind==='unknown').length},distanceCounts:Object.fromEntries(terminals.map(t=>[t,count(p.minMap.map(q=>String(p.D[t][q])))])),parts:part};
});
const receipt={format:'sbs.region-from-qualified-step/1',sourceArtifact:digest(adapter),regionPins,horizons,cases};
fs.writeFileSync(dir+'region-receipts.json',JSON.stringify(receipt)+'\n');
const summary={format:receipt.format,digest:digest(receipt),cases:cases.map(c=>({name:c.name,fine:c.fine,distanceCounts:c.distanceCounts,partitions:c.parts.map(p=>({seedFields:p.seedFields,levels:p.levels,classes:new Set(p.minMap).size,labeledExact:p.labeledExact,receipts:p.receipts}))}))};
fs.writeFileSync(dir+'region-summary.json',JSON.stringify(summary,null,2)+'\n');console.log(JSON.stringify(summary,null,2))

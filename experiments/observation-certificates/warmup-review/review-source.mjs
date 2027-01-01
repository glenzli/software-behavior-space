import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {pathToFileURL} from 'node:url';
const root=process.env.SBS_REPO_ROOT??'/Users/g4i/lab/code-formalization';
const arc=root+'/experiments/observation-certificates/shadow-warmup-quotient';
const rd=p=>fs.readFileSync(p);
const json=p=>JSON.parse(rd(p));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
for(const line of rd(arc+'/MANIFEST.sha256').toString().trim().split('\n')){const [h,p]=line.split('  ');assert.equal(sha(rd(arc+'/'+p)),h)}
const pins=json(arc+'/pins.json');
for(const [p,h] of Object.entries(pins.files))assert.equal(sha(rd(root+'/'+p)),h);
const imp=p=>import(pathToFileURL(root+'/'+p).href);
const {prepareContract}=await imp('src/compile/constraints.mjs');
const {normalizeIR}=await imp('src/compile/ir.mjs');
const {jsonDigest,canonicalJSON}=await imp('src/transfer/challenge.mjs');
const plan=json(root+'/experiments/compile/evidence/plan.json');
const artifact=json(arc+'/artifact.json');
const item=plan.cases.find(c=>c.id==='shadow_warmup'),rev=item.revisions[0];
assert.equal(rev.revision,pins.shadow_revision);
assert.equal(rev.nativePlan.length,512);
const inputMap=new Map(rev.nativePlan.map(r=>[canonicalJSON(r.input),r]));
assert.equal(inputMap.size,512);
const original=prepareContract(item.contract,rev.extraction.ir);
const requests={original:null,blocked:json(root+'/experiments/region/requests/blocked.json'),allowed:json(root+'/experiments/region/requests/allowed.json')};
const contracts=Object.fromEntries(Object.entries(requests).map(([name,v])=>[name, v?prepareContract(v.input.contract,rev.extraction.ir):original]));
const fields=[...original.state.keys()];
assert.equal(fields.length,9);
const cells=[];
for(const c of artifact.cases){
 assert(Object.hasOwn(contracts,c.requirement),'fixed contract identity');
 const contract=contracts[c.requirement];
 assert.equal(c.source.contractHash,jsonDigest(contract.canonical));
 assert.equal(c.source.archivedContractHash,item.contractSha256);
 assert.equal(c.source.case,item.id);assert.equal(c.source.repo,item.repo);assert.equal(c.source.frontend,item.frontend);assert.equal(c.source.file,item.file);assert.equal(c.source.entry,item.entry);
 assert.equal(c.source.horizon,1);assert.equal(c.query.horizon,1);assert.equal(c.source.scope,'single-complete-contract-trace');
 assert.equal(c.source.irDigest,jsonDigest(normalizeIR(rev.extraction.ir)));
 assert.deepEqual(c.source.sources,rev.extraction.sources);
 assert.deepEqual(c.source.absentSources,rev.extraction.absentSources??[]);
 if(c.kind==='archived'){
  assert.deepEqual(c.sourceProof.requirements,{ensures:contract.ensures,invariants:contract.invariants,steps:contract.steps.map(step=>step.id)});
  assert.equal(c.sourceProof.gridCells,512);assert.equal(c.sourceProof.admittedInputs,'512');
  assert.equal(c.sourceProof.pointObservations.paired,512);assert.equal(c.sourceProof.pointObservations.different,0);
 }
 const edits=new Map((c.controls??[]).map(e=>[e.id,e]));
 assert.equal(edits.size,(c.controls??[]).length);
 const keys=new Set();let admitted=0;let normalized={pass:0,bad:0,unknown:0};
 for(const r of c.graph.states){
   let rank=0;for(const f of fields){assert.equal(typeof r.fields[f],'boolean');rank=rank*2+Number(r.fields[f])}
   assert.deepEqual(Object.keys(r.fields).sort(),fields.slice().sort());
   assert.equal(r.id,'cell_'+(rank+1),'cell ID / typed input order mismatch');
   const key=canonicalJSON(r.fields),native=inputMap.get(key);
   assert(native&&!keys.has(key));keys.add(key);
   assert.equal(native.id,'input_'+(rank+1),'archived input ID mismatch');
   const result=r.fields.active&&fields.filter(f=>f!=='active').every(f=>!r.fields[f]);if(result)admitted++;
   assert.equal(native.model.trace[0].result,result);
   const expected=c.requirement==='original'?'pass':c.requirement==='blocked'?(result?'bad':'pass'):(result?'pass':'bad');
   const edit=edits.get(r.id);
   if(edit){assert.equal(edit.original,expected);assert(['missing','ambiguous'].includes(edit.type));if(edit.type==='missing')assert.equal(r.edges.length,0);else assert.deepEqual(r.edges,[{action:'check',kind:'unknown',reason:'CONTROLLED_CONFLICTING_EVIDENCE'}]);normalized.unknown++;}
   else{assert.equal(r.edges.length,1);const e=r.edges[0];assert.equal(e.action,'check');assert.equal(e.kind,expected);if(expected==='pass')assert.equal(e.to,r.id);else assert(!Object.hasOwn(e,'to'));normalized[expected]++}
 }
 assert.equal(keys.size,512);assert.equal(admitted,1);
 assert.deepEqual(c.graph.actions,['check']);
 cells.push({name:c.name,canonical_contract_hash:jsonDigest(contract.canonical),horizon:1,source_scope:c.source.scope,typed_id_and_native_input_pairs:512,source_proof_requirements_checked:c.kind==='archived',normalized});
}
console.log(JSON.stringify({status:'ACTUAL_ARCHIVED_SOURCE_METADATA_REBOUND',source_authority_scope:'ARCHIVE_BYTES_ONLY; NO GIT/NATIVE/RAW C++ RERUN; PRIOR ROOT SOURCE QUALIFICATION REMAINS PRECONDITION',artifact_sha256:sha(rd(arc+'/artifact.json')),cases:cells},null,2));

import assert from 'node:assert/strict';
import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=p=>readFileSync(p),sha=b=>createHash('sha256').update(b).digest('hex');
function canonical(v){
 if(v===null||typeof v!=='object')return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
}
const digest=v=>sha(canonical(v)),keys=(x,expected)=>assert.deepEqual(Object.keys(x).sort(),expected.sort());
const isHash=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const registry={
 SOURCE:['sbs.pinned-language-ast-replay/1','VERIFIED_SOURCE_SNAPSHOT','sealed-language-ast-replay','authority','archive-authority.mjs'],
 SEMANTIC:[null,'RECOGNIZED_CONDITIONAL','typed-effect-role-recognizer','recognizer','recognize-effects.mjs'],
 OBLIGATION:['sbs.epoch-obligation/1','DECLARED','locally-declared-obligation-registry','obligations','dispatch-study.mjs'],
 PROOF:['sbs.effect-local-proof/1',null,'independent-effect-credit-check','checker','independent-check.mjs'],
 PROBE:['sbs.archived-native-observation/1','OBSERVED_ARCHIVED','sealed-native-observation-integrity','authority','archive-authority.mjs']
};
const effectSchemas=['mutex-optional-consume-fixed-epoch/1','atomic-monotone-terminal-claim-lineage/1','serialized-generation-token-status-epoch/1'];
export function structuralVerify(b){
 assert.equal(b.format,'sbs.effect-schema-dispatch-study/1');
 keys(b.checkers,['authority','recognizer','obligations','checker']);
 for(const [,,id,k,file] of Object.values(registry)){assert.equal(b.checkers[k],sha(read(file)),id);}
 for(const [d,record] of Object.entries(b.scopes)){
  assert(isHash(d));assert.equal(digest(record),d);const file='scopes/'+d+'.json';
  assert(lstatSync(file).isFile());assert.equal(read(file).toString(),canonical(record));
 }
 for(const [d,payload] of Object.entries(b.payloads)){
  assert(isHash(d));assert.equal(digest(payload),d);const file='payloads/'+d+'.json';
  assert(lstatSync(file).isFile());assert.equal(read(file).toString(),canonical(payload));
 }
 assert.deepEqual(readdirSync('payloads').sort(),Object.keys(b.payloads).map(h=>h+'.json').sort());
 assert.deepEqual(readdirSync('scopes').sort(),Object.keys(b.scopes).map(h=>h+'.json').sort());
 const graph=new Map(),payload=n=>b.payloads[n.payloadRef.sha256];
 for(const n of b.nodes){
  keys(n,['format','kind','schema','scopeRef','payloadRef','checkerRef','requires','status','id']);
  assert.equal(n.format,'sbs.certificate-node/1');
  assert(!graph.has(n.id),'duplicate node');
  assert.equal(n.id,digest(Object.fromEntries(Object.entries(n).filter(([k])=>k!=='id'))),'node hash');
  assert(Object.hasOwn(registry,n.kind));const [schema,status,checker,k]=registry[n.kind];
  if(schema)assert.equal(n.schema,schema);else assert(effectSchemas.includes(n.schema));
  if(status)assert.equal(n.status,status);else assert(['PROVED_CONDITIONAL','REFUTED','BOUNDED','UNKNOWN'].includes(n.status));
  keys(n.payloadRef,['artifact','sha256','selector']);assert(isHash(n.payloadRef.sha256));assert.equal(n.payloadRef.selector,'');
  assert.equal(n.payloadRef.artifact,'payloads/'+n.payloadRef.sha256+'.json');
  assert(Object.hasOwn(b.payloads,n.payloadRef.sha256));assert(Object.hasOwn(b.scopes,n.scopeRef));
  assert.deepEqual(n.checkerRef,{id:checker,sha256:b.checkers[k]});
  assert(Array.isArray(n.requires));assert.equal(new Set(n.requires).size,n.requires.length);
  const parents=n.requires.map(id=>{assert(graph.has(id),'dangling, forward or cyclic predecessor');return graph.get(id);});
  assert(parents.every(x=>x.scopeRef===n.scopeRef),'scope mismatch');
  const kinds=parents.map(x=>x.kind);
  const p=payload(n);
  switch(n.kind){
   case'SOURCE':assert.deepEqual(kinds,[]);assert.equal(p.kind,'PINNED_SOURCE_REPLAY_PASS');assert(!Object.hasOwn(p,'nativeReceipt'),'native receipt prohibited in source payload');break;
   case'SEMANTIC':assert.deepEqual(kinds,['SOURCE']);assert.equal(p.schema,n.schema);assert.equal(p.qualifications.authority,'PINNED_SOURCE_REPLAY_PASS');break;
   case'OBLIGATION':assert.deepEqual(kinds,[]);assert.deepEqual(p.scope,b.scopes[n.scopeRef]);assert.equal(p.independentlyAuthored,true);break;
   case'PROOF':{
    assert.equal(p.status,n.status);
    assert(kinds.join(',')==='SOURCE,SEMANTIC,OBLIGATION'||(n.status==='UNKNOWN'&&kinds.join(',')==='SOURCE,OBLIGATION'),'unacceptable proof prerequisites');
    const ob=parents.at(-1);assert.equal(payload(ob).id,p.id,'proof/obligation mismatch');
    if(kinds.includes('SEMANTIC'))assert.deepEqual(parents[1].requires,[parents[0].id],'source/semantics mismatch');
    break;
   }
   case'PROBE':assert.deepEqual(kinds,['SOURCE']);assert.equal(p.kind,'ARCHIVED_ISOLATED_OBSERVED');break;
  }
  graph.set(n.id,n);
 }
 const refs=new Set(),sourceRefs=new Set(),caseIds=new Set();
 const requireNode=(id,kind)=>{assert(graph.has(id),'case references missing node');const n=graph.get(id);assert.equal(n.kind,kind);refs.add(id);return n;};
 for(const c of b.cases){
  assert(!caseIds.has(c.caseId));caseIds.add(c.caseId);
  const source=requireNode(c.sourceNode,'SOURCE');assert(!sourceRefs.has(source.id));sourceRefs.add(source.id);
  const src=payload(source);assert.equal(c.caseId,src.archive+'-'+src.variant);
  let sem=null; if(c.semanticNode){sem=requireNode(c.semanticNode,'SEMANTIC');assert.equal(c.recognition,'RECOGNIZED_CONDITIONAL');assert.equal(sem.schema,c.schema);assert.deepEqual(sem.requires,[source.id]);}
  else{assert.equal(c.recognition,'UNKNOWN');assert.equal(c.schema,null);}
  const judgments={};for(const id of c.proofNodes){
   const p=requireNode(id,'PROOF');const x=payload(p);
   assert.deepEqual(p.requires.slice(0,-1),sem?[source.id,sem.id]:[source.id]);
   const ob=requireNode(p.requires.at(-1),'OBLIGATION');assert.equal(payload(ob).id,x.id);
   assert(!Object.hasOwn(judgments,x.id));judgments[x.id]=p.status;
  }
  assert.deepEqual(c.judgments,judgments);
  if(c.probe){const p=requireNode(c.probe,'PROBE');assert.deepEqual(p.requires,[source.id]);assert(sem);}
 }
 assert.equal(refs.size,graph.size,'unreferenced graph nodes');
 assert.equal(new Set(b.nodes.map(n=>n.payloadRef.sha256)).size,Object.keys(b.payloads).length,'orphan payload');
 assert.equal(new Set(b.nodes.map(n=>n.scopeRef)).size,Object.keys(b.scopes).length,'orphan scope');
 return {nodes:graph.size,payloads:Object.keys(b.payloads).length,scopes:Object.keys(b.scopes).length,cases:caseIds.size};
}
const b=JSON.parse(read('effect-dispatch-bundle.json'));
const metrics=structuralVerify(b);
const negativeTests=[];
function reject(test,edit){
 const mutant=structuredClone(b);edit(mutant);assert.throws(()=>structuralVerify(mutant),undefined,test);negativeTests.push(test);
}
function rehashNode(n){n.id=digest(Object.fromEntries(Object.entries(n).filter(([k])=>k!=='id')));}
const proofIndex=b.nodes.findIndex(n=>n.kind==='PROOF'&&n.status==='PROVED_CONDITIONAL');
const firstCase=b.cases[0];
reject('probe-as-proof-antecedent-even-with-rehashed-id',b=>{
 const n=b.nodes[proofIndex],probe=b.nodes.find(x=>x.id===firstCase.probe);
 b.nodes.splice(b.nodes.indexOf(probe),1);b.nodes.splice(proofIndex,0,probe);
 n.requires[1]=probe.id;rehashNode(n);
});
reject('scope-substitution-even-with-rehashed-id',b=>{const n=b.nodes[proofIndex];n.scopeRef=Object.keys(b.scopes).find(x=>x!==n.scopeRef);rehashNode(n);});
reject('changed-proof-status-even-with-rehashed-id',b=>{const n=b.nodes[proofIndex];n.status='REFUTED';rehashNode(n);});
reject('forward-self-reference',b=>{const n=b.nodes[proofIndex];n.requires.push(n.id);});
reject('checker-hash-substitution',b=>{b.checkers.checker='0'.repeat(64);});
reject('wrong-obligation-predecessor-even-with-rehashed-id',b=>{
 const n=b.nodes.findLast(x=>x.kind==='PROOF'&&x.scopeRef===b.nodes[proofIndex].scopeRef);
 n.requires[n.requires.length-1]=b.nodes[proofIndex].requires.at(-1);rehashNode(n);
});
reject('duplicate-node',b=>{b.nodes.push(b.nodes[0]);});
reject('unsupported-case-claim-upgrade',b=>{b.cases.find(x=>x.recognition==='UNKNOWN').recognition='RECOGNIZED_CONDITIONAL';});
console.log(JSON.stringify({status:'STRUCTURAL_PASS_NOT_SEMANTIC_PROOF',...metrics,negativeTests},null,2));

import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
const home=process.env.HOME;
const here=fileURLToPath(new URL('.',import.meta.url));
const roots={repo:process.env.SBS_REPO_ROOT??home+'/lab/code-formalization',
 cpp:process.env.SBS_CPP_ARCHIVE??'/tmp/sbs-shadow-foundation-cpp-portable.T8PrYyjy',
 python:process.env.SBS_PYTHON_ARCHIVE??'/tmp/sbs-sol-python-embed-jan1.KdCbQc4D',local:here};
const pins=JSON.parse(fs.readFileSync(here+'pins.json'));
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const raw={};const data={};
for(const [id,p] of Object.entries(pins)){const b=fs.readFileSync(roots[p.root]+'/'+p.path);assert.equal(sha(b),p.sha256,'pinned artifact '+id);raw[id]=b}
const {jsonDigest:H,canonicalJSON}=await import(pathToFileURL(roots.repo+'/'+pins.canonical.path).href);
function read(k){return data[k]??=JSON.parse(raw[k])}
function resolve(k,p=''){
 assert(Object.hasOwn(pins,k)&&typeof p==='string');
 let x=read(k);
 for(const part of p.split('/').slice(1)){const n=part.replaceAll('~1','/').replaceAll('~0','~');assert(x!==null&&Object.hasOwn(x,n),'selector absent '+k+p);x=x[n]}
 assert(!p||p.startsWith('/'));return x
}
function ref(artifact,pointer='',role='payload'){resolve(artifact,pointer);return {artifact,pointer,sha256:pins[artifact].sha256,role}}
function checker(artifact,id,role){return {artifact,sha256:pins[artifact].sha256,id,role}}
const obligation=(id)=>ref('obligations','/properties/'+id,'independent-property');
const kindStatuses={SOURCE:['QUALIFIED','UNKNOWN','PENDING'],SEMANTIC:['EXACT','APPLICABLE','UNKNOWN','BLOCKED','PENDING'],
 OBLIGATION:['DECLARED'],PROOF:['PROVED_CONDITIONAL','REFUTED_WITNESS','BOUNDED','UNKNOWN','PENDING'],PROBE:['OBSERVED_MATCH','OBSERVED_MISMATCH','UNKNOWN','PENDING']};
function build(){
 const scopes=[],nodes=[],groups=[];
 function group(name,scope){
  const scopeRef=H(scope);scopes.push({id:scopeRef,payload:scope});const n=[];
  groups.push({name,scopeRef,nodes:n});
  return (kind,schema,status,refs,checkerRef,requires=[])=>{
   const b={format:'sbs.certificate-node/1',kind,schema,scopeRef,status,payloadRefs:refs,checkerRef,requires};
   const id=H(b);nodes.push({id,...b});n.push(id);return id;
  }
 }
 // Registered recognition record from exact archived input (pure local
 // checker re-evaluated in recognition-replay.mjs). Raw source acceptance
 // is an explicitly imported prerequisite, not established by this bridge.
 const ts=read('rec-ts'),qt=read('rec-qt'),rc=read('rec-replay'),contract=read('rec-contract');
 const replay=rc.certificates;
 const {qualify,check}=globalThis.recognizer;
 const records=[...ts.records.map(r=>({...r,context:{compiler:ts.compiler,assumptions:ts.assumptions}})),qt.record];
 assert.deepEqual(records.map(r=>qualify(r,contract)),replay);
 records.forEach((r,i)=>assert(check(r,contract,replay[i])));
 for(const [name,i,j,sourceId,sourcePointer,properties] of [
  ['TS held-page local',0,1,'rec-ts','/records/0',[['recognition-held','whileHeld'],['recognition-progress','progress']]],
  ['C++ coordinator slot local',5,0,'rec-qt','/record',[['shadow-slot-held','whileHeld']]]
 ]){
  const site=replay[i].sites[j],r=records[i],cert=replay[i];
  const n=group(name,{authority:'ARCHIVED_STAGE23_EXTRACTION_ASSUMED; pure current rule replay',source:ref(sourceId,sourcePointer,'source-record'),
    subject:{repo:r.repo,revision:r.revision,file:r.file,line:site.line,identityKind:'source-local store/key only'},
    contract:ref('rec-contract','','domain/environment/views'),environment:contract.environment,domain:contract.domain,recordDigest:cert.recordDigest,scopeBound:'local check/register interval, not global eventual behavior'});
  const S=n('SOURCE','stage23-archived-local-extraction/1','QUALIFIED',[ref(sourceId,sourcePointer),ref('rec-study','','accepted-archive-summary')],checker(i===5?'rec-qt-source-check':'rec-ts-source-check','existing-stage23-extraction','source'));
  const q=n('SEMANTIC','sbs.recognition-local-premises/1',site.verdict==='QUALIFIED'?'APPLICABLE':site.verdict==='BLOCKED'?'BLOCKED':'UNKNOWN',
   [ref('rec-replay','/certificates/'+i+'/sites/'+j),ref('rec-contract','','rule contract')],checker('recognize','native-qualify-check','semantic'),[S]);
  for(const [property,claim] of properties){
   const O=n('OBLIGATION','declared-local-claim/1','DECLARED',[obligation(property)],null);
   const v=site.claims[claim];assert(v);
   n('PROOF','recognition-conditional-local-claim/1',v.verdict==='PROVED'?'PROVED_CONDITIONAL':'UNKNOWN',
      [ref('rec-replay','/certificates/'+i+'/sites/'+j+'/claims/'+claim)],checker('recognize','native-qualify-check','proof'),[q,O]);
  }
 }
 // Three distinct source-effect semantic carriers; common receipt only,
 // theorem registry separately interprets their exact typed payloads.
 for(const [k,name,property,schema] of [
   ['paint','Paint Mutex Option take','paint-take','sbs.epoch-linear-consumption/1'],
   ['cas','Shadow atomic terminal claim','shadow-cas','sbs.monotone-cas-credit/1'],
   ['cpp','Shadow serialized generation/job','foundation-terminal','sbs.serialized-generation-job-ledger/1']
 ]){
   const ledger=read(k+'-ledger'),src=read(k+'-source'),pr=read(k+'-proof');
   assert.equal(ledger.format,schema);assert.equal(ledger.sourceEvidenceSha256,pins[k+'-source'].sha256);
   if(k==='paint'){assert.equal(src.original.status,'QUALIFIED_FIXED_EPOCH');assert(pr.verification.allCreditConservation||pr.verification.conservationEveryRow);assert.equal(pr.verification.arbitraryFinitePrefixUpper,1);assert.equal(pr.verification.downstreamClaim,false)}
   if(k==='cas'){assert.equal(src.original.status,'QUALIFIED_FIXED_ARC_LINEAGE');assert.equal(pr.result.arbitraryFinitePrefixUpper,1);assert(pr.result.allCreditConserve);assert.equal(src.typedLedger.causalBridgeToUI,null)}
   if(k==='cpp'){assert.equal(pr.verified.upperAnyFiniteSerializedEpoch,1);assert(pr.verified.allCreditConservation&&pr.verified.exactNumericGuardNotHiddenIdentity);assert.equal(ledger.ledger.concurrencyClaim,null);assert.equal(ledger.ledger.downstreamMaterializationClaim,null)}
   const n=group(name,{authority:k==='cpp'?'ROOT_ACCEPTED_PORTABLE_replay_PENDING_ARCHIVE':'ROOT_ACCEPTED_ARCHIVE',source:ref(k+'-source'),
      sourcePins:ledger.sourcePins,subject:ledger.subject,identityObservation:ledger.observedKey??null,
      unknownBoundary:ledger.unknownEdges??ledger.unknown??src.assumptionBoundary??[],
      horizon:k==='paint'?ledger.verification.scope:k==='cas'?ledger.claim.horizon:ledger.ledger.bound.horizon,
      environment:k==='paint'?ledger.assumptions:k==='cas'?src.assumptionBoundary:ledger.unknown});
   const S=n('SOURCE',schema.replace(/\/1$/,'-source/1'),'QUALIFIED',[ref(k+'-source'),ref(k+'-ledger','','source pins/typed subject')],checker(k+'-source-check','qualified-source-effect-'+k,'source'));
   const F=n('SEMANTIC',schema,'EXACT',[ref(k+'-ledger')],checker(k+'-proof-check','qualified-local-typed-ledger-'+k,'semantic'),[S]);
   const O=n('OBLIGATION','declared-event-count/1','DECLARED',[obligation(property)],null);
   n('PROOF','fixed-resource-epoch-count/1','PROVED_CONDITIONAL',[ref(k+'-proof')],checker(k+'-proof-check','independent-local-induction-'+k,'proof'),[F,O]);
   n('PROBE','isolated-native-observation/1','OBSERVED_MATCH',[ref(k+'-probe')],checker(k+'-proof-check','sealed-native-observation-checked-'+k,'probe'),[S]);
 }
 // Exact graph proof has model monitor binding. Goal change invalidates
 // monitored semantic graph + proof, not necessarily underlying source.
 for(const [k,name,caseIndex,property] of [
   ['warmup','Shadow compiled one-check',0,'warmup-distance'],
   ['retry','Shadow closed retry stub',0,'retry-distance'],
   ['retry','Shadow open success prefix',2,'retry-distance'],
   ['py','Python partial cache original',0,'python-distance'],
   ['py','Python open processor outcome',1,'python-distance']
 ]){
  const src=read(k+'-source'),pr=read(k+'-proof'),c=src.cases[caseIndex];
  assert.equal(pr.artifactDigest,H(src));assert.equal(c.graphDigest,H(c.graph));
  const sourcePayload=k==='warmup'?c.source:k==='retry'?src.evidenceMap.authority:src.pins;
  const monitor=k==='warmup'?c.query:k==='retry'?src.evidenceMap.monitor:src.monitor;
  const horizon=k==='warmup'?[1]:monitor.horizons;
  const n=group(name,{authority:k==='py'?'ROOT_REPLAYED_PYTHON_PENDING_ARCHIVE':'ROOT_ACCEPTED_ARCHIVE',
    sourcePins:sourcePayload,admittedActions:c.graph.actions,
    subject:{kind:'typed isolated source state/valuation with admitted action environment',graphCase:c.name},
    horizon,environment:k==='warmup'?c.source.scope:k==='retry'?monitor.environment:monitor.scope,
    noProductionExtrapolation:true});
  const sp=k==='warmup'?'/cases/'+caseIndex+'/source':k==='retry'?'/evidenceMap/authority':'/pins';
  const S=n('SOURCE','qualified-scoped-source-relation/1','QUALIFIED',[ref(k+'-source',sp),ref(k+'-proof','','source qualification check receipt')],checker(k+'-source-check','accepted-source-adapter-'+k,'source'));
  const mp=k==='warmup'?'/cases/'+caseIndex+'/query':k==='retry'?'/evidenceMap/monitor':'/monitor';
  const O=n('OBLIGATION','declared-region-terminal-query/1','DECLARED',[obligation(property),ref(k+'-source',mp,'canonical-monitor/query')],null);
  const F=n('SEMANTIC','exact-normalized-region-relation/1','EXACT',[ref(k+'-source','/cases/'+caseIndex+'/graph'),...(Object.hasOwn(c,'controls')?[ref(k+'-source','/cases/'+caseIndex+'/controls','explicit evidence loss or empty controls')]:[])],checker(k+'-proof-check','source-monitor-closure-'+k,'semantic'),[S,O]);
  const proofPointer=k==='warmup'?'/checked/'+c.name:'/cases/'+caseIndex;
  n('PROOF','exact-terminal-distance-pair-in-declared-model/1','PROVED_CONDITIONAL',[ref(k+'-proof',proofPointer),ref(k+'-source','/cases/'+caseIndex+(k==='warmup'?'/partitions':'/parts'),'rank-lift evidence')],checker(k+'-proof-check','independent-rank-and-original-region-certificate-'+k,'proof'),[F,O]);
  if(k==='py')n('PROBE','isolated-cpython-controlled-observation/1','OBSERVED_MATCH',[ref('py-python')],checker('py-proof-check','qualified-stub-native-vs-equation','probe'),[S]);
 }
 return {format:'sbs.compatibility-receipt-graph/1',scope:'read-only mapping of already accepted/pinned experimental receipts; not fresh raw source/native validation and not theorem registry',scopes,nodes,groups};
}
function validate(g){
 assert.equal(g.format,'sbs.compatibility-receipt-graph/1');
 const scopes=new Set(),known=new Map();
 for(const s of g.scopes){assert.equal(H(s.payload),s.id);assert(!scopes.has(s.id),'duplicate scope');scopes.add(s.id)}
 for(const n of g.nodes){
  const {id,...b}=n;assert.equal(H(b),id,'node identity');assert(!known.has(id),'duplicate node');
  assert.deepEqual(Object.keys(b).sort(),['format','kind','schema','scopeRef','status','payloadRefs','checkerRef','requires'].sort());
  assert.equal(n.format,'sbs.certificate-node/1');assert(kindStatuses[n.kind]?.includes(n.status));assert(scopes.has(n.scopeRef)&&n.schema.endsWith('/1'));
  assert(n.payloadRefs.length>0);for(const p of n.payloadRefs){assert.equal(p.sha256,pins[p.artifact].sha256);resolve(p.artifact,p.pointer)}
  assert.equal(new Set(n.requires).size,n.requires.length);
  const ds=n.requires.map(id=>{const d=known.get(id);assert(d&&d.scopeRef===n.scopeRef,'dependency missing, untrusted or scope mismatch');return d});
  if(n.kind==='OBLIGATION'){assert.equal(n.checkerRef,null);assert.equal(ds.length,0)}
  else{assert(n.checkerRef&&n.checkerRef.role===n.kind.toLowerCase()&&n.checkerRef.sha256===pins[n.checkerRef.artifact].sha256)}
  if(n.kind==='SOURCE'){assert.equal(ds.length,0)}
  if(n.kind==='SEMANTIC'){
   assert(ds.some(d=>d.kind==='SOURCE'));if(['EXACT','APPLICABLE'].includes(n.status))assert(ds.filter(d=>d.kind==='SOURCE').every(d=>d.status==='QUALIFIED'));
  }
  if(n.kind==='PROOF'){
   assert(ds.some(d=>d.kind==='OBLIGATION'&&d.status==='DECLARED'),'missing independent obligation');
   assert(ds.some(d=>d.kind==='SEMANTIC'),'missing semantic proof prerequisite (probe not sufficient)');
   if(n.status==='PROVED_CONDITIONAL')assert(ds.filter(d=>d.kind==='SEMANTIC').every(d=>['EXACT','APPLICABLE'].includes(d.status)),'unknown semantic evidence cannot prove');
  }
  if(n.kind==='PROBE'){assert(ds.some(d=>d.kind==='SOURCE'));assert(!ds.some(d=>d.kind==='PROOF'),'probe not inference from proof')}
  known.set(id,n);
 }
 return true;
}
// Adapters rebuilding exact graph from trusted pinned artifacts are the
// admission registry. Generic syntax validation alone is NOT authority.
function compareToAdmission(proposed,expected){validate(proposed);assert.deepEqual(proposed,expected,'receipt not derived from accepted pinned adapter inputs')}
function invalidated(g,ids){
 const bad=new Set(ids);
 for(const n of g.nodes)if(n.requires.some(x=>bad.has(x)))bad.add(n.id);
 return [...bad].map(id=>{const n=g.nodes.find(x=>x.id===id);return {id,kind:n.kind,schema:n.schema}})
}
const recognizer=await import(pathToFileURL(roots.repo+'/'+pins.recognize.path).href);
globalThis.recognizer=recognizer;
const g=build();validate(g);compareToAdmission(g,build());
const attacks=[];const reject=(name,f)=>{assert.throws(f);attacks.push(name)};
function leaf(group,kind){return g.nodes.find(x=>g.groups.find(y=>y.name===group).nodes.includes(x.id)&&x.kind===kind)}
function edit(n,change){const proposed=structuredClone(g);const i=proposed.nodes.findIndex(x=>x.id===n.id);const {id,...b}=proposed.nodes[i];Object.assign(b,change);proposed.nodes[i]={id:H(b),...b};return proposed}
const pp=leaf('Paint Mutex Option take','PROOF'),pc=leaf('Paint Mutex Option take','PROBE'),po=leaf('Paint Mutex Option take','OBLIGATION');
reject('native probe substituted for semantic proof',()=>validate(edit(pp,{requires:[pc.id,po.id]})));
reject('CAS scope substituted into Paint proof',()=>validate(edit(pp,{scopeRef:leaf('Shadow atomic terminal claim','PROOF').scopeRef})));
const slot=leaf('C++ coordinator slot local','PROOF');
reject('unknown local premise promoted to proved',()=>validate(edit(slot,{status:'PROVED_CONDITIONAL'})));
reject('nonexistent evidence selector',()=>validate(edit(pp,{payloadRefs:[{...pp.payloadRefs[0],pointer:'/nonexistent'}]})));
reject('wrong checker version',()=>validate(edit(pp,{checkerRef:{...pp.checkerRef,sha256:'0'.repeat(64)}})));
const rp=leaf('Shadow closed retry stub','PROOF');
reject('proof for different monitor/source graph',()=>compareToAdmission(edit(rp,{payloadRefs:[ref('retry-proof','/cases/2')]}),g));
const cast=leaf('Shadow atomic terminal claim','PROOF');
reject('observed numeric token substituted for subject identity',()=>{
 let x=structuredClone(g);const s=x.scopes.find(v=>v.id===cast.scopeRef);s.payload.subject={owner:'token',epoch:'same numeric token'};const old=s.id;s.id=H(s.payload);
 // Generic binding may detect stale dependencies; admission reconstruction
 // additionally rejects a fully coherently resealed counterfeit scope.
 const remap=new Map();
 for(let i=0;i<x.nodes.length;i++){const n=x.nodes[i];if(n.scopeRef!==old)continue;const {id,...body}=n;body.scopeRef=s.id;body.requires=body.requires.map(d=>remap.get(d)??d);const next=H(body);remap.set(id,next);x.nodes[i]={id:next,...body};}
 for(const v of x.groups)if(v.scopeRef===old){v.scopeRef=s.id;v.nodes=v.nodes.map(id=>remap.get(id)??id)}
 validate(x);compareToAdmission(x,g);
});
const ps=leaf('Paint Mutex Option take','SOURCE'),ro=leaf('Shadow closed retry stub','OBLIGATION');
const summary={groups:g.groups.map(x=>({name:x.name,scopeRef:x.scopeRef,states:g.nodes.filter(n=>x.nodes.includes(n.id)).map(n=>[n.kind,n.status,n.schema])})),
 node_count:g.nodes.length,negativeControls:attacks,invalidation:{
  paintSource:invalidated(g,[ps.id]),paintProperty:invalidated(g,[po.id]),retryMonitor:invalidated(g,[ro.id])
 },authority:'registered accepted/pinned receipt compatibility only; pure recognizer replay conditional on archived extraction; no fresh source/native validation'};
console.log(JSON.stringify({graph:g,summary},null,2));

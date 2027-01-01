import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';

const here=fileURLToPath(new URL('.',import.meta.url));
const roots={repo:process.env.SBS_REPO_ROOT??process.env.HOME+'/lab/code-formalization',
 cpp:process.env.SBS_CPP_ARCHIVE??'/tmp/sbs-shadow-foundation-cpp-portable.T8PrYyjy',
 python:process.env.SBS_PYTHON_ARCHIVE??'/tmp/sbs-sol-python-embed-jan1.KdCbQc4D',local:here};
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function acceptedFile(name,expected){const b=fs.readFileSync(path.join(here,name));assert.equal(sha(b),expected,'admission file changed '+name);return JSON.parse(b)}
// The authority comes from explicit externally reviewed archives, not from a
// caller's seal or supplied checker name. This prototype's admitted registry
// is intentionally closed and replaceable only by a separate admission step.
const pins=acceptedFile('pins.json','01525978a4469ae8a5405ffdbb63db5d36d054753fbb0c2189aae0d9a18f67cf');
const accepted=acceptedFile('compatible-1.json','75c233a02baa5c6199403aa7ca59c54450eae56b057e83c671c6221c74eb560c');
const native=acceptedFile('native-issued.json','74923ab6ff03700e7e33052963e7926e51bf98e903cf56f83acc5a9b7a1c6a7e');
const nativeProgram=acceptedFile('native-program.json','91133b06de6954599f4567020c7af5f830e92114ad004458c75139fcc546d039');
const obligations=acceptedFile('obligations.json','9a7d133b7b207c6185eb902a416320653c5678fe42cf8695445b7f6f7ddee325');
const currentPins={
 'native-current-ts':['native-current-ts.json','d84890c219044baeff2dbbdf964ae8ee1731d1e6678e55745f8a86890d3df0b3'],
 'native-current-anchor':['native-current-ts-anchor.txt','69542a04b699bc3ad6f166d9e3ce1993847b2718c2f1188c15b7f535ff46bf68'],
 'native-current-qt':['native-current-qt.json','a3735d31b3cc1cba5be594f0ffca5b9344b54c73b6c1088dfc5a400f3e2790ee'],
 'native-current-contract':['native-current-contract.json','fa9ab9bae0507c8ad06dbee0b58a56882fdcee858345f5b23d35e34531c94afb'],
 'native-current-admission':['native-current-verify.json','4d29c4d8e5866832165148f3223cc1b1af27e7c2ba7d5862cc6f6cb7317a6da8'],
 'native-current-checker':['native-current-check.mjs','3561d40e258549eae2b1b38c53c7e098f11adde5e6c4fae0f08039372d40df1f'],
 'native-current-bundle':['native-issued.json','74923ab6ff03700e7e33052963e7926e51bf98e903cf56f83acc5a9b7a1c6a7e'],
 'native-current-program':['native-program.json','91133b06de6954599f4567020c7af5f830e92114ad004458c75139fcc546d039']
};
for(const [k,[p,h]] of Object.entries(currentPins))pins[k]={path:p,sha256:h,root:'local'};
const observed={},raw={},data={};
for(const [id,p] of Object.entries(pins)){
 try{const b=fs.readFileSync(path.join(roots[p.root],p.path));observed[id]=sha(b);if(observed[id]===p.sha256)raw[id]=b}
 catch(e){if(e.code!=='ENOENT')throw e;observed[id]=null}
}
assert.equal(observed.canonical,pins.canonical.sha256,'unqualified canonical checker; entire registry must stop');
const {jsonDigest:H}=await import(pathToFileURL(path.join(roots.repo,pins.canonical.path)).href);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const exactKeys=(o,ks)=>{assert(o&&typeof o==='object'&&!Array.isArray(o),'request must be record');assert.deepEqual(Object.keys(o).sort(),ks.sort(),'request field mismatch')};
const read=id=>data[id]??=JSON.parse(raw[id]);
function select(ref){
 assert(Object.hasOwn(raw,ref.artifact)&&ref.sha256===pins[ref.artifact].sha256);
 let p=read(ref.artifact);
 assert(typeof ref.pointer==='string'&&(ref.pointer===''||ref.pointer.startsWith('/')));
 for(const t of ref.pointer.split('/').slice(1)){const k=t.replaceAll('~1','/').replaceAll('~0','~');assert(p!==null&&Object.hasOwn(p,k));p=p[k]}
 return p
}
const g=structuredClone(accepted.graph), nodes=new Map(),scopes=new Map();

// Old Driver28 source records are never silently updated. The new native
// bundle is an independently qualified archive snapshot with new node IDs.
const nativeProgramDrift=Object.entries(nativeProgram).filter(([p,h])=>{
 try{return sha(fs.readFileSync(path.join(roots.repo,p)))!==h}catch(e){if(e.code==='ENOENT')return true;throw e}
}).map(([p])=>p);
const ref=(artifact,pointer='',role='payload')=>({artifact,pointer,role,sha256:pins[artifact].sha256});
const checkerRef=(artifact,id,role)=>({artifact,id,role,sha256:pins[artifact].sha256});
let nativeAuthority=null;
if(!nativeProgramDrift.length&&Object.keys(currentPins).every(id=>Object.hasOwn(raw,id))){
 const {validate,program,bindInputs}=await import(pathToFileURL(path.join(roots.repo,'experiments/recognition/pipeline.mjs')).href);
 const ts=read('native-current-ts'),qt=read('native-current-qt'),ct=read('native-current-contract'),ad=read('native-current-admission');
 const {seal,...tsBody}=ts;assert.equal(sha(JSON.stringify(tsBody)),seal);assert.equal(raw['native-current-anchor'].toString().trim(),seal);
 const {seal:qtSeal,...qtBody}=qt;assert.equal(H(qtBody),qtSeal);
 assert.deepEqual(program(),nativeProgram);assert.equal(H(nativeProgram),native.inputs.rules);
 const records=bindInputs(ts,qt);assert(validate(records,ct,native));assert.deepEqual(ad.records,records.map(H));assert.equal(ad.bundleSeal,native.seal);assert.equal(ad.program,native.inputs.rules);
 for(const [id,[file,h]] of Object.entries(currentPins))if(Object.hasOwn(ad.pins,file))assert.equal(ad.pins[file],h);
 nativeAuthority={status:'VERIFIED_PINNED_NATIVE_ARCHIVE_NEW_RECORD_SCOPE',bundleSeal:native.seal,programDigest:native.inputs.rules,
   source:'independent admission-time archived frontend checks recorded; pinned snapshot + native rule replay now, not live source/application qualification',revision:ad.revision};
}
// Shape/identity derived from frozen new inputs even if current rule program
// subsequently becomes unavailable. No new result may be admitted in that case.
const currentTS=acceptedFile('native-current-ts.json',currentPins['native-current-ts'][1]);
const currentQT=acceptedFile('native-current-qt.json',currentPins['native-current-qt'][1]);
const oldProofs=g.nodes.filter(n=>n.kind==='PROOF'&&n.schema==='recognition-conditional-local-claim/1');
for(const [name,i,j,sourceId,sourcePointer] of [['TS held-page local (new native archive)',0,1,'native-current-ts','/records/0'],['C++ coordinator slot local (new native archive)',5,0,'native-current-qt','/record']]){
 const cert=native.certificates[i],site=cert.sites[j],record=i===0?currentTS.records[0]:currentQT.record;
 const scope={authority:'INDEPENDENTLY_REQUALIFIED_NEW_ARCHIVED_INPUT',subject:{repo:record.repo,file:record.file,revision:record.revision,line:site.line,identityKind:'source local store/key only'},source:ref(sourceId,sourcePointer,'source-record'),
  recordDigest:cert.recordDigest,environment:native.inputs.scope,contract:ref('native-current-contract'),nativeBundle:ref('native-current-bundle'),scopeBound:'one local recognized interval; no global eventual behavior'};
 const scopeRef=H(scope);g.scopes.push({id:scopeRef,payload:scope});const group={name,scopeRef,nodes:[]};g.groups.push(group);
 function add(kind,schema,status,payloadRefs,checkerRef,requires=[]){const body={format:'sbs.certificate-node/1',kind,schema,scopeRef,status,payloadRefs,checkerRef,requires};const id=H(body);g.nodes.push({id,...body});group.nodes.push(id);return id}
 const S=add('SOURCE','stage23-new-archived-extraction/1','QUALIFIED',[ref(sourceId,sourcePointer),ref('native-current-admission'),ref('native-current-program'),...(i===0?[]:[ref('native-current-qt')])],
 checkerRef('native-current-checker','fresh-archive-admission-not-live-source','source'));
 // Anchor itself is bytes, not JSON; its hash is in the admission receipt
 // and independently checked before replay. Include it via runtime gate.
 const F=add('SEMANTIC','sbs.recognition-local-premises/1',site.verdict==='QUALIFIED'?'APPLICABLE':site.verdict==='BLOCKED'?'BLOCKED':'UNKNOWN',
 [ref('native-current-bundle','/certificates/'+i+'/sites/'+j),ref('native-current-contract')],checkerRef('recognize','native-qualify-check','semantic'),[S]);
 for(const old of oldProofs.filter(n=>n.payloadRefs[0].pointer.startsWith('/certificates/'+i+'/sites/'+j+'/'))){
  const o=g.nodes.find(n=>old.requires.includes(n.id)&&n.kind==='OBLIGATION');
  const O=add('OBLIGATION','declared-local-claim/1','DECLARED',o.payloadRefs,null);
  const claim=old.payloadRefs[0].pointer.split('/').at(-1),v=site.claims[claim];
  add('PROOF','recognition-conditional-local-claim/1',v.verdict==='PROVED'?'PROVED_CONDITIONAL':'UNKNOWN',
   [ref('native-current-bundle','/certificates/'+i+'/sites/'+j+'/claims/'+claim)],checkerRef('recognize','native-qualify-check','proof'),[F,O]);
 }
}

for(const s of g.scopes){assert.equal(H(s.payload),s.id);assert(!scopes.has(s.id));scopes.set(s.id,s.payload)}
for(const n of g.nodes){
 const {id,...body}=n;assert.equal(H(body),id);assert(!nodes.has(id)&&scopes.has(n.scopeRef));
 assert(n.requires.every(d=>nodes.has(d)&&nodes.get(d).scopeRef===n.scopeRef));nodes.set(id,n);
}
const closure=id=>{const out=new Set();const add=x=>{if(out.has(x))return;out.add(x);for(const d of nodes.get(x).requires)add(d)};add(id);return g.nodes.filter(n=>out.has(n.id))};
const requirements=g.nodes.filter(n=>n.kind==='OBLIGATION').map(o=>{
 const ref=o.payloadRefs.find(r=>r.role==='independent-property');assert(ref&&ref.artifact==='obligations');
 const statement=obligations.properties[ref.pointer.split('/').at(-1)];
 assert(statement);const proofs=g.nodes.filter(p=>p.kind==='PROOF'&&p.requires.includes(o.id));assert.equal(proofs.length,1);
 return {obligationRef:o.id,scopeRef:o.scopeRef,statement,proofRef:proofs[0].id,schema:proofs[0].schema,
  group:g.groups.find(v=>v.scopeRef===o.scopeRef).name}
});
assert.equal(requirements.length,14);assert.equal(new Set(requirements.map(r=>r.obligationRef)).size,14);
const nref=new Map(requirements.map(r=>[r.obligationRef,r]));

const isNative=r=>r.schema==='recognition-conditional-local-claim/1';
const scopeIsNew=r=>scopes.get(r.scopeRef).authority==='INDEPENDENTLY_REQUALIFIED_NEW_ARCHIVED_INPUT';
const isRegion=r=>r.schema==='exact-terminal-distance-pair-in-declared-model/1';
function supportOf(r){
 const support=closure(r.proofRef);return {support,artifacts:[...new Set(support.flatMap(n=>[...n.payloadRefs.map(p=>p.artifact),...(n.checkerRef?[n.checkerRef.artifact]:[])]))].sort()}
}
function staleFor(r,p={}){return supportOf(r).artifacts.filter(id=>(Object.hasOwn(p,id)?p[id]:observed[id])!==pins[id].sha256)}
function validateRequest(q){
 exactKeys(q,['format','queries']);assert.equal(q.format,'sbs.receipt-request/1');assert(Array.isArray(q.queries)&&q.queries.length<=32);
 const ids=new Set();
 for(const x of q.queries){
  exactKeys(x,['id','scopeRef','obligationRef','statement','mode','horizon','startId']);
  assert(typeof x.id==='string'&&x.id.length>0&&x.id.length<=100&&!ids.has(x.id));ids.add(x.id);
  assert(hash(x.scopeRef)&&hash(x.obligationRef));
  assert(x.statement&&typeof x.statement==='object'&&!Array.isArray(x.statement));
  assert(['HISTORICAL_PINNED','CURRENT_SOURCE'].includes(x.mode));
  assert(x.horizon===null||Number.isSafeInteger(x.horizon)&&x.horizon>=0);
  assert(x.startId===null||typeof x.startId==='string'&&x.startId.length<=100);
 }
}
function regionConclusion(r,x,semantic){
 const graphRef=semantic.payloadRefs[0],graph=select(graphRef);
 const caseRef={...graphRef,pointer:graphRef.pointer.replace(/\/graph$/,'')};
 const c=select(caseRef);assert.deepEqual(c.graph,graph);assert.equal(c.graphDigest,H(graph));
 const warm=graphRef.artifact==='warmup-source';
 const p=(warm?c.partitions:c.parts)[0];
 const stateIds=graph.states.map(s=>s.id);assert.equal(new Set(stateIds).size,stateIds.length);
 const D=warm?p.distanceByBlock:p.D;assert.equal(p.minMap.length,stateIds.length);
 const distances=stateIds.map((id,i)=>{
  const b=D.bad[p.minMap[i]],u=D.unknown[p.minMap[i]];
  assert([b,u].every(d=>d===null||Number.isSafeInteger(d)&&d>=0));
  const bad=b!==null&&b<=x.horizon,unknown=u!==null&&u<=x.horizon;
  return {id,dBad:b,dUnknown:u,badReachable:bad,unknownReachable:unknown,verdict:bad?'bad':unknown?'unknown':'safe',
   firstBad:p.first.bad[i],firstUnknown:p.first.unknown[i]};
 });
 const tally={};for(const row of distances)tally[row.verdict]=(tally[row.verdict]??0)+1;
 const checked=warm?c.fineCounts:(p.checks[String(x.horizon)].verdicts??p.checks[String(x.horizon)].counts);
 assert.deepEqual(tally,checked,'accepted exact counts do not match lifted rank');
 const independent={badReachable:distances.filter(d=>d.badReachable).length,unknownReachable:distances.filter(d=>d.unknownReachable).length,
  both:distances.filter(d=>d.badReachable&&d.unknownReachable).length};
 const row=x.startId===null?null:distances.find(d=>d.id===x.startId);
 if(x.startId!==null&&!row)return null;
 return {type:'EXACT_MODELED_DUAL_DISTANCE_QUERY',horizon:x.horizon,unit:'admitted start states in named graph, not sampled executions, probabilities or production coverage',
  starts:stateIds.length,counts:tally,independent,selectedStart:row??null,
  semantics:'bad = reachable known terminal witness; unknown = reachable unknown evidence without a known bad within horizon; safe = neither within admitted horizon. Both distances retained; a known bad witness can coexist with independent unknown.',
  targetEvidence:row&&row.unknownReachable?{status:'CANDIDATE_ONLY',source:'first action of canonical shortest unknown prefix in admitted model',startId:row.id,action:row.firstUnknown,not:'not an executed probe; bind native operation/opaque effect and preserve prior path before replay'}:null,
  proofBinding:{graphDigest:c.graphDigest,regionCertificate:warm?p.existingCertificateDigest:p.checks[String(x.horizon)].certificate,
   rankArtifact:graphRef.artifact,rankPointer:caseRef.pointer+(warm?'/partitions/0':'/parts/0')}};
}
function dispatch(request,override={}) {
 // override is an internally supplied trusted observation for tests only,
 // unavailable from CLI/on-wire requests. It models a changed artifact.
 validateRequest(request);
 const results=request.queries.map(x=>{
  const z={id:x.id,scopeRef:x.scopeRef,obligationRef:x.obligationRef,mode:x.mode,horizon:x.horizon,startId:x.startId};
  const no=(reason,extra={})=>({...z,status:'UNKNOWN',reason,...extra});
  const r=nref.get(x.obligationRef);
  if(!r||r.scopeRef!==x.scopeRef||H(r.statement)!==H(x.statement))return no('NO_EXACT_REGISTERED_OBLIGATION_SCOPE_PAIR');
  if(x.mode==='CURRENT_SOURCE')return no('LIVE_SOURCE_NOT_REQUALIFIED',{historicalProofRef:r.proofRef});
  const stale=staleFor(r,override);if(stale.length)return no('DEPENDENCY_PIN_MISMATCH',{retiredDependencies:stale,historicalProofRef:r.proofRef});
  if(isNative(r)&&!scopeIsNew(r))return no('OLD_NATIVE_BUNDLE_REQUALIFICATION_REQUIRED',{historicalProofRef:r.proofRef});
  if(isNative(r)&&(!nativeAuthority||Object.hasOwn(override,'native-program')||Object.hasOwn(override,'native-current-anchor')))return no('NATIVE_PROGRAM_OR_ARCHIVE_NOT_QUALIFIED',{nativeProgramDrift});
  const scope=scopes.get(r.scopeRef),proof=nodes.get(r.proofRef),{support,artifacts}=supportOf(r);
  for(const n of support)for(const p of n.payloadRefs)select(p);
  if(isRegion(r)){
   if(x.horizon===null||!r.statement.horizons.includes(x.horizon))return no('OUT_OF_SCOPE_HORIZON',{certifiedHorizons:r.statement.horizons});
  }else if(x.horizon!==null||x.startId!==null)return no('QUERY_SHAPE_NOT_ADMITTED_FOR_PROPERTY');
  const semantic=support.find(n=>n.kind==='SEMANTIC');
  const payload=select(proof.payloadRefs[0]);
  let conclusion,openPremises=null;
  if(isNative(r)){
   const ptr=proof.payloadRefs[0].pointer.split('/');
   const [i,j,c]=[Number(ptr[2]),Number(ptr[4]),ptr[6]];
   assert.deepEqual(native.certificates[i].sites[j].claims[c],payload);
   const site=native.certificates[i].sites[j],related=native.related[i][j];
   conclusion={type:'LOCAL_RECOGNITION_CLAIM',applicability:site.verdict,nativeClaim:payload,externalGlobal:related.global,
    sourceCoverage:related.coverage,probesAreCandidates:related.probes};
   openPremises=site.premises;
  }else if(isRegion(r)){
   conclusion=regionConclusion(r,x,semantic);if(!conclusion)return no('START_STATE_NOT_ADMITTED');
  }else{
   const checks=payload.verification??payload.result??payload.verified;
   const upper=checks.arbitraryFinitePrefixUpper??checks.upperAnyFiniteSerializedEpoch;
   assert.equal(upper,r.statement.upper);
   conclusion={type:'CONDITIONAL_EVENT_COUNT_BOUND',upper,unit:r.statement.event,horizon:r.statement.horizon,
    condition:r.statement.subject,excludedInference:r.statement.not};
  }
  return {...z,status:proof.status==='UNKNOWN'?'UNKNOWN':'ADMITTED_CONDITIONAL_EVIDENCE',
   reason:proof.status==='UNKNOWN'?(payload.reason??'QUALIFIED_PREMISES_INCOMPLETE'):null,
   proofStatus:proof.status,semanticStatus:semantic?.status??null,claimSchema:r.schema,proofRef:r.proofRef,
   sourceAuthority:isNative(r)?nativeAuthority:{status:'ROOT_ACCEPTED_PINNED_RECEIPT_REUSED',admission:'Driver28 root independent replay',sourceScope:scope.authority},
   scope,statement:r.statement,conclusion,openPremises,
   evidence:support.map(n=>({nodeId:n.id,kind:n.kind,schema:n.schema,status:n.status,checkerRef:n.checkerRef,payloadRefs:n.payloadRefs})),
   admittedArtifacts:artifacts.map(a=>({artifact:a,sha256:pins[a].sha256})),
   limitations:['no live source/app authority','exact identity and declared domain only','proof status is not global application safety','no inference from probe count']};
 });
 const body={format:'sbs.receipt-response/1',requestDigest:H(request),authority:'explicit root-accepted Driver28 registry plus separate new native stage23 archived CLI validation',results};
 return {...body,responseDigest:H(body)}
}
function check(request,response){assert.deepEqual(response,dispatch(request),'response not derivable from admitted request and evidence');return true}
function catalog(){return {format:'sbs.admitted-requirements/1',registry:'Driver28 externally accepted pinned map',nativeAuthority,
 requirements:requirements.map(r=>({...r,supportArtifacts:supportOf(r).artifacts,stale:staleFor(r)})),observedOldPinDifferences:Object.entries(observed).filter(([k,h])=>h!==pins[k].sha256).map(([artifact,actual])=>({artifact,expected:pins[artifact].sha256,actual}))}}
function req(name,property,horizon=null,startId=null){const r=requirements.find(r=>r.group===name&&r.statement===obligations.properties[property]);
 assert(r);return {id:property+'@'+name,scopeRef:r.scopeRef,obligationRef:r.obligationRef,statement:r.statement,mode:'HISTORICAL_PINNED',horizon,startId}}
const requestOf=(...queries)=>({format:'sbs.receipt-request/1',queries});
function exercise(){
 const queries=[
 req('TS held-page local (new native archive)','recognition-held'),req('TS held-page local (new native archive)','recognition-progress'),req('C++ coordinator slot local (new native archive)','shadow-slot-held'),
 req('Paint Mutex Option take','paint-take'),req('Shadow atomic terminal claim','shadow-cas'),req('Shadow serialized generation/job','foundation-terminal'),
 req('Shadow compiled one-check','warmup-distance',1,'cell_1'),req('Shadow closed retry stub','retry-distance',2,'stub_0'),
 req('Shadow open success prefix','retry-distance',2,'stub_0'),req('Python partial cache original','python-distance',2,'py_0'),
 req('Python open processor outcome','python-distance',1,'py_0'),{...req('Python open processor outcome','python-distance',2,'py_0'),id:'python-open-h2'}];
 const request=requestOf(...queries),response=dispatch(request);assert(check(request,response));
 assert.equal(response.results.filter(r=>r.status==='ADMITTED_CONDITIONAL_EVIDENCE').length,10);
 assert.equal(response.results.filter(r=>r.status==='UNKNOWN').length,2);
 const controls=[];const expectUnknown=(name,x,reason,overrides={})=>{const rr=dispatch(requestOf(x),overrides).results[0];assert.equal(rr.status,'UNKNOWN');assert.equal(rr.reason,reason);controls.push({name,reason});return rr};
 expectUnknown('warmup H100 does not follow from H1',{...queries[6],horizon:100},'OUT_OF_SCOPE_HORIZON');
 expectUnknown('new source needs independent requalification',{...queries[3],mode:'CURRENT_SOURCE'},'LIVE_SOURCE_NOT_REQUALIFIED');
 expectUnknown('scope substitution',{...queries[3],scopeRef:queries[4].scopeRef},'NO_EXACT_REGISTERED_OBLIGATION_SCOPE_PAIR');
 expectUnknown('modified requested event',{...queries[3],statement:{...queries[3].statement,event:'successful external publication'}},'NO_EXACT_REGISTERED_OBLIGATION_SCOPE_PAIR');
 expectUnknown('unregistered theorem',{...queries[3],obligationRef:'0'.repeat(64)},'NO_EXACT_REGISTERED_OBLIGATION_SCOPE_PAIR');
 expectUnknown('mismatched start ID',{...queries[10],startId:'not-an-admitted-state'},'START_STATE_NOT_ADMITTED');
 expectUnknown('local count claim not arbitrary H100 numeric adapter',{...queries[3],horizon:100},'QUERY_SHAPE_NOT_ADMITTED_FOR_PROPERTY');
 expectUnknown('source pin changed after admission',queries[3],'DEPENDENCY_PIN_MISMATCH',{'paint-source':'0'.repeat(64)});
 expectUnknown('checker pin changed after admission',queries[10],'DEPENDENCY_PIN_MISMATCH',{'py-proof-check':'0'.repeat(64)});
 expectUnknown('real old TS source pin changed',req('TS held-page local','recognition-held'),'DEPENDENCY_PIN_MISMATCH');
 expectUnknown('old C++ slot study pin changed',req('C++ coordinator slot local','shadow-slot-held'),'DEPENDENCY_PIN_MISMATCH');
 expectUnknown('native program changed after admission',queries[0],'NATIVE_PROGRAM_OR_ARCHIVE_NOT_QUALIFIED',{'native-program':'changed'});
 const edited=structuredClone(response);edited.results[1].status='ADMITTED_CONDITIONAL_EVIDENCE';const {responseDigest,...body}=edited;edited.responseDigest=H(body);assert.throws(()=>check(request,edited));controls.push({name:'self-resealed unknown promotion',reason:'REJECTED'});
 assert.throws(()=>dispatch(requestOf({...queries[3],checkerRef:{id:'unsafe'}})));controls.push({name:'request cannot select checker path',reason:'REJECTED'});
 const changed=dispatch(request,{'paint-source':'0'.repeat(64)});
 assert.deepEqual(changed.results.filter((r,i)=>H(r)!==H(response.results[i])).map(r=>r.id),[queries[3].id]);
 const proofChanged=dispatch(request,{'py-proof-check':'0'.repeat(64)});
 assert.deepEqual(proofChanged.results.filter((r,i)=>H(r)!==H(response.results[i])).map(r=>r.id),queries.slice(9).map(r=>r.id));
 const propertyChanged=dispatch(request,{obligations:'0'.repeat(64)});
 assert(propertyChanged.results.every(r=>r.status==='UNKNOWN'&&r.reason==='DEPENDENCY_PIN_MISMATCH'));
 return {request,response,controls,selectiveRetirement:{paintSource:1,pythonProofChecker:3,commonObligationArtifact:12},catalog:catalog()}
}
async function readInput(){
 let bytes=0;const chunks=[];for await(const chunk of process.stdin){bytes+=chunk.length;assert(bytes<=4*1024*1024,'request byte budget exceeded');chunks.push(chunk)}return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
try{
 const [op,...args]=process.argv.slice(2);let result;
 if(op==='catalog'&&!args.length)result=catalog();
 else if(op==='exercise'&&!args.length)result=exercise();
 else if(op==='evaluate'&&!args.length)result=dispatch(await readInput());
 else if(op==='check'&&!args.length){const v=await readInput();exactKeys(v,['request','response']);result={checked:check(v.request,v.response),requestDigest:H(v.request)}}
 else throw Error('usage: node gateway.mjs catalog|exercise|evaluate|check (evaluate/check JSON stdin)');
 console.log(JSON.stringify(result,null,2));
}catch(e){console.error(JSON.stringify({status:'REJECTED',reason:e.message.split('\n')[0]}));process.exitCode=1}

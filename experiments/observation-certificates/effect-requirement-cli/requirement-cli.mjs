#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {join,basename} from 'node:path';
const read=p=>readFileSync(p),sha=b=>createHash('sha256').update(b).digest('hex');
const config=JSON.parse(readFileSync(new URL('./catalog.json',import.meta.url)));
const expectedManifest='e1bdf52a282e55f33884d333e628d46bb046bc4562eab6dc2801cd19d7563af6';
const expectedBundle='02a09ce28c004623eaef2f7c0303596af670291dacd51319a41b2c127c27abdd';
function canonical(v){
 if(v===null||typeof v!=='object')return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
}
const digest=x=>sha(canonical(x)),same=(a,b)=>canonical(a)===canonical(b);
const isHash=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const readJson=p=>JSON.parse(read(p));
const roleBySchema={
 'mutex-optional-consume-fixed-epoch/1':{unit:'call',role:'success_take',keys:'current-numeric-ticket-admission',frame:'actual-rejection-store-frame'},
 'atomic-monotone-terminal-claim-lineage/1':{unit:'microstep',role:'successful terminal CAS',priorCancel:'prior-cancellation-no-completed-claim'},
 'serialized-generation-token-status-epoch/1':{unit:'call',role:'terminal-or-fail consumption',keys:'current-numeric-generation-ticket-admission',frame:'intended-stale-full-frame',progress:'accepted-progress-sticky',actualRejectFrame:'actual-rejection-full-frame'}
};
const properties=new Set(['COUNT_UPPER','KEY_MATCH','HIDDEN_FRESHNESS','PUBLICATION_UPPER','PRIOR_CANCEL_ORDER','NUMERIC_MONOTONE','NUMERIC_CAP','STALE_FRAME','ACTUAL_REJECT_FRAME','GLOBAL_PROGRESS']);
export function loadCatalog(){
 assert.equal(config.manifestSha256,expectedManifest);assert.equal(config.bundleSha256,expectedBundle);
 const dir=process.env.SBS_EFFECT_DISPATCH_ROOT?join(process.env.SBS_EFFECT_DISPATCH_ROOT,basename(config.directory)):config.directory;
 const manifest=read(join(dir,'MANIFEST.json'));assert.equal(sha(manifest),expectedManifest,'unapproved dispatcher archive');
 const M=JSON.parse(manifest);
 function files(d=''){return readdirSync(join(dir,d),{withFileTypes:true}).flatMap(x=>x.isDirectory()?files(d+x.name+'/'):[d+x.name]);}
 assert.deepEqual(files().sort(),[...Object.keys(M.files),'MANIFEST.json'].sort());assert.equal(M.compiled_binaries,0);
 for(const [p,f] of Object.entries(M.files)){
  assert(!p.startsWith('/')&&!p.includes('\\')&&p.split('/').every(x=>x&&x!=='.'&&x!=='..'));
  const q=join(dir,p);assert(lstatSync(q).isFile());const b=read(q);assert.equal(b.length,f.bytes);assert.equal(sha(b),f.sha256,p);
 }
 const bundleFile=read(join(dir,'effect-dispatch-bundle.json'));assert.equal(sha(bundleFile),expectedBundle);
 const replay=execFileSync('sh',['offline-replay.sh'],{cwd:dir,encoding:'utf8',timeout:90_000,maxBuffer:4*1024*1024});
 assert(replay.includes('PASS: pinned source replays'));
 const b=JSON.parse(bundleFile),nodes=new Map(b.nodes.map(n=>[n.id,n]));
 return {b,nodes,cases:new Map(b.cases.map(c=>[c.sourceNode,c])),catalogPin:{manifestSha256:expectedManifest,bundleSha256:expectedBundle,replaySha256:sha(replay)}};
}
const node=(C,id)=>C.nodes.get(id);
const data=(C,n)=>C.b.payloads[n.payloadRef.sha256];
function sourcePin(C,c){
 const s=node(C,c.sourceNode),p=data(C,s);
 return {sourceReceipt:s.id,sourceRevision:p.source.revision,sourcePath:p.source.path,
  sourceSha256:p.source.sourceSha256,headerSha256:p.source.headerSha256??null,
  sourceSpanSha256:p.source.span?.sha256??null,astSha256:p.astSha256,manifestSha256:p.manifestSha256};
}
export function describeCatalog(C){
 return {format:'sbs.effect-catalog/1',authority:C.catalogPin,
  cases:[...C.cases.values()].map(c=>({caseId:c.caseId,source:sourcePin(C,c),scopeRef:node(C,c.sourceNode).scopeRef,
    scope:C.b.scopes[node(C,c.sourceNode).scopeRef],effectSchema:c.schema,
    supportedRole:roleBySchema[c.schema]??null,localObligations:Object.fromEntries(c.proofNodes.map(id=>{const p=node(C,id),d=data(C,p),ob=node(C,p.requires.at(-1));return [d.id,{status:p.status,proofReceipt:id,obligationRef:ob.id,statement:data(C,ob).statement}]}))}))};
}
function base(C,r){
 return {format:'sbs.effect-requirement-result/1',requestSha256:digest(r),
  authority:C.catalogPin,status:'UNKNOWN',qualification:null,sourceReceipt:null,scopeRef:null,
  effectReceipt:null,obligationReceipt:null,proofReceipt:null,conclusion:null,
  validity:{snapshot:'UNQUALIFIED',liveBytes:'NOT_CHECKED',checkoutRevision:'NOT_VERIFIED'},gaps:[],
  targetedProbe:{admission:'NOT_ADMITTED',reason:'No concrete admitted local observation requested; native probes never imply universal proof.',execution:'NOT_RUN'}};
}
function exactFields(obj,allowed){return obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>allowed.includes(k));}
function findProof(C,c,id){
 for(const proof of c.proofNodes){const n=node(C,proof),p=data(C,n);if(p.id===id)return {n,p,ob:node(C,n.requires.at(-1))};}
 return null;
}
const finiteH=H=>Number.isSafeInteger(H)&&H>=0;
function queryBinding(schema,r){
 const shape=roleBySchema[schema];if(!shape)return {missing:'LANGUAGE_FRONTEND_EFFECT_QUALIFICATION'};
 if(r.property==='COUNT_UPPER'){
  if(r.role!==shape.role||r.unit!==shape.unit||r.upper!==1||!(r.H==='ALL_FINITE'||finiteH(r.H)))
   return {missing:'EXACT_COUNT_OBLIGATION_AND_UNIT',detail:'This CLI accepts registered at-most-one local consumption proof and exact per-call/microstep unit, not a general threshold solver.'};
  return {id:'fixed-epoch-linear-consumption',kind:'count'};
 }
 const localUnit=r.unit===shape.unit;
 if(!localUnit||r.H!=='ALL_FINITE')return {missing:'EXACT_LOCAL_HORIZON_UNIT',detail:'Non-count local invariants are the registered arbitrary-finite local obligation only.'};
 switch(r.property){
 case'KEY_MATCH':
  if(r.role==='current numeric admission'&&shape.keys)return {id:shape.keys};
  break;
 case'STALE_FRAME':
  if(r.role==='intended stale rejection frame'&&shape.frame&&shape.actualRejectFrame)return {id:shape.frame};
  break;
 case'ACTUAL_REJECT_FRAME':
  if(r.role==='actual rejection frame'&&(shape.actualRejectFrame??shape.frame))return {id:shape.actualRejectFrame??shape.frame};
  break;
 case'PRIOR_CANCEL_ORDER':
  if(r.role==='prior cancellation excludes completed'&&shape.priorCancel)return {id:shape.priorCancel};
  break;
 case'NUMERIC_MONOTONE':
  if(r.role==='accepted progress max and sticky flags'&&shape.progress)return {id:shape.progress};
  break;
 case'HIDDEN_FRESHNESS':
  if(r.role==='cross-epoch hidden identity')return {id:'hidden-cross-epoch-identity',gap:'TEMPORAL_IDENTITY_COVERAGE'};
  break;
 case'PUBLICATION_UPPER':
  if(r.role==='external publication receipt')return {id:'downstream-external-effect',gap:'CAUSAL_PUBLICATION_CONTRACT'};
  break;
 case'GLOBAL_PROGRESS':
  if(r.role==='scheduler fairness or completion')return {id:'progress-fairness-global-schedule',gap:'SCHEDULER_PROGRESS_QUALIFICATION'};
  break;
 case'NUMERIC_CAP':
  return {missing:'NUMERIC_CAP_INDEPENDENT_OBLIGATION',detail:'Monotone max does not imply application cap 10000. No registered cap theorem.'};
 }
 return {missing:'REGISTERED_PROPERTY_ROLE_SCOPE',detail:'No exact independent property role mapping for this source schema.'};
}
function observedBytes(requested,sourceFiles){
 if(!sourceFiles)return {state:'NOT_CHECKED'};
 // Explicit CLI flag paths, not free-form paths in request JSON. Read only
 // these supplied files, never run them. File content is not logged.
 if(!sourceFiles.source)return {state:'REQUIRED_SOURCE_INPUT',missing:'explicit source file'};
 let file;
 try{if(!lstatSync(sourceFiles.source).isFile())return {state:'REQUIRED_SOURCE_INPUT',missing:'regular source file'};file=sha(read(sourceFiles.source));}
 catch{return {state:'REQUIRED_SOURCE_INPUT',missing:'readable explicit source file'};}
 if(file!==requested.sourceSha256)return {state:'MISMATCH',actualSourceSha256:file};
 if(requested.headerSha256){
  if(!sourceFiles.header)return {state:'REQUIRED_SOURCE_INPUT',missing:'explicit required companion header'};
  let header;try{if(!lstatSync(sourceFiles.header).isFile())return {state:'REQUIRED_SOURCE_INPUT',missing:'regular header file'};header=sha(read(sourceFiles.header));}
  catch{return {state:'REQUIRED_SOURCE_INPUT',missing:'readable explicit header file'};}
  if(header!==requested.headerSha256)return {state:'MISMATCH',actualSourceSha256:file,actualHeaderSha256:header};
  return {state:'EXACT_BYTES',actualSourceSha256:file,actualHeaderSha256:header};
 }
 if(sourceFiles.header)return {state:'UNEXPECTED_HEADER_INPUT'};
 return {state:'EXACT_BYTES',actualSourceSha256:file};
}
function probePlan(C,c,r,p,out,bind){
 if(!r.probe)return;
 const fail=(reason,gap)=>({admission:'NOT_ADMITTED',reason,concreteGap:gap,execution:'NOT_RUN'});
 if(!exactFields(r.probe,['goal','pre'])||!['REPRODUCE_COUNTEREXAMPLE','BOUNDED_LOCAL_OBSERVATION'].includes(r.probe.goal)){
  out.targetedProbe=fail('Unrecognized probe goal; explicit concrete local objective required.','EXACT_PROBE_OBJECTIVE');return;
 }
 if(out.status==='UNKNOWN'||bind.gap){out.targetedProbe=fail('Local native sample cannot resolve this proof/source/scope/identity contract gap.',out.gaps[0]?.code??bind.gap??'QUALIFICATION_REQUIRED');return;}
 const sem=c.semanticNode?data(C,node(C,c.semanticNode)):null;
 if(!sem){out.targetedProbe=fail('No qualified local effect semantics.','LANGUAGE_FRONTEND_EFFECT_QUALIFICATION');return;}
 if(r.probe.goal==='REPRODUCE_COUNTEREXAMPLE'){
  if(out.status!=='REFUTED'||!p.p.witness){out.targetedProbe=fail('No exact refuting local witness; not an admissible reproduced-counterexample request.','REFUTED_WITNESS_REQUIRED');return;}
  if(r.probe.pre&&!same(r.probe.pre,p.p.witness.pre)){out.targetedProbe=fail('Requested case differs from exact witnessed class.','EXACT_WITNESS_CLASS');return;}
  let actionPlan={kind:'one-local-pre-state',pre:p.p.witness.pre,expectedEffect:p.p.witness.effect};
  if(bind.kind==='count'){
   if(c.schema!=='atomic-monotone-terminal-claim-lineage/1'||p.p.witness.pre?.stage!=='claim1'||p.p.witness.post?.state!=='active'||p.p.witness.consumption!==1){
    out.targetedProbe=fail('A violating induction credit row alone may not give a history violating count; no qualified repeat bridge.','EXACT_COUNT_WITNESS_HISTORY');return;
   }
   actionPlan={kind:'two-local-claim-microsteps',initial:'active fixed allocation',steps:['claim1','claim1'],expected:['completed','completed'],noRegrant:true};
  }
  out.targetedProbe={admission:'ADMITTED_PLAN_ONLY',goal:r.probe.goal,scopeRef:out.scopeRef,sourceReceipt:out.sourceReceipt,
   effectReceipt:out.effectReceipt,plan:actionPlan,archivedObservation:c.probe,
   explanation:'Concrete refuting local semantic witness. Any later native reproduction is a bounded observation; no production write or execution.',execution:'NOT_RUN'};return;
 }
 const row=sem.transition_or_fact_receipt.rows.find(x=>same(x.pre,r.probe.pre)&&!x.unreachable);
 if(!row){out.targetedProbe=fail('No exact admitted local transition class.','ADMITTED_TRANSITION_CELL');return;}
 out.targetedProbe={admission:'ADMITTED_PLAN_ONLY',goal:r.probe.goal,scopeRef:out.scopeRef,sourceReceipt:out.sourceReceipt,
  effectReceipt:out.effectReceipt,plan:{kind:'one-local-pre-state',pre:row.pre,expectedLocalRow:row},archivedObservation:c.probe,
  explanation:'Admitted concrete finite observation only; cannot transfer proof to wider scopes or certify actual occurrence.',execution:'NOT_RUN'};
}
export function query(C,r,sourceFiles=null){
 const out=base(C,r),unknown=(code,detail)=>{out.gaps.push({code,detail});if(r?.probe)out.targetedProbe={admission:'NOT_ADMITTED',concreteGap:code,reason:'This exact proof/source/scope contract gap is not resolved by a local native sample.',execution:'NOT_RUN'};return out;};
 if(!exactFields(r,['format','sourceReceipt','sourcePin','scopeRef','scope','property','unit','H','role','upper','cap','probe','validityMode','obligationRef','statement'])||
    r.format!=='sbs.effect-requirement/1'||!properties.has(r.property)||!isHash(r.sourceReceipt)||!isHash(r.scopeRef))
  return unknown('MALFORMED_REQUIREMENT','Expected exact typed requirement fields.');
 const c=C.cases.get(r.sourceReceipt);if(!c)return unknown('SOURCE_RECEIPT_REPLAY_REQUIRED','Unregistered source receipt; no authority transfer.');
 out.sourceReceipt=r.sourceReceipt;
 const pin=sourcePin(C,c);
 if(!same(r.sourcePin,pin))return unknown('SOURCE_PIN_CHANGED','At least one source, companion, slice, AST, manifest or revision pin differs; re-extract and independently replay.');
 out.validity.snapshot='PINNED_SOURCE_REPLAY_PASS';
 const obs=observedBytes(pin,sourceFiles);out.validity.liveBytes=obs.state;out.validity.observedSource=obs;
 if(!['SNAPSHOT','LIVE_BYTES'].includes(r.validityMode))return unknown('EXACT_VALIDITY_TARGET','Choose archived snapshot or explicitly checked live bytes; checkout revision not inferred.');
 if(obs.state!=='NOT_CHECKED'&&obs.state!=='EXACT_BYTES')return unknown('SOURCE_PIN_CHANGED_OR_MISSING','Supplied bytes missing/mismatch/unexpected dependency; cached proof invalid for this claimed live source.');
 if(r.validityMode==='LIVE_BYTES'&&obs.state!=='EXACT_BYTES')return unknown('LIVE_SOURCE_BYTES_REQUIRED','Explicit source/companion bytes required; claimed digest label alone cannot qualify them.');
 const s=node(C,c.sourceNode);
 if(!r.scope||typeof r.scope!=='object'||Array.isArray(r.scope)||r.scopeRef!==s.scopeRef||digest(r.scope)!==r.scopeRef||!same(r.scope,C.b.scopes[s.scopeRef]))
  return unknown('SCOPE_REQUALIFICATION_REQUIRED','Exact owner/epoch/identity/environment assumptions differ; no theorem lift.');
 out.scopeRef=r.scopeRef;
 if(!c.semanticNode){const p=findProof(C,c,'supported-effect-schema');out.obligationReceipt=p?.ob.id??null;out.proofReceipt=p?.n.id??null;return unknown('LANGUAGE_FRONTEND_EFFECT_QUALIFICATION','Exact source replay exists but role extractor unsupported; cannot infer effect semantics.');}
 out.effectReceipt=c.semanticNode;out.qualification=c.schema;
 const bind=queryBinding(c.schema,r);
 if(!bind.id)return unknown(bind.missing,bind.detail??'Unregistered exact obligation.');
 const p=findProof(C,c,bind.id);if(!p)return unknown('INDEPENDENT_OBLIGATION_MISSING','No proof receipt for exact typed local property.');
 if((r.obligationRef!==undefined&&r.obligationRef!==p.ob.id)||(r.statement!==undefined&&r.statement!==data(C,p.ob).statement))return unknown('INDEPENDENT_OBLIGATION_PIN_CHANGED','The typed property and independent statement/obligation receipt do not match.');
 out.obligationReceipt=p.ob.id;out.proofReceipt=p.n.id;
 if(p.p.status==='UNKNOWN'){unknown(bind.gap??'INDEPENDENT_PROPERTY_UNQUALIFIED',p.p.reason);probePlan(C,c,r,p,out,bind);return out;}
 if(bind.kind==='count'){
  if(p.p.status==='REFUTED'&&finiteH(r.H)&&r.H<2)return unknown('FINITE_HORIZON_THEOREM_REQUIRED','Registered arbitrary-history count refutation needs at least two microsteps; does not refute this shorter horizon.');
  out.conclusion={unit:r.unit,role:r.role,H:r.H,requestedUpper:1,
   provenUpper:p.p.status==='PROVED_CONDITIONAL'?1:null,meaning:'Fixed scope/epoch and admitted history only; no claim about arbitrary live work or global progress.'};
 }else out.conclusion={unit:r.unit,role:r.role,H:r.H,meaning:p.p.reason};
 out.status=p.p.status;out.witness=p.p.witness;
 // Exact original and mutate variant source snapshot authority is scoped;
 // finite refuting observations remain distinct from mathematical status.
 probePlan(C,c,r,p,out,bind);
 return out;
}
function args(argv){
 if(argv.length===1&&argv[0]==='catalog')return {command:'catalog'};
 if(argv[0]!=='check')throw Error('usage: requirement-cli.mjs catalog | check --request FILE [--source-file FILE [--header-file FILE]]');
 const values={command:'check'},names={'--request':'request','--source-file':'source','--header-file':'header'};
 for(let i=1;i<argv.length;i+=2){
  if(!Object.hasOwn(names,argv[i])||!argv[i+1]||Object.hasOwn(values,names[argv[i]]))throw Error('unknown, duplicate or missing CLI argument');
  values[names[argv[i]]]=argv[i+1];
 }
 if(!values.request||values.header&&!values.source)throw Error('request required; header requires source');return values;
}
if(import.meta.url===new URL(process.argv[1],'file:').href){
 try{
  const a=args(process.argv.slice(2)),C=loadCatalog();
  if(a.command==='catalog')console.log(JSON.stringify(describeCatalog(C),null,2));
  else{
   const rq=readJson(a.request),rs=Array.isArray(rq)?rq:[rq];
   if(rs.length>128||a.source&&rs.length!==1)throw Error('batch max128; explicit live file pairing requires exactly one request');
   const result=rs.map(r=>query(C,r,a.source?{source:a.source,header:a.header}:null));
   console.log(JSON.stringify(Array.isArray(rq)?result:result[0],null,2));
  }
 }catch(e){console.error(JSON.stringify({format:'sbs.effect-cli-error/1',status:'UNKNOWN',error:e.message,proofReleased:false}));process.exitCode=2;}
}

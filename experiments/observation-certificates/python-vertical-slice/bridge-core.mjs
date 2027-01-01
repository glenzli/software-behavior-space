import fs from 'node:fs';import assert from 'node:assert/strict';import {homedir} from 'node:os';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';
import {createDriverChecker} from './driver-core.mjs';
export const dir=fileURLToPath(new URL('.',import.meta.url)),repo=homedir()+'/lab/code-formalization';
export const {canonicalJSON:key,jsonDigest:H}=await import(repo+'/src/transfer/challenge.mjs');
export const same=(a,b,msg)=>assert.equal(key(a),key(b),msg);
export const sha=b=>createHash('sha256').update(b).digest('hex');
const files={requirements:'requirements.json',adapter:'py/adapter-results.json',semanticCheck:'py/check-result.json',sourceReplay:'source-replay.json',monitor:'monitored.json',theory:'proofs.json',probe:'probes.json',ranks:'rank-results.json',pythonCLI:'py/cli.py',sourceVerifier:'py/verify.py',semanticVerifier:'py/check-receipts.py',theoryRegistry:'theory/registry.py',theoryRegistryRules:'theory/REGISTRY.json',driver:'driver/compatibility.mjs',driverCore:'driver-core.mjs',monitorCompiler:'vertical.py',bridge:'bridge-core.mjs',rankChecker:'rank-check.mjs',probeChecker:'vertical.py'};
const reqSHA='cc655d8365063014c3e2abc4f1e209dee48552ce20c1d235f7b9f24fd2d5f446';
const staticDriver=fs.readFileSync(dir+files.driver,'utf8');assert.equal(sha(Buffer.from(staticDriver)),'a01a6441d50f8bf30a70c1c699fe8a83cc5451cc0b0dab576bd032cd1cf4eae3');
const status=staticDriver.slice(staticDriver.indexOf('const kindStatuses='),staticDriver.indexOf('function build()'));
const val=staticDriver.slice(staticDriver.indexOf('function validate(g)'),staticDriver.indexOf('const recognizer=await import'));
assert.equal(fs.readFileSync(dir+files.driverCore,'utf8'),'export function createDriverChecker({assert,H,pins,resolve}){\n'+status+val+'\nreturn {validate,compareToAdmission,invalidated};\n}\n');
const getFile=id=>fs.readFileSync(dir+files[id]);const data={};
export const pins=Object.fromEntries(Object.entries(files).filter(([k,v])=>fs.existsSync(dir+v)).map(([id,path])=>[id,{path,sha256:sha(getFile(id))}]));
assert.equal(pins.requirements.sha256,reqSHA);assert.equal(pins.adapter.sha256,'80e812652f8e8f4baab98f8a12f7c1a3ead364828ed1340614803ff500ac2857');assert.equal(pins.semanticCheck.sha256,'0a2b6ac47210878592d81ee00dbf4136505dc9a7ad1012df19f4442b5e346c47');assert.equal(pins.theoryRegistry.sha256,'a01f0362c9982648b9cdef99b13090606eab0af6f7d42c87f8ebb2404cdde741');
export function read(k){return data[k]??=JSON.parse(getFile(k))}
export function resolve(k,p=''){assert(Object.hasOwn(pins,k)&&typeof p==='string');let x=read(k);for(const v of p.split('/').slice(1)){const n=v.replaceAll('~1','/').replaceAll('~0','~');assert(x!==null&&Object.hasOwn(x,n),'selector missing');x=x[n]}assert(!p||p.startsWith('/'));return x}
export function ref(k,p='',role='payload'){resolve(k,p);return {artifact:k,pointer:p,sha256:pins[k].sha256,role}}
export function ch(k,id,role){return {artifact:k,sha256:pins[k].sha256,id,role}}
export const requirements=read('requirements'),adapter=read('adapter'),replay=read('sourceReplay'),monitored=read('monitor'),theory=read('theory'),probes=read('probe');
assert.equal(read('semanticCheck').artifactDigest,H(adapter));
export const requests=requirements.requests;
function expression(e,env){
 if(!Array.isArray(e)||!e.length)throw new Error('invalid monitor expression');const [o,...a]=e;
 if(o==='lit'&&a.length===1)return a[0];
 if(o==='array')return a.map(x=>expression(x,env));
 if(o==='read'&&a.length>=2){let v=env[a[0]];for(const k of a.slice(1)){if(typeof k==='string'&&v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.hasOwn(v,k))v=v[k];else if(Number.isInteger(k)&&Array.isArray(v)&&k>=0&&k<v.length)v=v[k];else throw Error('unqualified monitor read')}return v;}
 if(['eq','ne'].includes(o)&&a.length===2){let b=key(expression(a[0],env))===key(expression(a[1],env));return o==='eq'?b:!b;}
 if(o==='and'){for(const t of a){const q=expression(t,env);if(typeof q!=='boolean')throw Error('nonboolean monitor');if(!q)return false}return true;}
 throw Error('unsupported monitor operation');
}
export function findCase(req){const i=adapter.cases.findIndex(c=>c.name===req.case);assert(i>=0);return {c:adapter.cases[i],i}}
export function derive(req){
 const {c,i}=findCase(req),p=requirements.properties[req.property];assert(p&&req.H>=0&&req.H<=100&&p.unit==='action');const sr=c.sourceReceipt,rel=c.relation;assert.equal(rel.sourceReceiptDigest,H(sr));assert.equal(c.ir.sourceReceipt.sourceSHA,sr.effectiveSourceSHA);same(p.initial,sr.initialStates);const srep=replay[i];assert.equal(srep.sourceReceiptDigest,H(sr));assert.equal(srep.semanticReceiptDigest,H(rel));assert.equal(srep.cliQualification.status,'QUALIFIED');assert.equal(srep.cliVerification.irDigest,sr.irDigest);
 const states=sr.stateDomain,acts=sr.actions,known=new Map(states.map(x=>[x.id,x.values]));assert.equal(rel.rows.length,states.length*acts.length);
 const rows=states.map((s,i)=>({id:s.id,fields:Object.fromEntries(Object.entries(s.values).map(([k,v])=>[k,key(v)])),edges:acts.map((a,j)=>{
  const r=rel.rows[i*acts.length+j];assert.equal(r.stateId,s.id);assert.equal(r.actionId,a.id);assert.equal(r.environmentId,H(a.choices));if(r.sourceOutcome==='unknown'){assert.equal(r.afterStateId,null);return {action:a.id,kind:'unknown',reason:r.outcome.reason}}
  assert(['normal-live','caught-exception-live'].includes(r.sourceOutcome));same(r.afterPrefix,known.get(r.afterStateId));let x;try{x=expression(p.forbidden,{before:s.values,params:a.params,choices:a.choices,outcome:r.outcome,afterPrefix:r.afterPrefix});if(typeof x!=='boolean')throw Error('monitor not bool')}catch(e){return {action:a.id,kind:'unknown',reason:e.message}}
  return x?{action:a.id,kind:'bad',reason:p.role}:{action:a.id,kind:'pass',to:r.afterStateId};
 })}));
 const g={identity:H({sourceReceipt:H(sr),semanticReceipt:H(rel),property:H(p),states:rows}),actions:acts.map(a=>a.id),states:rows};
 const m=monitored.find(x=>x.requestId===req.id);same(m.graph,g,'independent monitor compilation');assert.equal(m.sourceReceiptDigest,H(sr));assert.equal(m.semanticReceiptDigest,H(rel));assert.equal(m.propertyDigest,H(p));
 return {c,i,p,g,m};
}
export function checkProbe(req,d,P){
 const {c,p,g}=d,sr=c.sourceReceipt,rel=c.relation;const pr=probes.find(x=>x.requestId===req.id);assert.equal(pr.sourceReceiptDigest,H(sr));assert.equal(pr.propertyDigest,H(p));assert.equal(pr.planProvenance,H(P.theory));assert(pr.word.length<=req.H&&pr.word.length===pr.rows.length);
 let sid=p.initial[0],native=0;
 for(const [j,a] of pr.word.entries()){
  const row=rel.rows.find(r=>r.stateId===sid&&r.actionId===a),edge=g.states.find(s=>s.id===sid).edges.find(x=>x.action===a),v=pr.rows[j];assert(row&&edge);assert.equal(v.stateId,sid);assert.equal(v.actionId,a);
  if(edge.kind==='unknown'){assert.equal(v.mode,'UNQUALIFIED_TARGET_ONLY');assert.equal(v.targetReason,edge.reason);assert.equal(j,pr.word.length-1);same(v.knownPrefix,Object.fromEntries(['sourceOutcome','outcome','afterPrefix','journal'].map(k=>[k,row[k]])));same(v.missingCapabilities,row.journal.filter(x=>x.kind==='external'&&x.outcome.kind==='unknown'));assert(v.missingCapabilities.length>0);assert.equal(pr.status,'UNKNOWN');break;}
  assert.equal(v.mode,'OBSERVED_MATCH');assert.equal(v.sourceRowDigest,H(row));assert.equal(v.monitorTag,edge.kind);same(v.native,{afterPrefix:row.afterPrefix,outcome:row.outcome,external:row.journal.filter(x=>x.kind==='external').map(({id,args,outcome})=>({id,args,outcome}))});native++;
  if(edge.kind==='bad'){assert.equal(j,pr.word.length-1);break}sid=edge.to;
 }
 assert.equal(pr.nativeRows,native);return pr;
}
export function buildEnvelope(){
 const scopes=[],nodes=[],groups=[],seenScopes=new Set,seenNodes=new Set;const ranks=read('ranks');assert.equal(ranks.format,'sbs.vertical-local-rank/1');
 function addNode(ids,scopeRef,kind,schema,status,payloadRefs,checkerRef,requires=[]){const b={format:'sbs.certificate-node/1',kind,schema,scopeRef,status,payloadRefs,checkerRef,requires};const id=H(b);if(!seenNodes.has(id)){seenNodes.add(id);nodes.push({id,...b})}ids.push(id);return id;}
 for(const [j,req] of requests.entries()){
  const {c,i,p,g,m}=derive(req),P=theory[j],pr=checkProbe(req,{c,p,g},P);assert.equal(P.requestId,req.id);
  const sr=c.sourceReceipt,rel=c.relation;
  const scopePayload={authority:sr.variant==='fixed-original'?'SOURCE_CONDITIONAL':'CONTROLLED_MUTANT',subject:{language:'python',source:sr.sourcePin,effectiveSourceSHA:sr.effectiveSourceSHA,entry:sr.sourceFacts.entry},domain:sr.stateDomain,initial:sr.initialStates,actions:sr.actions,environment:sr.scope,scopeBound:{unit:'action',maxH:100,closure:sr.closure,opaqueObligations:sr.opaqueObligations},sourceReceiptDigest:H(sr),semanticReceiptDigest:H(rel)};
  const scopeRef=H(scopePayload);if(!seenScopes.has(scopeRef)){seenScopes.add(scopeRef);scopes.push({id:scopeRef,payload:scopePayload})}const ids=[],n=(...x)=>addNode(ids,scopeRef,...x);
  const S=n('SOURCE','sbs.source-receipt/1','QUALIFIED',[ref('adapter','/cases/'+i+'/sourceReceipt'),ref('sourceReplay','/'+i,'independent-cli-replay')],ch('sourceVerifier','python-lifecycle-source-lockstep','source'));
  const L=n('SEMANTIC','sbs.semantic-receipt/1','EXACT',[ref('adapter','/cases/'+i+'/relation','STEP_RELATION'),ref('semanticCheck','/audit/'+i,'independent-semantic-closure-replay')],ch('semanticVerifier','python-source-step-replay','semantic'),[S]);
  const O=n('OBLIGATION','sbs.bound-safety-obligation/1','DECLARED',[ref('requirements','/properties/'+req.property,'independently-declared-property'),ref('requirements','/requests/'+j,'horizon-query')],null);
  const M=n('SEMANTIC','sbs.monitored-graph/1','EXACT',[ref('monitor','/'+j,'qualified-monitor-graph'),ref('requirements','/properties/'+req.property,'monitor-definition')],ch('bridge','typed-property-projection-replay','semantic'),[S,L,O]);
  const status={'PROVED_ON_DECLARED_SCOPE':'PROVED_CONDITIONAL','MODEL_COUNTEREXAMPLE':'REFUTED_WITNESS','UNKNOWN':'UNKNOWN'}[P.theory.proof.status];assert(status);
  const F=n('PROOF','sbs.bounded-region-proof/1',status,[ref('theory','/'+j,'Theory26-registry-proof'),ref('ranks','/rows/'+j,'independent-local-rank'),ref('theoryRegistryRules','','typed-rule-registry')],ch('rankChecker','exact-local-rank-source-bound','proof'),[M,O]);
  const R=n('PROBE','sbs.targeted-source-probe/1',pr.status,[ref('probe','/'+j,'isolated-observed-probe-or-unknown-target')],ch('probeChecker','isolated-cpython-probe-replay','probe'),[S]);
  groups.push({name:req.id,scopeRef,nodes:ids});
 }
 return {format:'sbs.compatibility-receipt-graph/1',scope:'Python native CLI→qualified source/STEP relation→independent property→bounded proof→isolated targeted probe; closed synthetic scope only',scopes,nodes,groups};
}
export const driver=createDriverChecker({assert,H,pins,resolve});

import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,basename} from 'node:path';
import {loadVerifiedArchives,verifySeal,sourceAuthority} from './archive-authority.mjs';
import {recognize,recognitionAuthority} from './recognize-effects.mjs';
import {verifySemantic,verifyProofReceipt,scopes,schemas} from './independent-check.mjs';
const verifyMode=process.argv.includes('--verify');
const read=p=>readFileSync(p),sha=b=>createHash('sha256').update(b).digest('hex'),copy=structuredClone;
function canonical(v){
 if(v===null||typeof v!=='object')return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
}
const digest=x=>sha(canonical(x));
const files={recognizer:sha(read('recognize-effects.mjs')),checker:sha(read('independent-check.mjs')),authority:sha(read('archive-authority.mjs')),obligations:sha(read('dispatch-study.mjs'))};
const sourceCases=loadVerifiedArchives();
const bundle={format:'sbs.effect-schema-dispatch-study/1',authority:'sealed actual source/AST manifests replayed; separate native receipts do not confer proof',checkers:files,
  scopes:{},payloads:{},nodes:[],cases:[],negativeTests:[]};
function node(kind,schema,scopeRef,payload,checkerRef,requires,status){
 const idPayload=digest(payload);
 bundle.payloads[idPayload]=payload;
 const payloadPath='payloads/'+idPayload+'.json';
 if(verifyMode)assert.equal(read(payloadPath).toString(),canonical(payload));
 else{mkdirSync('payloads',{recursive:true});writeFileSync(payloadPath,canonical(payload));}
 const n={format:'sbs.certificate-node/1',kind,schema,scopeRef,
   payloadRef:{artifact:'payloads/'+idPayload+'.json',sha256:idPayload,selector:''},
   checkerRef,requires,status};
 const id=digest(n),existing=bundle.nodes.find(x=>x.id===id);
 if(existing){assert.deepEqual(existing,{...n,id});return id;}
 bundle.nodes.push({...n,id});return id;
}
function independentObligation(id,scope){
 const defs={
  'fixed-epoch-linear-consumption':'For a fixed resource epoch, each finite admitted history has at most one successful consuming event. Initial credit 0/1, no fresh grant.',
  'current-numeric-ticket-admission':'Normal acquisition, engaged slot and exact current numeric ticket are equivalent to a successful take.',
  'actual-rejection-store-frame':'Actual rejection leaves scoped optional store unchanged.',
  'prior-cancellation-no-completed-claim':'On the same atomic object, after successful cancellation CAS linearizes first, no later terminal success reports Completed.',
  'current-numeric-generation-ticket-admission':'Valid status or fail acceptance is exactly the declared current numeric comparison and occupancy/active/phase gate.',
  'intended-stale-full-frame':'A declared stale generation/token/phase or absent/inactive request leaves all scoped fields unchanged.',
  'actual-rejection-full-frame':'Every actual rejected branch leaves all scoped fields unchanged.',
  'accepted-progress-sticky':'For admitted status, exact u16 max progress and sticky cancellation/ready fields; no cross-epoch guarantee.',
  'hidden-cross-epoch-identity':'Observed numeric keys authorize the same hidden owner/lifetime/job across all admitted lifetimes.',
  'downstream-external-effect':'A local consume/claim causally warrants the required actual external effect receipt.',
  'progress-fairness-global-schedule':'Local finite-safety proof warrants global liveness or whole-product execution.',
  'supported-effect-schema':'A supported effect schema with all required source evidence exists.'};
 assert(Object.hasOwn(defs,id),'unregistered obligation');
 return {id,statement:defs[id],scope,independentlyAuthored:true};
}
const recognized=[];
for(const c of sourceCases){
 const q=recognize(c.input),scope=scopes[q.schema]??{domain:'unqualified-source',externalEffect:false};
 const p=verifySemantic(q,scope),scopeRef=digest(scope);
 bundle.scopes[scopeRef]=scope;
 const scopePath='scopes/'+scopeRef+'.json';
 if(verifyMode)assert.equal(read(scopePath).toString(),canonical(scope));
 else{mkdirSync('scopes',{recursive:true});writeFileSync(scopePath,canonical(scope));}
 const src=sourceAuthority(c.input);assert.equal(src.kind,'PINNED_SOURCE_REPLAY_PASS');
 const {nativeReceipt,...sourceOnly}=src;
 const sourceNode=node('SOURCE','sbs.pinned-language-ast-replay/1',scopeRef,sourceOnly,{id:'sealed-language-ast-replay',sha256:files.authority},[],'VERIFIED_SOURCE_SNAPSHOT');
 let semanticNode=null;
 if(q.status!=='UNKNOWN'){
   const roles={...q.roles};const localNames=roles.sourceRoleNames;delete roles.sourceRoleNames;
   semanticNode=node('SEMANTIC',q.schema,scopeRef,{schema:q.schema,subject:q.subject,domain:q.domain,assumptions:q.assumptions,
      observations:q.observations,transition_or_fact_receipt:q.transition_or_fact_receipt,qualifications:{recognizedRoleFacts:roles,
      sourceBindingRoles:localNames??null,authority:recognitionAuthority(q).kind},unknowns:q.unknowns},
      {id:'typed-effect-role-recognizer',sha256:files.recognizer},[sourceNode],'RECOGNIZED_CONDITIONAL');
 }
 const proofNodes=[];
 for(const proof of p.proofs){
  const obligation=node('OBLIGATION','sbs.epoch-obligation/1',scopeRef,independentObligation(proof.id,scope),
    {id:'locally-declared-obligation-registry',sha256:files.obligations},[],'DECLARED');
  proofNodes.push(node('PROOF','sbs.effect-local-proof/1',scopeRef,proof,{id:'independent-effect-credit-check',sha256:files.checker},
   semanticNode?[sourceNode,semanticNode,obligation]:[sourceNode,obligation],proof.status));
 }
 const probe=nativeReceipt?node('PROBE','sbs.archived-native-observation/1',scopeRef,nativeReceipt,
    {id:'sealed-native-observation-integrity',sha256:files.authority},[sourceNode],'OBSERVED_ARCHIVED'):null;
 bundle.cases.push({caseId:c.caseId,sourceNode,semanticNode,proofNodes,probe,recognition:q.status,schema:q.schema??null,
   judgments:Object.fromEntries(p.proofs.map(f=>[f.id,f.status]))});
 recognized.push({c,q,scope,p});
 assert(verifyProofReceipt(q,scope,p));
}
// Model-only alpha renaming: same role semantics but no source authority transfer.
function renameRust(ast,map){
 const q=copy(ast);
 function walk(n){
  if(Array.isArray(n)){for(const k of n)walk(k);return;}
  if(!n||typeof n!=='object')return;
  if(Array.isArray(n.form)){const f=n.form;if(f[0]==='id'&&map[f[1]])f[1]=map[f[1]];
   if(f[0]==='path'&&Array.isArray(f[1]))f[1]=f[1].map(x=>map[x]??x);}
  for(const v of Object.values(n))walk(v);
 }
 walk(q);
 for(const f of q.functions??[]){
  f.name='anonymous_renamed_function';
  for(const p of f.params??[])if(map[p.name])p.name=map[p.name];
 }
 for(const x of q.constants??[])if(map[x.name])x.name=map[x.name];
 return q;
}
function renameCpp(input){
 const q=copy(input);
 const functions=Object.values(q.functions),fieldNames=Object.keys(functions.find(f=>f.fieldBindings).fieldBindings),fields=new Map(fieldNames.map((x,i)=>[x,'field_'+i]));
 const pnames=[...new Set(functions.flatMap(f=>Object.keys(f.paramTypes??{})))],params=new Map(pnames.map((x,i)=>[x,'arg_'+i]));
 const fnames=new Map(functions.map((f,i)=>[f.name,'function_'+i]));
 function expr(n){
  if(!Array.isArray(n))return n;
  if(n[0]==='field')return ['field',fields.get(n[1])];if(n[0]==='param')return ['param',params.get(n[1])];
  if(n[0]==='set')return ['set',fields.get(n[1]),expr(n[2])];if(n[0]==='reset')return ['reset',fields.get(n[1])];
  if(n[0]==='helper')return ['helper',fnames.get(n[1]),expr(n[2])];
  return n.map(expr);
 }
 for(const f of functions){
  f.name=fnames.get(f.name);
  if(f.ir)f.ir=expr(f.ir);
  if(f.paramTypes)f.paramTypes=Object.fromEntries(Object.entries(f.paramTypes).map(([n,v])=>[params.get(n),v]));
  if(f.fieldBindings)f.fieldBindings=Object.fromEntries(Object.entries(f.fieldBindings).map(([n,v])=>[fields.get(n),v]));
 }
 q.functions=Object.fromEntries(functions.map(f=>[f.name,f]));return q;
}
function semanticCore(q){
 const {sourceAuthority,...r}=q;const roles={...r.roles};delete roles.sourceRoleNames;return {...r,roles};
}
const originals=recognized.filter(x=>x.c.caseId.endsWith('-original'));
for(const x of originals){
 let variant;
 if(x.q.schema===schemas.slot)variant={language:x.c.input.language,ast:renameRust(x.c.input.ast,{slot:'container_ref',ticket:'argument_key',error:'poison_error',id:'stored_key'})};
 else if(x.q.schema===schemas.cas){const map={ACTIVE:'Open',CANCELLED:'StopPending',TERMINAL_CLAIMED:'Finished',state:'atomic_cell'};
   variant={language:x.c.input.language,ast:renameRust(x.c.input.ast,map),cancelAst:renameRust(x.c.input.cancelAst,map)};}
 else variant={language:x.c.input.language,extracted:renameCpp(x.c.input.extracted)};
 const q=recognize(variant);
 assert.equal(q.schema,x.q.schema);assert.equal(q.status,'RECOGNIZED_CONDITIONAL');
 assert.deepEqual(semanticCore(q),semanticCore(x.q),'semantic behavior changed on alpha renaming');
 assert.equal(q.sourceAuthority,'SEMANTIC_ONLY');
 assert(verifySemantic(q,x.scope).proofs.every(p=>['BOUNDED','UNKNOWN'].includes(p.status)));
 bundle.negativeTests.push({test:'alpha-renamed-role-model-'+x.c.caseId,passed:true,
   scope:'semantic structure same; no source authority transfer',semanticCoreDigest:digest(semanticCore(q))});
 const widened={...x.scope,noRegrant:false};
 assert(verifySemantic(x.q,widened).proofs.every(p=>p.status==='UNKNOWN'));
 bundle.negativeTests.push({test:'epoch-scope-widening-'+x.c.caseId,passed:true,outcome:'UNKNOWN'});
 const forged=copy(x.c.input);forged.sourceAuthority='PINNED_SOURCE_REPLAY_PASS';
 const noauth=recognize(forged);assert.equal(noauth.sourceAuthority,'SEMANTIC_ONLY');
 bundle.negativeTests.push({test:'forged-source-authority-label-'+x.c.caseId,passed:true});
 const forgedSemantic=copy(x.q);forgedSemantic.transition_or_fact_receipt.rows.pop();
 assert.equal(verifySemantic(forgedSemantic,x.scope).recognition,'INVALID');
 bundle.negativeTests.push({test:'unminted-semantic-row-deletion-'+x.c.caseId,passed:true});
 const changed=copy(x.p);changed.proofs[0].status='REFUTED';assert(!verifyProofReceipt(x.q,x.scope,changed));
 bundle.negativeTests.push({test:'forged-proof-statement-'+x.c.caseId,passed:true});
}
let rejected=false;
const paintDir=JSON.parse(read('archives.json')).paint.directory;
try{verifySeal(process.env.SBS_EFFECT_ARCHIVES_ROOT?join(process.env.SBS_EFFECT_ARCHIVES_ROOT,basename(paintDir)):paintDir,'0'.repeat(64))}
catch(e){assert.match(e.message,/unapproved manifest/);rejected=true}
assert(rejected);bundle.negativeTests.push({test:'forged-manifest-pin',passed:true,executedUntrusted:false});
assert.equal(bundle.cases.filter(c=>c.recognition==='UNKNOWN').length,3);
assert.equal(bundle.cases.filter(c=>c.recognition==='RECOGNIZED_CONDITIONAL').length,6);
assert(bundle.cases.find(c=>c.caseId==='paint-mutant').judgments['current-numeric-ticket-admission']==='REFUTED');
assert(bundle.cases.find(c=>c.caseId==='paint-mutant').judgments['fixed-epoch-linear-consumption']==='PROVED_CONDITIONAL');
assert(bundle.cases.find(c=>c.caseId==='cas-mutant').judgments['fixed-epoch-linear-consumption']==='REFUTED');
assert(bundle.cases.find(c=>c.caseId==='cpp-mutant').judgments['intended-stale-full-frame']==='REFUTED');
assert(bundle.cases.find(c=>c.caseId==='cpp-mutant').judgments['fixed-epoch-linear-consumption']==='PROVED_CONDITIONAL');
assert(bundle.nodes.every(n=>sha(read(n.payloadRef.artifact))===n.payloadRef.sha256));
assert(bundle.nodes.every(n=>n.id===digest(Object.fromEntries(Object.entries(n).filter(([k])=>k!=='id')))));
const nodes=new Set(bundle.nodes.map(n=>n.id));
assert.equal(nodes.size,bundle.nodes.length);
assert(bundle.nodes.every(n=>n.requires.every(id=>nodes.has(id))));
assert(bundle.nodes.filter(n=>n.kind==='PROOF').every(n=>n.requires.every(id=>bundle.nodes.find(x=>x.id===id).kind!=='PROBE')));
const serialized=JSON.stringify(bundle,null,2)+'\n';
if(verifyMode)assert.equal(read('effect-dispatch-bundle.json').toString(),serialized,'rederived bundle differs');
else writeFileSync('effect-dispatch-bundle.json',serialized);
console.log(JSON.stringify({cases:bundle.cases.map(({caseId,schema,recognition,judgments})=>({caseId,schema,recognition,judgments})),
  nodes:bundle.nodes.length,negativeTests:bundle.negativeTests,sha256:sha(read('effect-dispatch-bundle.json'))},null,2));

import assert from 'node:assert/strict';
import {loadCatalog,describeCatalog,query} from './requirement-cli.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {join,basename} from 'node:path';
const C=loadCatalog(),cat=describeCatalog(C),cases=new Map(cat.cases.map(c=>[c.caseId,c]));
const sourceConfig=JSON.parse(readFileSync(new URL('./source-archives.json',import.meta.url)));
const file=(id,name)=>join(process.env.SBS_EFFECT_ARCHIVES_ROOT??join(sourceConfig[id].directory,'..'),basename(sourceConfig[id].directory),name);
function req(id,prop='COUNT_UPPER',role=null,changes={}){
 const x=cases.get(id),s=x.supportedRole;
 return {format:'sbs.effect-requirement/1',sourceReceipt:x.source.sourceReceipt,sourcePin:x.source,scopeRef:x.scopeRef,scope:x.scope,
  property:prop,role:role??s?.role??'success_take',unit:s?.unit??'call',upper:1,H:'ALL_FINITE',validityMode:'SNAPSHOT',...changes};
}
const casesRun=[],test=(name,r,expected,gap=null,f=null,check=null)=>{
 const v=query(C,r,f);assert.equal(v.status,expected,name);
 if(gap)assert.equal(v.gaps[0]?.code,gap,name);
 if(check)check(v);
 casesRun.push({name,request:r,result:v});
};
const clone=structuredClone;
test('Paint actual at most one successful take fixed epoch',req('paint-original'),'PROVED_CONDITIONAL',null,null,v=>assert.equal(v.conclusion.provenUpper,1));
test('Paint exact property reference',req('paint-original','KEY_MATCH','current numeric admission',{
 obligationRef:cases.get('paint-original').localObligations['current-numeric-ticket-admission'].obligationRef,
 statement:cases.get('paint-original').localObligations['current-numeric-ticket-admission'].statement}),'PROVED_CONDITIONAL');
test('Paint mutant independent credit preserved',req('paint-mutant'),'PROVED_CONDITIONAL');
test('Paint mutant matching-ticket rejection refutes intended admission, plan only',req('paint-mutant','KEY_MATCH','current numeric admission',{
 probe:{goal:'REPRODUCE_COUNTEREXAMPLE'}}),'REFUTED',null,null,v=>{assert.equal(v.targetedProbe.admission,'ADMITTED_PLAN_ONLY');assert.equal(v.targetedProbe.execution,'NOT_RUN');});
test('Paint actual rejection frame independent',req('paint-original','ACTUAL_REJECT_FRAME','actual rejection frame'),'PROVED_CONDITIONAL');
test('Paint actual unsupported callback',req('paint-unsupported'),'UNKNOWN','LANGUAGE_FRONTEND_EFFECT_QUALIFICATION');
test('Shadow actual terminal one per Arc',req('cas-original'),'PROVED_CONDITIONAL');
test('Shadow actual prior cancel excludes Completed',req('cas-original','PRIOR_CANCEL_ORDER','prior cancellation excludes completed'),'PROVED_CONDITIONAL');
test('Shadow mutated terminal CAS repeats two successful consumes',req('cas-mutant','COUNT_UPPER',null,{probe:{goal:'REPRODUCE_COUNTEREXAMPLE'}}),'REFUTED',null,null,v=>{
 assert.deepEqual(v.targetedProbe.plan.steps,['claim1','claim1']);assert.equal(v.targetedProbe.execution,'NOT_RUN');});
test('Shadow short H=1 does not inherit H=2 refutation',req('cas-mutant','COUNT_UPPER',null,{H:1}),'UNKNOWN','FINITE_HORIZON_THEOREM_REQUIRED');
test('Shadow microstep unit cannot be replaced by call',req('cas-original','COUNT_UPPER',null,{unit:'call'}),'UNKNOWN','EXACT_COUNT_OBLIGATION_AND_UNIT');
test('Shadow actual cancel observation plan only',req('cas-original','PRIOR_CANCEL_ORDER','prior cancellation excludes completed',{probe:{goal:'BOUNDED_LOCAL_OBSERVATION',pre:{stage:'cancel',before:'active'}}}),'PROVED_CONDITIONAL',null,null,v=>{
 assert.equal(v.targetedProbe.admission,'ADMITTED_PLAN_ONLY');assert.equal(v.targetedProbe.plan.expectedLocalRow.effect,'cancel_gate_won');});
test('Shadow impossible phase2 observation refused',req('cas-original','COUNT_UPPER',null,{probe:{goal:'BOUNDED_LOCAL_OBSERVATION',pre:{stage:'claim2',before:'active'}}}),'PROVED_CONDITIONAL',null,null,v=>assert.equal(v.targetedProbe.admission,'NOT_ADMITTED'));
test('Shadow unsupported handle lookup remains unknown',req('cas-unsupported'),'UNKNOWN','LANGUAGE_FRONTEND_EFFECT_QUALIFICATION');
test('C++ true fixed generation job one terminal/fail consumption',req('cpp-original'),'PROVED_CONDITIONAL');
test('C++ true stale frame',req('cpp-original','STALE_FRAME','intended stale rejection frame'),'PROVED_CONDITIONAL');
test('C++ mutant old generation writes',req('cpp-mutant','STALE_FRAME','intended stale rejection frame',{probe:{goal:'REPRODUCE_COUNTEREXAMPLE'}}),'REFUTED',null,null,v=>assert.equal(v.targetedProbe.plan.pre.genEq,false));
test('C++ actual rejected branch frame remains conditional on mutant',req('cpp-mutant','ACTUAL_REJECT_FRAME','actual rejection frame'),'PROVED_CONDITIONAL');
test('C++ progress max independent of numeric cap',req('cpp-original','NUMERIC_MONOTONE','accepted progress max and sticky flags'),'PROVED_CONDITIONAL');
test('C++ arbitrary application 10000 cap not proven',req('cpp-original','NUMERIC_CAP','progress basis points cap',{cap:10000}),'UNKNOWN','NUMERIC_CAP_INDEPENDENT_OBLIGATION');
test('C++ cross-reset hidden identity cannot be sampled into truth',req('cpp-original','HIDDEN_FRESHNESS','cross-epoch hidden identity',{probe:{goal:'BOUNDED_LOCAL_OBSERVATION'}}),'UNKNOWN','TEMPORAL_IDENTITY_COVERAGE',null,v=>assert.equal(v.targetedProbe.admission,'NOT_ADMITTED'));
test('Paint downstream publication not implied',req('paint-original','PUBLICATION_UPPER','external publication receipt',{probe:{goal:'BOUNDED_LOCAL_OBSERVATION'}}),'UNKNOWN','CAUSAL_PUBLICATION_CONTRACT');
test('C++ reset source unsupported',req('cpp-unsupported'),'UNKNOWN','LANGUAGE_FRONTEND_EFFECT_QUALIFICATION');
const alter=req('paint-original');alter.sourcePin={...alter.sourcePin,sourceSha256:'0'.repeat(64)};
test('source bytes pin changed',alter,'UNKNOWN','SOURCE_PIN_CHANGED');
const wrongSource=req('paint-original');wrongSource.sourceReceipt='0'.repeat(64);
test('unregistered receipt',wrongSource,'UNKNOWN','SOURCE_RECEIPT_REPLAY_REQUIRED');
const altScope=req('paint-original');altScope.scope={...altScope.scope,noRegrant:false};
test('fixed-epoch scope widening',altScope,'UNKNOWN','SCOPE_REQUALIFICATION_REQUIRED');
test('missing scope safely unknown',{...req('paint-original'),scope:null},'UNKNOWN','SCOPE_REQUALIFICATION_REQUIRED');
test('property statement changed',req('paint-original','KEY_MATCH','current numeric admission',{statement:'arbitrary assertion'}),'UNKNOWN','INDEPENDENT_OBLIGATION_PIN_CHANGED');
test('unregistered threshold',req('paint-original','COUNT_UPPER',null,{upper:2}),'UNKNOWN','EXACT_COUNT_OBLIGATION_AND_UNIT');
test('current byte authority needs actual path flags',req('paint-original','COUNT_UPPER',null,{validityMode:'LIVE_BYTES'}),'UNKNOWN','LIVE_SOURCE_BYTES_REQUIRED');
test('explicit actual source original bytes match',req('paint-original','COUNT_UPPER',null,{validityMode:'LIVE_BYTES'}),'PROVED_CONDITIONAL',null,{source:file('paint','recovery.rs')},v=>{
 assert.equal(v.validity.liveBytes,'EXACT_BYTES');assert.equal(v.validity.checkoutRevision,'NOT_VERIFIED');});
test('explicit changed source mutant bytes rejects old proof',req('paint-original','COUNT_UPPER',null,{validityMode:'LIVE_BYTES'}),'UNKNOWN','SOURCE_PIN_CHANGED_OR_MISSING',
 {source:file('paint','recovery-mutant.rs')});
test('C++ required companion header missing rejects even exact cpp',req('cpp-original','COUNT_UPPER',null,{validityMode:'LIVE_BYTES'}),'UNKNOWN','SOURCE_PIN_CHANGED_OR_MISSING',
 {source:file('cpp','original/edit_raw_foundation_state.cpp')});
test('C++ both exact bytes qualify local snapshot claim not checkout revision',req('cpp-original','COUNT_UPPER',null,{validityMode:'LIVE_BYTES'}),'PROVED_CONDITIONAL',null,
 {source:file('cpp','original/edit_raw_foundation_state.cpp'),header:file('cpp','original/edit_raw_foundation_state.hpp')},v=>{
 assert.equal(v.validity.liveBytes,'EXACT_BYTES');assert.equal(v.validity.checkoutRevision,'NOT_VERIFIED');});
const request=req('paint-mutant','KEY_MATCH','current numeric admission',{probe:{goal:'REPRODUCE_COUNTEREXAMPLE',pre:{occupancy:'none',comparison:'same',lock:'normal'}}});
test('wrong target precondition rejects otherwise valid refutation recreation',request,'REFUTED',null,null,v=>assert.equal(v.targetedProbe.admission,'NOT_ADMITTED'));
test('unknown fields fail closed',{...req('paint-original'),checker:'trust-me'},'UNKNOWN','MALFORMED_REQUIREMENT');
test('ordinary global scheduler property unknown',req('cas-original','GLOBAL_PROGRESS','scheduler fairness or completion'),'UNKNOWN','SCHEDULER_PROGRESS_QUALIFICATION');
let statuses={};for(const x of casesRun)statuses[x.result.status]=(statuses[x.result.status]??0)+1;
const output={format:'sbs.effect-cli-validation/1',catalogAuthority:C.catalogPin,cases:casesRun,metrics:{statuses,total:casesRun.length,probesAdmitted:casesRun.filter(x=>x.result.targetedProbe.admission==='ADMITTED_PLAN_ONLY').length,nativeRuns:0}};
if(process.argv.includes('--verify'))assert.equal(readFileSync('validation-result.json','utf8'),JSON.stringify(output,null,2)+'\n');
else {
 writeFileSync('validation-result.json',JSON.stringify(output,null,2)+'\n');
 const sample=casesRun.slice(0,30).filter(x=>[0,3,6,8,14,16,20,21].includes(casesRun.indexOf(x))).map(x=>x.request);
 writeFileSync('example-requests.json',JSON.stringify(sample,null,2)+'\n');
}
console.log(JSON.stringify(output.metrics,null,2));

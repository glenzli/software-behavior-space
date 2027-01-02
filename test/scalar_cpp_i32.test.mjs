import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {issue,issueCpp,validateRequest,REQUEST,CONTRACTS,CPP_CONTRACT,CPP_QUALIFICATION} from '../src/scalar_qualification/compile.mjs';
import {jsonDigest as digest} from '../src/transfer/challenge.mjs';
// These tests capture typed AST with the explicit pinned real compiler. They
// never compile an executable or invoke the source function.
const compiler=process.env.SBS_CPP_SCALAR_TEST_COMPILER;
const fx=JSON.parse(readFileSync(new URL('./fixtures/scalar_cpp_i32_cases.json',import.meta.url),'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
function req(c,raw){return {format:REQUEST,source:{language:'C++',file:'ordinary.cpp',sha256:hash(raw)},entry:c.entry,caller:{id:c.id,contract:CPP_CONTRACT,params:c.params??[{name:'x',type:'int'}],returnType:c.returnType,points:c.points??[{x:2}]}};}
const snippet=(raw,a)=>raw.subarray(a.start,a.end).toString('ascii');
function noCompletion(p,i){const r=p.roster.rows[i],v=p.records[i];assert.equal(r.status,'OPEN');for(const k of ['outcome','completedClock','relationRef','journalRef','branch'])assert.equal(r[k],null,k);for(const k of ['outcome','journal','exit'])assert.equal(v[k],null,k);assert.equal(p.roster.semanticRosterClosed,false);}
test('actual pinned Clang typed scalar shapes, reached i32 obligations and native IR',async()=>{
 assert.equal(compiler,'/Library/Developer/CommandLineTools/usr/bin/clang');
 for(const c of fx.cases){
  const raw=Buffer.from(c.source),p=await issueCpp(req(c,raw),raw,compiler);
  assert.equal(p.format,CPP_QUALIFICATION);assert.equal(p.frontendStatus,'QUALIFIED_NARROW_SYNTAX',c.id+':'+p.reason);
  assert.equal(p.parser.kind,'PINNED_CLANG_TYPED_JSON_AST');assert.equal(p.parser.integerWidth,32);assert.equal(p.parser.guarantees.required.__INT_MAX__,'2147483647');assert.equal(p.parser.target,'x86_64-unknown-none');assert.match(p.parser.guarantees.version,/^\d+\.\d+\.\d+$/);
  assert.equal(p.actualRuntime,'UNKNOWN');assert.equal(p.actualProbeExecuted,false);assert.equal(p.mayPromoteLive,false);assert.ok(p.roster.rows.every(r=>r.historicalEvidence===null));
  assert.deepEqual(p.roster.rows.map(r=>r.outcome?.value??null),c.expected,c.id);assert.deepEqual(p.roster.rows.map(r=>r.branch),c.branches,c.id);assert.deepEqual(p.roster.rows.map(r=>r.completedClock),c.expected.map(v=>v===null?null:1),c.id);
  assert.equal(p.sourceRoster.semanticRosterClosed,c.expected.every(v=>v!==null));
  assert.deepEqual(p.records.map(r=>r.firstGap?.phase??null),c.gapPhases,c.id);
  assert.deepEqual(p.records.map(r=>r.firstGap?snippet(raw,r.firstGap.anchor):null),c.gapExpressions,c.id);
  assert.deepEqual(p.records.map(r=>r.firstGap?.observedIRValue??null),c.gapValues,c.id);
  if(c.localValues)assert.deepEqual(p.records.map(r=>r.journal?.filter(e=>e.kind==='IMMUTABLE_LOCAL_BOUND').map(e=>e.value)??null),c.localValues,c.id);
  for(const [i,r] of p.records.entries()){
   const checks=r.conditionalWidthChecks;assert.ok(Array.isArray(checks));
   for(const w of checks){assert.equal(hash(raw.subarray(w.anchor.start,w.anchor.end)),w.anchor.sha256);if(w.type==='int')assert.ok(Number.isInteger(w.value)&&w.value>=-2147483648&&w.value<=2147483647);}
   if(c.expected[i]===null){noCompletion(p,i);assert.equal(r.firstGap.reason,c.gapPhases[i]==='PARAMETER_DOMAIN'?'CPP_SCALAR_INPUT_OUTSIDE_I32':'CPP_SCALAR_REACHED_INTEGER_OUTSIDE_I32');}
   else{assert.ok(checks.length>0);assert.deepEqual(r.outcome,{kind:'RETURN',type:c.returnType,value:c.expected[i]});assert.equal(r.widthChecksRef,digest(checks));assert.equal(p.roster.rows[i].widthChecksRef,r.widthChecksRef);assert.equal(r.journal.at(-1).value,c.expected[i]);}
  }
  for(const u of c.unreached??[])assert.ok(!p.records[u.point].conditionalWidthChecks.some(w=>snippet(raw,w.anchor)===u.expression),c.id+': not reached '+u.expression);
  const {seal,...unsealed}=p;assert.equal(seal,digest(unsealed));
 }
});
test('unsupported types/conversions/lexical terms, complete typed roster and local shape fail closed',async()=>{
 for(const c of fx.negative){const raw=Buffer.from(c.source),p=await issueCpp(req(c,raw),raw,compiler);assert.equal(p.frontendStatus,'OPEN',c.id);assert.equal(p.reason,c.reason,c.id);noCompletion(p,0);assert.deepEqual(p.records[0].conditionalWidthChecks,[]);}
});
test('offline API only, rejects unqualified compiler and no caller supplied AST',async()=>{
 const c=fx.cases[0],raw=Buffer.from(c.source),q=req(c,raw);
 assert.deepEqual(Object.keys(CONTRACTS),['Python','TypeScript']);
 assert.throws(()=>validateRequest(q,raw),/SCALAR_SOURCE_ID/);assert.throws(()=>issue(q,raw,compiler),/SCALAR_SOURCE_ID/);
 for(const candidate of [null,'/not/pinned/clang',{kind:'TranslationUnitDecl',inner:[]}]){const p=await issueCpp(q,raw,candidate);assert.equal(p.reason,'CPP_SCALAR_COMPILER_UNQUALIFIED');for(let i=0;i<p.records.length;i++)noCompletion(p,i);}
 await assert.rejects(()=>issueCpp({...q,caller:{...q.caller,points:[{x:true}]}},raw,compiler),/SCALAR_POINT_DOMAIN/);
 await assert.rejects(()=>issueCpp(q,Buffer.from('int wrong(int x) { return x; }'),compiler),/SCALAR_SOURCE_BYTES/);
});

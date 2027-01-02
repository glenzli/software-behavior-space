import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {issue,issueCpp,issueRust,validateRequest,REQUEST,CONTRACTS,RUST_CONTRACT,RUST_QUALIFICATION} from '../src/scalar_qualification/compile.mjs';
import {jsonDigest as digest} from '../src/transfer/challenge.mjs';
const compiler=process.env.SBS_RUST_SCALAR_TEST_COMPILER;
const fx=JSON.parse(readFileSync(new URL('./fixtures/scalar_rust_i32_cases.json',import.meta.url),'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
function req(c,raw){return {format:REQUEST,source:{language:'Rust',file:'ordinary.rs',sha256:hash(raw)},entry:c.entry,caller:{id:c.id,contract:RUST_CONTRACT,params:c.params??[{name:'x',type:'int'}],returnType:c.returnType,points:c.points??[{x:2}]}};}
const snippet=(raw,a)=>raw.subarray(a.start,a.end).toString('ascii');
function noCompletion(p,i){const r=p.roster.rows[i],v=p.records[i];assert.equal(r.status,'OPEN');for(const k of ['outcome','completedClock','relationRef','journalRef','branch'])assert.equal(r[k],null,k);for(const k of ['outcome','journal','exit'])assert.equal(v[k],null,k);assert.equal(p.roster.semanticRosterClosed,false);}
function anch(raw,a){assert.ok(a.start>=0&&a.end>a.start&&a.end<=raw.length);assert.equal(hash(raw.subarray(a.start,a.end)),a.sha256);}
test('closed Rust grammar, fresh stable compiler acceptance and shared reached-i32 engine',async()=>{
 assert.equal(compiler,join(homedir(),'.rustup/toolchains/1.96.0-aarch64-apple-darwin/bin/rustc'));
 for(const c of fx.cases){
  const raw=Buffer.from(c.source),p=await issueRust(req(c,raw),raw,compiler);
  assert.equal(p.format,RUST_QUALIFICATION);assert.equal(p.frontendStatus,'QUALIFIED_NARROW_SYNTAX',c.id+':'+p.reason);assert.equal(p.parser.kind,'CLOSED_RUST_PRIMITIVE_GRAMMAR_WITH_REAL_COMPILER_ACCEPTANCE');
  assert.equal(p.parser.integerWidth,32);assert.equal(p.parser.target,'aarch64-apple-darwin');assert.equal(p.parser.targetLibraryCount,59);assert.equal(p.parser.overflowChecks,'yes');
  const s=p.parser.sourceGrammar,a=p.parser.compilerAcceptance;assert.equal(s.kind,'COMPLETE_CLOSED_RUST_PRIMITIVE_SOURCE_GRAMMAR_V1');assert.equal(s.complete,true);
  assert.equal(a.kind,'SAME_SOURCE_REAL_STABLE_RUSTC_ACCEPTANCE_ONLY_NOT_TYPED_SOURCE_AST');assert.equal(a.exit,0);assert.equal(a.compiledSourceSHA,hash(raw));assert.equal(a.mirSHA,hash(a.mirText));assert.equal(a.mirBytes,Buffer.byteLength(a.mirText));assert.ok(a.mirBytes>0);
  let pos=0;for(const t of s.tokens){anch(raw,t.anchor);assert.ok(t.anchor.start>=pos&&/^[ \t\n]*$/.test(raw.subarray(pos,t.anchor.start).toString('ascii')));assert.equal(snippet(raw,t.anchor),t.text);pos=t.anchor.end;}assert.match(raw.subarray(pos).toString('ascii'),/^[ \t\n]*$/);
  assert.deepEqual(s.binders.map(b=>b.name),c.binderNames,c.id);const bind=new Map(s.binders.map(b=>[b.name,b]));assert.equal(bind.size,s.binders.length);
  for(const u of s.uses){anch(raw,u.useAnchor);anch(raw,u.binderAnchor);const b=bind.get(u.name);assert.ok(b&&b.anchor.end<u.useAnchor.start);assert.equal(snippet(raw,u.useAnchor),u.name);assert.equal(snippet(raw,b.anchor),u.name);assert.deepEqual(u.binderAnchor,b.anchor);assert.equal(u.type,b.type);assert.equal(u.binderKind,b.kind);}
  for(const g of s.groupAnchors){anch(raw,g);assert.ok(snippet(raw,g).startsWith('(')&&snippet(raw,g).endsWith(')'));}
  assert.equal(p.actualRuntime,'UNKNOWN');assert.equal(p.actualProbeExecuted,false);assert.equal(p.mayPromoteLive,false);assert.ok(p.roster.rows.every(r=>r.historicalEvidence===null));
  assert.deepEqual(p.roster.rows.map(r=>r.outcome?.value??null),c.expected,c.id);assert.deepEqual(p.roster.rows.map(r=>r.branch),c.branches,c.id);assert.deepEqual(p.roster.rows.map(r=>r.completedClock),c.expected.map(v=>v===null?null:1),c.id);
  assert.equal(p.sourceRoster.semanticRosterClosed,c.expected.every(v=>v!==null));assert.deepEqual(p.records.map(r=>r.firstGap?.phase??null),c.phases,c.id);assert.deepEqual(p.records.map(r=>r.firstGap?snippet(raw,r.firstGap.anchor):null),c.gaps,c.id);assert.deepEqual(p.records.map(r=>r.firstGap?.observedIRValue??null),c.gapValues,c.id);
  if(c.localValues)assert.deepEqual(p.records.map(r=>r.journal?.filter(e=>e.kind==='IMMUTABLE_LOCAL_BOUND').map(e=>e.value)??null),c.localValues,c.id);
  for(const [i,r] of p.records.entries()){
   const checks=r.conditionalWidthChecks;assert.ok(Array.isArray(checks));for(const w of checks){anch(raw,w.anchor);if(w.type==='int')assert.ok(Number.isInteger(w.value)&&w.value>=-2147483648&&w.value<=2147483647);}
   if(c.expected[i]===null){noCompletion(p,i);assert.equal(r.firstGap.reason,c.phases[i]==='PARAMETER_DOMAIN'?'RUST_SCALAR_INPUT_OUTSIDE_I32':'RUST_SCALAR_REACHED_INTEGER_OUTSIDE_I32');}
   else{assert.ok(checks.length>0);assert.deepEqual(r.outcome,{kind:'RETURN',type:c.returnType,value:c.expected[i]});assert.equal(r.widthChecksRef,digest(checks));assert.equal(p.roster.rows[i].widthChecksRef,r.widthChecksRef);}
  }
  for(const u of c.unreached??[])assert.ok(!p.records[u.point].conditionalWidthChecks.some(w=>snippet(raw,w.anchor)===u.expression),c.id+': not reached '+u.expression);
  const {seal,...unsealed}=p;assert.equal(seal,digest(unsealed));
 }
});
test('unsupported complete tokens, binding and actual compiler type mismatch remain OPEN',async()=>{
 for(const c of fx.negative){const raw=Buffer.from(c.source),p=await issueRust(req(c,raw),raw,compiler);assert.equal(p.frontendStatus,'OPEN',c.id);assert.equal(p.reason,c.reason,c.id);noCompletion(p,0);assert.deepEqual(p.records[0].conditionalWidthChecks,[]);if(c.id==='compiler-type-rejection'){const a=p.parser.compilerAcceptance;assert.equal(a.kind,'SAME_SOURCE_REAL_STABLE_RUSTC_REJECTED_NO_COMPLETION');assert.notEqual(a.exit,0);assert.ok(a.diagnostics.some(d=>d.code==='E0308'&&d.level==='error'));assert.equal(a.compiledSourceSHA,hash(raw));}else assert.equal(p.parser,null);}
});
test('offline authority only, no invented parser or source promotion',async()=>{
 const c=fx.cases[0],raw=Buffer.from(c.source),q=req(c,raw);
 assert.deepEqual(Object.keys(CONTRACTS),['Python','TypeScript']);assert.throws(()=>validateRequest(q,raw),/SCALAR_SOURCE_ID/);assert.throws(()=>issue(q,raw,compiler),/SCALAR_SOURCE_ID/);await assert.rejects(()=>issueCpp(q,raw,compiler),/SCALAR_SOURCE_ID/);
 for(const candidate of [null,'/not/pinned/rustc',{kind:'PretendAst',source:c.source}]){const p=await issueRust(q,raw,candidate);assert.equal(p.reason,'RUST_SCALAR_COMPILER_UNQUALIFIED');assert.equal(p.parser,null);for(let i=0;i<p.records.length;i++)noCompletion(p,i);}
 await assert.rejects(()=>issueRust({...q,caller:{...q.caller,points:[{x:true}]}},raw,compiler),/SCALAR_POINT_DOMAIN/);await assert.rejects(()=>issueRust(q,Buffer.from('fn wrong(x: i32) -> i32 { return x; }'),compiler),/SCALAR_SOURCE_BYTES/);
});

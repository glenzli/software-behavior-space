import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {digest,sha,eq,bytes} from '../src/typescript_qualification/admission.mjs';
import {compileSource,REQUEST,CONTRACT} from '../src/typescript_qualification/compile.mjs';
import {check,single,checkSingle} from '../src/typescript_qualification/certificate.mjs';
const prefix='experiments/typescript-qualification/';
const raw=bytes(prefix+'archive/tools.ts.txt');
const cases=JSON.parse(bytes(prefix+'request.json')).cases;
const full=cases[0].request,proof=JSON.parse(bytes(prefix+'receipts/proof.json'));
const frozen=proof.relations[0].relation;
const reseal=c=>{const {seal,...body}=c;return {...body,seal:digest(body)};};
const fresh=(src,{entry='pick',parameter='x',values=['a','b','c']}={})=>{
 const raw=Buffer.from(src);
 return {raw,request:{format:REQUEST,source:{language:'TypeScript',file:'fixture.ts',sha256:sha(raw)},entry,
  caller:{id:'fixture-declared',contract:CONTRACT,parameter,values}}};
};
const make=(src,o)=>{const {raw,request}=fresh(src,o);return compileSource(request,raw);};
const expectOpen=(r,why)=>{
 assert.equal(r.status,'UNKNOWN');assert.equal(r.reason,why);
 for(const x of r.rows){
  assert.equal(x.status,'UNKNOWN');assert.deepEqual(x.Rminus,[]);assert.equal(x.Rplus.carrierClosed,false);
  for(const key of ['outcome','after','exit','journal'])assert.equal(x[key],null);
 }
};
test('historical exact Paint19, six structural paths, scoped journals and no runtime authority',()=>{
 const c=check(proof);assert.equal(c.checked,true);assert.equal(c.actualRuntime??c.liveRuntime,'UNKNOWN');
 assert.deepEqual(frozen.counts,{qualified:19,returned:19,raised:0,unknown:0});
 assert.deepEqual(frozen.controlCoverage.branches.map(b=>b.pointRefs.length),[1,1,1,1,1,14]);
 assert.deepEqual(frozen.rows.filter(r=>r.outcome.value).map(r=>r.params.tool),['select','lasso','mask','wand','range']);
 assert.equal(proof.historical.archivedObserved,19);assert.equal(proof.historical.archivedRaises,0);
 assert.equal(frozen.anchors.entry.startLine,31);assert.equal(Object.keys(frozen.anchors).length,42);
 const count=kind=>frozen.rows.filter(r=>r.journal.some(e=>e.kind===kind)).length;
 assert.equal(count('LOCAL_CALL_ENTER'),16);assert.equal(count('LOCAL_CALL_RETURN'),16);
 for(const r of frozen.rows){
  assert.equal(r.journal.filter(e=>e.kind==='RETURN').length,1);
  assert.equal(r.exit.completedBoundary,true);assert.equal(r.Rplus.carrierClosed,true);
  assert.equal(r.Rminus[0],r.relationRef);assert.equal(r.after&&Object.keys(r.after).length,0);
  assert.equal(r.liveRuntime,'UNKNOWN');
 }
 const row=tool=>frozen.rows.find(r=>r.params.tool===tool);
 assert.equal(row('select').journal.filter(e=>e.kind==='STRICT_STRING_EQUALITY').length,1);
 assert.equal(row('mask').journal.filter(e=>e.kind==='STRICT_STRING_EQUALITY').length,3);
 assert.equal(row('wand').journal.filter(e=>e.kind==='STRICT_STRING_EQUALITY').length,4);
 assert.equal(row('range').journal.filter(e=>e.kind==='STRICT_STRING_EQUALITY').length,5);
 assert.equal(row('move').journal.filter(e=>e.kind==='STRICT_STRING_EQUALITY').length,5);
});
test('mixed source-domain and real DOM unknown: no rejection-by-default, no whole carrier closure',()=>{
 const r=proof.relations[1].relation,d=proof.relations[2].relation;
 assert.equal(r.status,'PARTIAL_CONDITIONAL');assert.equal(r.outerKind,'OPEN');
 assert.deepEqual(r.counts,{qualified:1,returned:1,raised:0,unknown:2});
 assert.equal(r.rows[0].outcome.value,true);
 for(const row of r.rows.slice(1)){
  assert.equal(row.status,'UNKNOWN');assert.equal(row.outcome,null);assert.equal(row.journal,null);
  assert.deepEqual(row.Rminus,[]);assert.equal(row.Rplus.carrierClosed,false);
 }
 assert.equal(r.controlCoverage.openPoints.length,2);assert.equal(r.controlCoverage.branches.length,6);
 assert.ok(r.controlCoverage.branches.slice(1).every(x=>x.status==='NO_POINTS_IN_EXACT_DECLARED_DOMAIN_NOT_GLOBAL_UNREACHABILITY'));
 expectOpen(d,'unsupported-parameter-type');assert.equal(d.frontend.sourceRoster.branches.length,0);
 assert.ok(d.frontend.sourceRoster.syntaxSites.length>0);
 assert.equal(d.frontend.sourceRoster.completeness,'OPEN_NO_SEMANTIC_ROSTER');
});
test('different raw source uses actual typed AST spans, helper param binding, fresh source qualification; module never executed',()=>{
 const {raw,request}=fresh("const unrelated=(()=>{throw new Error('do not execute');})();\n// 中文😀\nexport function pick(x:string){return x==='a'||helper(x);}\nfunction helper(yy:string):boolean{return yy==='b';}");
 const s=single(request,raw),r=s.relation;assert.equal(r.status,'QUALIFIED_CONDITIONAL');assert.deepEqual(r.rows.map(x=>x.outcome.value),[true,true,false]);
 assert.equal(r.controlCoverage.branches.length,3);assert.equal(r.rows[0].journal.some(e=>e.kind==='LOCAL_CALL_ENTER'),false);
 assert.equal(r.rows[1].journal.some(e=>e.kind==='LOCAL_CALL_ENTER'),true);
 const a=r.anchors.entry;assert.equal(raw.subarray(a.start,a.end).toString(),'export function pick(x:string){return x===\'a\'||helper(x);}');
 assert.ok(r.anchors['root.expr.R.call.param']);assert.equal(checkSingle(request,raw,s).checked,true);
});
test('unsupported control/throw, unreachable-by-current-input opaque branch, external effects and malformed source stay OPEN',()=>{
 expectOpen(make("function pick(x:string){if(x==='a')throw new Error();return true;}"),'only-single-return-body-supported');
 expectOpen(make("function pick(x:string){return x==='a'||f(x);}"),'unbound-or-ambiguous-declaration:f');
 expectOpen(make("function pick(x:string){return x==='a'||effect(x);} function effect(y:string){state++;return y==='b';}"),
  'only-single-return-body-supported');
 expectOpen(make("function pick(x:string){return x==='a'||(thrower(x));} function thrower(y:string){throw new Error(y);}"),
  'only-single-return-body-supported');
 expectOpen(make("function pick(x:string){return x==='a'||pick(x);}"),'recursive-or-oversize-call-closure');
 expectOpen(make("function pick(x:string){return x=='a';}"),'unsupported-expression:BinaryExpression');
 expectOpen(make("function pick(x:string){return x==='a'"),'typescript-parse-error');
});
test('finite caller narrower than type roster, empty paths explicit; structural paths not collapsed by equal return',()=>{
 const r=compileSource({...full,caller:{...full.caller,id:'smaller',values:['select','range']}},raw);
 assert.equal(r.status,'QUALIFIED_CONDITIONAL');assert.equal(r.controlCoverage.branches.length,6);
 assert.deepEqual(r.controlCoverage.branches.map(x=>x.pointRefs.length),[1,0,0,0,1,0]);
 assert.equal(r.rows[0].outcome.value,r.rows[1].outcome.value);
 assert.notEqual(r.rows[0].branch,r.rows[1].branch);assert.notDeepEqual(r.rows[0].journal,r.rows[1].journal);
 assert.equal(r.outsideCarrier,'OPEN_NOT_A_SOURCE_REJECT');
 const allUnknown=compileSource({...full,caller:{...full.caller,id:'not-in-source',values:[null,'bad']}},raw);
 expectOpen(allUnknown,'outside-qualified-primitive-string-source-domain');assert.equal(allUnknown.controlCoverage.branches.length,6);
});
test('source/caller identity drift and invalid declarations fail closed',()=>{
 assert.throws(()=>compileSource(full,Buffer.concat([raw,Buffer.from('\n')])),/TSQUAL_SOURCE_IDENTITY_DRIFT/);
 assert.throws(()=>compileSource({...full,caller:{...full.caller,values:['x','x']}},raw),/CALLER_SCOPE_OR_INPUT_DOMAIN/);
 assert.throws(()=>compileSource({...full,caller:{...full.caller,values:[true]}},raw),/CALLER_SCOPE_OR_INPUT_DOMAIN/);
 expectOpen(make("function pick(y:string){return y==='a';}"),'caller-parameter-not-the-qualified-source-binding');
 expectOpen(make("function pick(x:string){return x==='a'||helper(x);} function helper(y:string){return y==='b';} const helper=1;"),
  'unbound-or-ambiguous-declaration:helper');
 const src="const tools=[{id:'a'},{id:'a'}] as const; type Tool=typeof tools[number]['id']; function pick(x:Tool){return x==='a';}";
 expectOpen(make(src),'unique-finite-domain-required');
});
test('resealed omission, forged return/raise, helper order, AST span, pin and historical evidence rejected',()=>{
 const variants=[
  c=>c.relations[0].relation.frontend.sourceRoster.branches.pop(),
  c=>c.relations[0].relation.controlCoverage.branches.pop(),
  c=>c.relations[0].relation.rows.pop(),
  c=>c.relations[0].relation.rows[0].outcome.value=true,
  c=>c.relations[0].relation.rows[0].outcome={kind:'RAISE',exception:{type:'Error'}},
  c=>{const j=c.relations[0].relation.rows[0].journal;const i=j.findIndex(e=>e.kind==='LOCAL_CALL_ENTER');[j[i],j[i+1]]=[j[i+1],j[i]];},
  c=>c.relations[0].relation.anchors.entry.start++,
  c=>c.relations[0].relation.semantic.parserConfig.version='6.0.4',
  c=>c.historical.rows[0].evidence.firstRow='0'.repeat(64),
  c=>c.relations[1].relation.rows[1].Rplus.carrierClosed=true,
  c=>c.relations[2].relation.rows[0].outcome={kind:'RETURN',type:'bool',value:false},
  c=>c.relations[0].relation.liveRuntime='PROVED',
  c=>c.liveRuntime='PROVED',
 ];
 for(const mutate of variants){const c=structuredClone(proof);mutate(c);assert.throws(()=>check(reseal(c)),/TSQUAL_ARCHIVE_RECEIPT/);}
});
test('toolchain unavailable remains unknown, not source-true or source-false',()=>{
 const previous=process.env.SBS_COMPILE_TYPESCRIPT;process.env.SBS_COMPILE_TYPESCRIPT='/definitely/nonexistent/ts.js';
 try{expectOpen(compileSource(full,raw),'typescript-parser-unavailable-or-unqualified');}
 finally{if(previous===undefined)delete process.env.SBS_COMPILE_TYPESCRIPT;else process.env.SBS_COMPILE_TYPESCRIPT=previous;}
});

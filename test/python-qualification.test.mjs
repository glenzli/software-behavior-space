import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ROOT,sha,digest} from '../src/python_qualification/admission.mjs';
import {compileSource,REQUEST,CONTRACT} from '../src/python_qualification/compile.mjs';
import {issue,check,single,checkSingle} from '../src/python_qualification/certificate.mjs';
const clone=structuredClone,reseal=x=>{const {seal,...body}=x;return {...body,seal:digest(body)};};
function fixture(source,values=[-2,4,9],entry='convert',parameter='x'){
 const raw=Buffer.from(source),request={format:REQUEST,source:{language:'Python',file:'fixture.py',sha256:sha(raw)},
  entry,caller:{id:'synthetic-caller',contract:CONTRACT,parameter,values}};
 return {raw,request};
}
const GOOD=`# 源码中的多字节字符用于核对 AST 字节跨度
raise RuntimeError("THIS_MODULE_MUST_NOT_RUN")
def convert(x: int) -> int:
    table = {-2: 6, 4: -8}
    if x not in table:
        raise ValueError(f"case: {x}")
    return table[x]
`;
test('raw snapshot is statically lowered without running module code, preserving return and raise',()=>{
 const {raw,request}=fixture(GOOD),r=compileSource(request,raw);
 assert.equal(r.status,'QUALIFIED_CONDITIONAL');
 assert.deepEqual(r.counts,{qualified:3,returned:2,raised:1,unknown:0});
 assert.deepEqual(r.rows.map(x=>x.outcome),[{kind:'RETURN',type:'int',value:6},{kind:'RETURN',type:'int',value:-8},
  {kind:'RAISE',exception:{type:'builtins.ValueError',message:'case: 9'}}]);
 assert.equal(r.anchors.entry.startLine,3);assert.equal(r.anchors.raise.startLine,6);
 for(const x of r.rows){
  assert.equal(x.Rplus.carrierClosed,true);assert.equal(x.Rminus.length,1);
  assert.equal(x.journal.at(-1).kind,x.outcome.kind);
 }
 assert.equal(r.sourceRef,digest(request.source));assert.equal(r.frontend.execution,'AST_ONLY_NO_APPLICATION_EXECUTION');
 assert.equal(r.frontend.parserConfig.implementation,'cpython');assert.equal(r.outsideCarrier,'OPEN_NOT_A_SOURCE_REJECT');
 assert.equal(r.controlCoverage.branches.reduce((n,b)=>n+b.pointRefs.length,0),3);
});
test('empty branch in the declared domain is not globally impossible, and caller mismatch stays OPEN',()=>{
 const {raw,request}=fixture(GOOD,[-2,4]),r=compileSource(request,raw);
 const missing=r.controlCoverage.branches.find(x=>x.guardValue===true);
 assert.equal(missing.status,'NO_POINTS_IN_EXACT_DECLARED_DOMAIN_NOT_GLOBAL_UNREACHABILITY');assert.deepEqual(missing.pointRefs,[]);
 const wrong=clone(request);wrong.caller.parameter='y';
 const u=compileSource(wrong,raw);assert.equal(u.status,'UNKNOWN');assert.equal(u.rows[0].Rplus.kind,'OPEN');
});
test('unqualified source and hidden dynamic/control changes remain OPEN, not false or a fake rejection',()=>{
 const variations=[
  GOOD.replace('raise ValueError(f"case: {x}")','return 0'),
  GOOD.replace('raise ValueError(f"case: {x}")','raise RuntimeError(f"case: {x}")'),
  GOOD.replace('return table[x]','return helper(table[x])'),
  GOOD.replace('{-2: 6, 4: -8}','{-2: 6, -2: -8}'),
  GOOD.replace('def convert','@deco\ndef convert'),
  GOOD.replace('def convert','def ValueError'),
  GOOD+'\nValueError = custom_error\n',
 ];
 for(const s of variations){
  const q=fixture(s,[9],s.includes('def ValueError')?'ValueError':'convert'),r=compileSource(q.request,q.raw);
  assert.equal(r.status,'UNKNOWN');assert.equal(r.rows[0].Rplus.kind,'OPEN');assert.equal(r.rows[0].Rplus.carrierClosed,false);
  assert.equal(r.rows[0].outcome,null);assert.equal(r.rows[0].journal,null);assert.deepEqual(r.rows[0].Rminus,[]);
 }
});
test('source and caller domain pins fail closed; bool or noninteger is not an exact Python int cell',()=>{
 const {raw,request}=fixture(GOOD);
 assert.throws(()=>compileSource(request,Buffer.from(GOOD+'# drift')),/PYQUAL_SOURCE_IDENTITY_DRIFT/);
 for(const n of [true,1.5,Number.MAX_SAFE_INTEGER+1]){
  const r=clone(request);r.caller.values=[n];assert.throws(()=>compileSource(r,raw),/PYQUAL_CALLER_SCOPE_OR_INPUT_DOMAIN/);
 }
 const r=clone(request);r.caller.contract='LIVE_MODULE';assert.throws(()=>compileSource(r,raw),/PYQUAL_CALLER_SCOPE_OR_INPUT_DOMAIN/);
});
test('re-sealing omitted exception, forged normal result or source span cannot pass raw requalification',()=>{
 const {raw,request}=fixture(GOOD),p=single(request,raw);
 assert.equal(checkSingle(request,raw,p).checked,true);
 const omitted=clone(p);omitted.relation.rows=omitted.relation.rows.filter(x=>x.outcome.kind!=='RAISE');
 assert.throws(()=>checkSingle(request,raw,reseal(omitted)),/PYQUAL_RAW_RECEIPT_RESULT/);
 const promotion=clone(p);promotion.relation.rows.at(-1).outcome={kind:'RETURN',type:'int',value:0};
 assert.throws(()=>checkSingle(request,raw,reseal(promotion)),/PYQUAL_RAW_RECEIPT_RESULT/);
 const anchor=clone(p);anchor.relation.anchors.raise.start++;assert.throws(()=>checkSingle(request,raw,reseal(anchor)),/PYQUAL_RAW_RECEIPT_RESULT/);
 const roster=clone(p);roster.relation.controlCoverage.branches.pop();assert.throws(()=>checkSingle(request,raw,reseal(roster)),/PYQUAL_RAW_RECEIPT_RESULT/);
});
test('historical runner joins four actual returns and two actual raises; source-only cells stay distinct',()=>{
 const p=issue(),r=p.relations[0].relation,u=p.relations[1].relation;
 assert.equal(r.counts.returned,4);assert.equal(r.counts.raised,4);
 assert.deepEqual(r.rows.filter(x=>x.outcome.kind==='RAISE').map(x=>x.params.libraw_orientation),[-1,1,2,7]);
 assert.equal(p.historical.archivedReturns,4);assert.equal(p.historical.archivedRaises,2);
 assert.deepEqual(p.historical.rows.filter(x=>x.qualification==='CONDITIONAL_SOURCE_ONLY_NO_ARCHIVED_NATIVE_ROW').map(x=>x.input),[-1,7]);
 assert.ok(p.historical.rows.filter(x=>x.qualification==='CONDITIONAL_SOURCE_ONLY_NO_ARCHIVED_NATIVE_ROW').every(x=>x.evidence===null));
 assert.equal(u.status,'UNKNOWN');assert.equal(u.frontend.sourceRoster.completeness,'OPEN_NO_SEMANTIC_ROSTER');
 assert.ok(u.frontend.sourceRoster.syntaxSites.length>0&&u.frontend.sourceRoster.syntaxSites.every(s=>s.status==='OPEN_UNQUALIFIED_SYNTAX_ONLY'));
});
test('syntax or unavailable entry produces explicit unknown with no successor',()=>{
 for(const [s,name] of [['def bad(', 'bad'],['def good(): return 1\n','missing']]){
  const {raw,request}=fixture(s,[0],name),r=compileSource(request,raw);
  assert.equal(r.status,'UNKNOWN');assert.equal(r.rows[0].outcome,null);assert.equal(r.controlCoverage.kind,'OPEN_NO_COMPLETE_QUALIFICATION');
 }
});
test('frozen archive receipt rejects source/semantic pins, omitted native evidence and runtime promotion',()=>{
 const p=JSON.parse(readFileSync(ROOT+'/experiments/python-qualification/receipts/proof.json','utf8'));
 assert.equal(check(p).checked,true);
 const source=clone(p);source.sourcePins['experiments/compile/python/frontend.py']='0'.repeat(64);
 assert.throws(()=>check(reseal(source)),/PYQUAL_ARCHIVE_RECEIPT_SCOPE/);
 const history=clone(p);history.historical.rows=history.historical.rows.filter(x=>x.input!==1);
 assert.throws(()=>check(reseal(history)),/PYQUAL_ARCHIVE_RECEIPT_RESULT/);
 const runtime=clone(p);runtime.mayPromoteLive=true;assert.throws(()=>check(reseal(runtime)),/PYQUAL_ARCHIVE_RECEIPT_SCOPE/);
});

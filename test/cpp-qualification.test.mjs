import test from 'node:test';
import assert from 'node:assert/strict';
import {digest,sha,bytes,load,sourceBytes,AST_SHA} from '../src/cpp_qualification/admission.mjs';
import {inspect} from '../src/cpp_qualification/frontend.mjs';
import {compileSource,validate} from '../src/cpp_qualification/compile.mjs';
import {check,single,checkSingle} from '../src/cpp_qualification/certificate.mjs';
const prefix='experiments/cpp-qualification/';
const raw=sourceBytes(),D=load(raw),cases=JSON.parse(bytes(prefix+'request.json')).cases,proof=JSON.parse(bytes(prefix+'receipts/proof.json'));
const main=proof.relations[0].relation,full=cases[0].request;
const reseal=x=>{const {seal,...body}=x;return {...body,seal:digest(body)};};
const expectOpen=r=>{
 assert.equal(r.status,'UNKNOWN');assert.equal(r.outcome,null);assert.equal(r.after,null);assert.equal(r.exit,null);assert.equal(r.journal,null);
 assert.deepEqual(r.Rminus,[]);assert.equal(r.Rplus.kind,'OPEN');assert.equal(r.Rplus.carrierClosed,false);
};
test('six scoped source cells, two exact AST branches, all 252 historical rows, typed completion only',()=>{
 const c=check(proof);assert.equal(c.checked,true);assert.equal(c.liveRuntime,'UNKNOWN');assert.equal(c.mayPromoteLive,false);
 assert.deepEqual(main.counts,{qualified:6,returned:6,raised:0,unknown:0});
 assert.deepEqual(main.controlCoverage.branches.map(b=>b.pointRefs.length),[2,4]);
 assert.equal(Object.keys(main.anchors).length,15);assert.equal(main.locations.length,2);
 assert.equal(proof.historical.archivedObserved,252);assert.equal(proof.historical.archivedProjectedCells,6);
 assert.deepEqual(proof.historical.rows.map(r=>r.actualRows),[10,14,32,72,28,96]);
 assert.equal(proof.historical.newNativeInvocations,0);
 assert.deepEqual(main.rows.map(r=>r.outcome.value),[true,true,true,false,true,false]);
 for(const r of main.rows){
  assert.equal(r.exit.kind,'RETURN_TO_CALLER');assert.equal(r.exit.completedBoundary,true);
  assert.equal(r.Rminus[0],r.relationRef);assert.equal(r.Rplus.carrierClosed,true);
  assert.equal(r.before.readerCount,r.after.readerCount);assert.equal(r.liveRuntime,'UNKNOWN');
  assert.equal(r.journal.map(x=>x.access).join(','),r.before.readerCount===0?'READ,WRITE,READ,EXIT':'READ,READ,EXIT');
  if(r.before.readerCount===0)assert.equal(r.after.retiredNonempty,false);
 }
 const empty=main.rows[0].journal[1];
 assert.equal(empty.before,false);assert.equal(empty.after,false);assert.equal(empty.access,'WRITE');
 assert.equal(main.rows[0].priorRow.relationRef,D.oldResults[0].rows[0].relationRef);
});
test('exact pinned source spans and direct this fields; no process local IDs or complete external semantics',()=>{
 const a=main.anchors,text=k=>raw.subarray(a[k].start,a[k].end).toString();
 assert.equal(text('guard'),'readers_.load(std::memory_order_seq_cst) == 0');
 assert.equal(text('clear'),'retired_.clear()');assert.equal(text('return'),'return retired_.empty()');
 assert.equal(text('loadReceiver'),'readers_');assert.equal(text('clearReceiver'),'retired_');assert.equal(text('emptyReceiver'),'retired_');
 for(const v of Object.values(a))assert.equal(sha(raw.subarray(v.start,v.end)),v.sha256);
 assert.equal(main.semantic.parserConfig.astRawSHA,AST_SHA);
 assert.equal(main.semantic.parserConfig.externalLibraryBody,'NOT_IN_CAPTURED_DECLARATION_AST');
 assert.equal(main.semantic.parserConfig.genericLower.status,'UNKNOWN');
 assert.equal(main.frontend.externalLibraryAuthority,'AST_RECEIVER_BINDING_ONLY; EXTERNAL_METHOD_BODIES_NOT_IN_CAPTURE');
 assert.ok(!/0x[0-9a-f]{6,}/.test(JSON.stringify(main.frontend)));
});
test('narrow caller subset and outside finite carrier remain distinct; actual publish syntax does not grant semantic return',()=>{
 const partial=proof.relations[1].relation,publish=proof.relations[2].relation;
 assert.equal(partial.status,'PARTIAL_CONDITIONAL');assert.equal(partial.outerKind,'OPEN');
 expectOpen(partial.rows[1]);assert.equal(partial.controlCoverage.openPoints.length,1);
 assert.equal(partial.controlCoverage.branches[1].status,'NO_POINTS_IN_EXACT_DECLARED_DOMAIN_NOT_GLOBAL_UNREACHABILITY');
 assert.equal(publish.status,'UNKNOWN');expectOpen(publish.rows[0]);assert.equal(publish.locations,null);
 assert.equal(publish.frontend.sourceRoster.completeness,'OPEN_SYNTAX_ONLY_NO_SEMANTIC_ROSTER');
 assert.equal(publish.frontend.sourceRoster.branches.length,0);assert.equal(publish.frontend.sourceRoster.syntaxSites.length,12);
 assert.ok(publish.frontend.sourceRoster.syntaxSites.some(s=>s.kind==='CXXOperatorCallExpr'));
 const x=compileSource({...full,caller:{...full.caller,id:'single',points:[full.caller.points[1]]}},D);
 assert.equal(x.status,'QUALIFIED_CONDITIONAL');assert.equal(x.controlCoverage.branches.length,2);
 assert.equal(x.controlCoverage.branches[1].pointRefs.length,0);assert.equal(x.outsideCarrier,'OPEN_NOT_A_SOURCE_REJECT');
});
test('source and archived AST identity, caller malformed/duplicate/ownership parameter, source-only request validation',()=>{
 assert.throws(()=>single(full,Buffer.concat([raw,Buffer.from('\n')])),/CPPQUAL_ARCHIVED_SOURCE_DRIFT/);
 assert.throws(()=>single({...full,source:{...full.source,sha256:'0'.repeat(64)}},raw),/CPPQUAL_ARCHIVED_SOURCE_OR_AST_REQUIRED/);
 assert.throws(()=>single({...full,source:{...full.source,astSHA:'0'.repeat(64)}},raw),/CPPQUAL_ARCHIVED_SOURCE_OR_AST_REQUIRED/);
 assert.throws(()=>validate({...full,caller:{...full.caller,points:[full.caller.points[0],full.caller.points[0]]}}),/CPPQUAL_DUPLICATE_CALLER_POINT/);
 assert.throws(()=>validate({...full,caller:{...full.caller,points:[{before:{readerCount:-1,retiredNonempty:false},params:{}}]}}),/CPPQUAL_CALLER_POINT/);
 assert.throws(()=>validate({...full,caller:{...full.caller,points:[{before:{readerCount:0,retiredNonempty:false},params:{sessionSymbol:'A'}}]}}),/CPPQUAL_CALLER_PARAMETER/);
 const s=single(full,raw);assert.equal(checkSingle(full,raw,s).checked,true);
});
test('independent archived AST check rejects altered SeqCst, guard, field identity, additional edge/effect and cast',()=>{
 function clone(){
  const A={...D,ast:structuredClone(D.ast)};
  const root=A.ast[0],fn=root.inner.find(x=>x.name==='collectRetired'),body=fn.inner[0],if_=body.inner[0],ret=body.inner[1],
   guard=if_.inner[0],clear=if_.inner[1],load=guard.inner[0],zero=guard.inner[1],empty=ret.inner[0];
  return {A,root,fn,body,if_,guard,clear,load,zero,ret,empty};
 }
 const changes=[
  x=>x.load.inner[1].inner[0].referencedDecl.name='memory_order_relaxed',
  x=>x.zero.inner[0].value='1',
  x=>x.guard.opcode='!=',
  x=>x.clear.inner[0].inner[0].referencedMemberDecl=x.root.inner.find(y=>y.name==='current_').id,
  x=>x.empty.inner[0].inner[0].castKind='BitCast',
  x=>x.if_.hasElse=true,
  x=>x.body.inner.push(structuredClone(x.ret)),
  x=>x.clear.inner[0].name='pop_back',
  x=>x.load.range.begin.expansionLoc={offset:x.load.range.begin.offset},
  x=>x.fn.type.qualType='void ()',
 ];
 for(const mutate of changes){const x=clone();mutate(x);assert.throws(()=>inspect(x.A,'collectRetired'),/CPPQUAL_/);}
});
test('resealed semantic roster/effect/previous row/history/runtime/OPEN tamper refused',()=>{
 const changes=[
  c=>c.relations[0].relation.frontend.sourceRoster.branches.pop(),
  c=>c.relations[0].relation.controlCoverage.branches.pop(),
  c=>c.relations[0].relation.rows[0].journal.splice(1,1),
  c=>c.relations[0].relation.rows[0].journal.reverse(),
  c=>c.relations[0].relation.rows[1].after.retiredNonempty=true,
  c=>c.relations[0].relation.rows[3].outcome.value=true,
  c=>c.relations[0].relation.rows[3].outcome={kind:'RAISE',exception:{type:'std::exception'}},
  c=>c.relations[0].relation.rows[0].priorRow.relationRef='0'.repeat(64),
  c=>c.relations[0].relation.anchors.clear.start++,
  c=>c.relations[0].relation.semantic.parserConfig.astRawSHA='0'.repeat(64),
  c=>c.relations[1].relation.rows[1].Rplus.carrierClosed=true,
  c=>c.relations[2].relation.rows[0].outcome={kind:'RETURN',type:'bool',value:false},
  c=>c.historical.rows[0].actualRows++,
  c=>c.relations[0].relation.liveRuntime='PROVED',
  c=>c.liveRuntime='PROVED',
 ];
 for(const mutate of changes){const c=structuredClone(proof);mutate(c);assert.throws(()=>check(reseal(c)),/CPPQUAL_RECEIPT/);}
});

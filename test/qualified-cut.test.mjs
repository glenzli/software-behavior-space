import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,span,sha,digest} from '../src/qualified_cut/admission.mjs';
import {compileCut} from '../src/qualified_cut/compile.mjs';
import {check} from '../src/qualified_cut/certificate.mjs';

const proof=JSON.parse(readFileSync(join(ROOT,'experiments/qualified-cut/receipts/proof.json')));
const plan=id=>structuredClone(proof.plans.find(p=>p.action.id===id));
const result=id=>proof.results.find(r=>r.action.id===id);
const clone=structuredClone;
test('Wave exact six cells cover all 252 actual collect rows including explicit no-op clear',()=>{
 const w=result('collect-retired');
 assert.equal(w.lowerCount,6);assert.equal(w.domainCells,6);assert.equal(w.outsideCount,0);
 assert.equal(proof.comparison.wave.cellEvidence.reduce((n,e)=>n+e.count,0),252);
 const empty=w.rows.find(r=>r.before.readerCount===0&&!r.before.retiredNonempty);
 assert.deepEqual(empty.journal.map(e=>e.access),['READ','WRITE','READ','EXIT']);
 assert.equal(empty.journal[1].before,false);assert.equal(empty.journal[1].after,false);
 assert.equal(empty.outcome.value,true);
 assert.equal(w.rows.filter(r=>r.outcome.value===false).length,2);
 for(const row of w.rows){assert.deepEqual(row.Rminus,[row.relationRef]);assert.deepEqual(row.Rplus.rows,row.Rminus);}
 assert.equal(w.policyFiltered,false);assert.equal(w.journalAuthority,'DERIVED_FROM_QUALIFIED_SOURCE_IR_NOT_NATIVE_TRACE');
});
test('Rust source CAS control, concrete same-allocation slot, and failure return retained with no policy',()=>{
 const a=result('claim1'),b=result('claim2'),c=result('cancel-gate');
 assert.deepEqual([a.lowerCount,b.lowerCount,c.lowerCount],[3,2,3]);
 assert.equal(a.locations[0].locationRef,b.locations[0].locationRef);assert.equal(a.locations[0].locationRef,c.locations[0].locationRef);
 assert.notEqual(a.scopeRef,result('collect-retired').scopeRef);assert.notEqual(a.clockKind,result('collect-retired').clockKind);
 assert.equal(b.action.controlRequires.actionId,a.action.id);assert.equal(b.action.controlRequires.sameInvocation,true);
 const retry=a.rows.find(r=>r.before.lifecycle===1);
 assert.equal(retry.exit.kind,'CONTROL_CONTINUATION');assert.equal(retry.exit.next,'claim2');assert.equal(retry.journal[0].access,'READ');
 const outside=b.rows.find(r=>r.before.lifecycle===0);
 assert.equal(outside.status,'OUTSIDE_DECLARED_CUT');assert.equal(outside.after,null);assert.deepEqual(outside.Rminus,[]);
 assert.deepEqual(outside.Rplus,{kind:'NOT_ADMITTED_BY_THIS_SCOPE',notAReject:true});
 const success=c.rows.find(r=>r.before.lifecycle===0);
 assert.equal(success.exit.kind,'PREFIX_BOUNDARY');assert.equal(success.exit.next,'cancel-tail-UNKNOWN');
 assert.deepEqual(c.rows.filter(r=>r.outcome.value==='cancel_gate_lost').map(r=>r.exit.label),['early source return false','early source return false']);
 assert.equal(a.rows.find(r=>r.before.lifecycle===2).outcome.value,'TerminalAlreadyClaimed');
 assert.equal(a.policyFiltered,false);assert.equal(b.policyFiltered,false);assert.equal(c.policyFiltered,false);
});
test('unsupported cuts have open unbounded upper, not known empty relation or identity frame',()=>{
 for(const id of ['lookup','cancel-tail','publish-untranslated']){
  const p=result(id);assert.equal(p.status,'UNKNOWN');assert.equal(p.lowerCount,0);assert.equal(p.outerKind,'OPEN');
  assert.deepEqual(p.gap.Rminus,[]);assert.equal(p.gap.Rplus.kind,'OPEN');assert.equal(p.gap.Rplus.carrierClosed,false);
  assert.equal(p.rows.length,0);assert.equal(p.gap.after,null);assert.equal(p.gap.exit,null);assert.equal(p.gap.journal,null);
  assert.equal(p.composition,'NOT_QUALIFIED');assert.equal(p.mayPromoteLive,false);
 }
 const p=plan('cancel-tail');p.branches=[];assert.throws(()=>compileCut(p),/CUT_UNKNOWN_MUST_NOT_SUPPLY_SUCCESSOR/);
});
test('guard completeness, explicit effect frame, source order, and pre-read qualification reject bad cuts',()=>{
 const change=(f,re)=>{const p=plan('collect-retired');f(p);assert.throws(()=>compileCut(p),re);};
 change(p=>{p.branches[1].guard=['lit',true];},/CUT_GUARDS_NOT_DISJOINT_TOTAL/);
 change(p=>{p.branches[1].guard=['lit',false];},/CUT_GUARDS_NOT_DISJOINT_TOTAL/);
 change(p=>{p.branches[0].events.splice(1,1);},/CUT_EFFECT_UPDATE_COVERAGE/);
 change(p=>{[p.branches[0].events[0],p.branches[0].events[1]]=[p.branches[0].events[1],p.branches[0].events[0]];},/CUT_EVENT_SOURCE_ORDER/);
 change(p=>{const a=p.branches[0].events;[a[0],a[1]]=[a[1],a[0]];a[1].anchor=a[0].anchor;},/CUT_UNQUALIFIED_STATE_READ/);
 change(p=>{p.branches[0].events[0].slot='unbound';},/CUT_UNKNOWN_EFFECT_TARGET/);
 change(p=>{p.locations[1].selector=p.locations[0].selector;},/CUT_UNQUALIFIED_ALIAS/);
 change(p=>{p.branches[0].result=['unhandled-call'];},/表达式|运算|未知/);
});
test('typed action clock, actor, and same-invocation prior exit are not interchangeable',()=>{
 let p=plan('claim2');p.action.clockKind='SERIAL_METHOD_COMPLETION';assert.throws(()=>compileCut(p),/CUT_SCOPE_OR_CLOCK/);
 p=plan('claim2');p.action.actor='different actor';assert.throws(()=>compileCut(p),/CUT_SCOPE_OR_CLOCK/);
 p=plan('claim2');p.action.controlRequires.sameInvocation=false;assert.throws(()=>compileCut(p),/CUT_CONTROL_ENTRY/);
 p=plan('claim2');p.action.entryKind='METHOD_ENTRY';p.action.controlRequires={kind:'METHOD_ENTRY'};assert.throws(()=>compileCut(p),/CUT_UNQUALIFIED_CLOCK_ENTRY/);
 p=plan('collect-retired');const old=compileCut(p);p.scope.epoch='different epoch';const q=compileCut(p);
 assert.equal(old.sourceRef,q.sourceRef);assert.notEqual(old.scopeRef,q.scopeRef);assert.notEqual(old.locations[0].locationRef,q.locations[0].locationRef);
});
test('generic synthetic renamed scalar action compiles without language or application-specific logic',()=>{
 const raw=Buffer.from('bit slot; run { read; mutate; exit; }');
 const file='synthetic.txt',a=span(raw,file,0,8),outer=span(raw,file,10,raw.length),
   read=span(raw,file,16,20),mut=span(raw,file,22,28),exit=span(raw,file,30,34);
 const e=(access,slot,operation,anchor)=>({access,slot,operation,order:'synthetic order',anchor:anchor.ref});
 const scope={authority:'SYNTHETIC_TEST_ONLY',clock:'single declared method',clockKind:'SERIAL_METHOD_COMPLETION',actor:'test owner',actorKind:'CONTROL_OWNER',
   resource:'toy bit',epoch:'fixed',distinctLocations:true,assumptions:['explicit two-value domain'],exclusions:['not source or runtime evidence']};
 const returned={kind:'RETURN',label:'result',next:'caller'};
 const p={format:'sbs.qualified-local-cut/1',source:{language:'synthetic-test-only',files:{[file]:sha(raw)},evidenceRef:'toy'},scope,
  action:{id:'generic-test',entry:'call',entryKind:'METHOD_ENTRY',controlRequires:{kind:'METHOD_ENTRY'},actor:scope.actor,actorKind:scope.actorKind,clock:scope.clock,clockKind:scope.clockKind,anchor:outer.ref},
  anchors:[a,outer,read,mut,exit],status:'QUALIFIED',reason:null,params:[],state:[{name:'value',type:'bool'}],
  locations:[{slot:'value',selector:'bit',projection:'bool',anchor:a.ref}],precondition:['lit',true],resultType:'bool',resultProjection:'toy result',
  externalCoverage:'ONLY_DECLARED_CUT_LOCAL_EFFECTS',outsideReason:'outside toy domain',liveRuntime:'UNKNOWN',mayPromoteLive:false,
  branches:[{id:'write',guard:['var','value'],updates:{value:['lit',true]},result:['lit',true],exit:returned,
     events:[e('READ','value','load',read),e('WRITE','value','assign true',mut),e('EXIT',null,'return',exit)]},
    {id:'none',guard:['not',['var','value']],updates:{},result:['lit',false],exit:returned,
     events:[e('READ','value','load',read),e('EXIT',null,'return',exit)]}]};
 const r=compileCut(p);assert.equal(r.lowerCount,2);assert.deepEqual(r.rows.map(x=>x.outcome.value),[false,true]);assert.equal(r.rows[1].journal[1].before,true);assert.equal(r.rows[1].journal[1].after,true);
 const withParam=clone(p);withParam.action.id='generic-with-parameter';withParam.params=[{name:'requested',type:'bool'}];
 withParam.branches[0].guard=['var','requested'];withParam.branches[0].result=['var','value'];
 withParam.branches[1].guard=['not',['var','requested']];withParam.branches[1].result=['var','value'];
 const rp=compileCut(withParam);assert.equal(rp.lowerCount,4);assert.notEqual(rp.actionRef,r.actionRef);
 for(const row of rp.rows){assert.equal(row.after.value,row.params.requested||row.before.value);assert.equal(row.outcome.value,row.before.value);}
 const invalid=clone(withParam);invalid.params=[{name:'value',type:'bool'}];assert.throws(()=>compileCut(invalid),/CUT_PARAM_STATE_CONFLATION/);
 assert.throws(()=>span(Buffer.concat([raw.subarray(0,2),Buffer.from('x'),raw.subarray(3)]),file,0,8,{sha256:a.sha256}),/CUT_SPAN_DRIFT/);
});
test('resealed candidate cannot replace qualified source or turn unknown into exact upper',()=>{
 const bad=clone(proof),g=bad.results.find(r=>r.action.id==='cancel-tail');g.gap.Rplus={kind:'EXACT_PROJECTED',rows:[]};
 const {seal,...payload}=bad;bad.seal=digest(payload);assert.throws(()=>check(bad),/CUT_CERT_REPLAY/);
 const promote=clone(proof);promote.mayPromoteLive=true;assert.throws(()=>check(promote),/CUT_CERT_FORMAT/);
});

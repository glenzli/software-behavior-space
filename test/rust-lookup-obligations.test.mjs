import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,sha,digest} from '../src/qualified_cut/admission.mjs';
import {issue,check,PINS} from '../src/rust_lookup_obligations/certificate.mjs';

const path='experiments/rust-lookup-obligations/receipts/proof.json';
const proof=JSON.parse(readFileSync(join(ROOT,path),'utf8'));
const docket=JSON.parse(readFileSync(join(ROOT,'experiments/rust-lookup-obligations/archive/docket.json'),'utf8'));
const reseal=x=>{delete x.seal;x.seal=digest(x);return x;};
const mutate=(f,error=/RUSTLOOKUP_INTAKE_REPLAY_MISMATCH/)=>{
 const p=structuredClone(proof);f(p);assert.throws(()=>check(reseal(p)),error);
};

test('receipt rebinds independently pinned archived bytes; no new source relation or runtime authority',()=>{
 const r=check(proof);assert.deepEqual(issue(),proof);
 assert.equal(r.syntaxAnchors,22);assert.equal(r.docketAnchors,29);assert.equal(r.structuralSlots,22);
 assert.deepEqual(r.obligationCounts,{KNOWN_SYNTAX_ONLY:4,CONDITIONAL_RULE_ONLY:1,OPEN:21});
 assert.equal(r.providersDischarged,0);assert.equal(r.actualResponseCoverage,'OPEN');assert.equal(r.actualLookup,'OPEN');
 assert.equal(r.languageComplete,false);assert.equal(r.clockKind,'UNQUALIFIED');
 assert.equal(r.liveRuntime,'UNKNOWN');assert.equal(r.mayPromoteLive,false);
 assert.deepEqual(proof.relationBoundary.Rminus,[]);assert.deepEqual(proof.relationBoundary.Rplus,{kind:'OPEN',carrierClosed:false});
 for(const k of ['pointRef','newQualificationRef','after','exit','journal'])assert.equal(proof.relationBoundary[k],null);
});
test('old Stage42/48 lineage is exact; conditional CAS rows and clocks remain separate',()=>{
 for(const f of ['experiments/qualified-cut/receipts/proof.json','experiments/weak-cut/receipts/proof.json'])
  assert.equal(sha(readFileSync(join(ROOT,f))),PINS[f]);
 assert.equal(proof.oldLineage.oldQualifiedCASRows,8);
 assert.equal(proof.oldLineage.oldClockKind,'ATOMIC_MICROSTEP');
 assert.equal(proof.oldLineage.oldClockTransport,'NOT_QUALIFIED');
 assert.equal(proof.oldLineage.actualLookup,'OPEN');assert.equal(proof.oldLineage.actualCancelTail,'OPEN');
 for(const id of ['claim1','claim2','cancel-gate'])assert.equal(proof.oldLineage.references[id].status,'QUALIFIED_PROJECTED');
 for(const id of ['lookup','cancel-tail'])assert.equal(proof.oldLineage.references[id].outerKind,'OPEN');
});
test('syntax slot identities agree with docket, not a language-complete response roster',()=>{
 assert.deepEqual(proof.syntax.roster.rows.map(r=>[r.id,r.rosterKind]),docket.branchRoster.rows.map(r=>[r.id,r.rosterKind]));
 assert.deepEqual(proof.docket.branches.map(r=>[r.id,r.branchRef]),docket.branchRoster.rows.map(r=>[r.id,r.branchRef]));
 assert.ok(proof.syntax.roster.rows.every(r=>r.sourceTrace===null&&r.currentDisposition==='OPEN'));
 assert.equal(proof.syntax.roster.languageComplete,false);
 assert.equal(proof.docket.crossBinding.completeLanguageRoster,false);
 assert.equal(proof.docket.crossBinding.actualResponseCoverage,'OPEN');
 assert.equal(proof.docket.anchorLinks.filter(a=>a.kind==='EXACT').length,15);
 assert.equal(proof.docket.anchorLinks.filter(a=>a.kind!=='EXACT').length,7);
});
test('opaque tuple surface spans and local caller shape do not resolve type, identity, ownership or effects',()=>{
 const a=proof.syntax.anchors,ops=proof.syntax.tupleSurface;
 assert.deepEqual([a.opaqueTuple.start,a.opaqueTuple.end],[7984,8163]);
 assert.deepEqual(ops.map((o,i)=>[a['tupleOperand'+i].start,a['tupleOperand'+i].end]),[[8006,8030],[8052,8085],[8107,8144]]);
 assert.equal(new Set(ops.map(o=>o.lexicalClosureBinder)).size,1);
 for(const o of ops)for(const k of ['resolvedCalleeId','typedOperandRef','actualReturnType','semanticTargetProof'])assert.equal(o[k],null);
 assert.ok(a.claimLookup.end<a.claimCAS0.start&&a.claimLookup.end<a.claimCAS1.start&&a.cancelLookup.end<a.cancelCAS0.start);
 const by=new Map(docket.ports.map(p=>[p.id,p]));
 assert.ok(by.get('join.claim1').dependsOn.includes('wrapper.dropEffects'));
 assert.ok(by.get('cancel.tail').dependsOn.includes('handles.targetIdentity'));
 assert.ok(!by.get('join.cancelGate').dependsOn.includes('handles.targetIdentity'));
 const frame=docket.assumptionIntervals.find(i=>i.id==='locked-structure');
 assert.ok(frame.notProtected.includes('α.atomicValue'));assert.ok(!frame.protects.includes('α.atomicValue'));
 assert.equal(docket.tupleJoin.independentFieldProductAllowed,false);
 assert.equal(docket.tupleJoin.samePredecessorRequiredForAllOperands,true);
});
const negatives={
 omitted_independent_branch:p=>p.syntax.roster.rows.shift(),
 language_complete_claim:p=>p.syntax.roster.languageComplete=true,
 typed_def_id:p=>{p.syntax.tupleSurface[0].resolvedCalleeId='fabricated';p.syntax.tupleSurface[0].typedOperandRef='fabricated';},
 wrong_tuple_operand_order:p=>[p.syntax.tupleSurface[0],p.syntax.tupleSurface[1]]=[p.syntax.tupleSurface[1],p.syntax.tupleSurface[0]],
 wrong_entry_binder:p=>p.syntax.tupleSurface[2].lexicalClosureBinder='other-row',
 numeric_token_as_target:p=>p.syntax.tupleSurface[1].semanticTargetProof='token-implies-target',
 wrong_span:p=>p.syntax.tupleSurface[0].surfaceAnchor=p.syntax.anchors.zeroGuard.ref,
 wrong_source:p=>p.syntax.sourceRef='0'.repeat(64),
 fake_clock:p=>p.syntax.scope.clockKind='ATOMIC_MICROSTEP',
 fake_lower_row:p=>{p.relationBoundary.newActualRows=1;p.relationBoundary.Rminus=['fake'];},
 fake_qualification:p=>p.relationBoundary.newQualificationRef='syntax-is-semantics',
 fake_point:p=>p.relationBoundary.pointRef='fabricated-point',
 fake_closed_upper:p=>p.relationBoundary.Rplus={kind:'EXACT',carrierClosed:true},
 fake_exit:p=>{p.relationBoundary.exit='RETURN';p.relationBoundary.after={};p.relationBoundary.journal=[];},
 omission_of_docket_port:p=>p.docket.ports.pop(),
 candidate_discharges_clone:p=>p.docket.ports.find(r=>r.id==='arc.cloneOwner').status='KNOWN_TYPED',
 candidate_discharges_branch:p=>p.docket.branches.find(r=>r.id==='lookup.tuple.opaque').currentDisposition='MAPPED',
 candidate_completes_response_roster:p=>p.docket.crossBinding.actualResponseCoverage='COMPLETE',
 fake_certificate_anchor_link:p=>p.docket.anchorLinks[0].kind='SYNTAX_CONTAINS_DOCKET',
 old_clock_transport:p=>p.oldLineage.oldClockTransport='QUALIFIED',
 omitted_assumption:p=>p.docket.assumptionRefs.shift(),
 forged_conditional_source:p=>p.docket.priorResearch.status='ACTUAL_TRACE_PROOF',
};
for(const [name,f] of Object.entries(negatives))test('reject resealed '+name,()=>{
 // Recompute the nested syntax hash too: distinction from accidental checksum failure.
 mutate(p=>{f(p);delete p.syntax.syntaxRef;p.syntax.syntaxRef=digest(p.syntax);});
});
test('reject re-sealed evidence/tool/scope pins',()=>{
 for(const f of [p=>p.inputs['experiments/weak-cut/receipts/proof.json']='0'.repeat(64),
  p=>p.tools['src/rust_lookup_obligations/syntax.mjs']='0'.repeat(64),
  p=>p.mayPromoteLive=true])mutate(f,/RUSTLOOKUP_RECEIPT_SCOPE/);
});
test('reject bad outer seal',()=>{
 const p=structuredClone(proof);p.docket.crossBinding.providersDischarged=21;
 assert.throws(()=>check(p),/RUSTLOOKUP_RECEIPT_SEAL/);
});

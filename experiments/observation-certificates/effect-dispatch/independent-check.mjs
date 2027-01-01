import assert from 'node:assert/strict';
import {digest,recognitionAuthority} from './recognize-effects.mjs';
export const schemas={
 slot:'mutex-optional-consume-fixed-epoch/1',
 cas:'atomic-monotone-terminal-claim-lineage/1',
 cpp:'serialized-generation-token-status-epoch/1'
};
export const scopes=Object.freeze({
 [schemas.slot]:{sameActualResource:true,oneGrantEpoch:true,noRegrant:true,noOutsideWrites:true,execution:'lexical-native-mutex',primitiveSemantics:'std-mutex-option',identity:'current-numeric-ticket',hiddenIdentityQualified:false,downstreamBridge:null},
 [schemas.cas]:{sameActualResource:true,oneGrantEpoch:true,noRegrant:true,noOutsideWrites:true,execution:'native-strong-cas-lineage',primitiveSemantics:'std-atomic-coherence',identity:'actual-allocation-not-token',hiddenIdentityQualified:false,downstreamBridge:null},
 [schemas.cpp]:{sameActualResource:true,oneGrantEpoch:true,noRegrant:true,noOutsideWrites:true,execution:'serialized-owner',primitiveSemantics:'cxx-optional-short-circuit-max',identity:'current-numeric-pair',hiddenIdentityQualified:false,downstreamBridge:null}
});
for(const s of Object.values(scopes))Object.freeze(s);
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const cell=x=>JSON.stringify(x);
function product(dimensions){
 let out=[{}];for(const [name,values] of Object.entries(dimensions))out=out.flatMap(a=>values.map(v=>({...a,[name]:v})));return out;
}
function partition(q){
 const s=q.schema;
 if(s===schemas.slot){
  assert.deepEqual(q.domain,{occupancy:['none','present'],comparison:['same','different'],lock:['normal','poison']});
  return product(q.domain);
 }
 if(s===schemas.cas){
  assert.deepEqual(q.domain,{states:['active','cancelled','terminal'],steps:['cancel','claim1','claim2']});
  return product({stage:q.domain.steps,before:q.domain.states});
 }
 if(s===schemas.cpp){
  const phases=q.domain.phaseClass;
  assert(Array.isArray(phases)&&phases.length===256&&phases.every(p=>q.domain.phaseClasses.includes(p)));
  assert.deepEqual(q.domain.phaseClasses,['invalid','nonterminal','terminal-ready','terminal-other']);
  assert.deepEqual(q.domain.progressOrder,['less','equal','greater']);
  assert.equal(phases.filter(p=>p!=='invalid').length,q.roles.validPhaseCount);
  assert.equal(phases.filter(p=>p.startsWith('terminal')).length,q.roles.terminalPhaseCount);
  const bits=[false,true],common={active:bits,present:bits,genEq:bits,tokenEq:bits};
  return [...product({action:['status'],...common,phase:q.domain.phaseClasses}),...product({action:['fail'],...common})];
 }
 throw Error('unregistered effect semantic');
}
function certificateRows(q){
 assert.equal(q.status,'RECOGNIZED_CONDITIONAL');
 const rows=q.transition_or_fact_receipt.rows;
 const expected=partition(q);
 assert.equal(rows.length,expected.length,'partition missing rows');
 const map=new Map(rows.map(r=>[cell(r.pre),r]));
 assert.equal(map.size,expected.length,'duplicate semantic row');
 for(const p of expected)assert(map.has(cell(p)),'missing semantic cell');
 return rows;
}
const result=(id,status,reason,witness=null)=>({id,status,reason,witness});
export function verifySemantic(q,scope){
 const authority=recognitionAuthority(q);
 if(!authority)return {recognition:'INVALID',proofs:[result('source-replay-bound-semantic','UNKNOWN','modified or unminted semantic receipt; replay trusted source and recognition')]};
 if(q.status==='UNKNOWN')return {recognition:'UNKNOWN',proofs:[result('supported-effect-schema','UNKNOWN',q.reason)]};
 let rows;
 try{rows=certificateRows(q)}catch(e){return {recognition:'INVALID',proofs:[result('closed-transition-domain','UNKNOWN',e.message)]}}
 const expectedScope=scopes[q.schema],exactScope=eq(scope,expectedScope);
 const sourceProven=authority.kind==='PINNED_SOURCE_REPLAY_PASS';
 const proofs=[];
 // Conditional theorem on the semantics. Source authority and scope remain
 // independent premises, not inferred from the conclusion or local names.
 function decision(id,valid,why,witness=null){
  if(!exactScope){proofs.push(result(id,'UNKNOWN','independently declared scope differs; requalify instead of scope widening'));return;}
  if(!sourceProven){proofs.push(result(id,'BOUNDED','semantic-only model without replayed source/AST authority: '+why,valid?null:witness));return;}
  proofs.push(result(id,valid?'PROVED_CONDITIONAL':'REFUTED',why,valid?null:witness));
 }
 const unreachable=rows.filter(r=>r.unreachable);
 const legal=rows.filter(r=>!r.unreachable);
 const invalidCredit=legal.find(r=>![0,1].includes(r.beforeCredit)||![0,1].includes(r.afterCredit)||
   ![0,1].includes(r.consumption)||r.beforeCredit!==r.afterCredit+r.consumption);
 if(q.schema===schemas.cas){
  assert.deepEqual(unreachable.map(r=>r.pre),[{stage:'claim2',before:'active'}]);
  const order={active:0,cancelled:1,terminal:2};
  const nonmonotone=legal.find(r=>order[r.post.state]<order[r.pre.before]);
  const badPhase=legal.find(r=>r.post.next==='claim2'&&(r.post.state!=='cancelled'||r.consumption!==0));
  const noConditionalReachability=nonmonotone||badPhase;
  decision('fixed-epoch-linear-consumption',!invalidCredit&&!noConditionalReachability,
    'Every admitted microstep preserves initial credit; strong CAS failure is observation only. Conditional excluded claim2/ACTIVE follows monotone same-object coherence.',
    invalidCredit??noConditionalReachability??null);
  const badCancel=legal.find(r=>(r.pre.stage==='cancel'&&r.pre.before==='active'&&(r.effect!=='cancel_gate_won'||r.post.state!=='cancelled'||r.consumption!==0))||
    (r.pre.before!=='active'&&r.effect==='completed')||order[r.post.state]<order[r.pre.before]);
  decision('prior-cancellation-no-completed-claim',!badCancel,'After successful cancellation CAS, monotonic state prevents future active-source Completed on same object.',badCancel);
 }else{
  assert.equal(unreachable.length,0);
  decision('fixed-epoch-linear-consumption',!invalidCredit,
    'All complete legal local classes satisfy creditBefore = creditAfter + (success consumption); initial presence 0/1 and no regrant imply bound for arbitrary finite histories.',invalidCredit);
 }
 if(q.schema===schemas.slot){
  const bad=legal.find(r=>(r.effect==='success_take')!==(r.pre.lock==='normal'&&r.pre.occupancy==='present'&&r.pre.comparison==='same'));
  const wrongFrame=legal.find(r=>r.effect==='reject'&&r.write);
  decision('current-numeric-ticket-admission',!bad,'Successful take iff normal lock, present slot and equality of current numeric ticket.',bad);
  decision('actual-rejection-store-frame',!wrongFrame,'Actual rejected branches have no slot write.',wrongFrame);
 }else if(q.schema===schemas.cpp){
  const bad=legal.find(r=>{
   const p=r.pre,should=p.active&&p.present&&p.genEq&&p.tokenEq&&(p.action==='fail'||p.phase!=='invalid');
   return should!==r.write;
  });
  const expectedStaleBad=legal.find(r=>{
   const p=r.pre,should=p.active&&p.present&&p.genEq&&p.tokenEq&&(p.action==='fail'||p.phase!=='invalid');
   return !should&&r.write;
  });
  const wrongFrame=legal.find(r=>!r.write&&(r.beforeCredit!==r.afterCredit||r.progress!=='same'||r.sticky!=='same'||r.ready!=='same'));
  const badProgress=legal.find(r=>r.pre.action==='status'&&r.write&&(r.progress!=='max'||r.sticky!=='or'||
    r.ready!==(r.pre.phase==='terminal-ready'?'true':'same')));
  decision('current-numeric-generation-ticket-admission',!bad,'Actual guarded status/fail iff current numeric pair, occupancy, active (and valid phase for status).',bad);
  decision('intended-stale-full-frame',!expectedStaleBad&&!wrongFrame,'Declared numeric-mismatch/no-job/inactive/invalid-phase rejection preserves all scoped state fields.',expectedStaleBad??wrongFrame);
  decision('actual-rejection-full-frame',!wrongFrame,'For actual rejected branches, structure shows no write and unchanged progress/cancel/ready.',wrongFrame);
  decision('accepted-progress-sticky',!badProgress,'Actual accepted status performs typed u16 max, sticky OR and Ready-only flag; frame for fail/rejected. No cross-epoch monotonicity.',badProgress);
 }
 proofs.push(result('hidden-cross-epoch-identity','UNKNOWN','No source proof of homogeneous freshness in observation fibers across reuse/wrap/reset or owner changes.'));
 proofs.push(result('downstream-external-effect','UNKNOWN','No causal bridge to actual FFI/native stop/commit/publication/materialization/cleanup receipt.'));
 proofs.push(result('progress-fairness-global-schedule','UNKNOWN','Conditional local theorem does not certify global scheduler, arbitrary concurrency or progress.'));
 return {recognition:'RECOGNIZED_CONDITIONAL',sourceAuthority:q.sourceAuthority,scopeRef:digest(scope),domainCells:rows.length,legalCells:legal.length,proofs};
}
// Independent verifier rejects any altered result/certificate when rederived
// from the same trusted semantic input and requested scope.
export function verifyProofReceipt(q,scope,receipt){
 try{return eq(verifySemantic(q,scope),receipt)}catch{return false}
}

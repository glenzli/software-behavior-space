// Rebind only the Rust subset of the already accepted Stage42 archive.
// No application/native probe, source compiler, current lookup, or Wave replay.
import {readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,PINS as CUT_PINS,verifyPins,sha,digest,same,need,RUST,pinned} from '../qualified_cut/admission.mjs';
import {rust} from '../qualified_cut/frontends.mjs';
import {compileCut} from '../qualified_cut/compile.mjs';

const CUT='experiments/qualified-cut/receipts/proof.json';
export const PINS={...CUT_PINS,[CUT]:'bbc33f4b4c54812491781414166e4b225496a653cbbe0c1f0b8da34c0ab1e025'};
const CUT_SEAL='af43e8cb0969c4e83c7b9e1a07e229815df74aed28b77adf2a003c72583d07a1';
export function file(name,limit=8388608){
 const p=join(ROOT,name),st=statSync(p);need(st.isFile()&&st.size<=limit,'WEAK_ARCHIVE_LIMIT');return readFileSync(p);
}
export function load(){
 verifyPins();const raw=file(CUT);need(sha(raw)===PINS[CUT],'WEAK_STAGE42_PIN');
 const doc=JSON.parse(raw),{seal,...body}=doc;
 need(seal===CUT_SEAL&&seal===digest(body)&&same(doc.inputs,CUT_PINS)&&doc.liveRuntime==='UNKNOWN'&&doc.mayPromoteLive===false,'WEAK_STAGE42_SCOPE');
 for(const [k,h] of Object.entries(doc.tools))need(sha(file(k))===h,'WEAK_STAGE42_TOOL_DRIFT');
 const src=rust(),plans=src.plans,results=plans.map(compileCut);
 const old=Object.fromEntries(doc.results.map(x=>[x.action.id,x]));
 const oldPlans=Object.fromEntries(doc.plans.map(x=>[x.action.id,x]));
 need(same(src.coverage,doc.coverage.rust)&&plans.every(p=>same(p,oldPlans[p.action.id]))&&results.every(r=>same(r,old[r.action.id])),
      'WEAK_RUST_CUT_REISSUE');
 const binding=results[0].locations[0];
 const rows={},expected=JSON.parse(pinned(RUST+'/typed-cas-ledger.json')),q=JSON.parse(pinned(RUST+'/portable-qualification-result.json'));
 const ledger=JSON.parse(pinned(RUST+'/evidence.json'));
 need(expected.subject.resource.symbol==='α'&&expected.subject.epoch.symbol==='ε'&&expected.retry.phase2Condition==='same α remains monotone C or T'&&
      expected.claim.countUpper===1&&expected.claim.progressClaim===null&&q.fullApplication==='UNKNOWN'&&q.original.reachableStates===31&&q.original.edges===66&&q.original.phase2Interleaving===true,
      'WEAK_OLD_LEDGER_SCOPE');
 for(const r of results.slice(0,3)){
  need(r.authority==='ARCHIVED_CONDITIONAL_LOCAL_MICROSTEP'&&r.clockKind==='ATOMIC_MICROSTEP'&&r.actorKind==='INVOCATION_PHASE'&&r.policyFiltered===false&&
       same(r.locations[0],binding)&&r.scopeRef===results[0].scopeRef&&r.sourceRef===results[0].sourceRef,'WEAK_ATOMIC_IDENTITY');
  for(const x of r.rows){
   const key=r.action.id+':'+x.before.lifecycle;
   if(x.status==='OUTSIDE_DECLARED_CUT'){
    need(key==='claim2:0'&&x.after===null&&x.Rminus.length===0&&x.Rplus.notAReject===true,'WEAK_OUTSIDE_NOT_REJECT');continue;
   }
   need(x.status==='QUALIFIED_PROJECTED_EXACT'&&x.Rplus.onlyUnderScope===true&&x.Rminus.length===1&&
        x.Rminus[0]===x.relationRef&&x.journal.length===2&&x.journal[1].access==='EXIT'&&
        x.scopeRef===r.scopeRef&&x.actionRef===r.actionRef&&x.journal[0].locationRef===binding.locationRef,'WEAK_QUALIFIED_ROW');
   const pre=x.before.lifecycle,post=x.after.lifecycle,j=x.journal[0],won=pre!==post;
   need(pre<=post&&j.observed===pre&&j.access===(won?'RMW':'READ')&&j.order===(won?'AcqRel':'Acquire'),'WEAK_CAS_MONOTONE');
   const increment=Number(won&&post===2&&r.action.id!=='cancel-gate');
   need(increment+Number(post!==2)===Number(pre!==2),'WEAK_TERMINAL_CREDIT_ROW');
   rows[key]={key,action:r.action.id,pre,post,increment,rowRef:x.relationRef,actionRef:r.actionRef,
      result:x.outcome.value,exit:x.exit.kind,next:x.exit.next,journal:x.journal,journalRef:digest(x.journal)};
  }
 }
 need(Object.keys(rows).length===8&&same(results[1].action.controlRequires,{kind:'PRIOR_SCOPED_EXIT',actionId:'claim1',result:'observed_cancelled',sameResource:true,sameInvocation:true})&&
      rows['claim1:1'].exit==='CONTROL_CONTINUATION'&&rows['claim1:1'].next==='claim2'&&rows['cancel-gate:0'].exit==='PREFIX_BOUNDARY',
      'WEAK_CONTROL_ROWS');
 const gaps={};
 for(const k of ['lookup','cancel-tail','publish-untranslated']){
  const r=old[k];need(r.status==='UNKNOWN'&&r.lowerCount===0&&r.gap.Rplus.kind==='OPEN'&&!r.gap.Rplus.carrierClosed&&r.gap.after===null&&r.gap.journal===null,'WEAK_OPEN_NOT_COMPLETION');
  gaps[k]={cutRef:r.cutRef,clockKind:r.clockKind,Rplus:r.gap.Rplus,completedMethodWitnessLower:[],actualMethodCompletion:'UNKNOWN'};
 }
 need(old['collect-retired'].clockKind==='SERIAL_METHOD_COMPLETION'&&old['collect-retired'].sourceRef!==results[0].sourceRef,'WEAK_CROSS_CLOCK');
 const rawRust=pinned(RUST+'/registry.rs');let anchors=0;
 for(const p of plans)for(const a of p.anchors){need(a.sourceSHA===PINS[RUST+'/registry.rs']&&sha(rawRust.subarray(a.start,a.end))===a.sha256,'WEAK_SOURCE_SPAN');anchors++;}
 need(anchors===22,'WEAK_RUST_ANCHOR_COUNT');
 const scope={authority:'ARCHIVED_CONDITIONAL_LOCAL_RESULT_PREFIX_LANGUAGE_ONLY',sourceRef:results[0].sourceRef,sourceSHA:PINS[RUST+'/registry.rs'],
      cutSeal:CUT_SEAL,scopeRef:results[0].scopeRef,qualificationRef:results[0].qualificationRef,locationRef:binding.locationRef,
      resourceOccurrence:'declared single allocation α',lineageOccurrence:'declared fixed entry lineage ε',locationIdentity:binding.identity,
      lookup:'independently qualified lookup assumed at entry for each fixed invocation; actual lookup OPEN',
      interference:'only admitted old same-allocation monotone CAS steps; no reset, outside writer or unqualified tail interference assumed in model',
      scheduler:'DECLARED_MODEL_ENVIRONMENT_SELECTED_PHASE',nClaims:2,nGates:2,newInvocations:false,
      microClock:'one admitted own atomic CAS step',visibleClock:'one selected local result or gate prefix, not completed method',
      observer:'invocation-labelled results including exit kind, projected lifecycle, pending selections and terminal credit/sticky bad',
      requestKind:'VISIBLE_PREFIX_LANGUAGE_EXISTENTIAL',actualMethodCompletion:'UNKNOWN',actualTiming:'UNKNOWN',liveRuntime:'UNKNOWN',mayPromoteLive:false};
 return {scope,rows,gaps,anchors,oldGraph:q.original,assumptionBoundary:ledger.assumptionBoundary,
   incompatibleWave:{clockKind:old['collect-retired'].clockKind,scopeRef:old['collect-retired'].scopeRef,sourceRef:old['collect-retired'].sourceRef,
     noCrossCutBridge:true}};
}

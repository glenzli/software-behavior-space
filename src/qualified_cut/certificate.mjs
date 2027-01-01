import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,PINS,verifyPins,sha,digest,same,need} from './admission.mjs';
import {wave,rust} from './frontends.mjs';
import {compileCut} from './compile.mjs';

const FORMAT='sbs.qualified-cut-certificate/1';
function tools(){
 const names=['admission.mjs','frontends.mjs','compile.mjs','certificate.mjs'].map(f=>'src/qualified_cut/'+f).concat('scripts/qualified_cut.mjs');
 return Object.fromEntries(names.map(f=>[f,sha(readFileSync(join(ROOT,f)))]));
}
function waveCheck(data,relation){
 need(relation.lowerCount===6&&relation.domainCells===6&&relation.outsideCount===0,'CUT_WAVE_CELLS');
 const by=new Map(data.expectations.map(e=>[digest(e.record.before),e]));
 for(const r of relation.rows){
  const e=by.get(digest(r.before));
  need(e&&same({before:r.before,after:r.after,value:r.outcome.value},e.record),'CUT_WAVE_ARCHIVED_VALUE');
  need(r.journal.map(e=>e.access).join(',')===(r.before.readerCount===0?'READ,WRITE,READ,EXIT':'READ,READ,EXIT'),'CUT_WAVE_ORDER');
  // Even an empty old vector receives clear() in the zero-reader branch.
  if(r.before.readerCount===0)need(r.journal[1].after===false,'CUT_WAVE_CLEAR');
  by.delete(digest(r.before));
 }
 need(by.size===0,'CUT_WAVE_PROJECTED_COVERAGE');
 return {actualRows:data.coverage.actualCollectRows,cellEvidence:data.expectations};
}
function rustCheck(data,results){
 const expectedLabels=['ACTIVE','CANCELLED','TERMINAL_CLAIMED'];
 const map=new Map(results.flatMap(r=>r.rows.map(row=>[r.action.id+':'+row.before.lifecycle,row])));
 let known=0,outside=0;
 for(const e of data.expectations){
  const action=e.phase==='cancel'?'cancel-gate':e.phase;
  const row=map.get(action+':'+expectedLabels.indexOf(e.before));need(row,'CUT_RUST_MICROCELL');
  if(e.availability!=='LEGAL'){
   need(row.status==='OUTSIDE_DECLARED_CUT'&&row.after===null&&row.Rminus.length===0&&row.Rplus.kind==='NOT_ADMITTED_BY_THIS_SCOPE','CUT_RUST_PHASE2_ACTIVE');
   outside++;continue;
  }
  need(row.status==='QUALIFIED_PROJECTED_EXACT'&&row.outcome.value===e.result&&row.after.lifecycle===expectedLabels.indexOf(e.after),
      'CUT_RUST_ARCHIVED_MICROCELL');
  const won=row.journal[0].access==='RMW',credit=Number(won&&action!=='cancel-gate'&&row.after.lifecycle===2);
  need(won===(e.before!==e.after)&&credit===e.terminalIncrement,'CUT_RUST_CAS_EFFECT');
  need(row.journal[0].order===(won?'AcqRel':'Acquire'),'CUT_RUST_ORDER');
  if(e.next==='claim2')need(row.exit.kind==='CONTROL_CONTINUATION'&&row.exit.next==='claim2','CUT_RUST_RETRY_CONTROL');
  else if(action==='cancel-gate'&&won)need(row.exit.kind==='PREFIX_BOUNDARY'&&row.exit.next==='cancel-tail-UNKNOWN','CUT_RUST_UNKNOWN_TAIL');
  else need(row.exit.kind==='RETURN','CUT_RUST_RETURN_CONTROL');
  known++;
 }
 need(known===8&&outside===1&&map.size===9,'CUT_RUST_DOMAIN');
 const refs=results.map(r=>r.locations[0].locationRef);
 need(results[1].action.controlRequires.actionId===results[0].action.id&&results[1].action.controlRequires.result==='observed_cancelled'&&results[1].action.controlRequires.sameResource&&results[1].action.controlRequires.sameInvocation,'CUT_RUST_CONTROL_BINDING');
 need(new Set(refs).size===1&&new Set(results.map(r=>r.scopeRef)).size===1&&new Set(results.map(r=>r.actionRef)).size===3,'CUT_RUST_IDENTITY');
 return {knownMicrocells:known,conditionalOutside:outside,sameAtomicLocationRef:refs[0],
   comparisonScope:'old admitted projected microcells; prior native receipt pinned, not new native observations'};
}
export function issue(){
 verifyPins();const t=tools(),w=wave(),r=rust(),plans=[...w.plans,...r.plans],results=plans.map(compileCut);
 const by=Object.fromEntries(results.map(x=>[x.action.id,x]));
 need(Object.keys(by).length===7&&by['collect-retired'].scopeRef!==by.claim1.scopeRef&&
      by['collect-retired'].clock!==by.claim1.clock,'CUT_CLOCK_CONFLATION');
 const a=waveCheck(w,by['collect-retired']),b=rustCheck(r,[by.claim1,by.claim2,by['cancel-gate']]);
 for(const k of ['publish-untranslated','cancel-tail','lookup']){
  const q=by[k];need(q.status==='UNKNOWN'&&q.lowerCount===0&&q.gap.Rplus.kind==='OPEN'&&!q.gap.Rplus.carrierClosed&&q.gap.after===null&&q.gap.journal===null,'CUT_FALSE_UNKNOWN');
 }
 need(same(tools(),t),'CUT_TOOL_DRIFT');
 const payload={format:FORMAT,inputs:PINS,tools:t,plans,results,comparison:{wave:a,rust:b},
   coverage:{wave:w.coverage,rust:r.coverage},liveRuntime:'UNKNOWN',mayPromoteLive:false,
   basis:'unfiltered exact scoped projection, unsupported upper relation OPEN; no policy or compositional claim'};
 return {...payload,seal:digest(payload)};
}
export function check(candidate){
 need(candidate?.format===FORMAT&&candidate.liveRuntime==='UNKNOWN'&&candidate.mayPromoteLive===false,'CUT_CERT_FORMAT');
 need(same(candidate.inputs,PINS)&&same(candidate.tools,tools()),'CUT_CERT_PINS');
 const {seal,...payload}=candidate;need(seal===digest(payload),'CUT_CERT_SEAL');
 const expected=issue();need(same(candidate,expected),'CUT_CERT_REPLAY');
 return summary(expected);
}
export function summary(p){
 return {checked:true,seal:p.seal,liveRuntime:'UNKNOWN',mayPromoteLive:false,
   coverage:p.coverage,comparison:p.comparison,
   knownRows:p.results.reduce((n,r)=>n+r.lowerCount,0),conditionalOutside:p.results.reduce((n,r)=>n+(r.outsideCount??0),0),
   unknownCuts:p.results.filter(r=>r.status==='UNKNOWN').length,
   actions:p.results.map((r,i)=>({id:r.action.id,language:p.plans[i].source.language,scopeRef:r.scopeRef,sourceRef:r.sourceRef,
     qualificationRef:r.qualificationRef,clock:r.clock,clockKind:r.clockKind,actorKind:r.actorKind,actorRef:r.actorRef,actionRef:r.actionRef,status:r.status,lowerCount:r.lowerCount,
     sourceAnchors:p.plans[i].anchors.length,outerKind:r.outerKind,relationRef:digest(r),outsideCount:r.outsideCount??0,
     ...(r.gap?{gap:r.gap}:{})}))};
}

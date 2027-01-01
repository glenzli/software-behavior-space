// Bind the prior Stage15 isolated native archive to the new independently
// qualified raw call relation. Native code is not run here.
import {pinned,PINS,ARCHIVE_PINS,sha,digest,eq,need} from './admission.mjs';
const base='experiments/compile/evidence/';
const rev='6f740969ae0c6188e6845a9d62995f7890981669';
const choose=(xs,id)=>{const got=xs.filter(x=>x.id===id);need(got.length===1,'TSQUAL_ARCHIVE_CASE');return got[0];};
const version=xs=>{const r=xs.filter(x=>x.revision===rev);need(r.length===1,'TSQUAL_ARCHIVE_REVISION');return r[0];};
function sealed(doc,kind,expected){
 const {seal,...body}=doc;need(doc.format==='sbs.compile.'+kind+'/1'&&seal===digest(body)&&seal===expected,'TSQUAL_ARCHIVE_SEAL');
}
export function loadHistory(){
 for(const p of Object.keys(ARCHIVE_PINS))pinned(p,ARCHIVE_PINS);
 const freeze=JSON.parse(pinned(base+'freeze.json')),plan=JSON.parse(pinned(base+'plan.json')),
  run=JSON.parse(pinned(base+'run.json')),audit=JSON.parse(pinned(base+'audit.json'));
 sealed(freeze,'freeze','8ded9c794cb16ea63388a6fabade9344ded6fce980184da766ac8266472939ff');
 sealed(plan,'plan','af4a3fd199beaa001d2dc2ea6f3ad05e8ef6f07fb39cb3b6618f13f9d71006ee');
 sealed(run,'run','720e960405644ed4f3b19af1fbf25464d714bf864e22066f521a0a1620fbf9e1');
 sealed(audit,'audit','0ee40eaac4e14df7af2da842d9e892edf6eda2ea35a53cfb2ceaac0a2b5c56e9');
 sealed(audit.replay,'run','b8cfb9c9e09c4bda53692c835401a456fd007474891f9282950faf552bb4b519');
 need(plan.freeze===freeze.seal&&run.plan===plan.seal&&audit.plan===plan.seal&&audit.run===run.seal&&audit.replay.plan===plan.seal,
  'TSQUAL_ARCHIVE_CHAIN');
 for(const f of ['experiments/compile/ts/adapter.mjs','src/compile/ir.mjs','src/transfer/challenge.mjs'])
  need(freeze.program[f]===PINS[f]&&sha(pinned(f,PINS))===PINS[f],'TSQUAL_FROZEN_SEMANTIC_TOOL');
 const source=pinned('experiments/typescript-qualification/archive/tools.ts.txt'),sourceSHA=sha(source),file='src/ui/tools.ts';
 const case_=choose(plan.cases,'paint_expanded'),old=version(case_.revisions),first=version(choose(run.cases,case_.id).revisions),
  cold=version(choose(audit.replay.cases,case_.id).revisions),coldPlan=version(choose(audit.cold,case_.id).revisions);
 need(case_.repo==='paint'&&case_.frontend==='ts'&&case_.file===file&&case_.entry==='isSelectionTool'&&old.extraction.ok===true&&
  eq(old.extraction,coldPlan.extraction)&&old.extraction.sources.length===4&&
  old.extraction.sources.every(a=>a.file===file&&a.sha256===sourceSHA&&a.blob===old.sourceBindings[file].blob)&&
  old.sourceBindings[file].sha256===sourceSHA,'TSQUAL_OLD_SELECTION_SOURCE');
 const name=old.extraction.ir.params[0].name,rows=old.nativePlan;
 need(rows.length===19&&first.rows.length===19&&cold.rows.length===19&&first.requests===19&&cold.requests===19,
  'TSQUAL_RETURN_ARCHIVE_COVERAGE');
 const actual=new Map();
 for(const [i,planned] of rows.entries()){
  const a=first.rows[i],b=cold.rows[i];
  need(a.status==='observed'&&b.status==='observed'&&a.agreement==='agrees'&&b.agreement==='agrees'&&
   a.id===planned.id&&b.id===planned.id&&eq(a.input,planned.input)&&eq(b.input,planned.input)&&a.frames.length===1&&
   eq(a.frames,b.frames)&&eq(a.frames,planned.model.trace)&&eq(a.frames[0].input,a.input)&&a.frames[0].id==='once',
   'TSQUAL_ARCHIVED_RETURN_JOIN');
  const x=a.input[name];need(typeof x==='string'&&!actual.has(x)&&typeof a.frames[0].result==='boolean','TSQUAL_ARCHIVE_VALUE');
  actual.set(x,{outcome:{kind:'RETURN',type:'bool',value:a.frames[0].result},evidence:{kind:'ARCHIVED_ISOLATED_NATIVE_RETURN',
   firstRow:digest(a),coldReplayRow:digest(b),planPoint:digest(planned)}});
 }
 need(actual.size===19&&eq([...actual.keys()].sort(),[...old.extraction.ir.params[0].values].sort()),'TSQUAL_ARCHIVE_DOMAIN');
 return {source,sourceSHA,file,selection:old.extraction,actual,
  sourceEvidence:{revision:rev,sourceSHA,sourceBlob:old.sourceBindings[file].blob,oldPlan:plan.seal,oldRun:run.seal,
   oldAudit:audit.seal,oldColdReplay:audit.replay.seal,authority:'ISOLATED_STAGE15_NATIVE_ARCHIVE_NOT_LIVE_MODULE',
   historicalCoverage:'19 outer bool returns only; inner ordered events are source-conditional not observed'}};
}
export function attachHistory(relations,H){
 const main=relations.find(c=>c.id==='paint-selection')?.relation;
 need(main?.status==='QUALIFIED_CONDITIONAL'&&main.request.source.sha256===H.sourceSHA&&main.request.entry==='isSelectionTool'&&
  eq(main.frontend.analysis,H.selection.analysis)&&eq(main.frontend.ir,H.selection.ir)&&
  eq(main.frontend.sourceLines,H.selection.sources.map(a=>a.line))&&eq(main.returnIR.expr,H.selection.ir.expr),
  'TSQUAL_CURRENT_NORMAL_EXTRACTION_DRIFT');
 const rows=[];let observed=0;
 for(const r of main.rows){
  const x=r.params[main.request.caller.parameter],record=H.actual.get(x);
  need(record&&eq(record.outcome,r.outcome),'TSQUAL_ARCHIVED_OUTCOME_MISMATCH');observed++;
  rows.push({pointRef:r.pointRef,relationRef:r.relationRef,input:x,qualification:record.evidence.kind,
   outcome:record.outcome,evidence:record.evidence});
 }
 need(observed===H.actual.size&&observed===19,'TSQUAL_ARCHIVE_DOMAIN_INCOMPLETE');
 const mixed=relations.find(c=>c.id==='paint-mixed-carrier')?.relation,dom=relations.find(c=>c.id==='paint-dom-unsupported')?.relation;
 need(mixed?.status==='PARTIAL_CONDITIONAL'&&mixed.counts.qualified===1&&mixed.counts.unknown===2&&
  dom?.status==='UNKNOWN'&&dom.counts.unknown===1&&mixed.request.source.sha256===H.sourceSHA&&dom.request.source.sha256===H.sourceSHA,
  'TSQUAL_OPEN_SCOPE_CASE');
 return {sourceEvidence:H.sourceEvidence,rows,archivedObserved:observed,archivedReturns:observed,archivedRaises:0,
  conditionalOnly:0,actualRuntime:'UNKNOWN',mayPromoteLive:false};
}

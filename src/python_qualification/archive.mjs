// Bind old Stage15 actual isolated outcomes to *this* freshly qualified source
// and caller rows, without invoking the old application's function.
import {pinned,PINS,ARCHIVE_PINS,sha,digest,eq,need} from './admission.mjs';
const base='experiments/compile/evidence/';
const choose=(xs,id)=>{const got=xs.filter(x=>x.id===id);need(got.length===1,'PYQUAL_ARCHIVE_CASE');return got[0];};
const rev='cbc18af56eeef1a584e92fabc4081fe6d8af2423';
const version=xs=>{const r=xs.filter(x=>x.revision===rev);need(r.length===1,'PYQUAL_ARCHIVE_REVISION');return r[0];};
function sealed(doc,kind,expected=null){
 const {seal,...body}=doc;need(doc.format==='sbs.compile.'+kind+'/1'&&seal===digest(body)&&(!expected||seal===expected),'PYQUAL_ARCHIVE_SEAL');
}
export function loadHistory(){
 for(const p of Object.keys(ARCHIVE_PINS))pinned(p,ARCHIVE_PINS);
 const freeze=JSON.parse(pinned(base+'freeze.json')),plan=JSON.parse(pinned(base+'plan.json')),
  run=JSON.parse(pinned(base+'run.json')),audit=JSON.parse(pinned(base+'audit.json')),
  control=JSON.parse(pinned('experiments/compile/projection/control-plan.json')),
  boundary=JSON.parse(pinned('experiments/compile/projection/python-boundary.json'));
 sealed(freeze,'freeze','8ded9c794cb16ea63388a6fabade9344ded6fce980184da766ac8266472939ff');
 sealed(plan,'plan','af4a3fd199beaa001d2dc2ea6f3ad05e8ef6f07fb39cb3b6618f13f9d71006ee');
 sealed(run,'run','720e960405644ed4f3b19af1fbf25464d714bf864e22066f521a0a1620fbf9e1');
 sealed(audit,'audit','0ee40eaac4e14df7af2da842d9e892edf6eda2ea35a53cfb2ceaac0a2b5c56e9');
 sealed(audit.replay,'run','b8cfb9c9e09c4bda53692c835401a456fd007474891f9282950faf552bb4b519');
 need(plan.freeze===freeze.seal&&run.plan===plan.seal&&audit.plan===plan.seal&&audit.run===run.seal&&
  audit.replay.plan===plan.seal&&freeze.environment.python==='Python 3.14.2','PYQUAL_ARCHIVE_CHAIN');
 for(const f of ['experiments/compile/python/frontend.py','experiments/compile/python/adapter.mjs','src/compile/ir.mjs','src/transfer/challenge.mjs'])
  need(freeze.program[f]===PINS[f]&&sha(pinned(f,PINS))===PINS[f],'PYQUAL_FROZEN_SEMANTIC_TOOL');
 const source=pinned('experiments/python-qualification/archive/research_dng.py.txt'),sourceSHA=sha(source),file='tools/raw-highlight-oracle/research_dng.py';
 const case_=choose(plan.cases,'shadow_orientation'),old=version(case_.revisions),first=version(choose(run.cases,case_.id).revisions),
  cold=version(choose(audit.replay.cases,case_.id).revisions),coldPlan=version(choose(audit.cold,case_.id).revisions);
 need(case_.repo==='shadow'&&case_.frontend==='python'&&case_.file===file&&case_.entry==='_orientation'&&old.extraction.ok===true&&
  eq(old.extraction,coldPlan.extraction)&&old.extraction.sources.length===1&&old.extraction.sources[0].sha256===sourceSHA&&
  old.sourceBindings[file].sha256===sourceSHA&&old.sourceBindings[file].blob===old.extraction.sources[0].blob,'PYQUAL_OLD_ORIENTATION_SOURCE');
 const name=old.extraction.ir.params[0].name,rows=old.nativePlan;
 need(rows.length===4&&first.rows.length===4&&cold.rows.length===4&&first.requests===4&&cold.requests===4,'PYQUAL_RETURN_ARCHIVE_COVERAGE');
 const actual=new Map();
 for(const [i,planned] of rows.entries()){
  const a=first.rows[i],b=cold.rows[i];
  need(a.status==='observed'&&b.status==='observed'&&a.agreement==='agrees'&&b.agreement==='agrees'&&
   a.id===planned.id&&b.id===planned.id&&eq(a.input,planned.input)&&eq(b.input,planned.input)&&a.frames.length===1&&
   eq(a.frames,b.frames)&&eq(a.frames,planned.model.trace)&&eq(a.frames[0].input,a.input)&&a.frames[0].id==='once','PYQUAL_ARCHIVED_RETURN_JOIN');
  const x=a.input[name];need(Number.isSafeInteger(x)&&!actual.has(x)&&Number.isSafeInteger(a.frames[0].result),'PYQUAL_ARCHIVE_VALUE');
  actual.set(x,{outcome:{kind:'RETURN',type:'int',value:a.frames[0].result},evidence:{kind:'ARCHIVED_ISOLATED_NATIVE_RETURN',
   firstRow:digest(a),coldReplayRow:digest(b),planPoint:digest(planned)}});
 }
 need(control.format==='sbs.compile-isolated-controls/1'&&control.python.case===case_.id&&control.python.revision===rev&&
  control.python.entry===case_.entry&&control.python.file===file&&control.python.sourceSha256===sourceSHA&&
  boundary.kind==='python-exception-control'&&boundary.controlPlan===ARCHIVE_PINS['experiments/compile/projection/control-plan.json']&&
  boundary.plan===plan.seal&&boundary.run===run.seal&&boundary.revision===rev&&boundary.entry===case_.entry&&
  eq(boundary.source,old.extraction.sources)&&eq(boundary.admitted,old.extraction.ir.params[0].values)&&
  eq(boundary.cases,control.python.records)&&boundary.cases.length===2,'PYQUAL_ARCHIVE_EXCEPTION_CHAIN');
 for(const r of boundary.cases){
  const x=r.input[name];need(Number.isSafeInteger(x)&&!actual.has(x)&&r.observation.kind==='raised'&&
   r.observation.type==='ValueError'&&typeof r.observation.message==='string','PYQUAL_ARCHIVE_RAISE');
  actual.set(x,{outcome:{kind:'RAISE',exception:{type:'builtins.ValueError',message:r.observation.message}},
   evidence:{kind:'ARCHIVED_ISOLATED_NATIVE_RAISE',boundaryRow:digest(r)}});
 }
 const unsupported=choose(plan.cases,'shadow_matrix'),m=version(unsupported.revisions);
 need(unsupported.file===file&&unsupported.entry==='_camera_matrix'&&m.extraction.ok===false&&m.extraction.sources[0].sha256===sourceSHA&&
  m.sourceBindings[file].sha256===sourceSHA,'PYQUAL_OLD_UNKNOWN_SOURCE');
 return {source,sourceSHA,file,orientation:old.extraction,matrix:m.extraction,actual,
  sourceEvidence:{revision:rev,sourceSHA,sourceBlob:old.extraction.sources[0].blob,oldPlan:plan.seal,oldRun:run.seal,
   oldAudit:audit.seal,oldColdReplay:audit.replay.seal,oldControl:boundary.controlPlan,oldExceptionReceipt:ARCHIVE_PINS['experiments/compile/projection/python-boundary.json'],
   authority:'ISOLATED_STAGE15_NATIVE_ARCHIVE_NOT_LIVE_MODULE'}};
}
export function attachHistory(relations,H){
 const main=relations.find(c=>c.id==='shadow-orientation')?.relation,unknown=relations.find(c=>c.id==='shadow-matrix-unsupported')?.relation;
 need(main?.status==='QUALIFIED_CONDITIONAL'&&main.request.source.sha256===H.sourceSHA&&main.request.entry==='_orientation'&&
  eq(main.frontend.analysis,H.orientation.analysis)&&eq(main.frontend.ir,H.orientation.ir)&&main.anchors.entry.startLine===H.orientation.sources[0].line,
  'PYQUAL_CURRENT_NORMAL_EXTRACTION_DRIFT');
 need(unknown?.status==='UNKNOWN'&&unknown.request.source.sha256===H.sourceSHA&&unknown.request.entry==='_camera_matrix'&&
  unknown.reason===H.matrix.reason&&eq(unknown.frontend.analysis,H.matrix.analysis)&&unknown.anchors.entry.startLine===H.matrix.sources[0].line,'PYQUAL_CURRENT_UNKNOWN_EXTRACTION_DRIFT');
 const rows=[];let observed=0;
 for(const r of main.rows){
  const x=r.params[main.request.caller.parameter],record=H.actual.get(x);
  if(record){
   need(eq(record.outcome,r.outcome),'PYQUAL_ARCHIVED_OUTCOME_MISMATCH');observed++;
   rows.push({pointRef:r.pointRef,relationRef:r.relationRef,input:x,qualification:record.evidence.kind,
    outcome:record.outcome,evidence:record.evidence});
  }else rows.push({pointRef:r.pointRef,relationRef:r.relationRef,input:x,qualification:'CONDITIONAL_SOURCE_ONLY_NO_ARCHIVED_NATIVE_ROW',
   outcome:null,evidence:null});
 }
 need(observed===H.actual.size&&observed===6,'PYQUAL_ARCHIVE_DOMAIN_INCOMPLETE');
 return {sourceEvidence:H.sourceEvidence,rows,archivedObserved:observed,
  archivedReturns:rows.filter(r=>r.qualification==='ARCHIVED_ISOLATED_NATIVE_RETURN').length,
  archivedRaises:rows.filter(r=>r.qualification==='ARCHIVED_ISOLATED_NATIVE_RAISE').length,
  conditionalOnly:rows.length-observed,actualRuntime:'UNKNOWN',mayPromoteLive:false};
}

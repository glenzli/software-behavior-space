// Qualified *projected* method completion intake from the fixed C++ archive.
// The existing cut checker is the scalar/transition authority, not a new BIL
// evaluator. This envelope binds caller points and independently derived AST
// roster to those original exact rows, not to an arbitrary C++ source.
import {digest,sha,same,need,PINS,ARCHIVE,SOURCE,SHA,AST_SHA,bytes} from './admission.mjs';
import {inspect} from './frontend.mjs';
export const REQUEST='sbs.cpp-archived-qualification-request/1';
export const CONTRACT='WAVE_FIXED_SERIAL_OWNER_TWO_READER_THREE_PUBLISH_FUEL_PROJECTED_METHOD_V1';
const exactKeys=(o,ks)=>o&&Object.getPrototypeOf(o)===Object.prototype&&same(Object.keys(o).sort(),[...ks].sort());
const id=x=>typeof x==='string'&&/^[A-Za-z_][A-Za-z0-9_.:-]{0,95}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const count=x=>Number.isSafeInteger(x)&&x>=0&&x<=4294967295;
const validCell=p=>exactKeys(p,['readerCount','retiredNonempty'])&&count(p.readerCount)&&typeof p.retiredNonempty==='boolean';
export function validate(r){
 need(exactKeys(r,['format','source','entry','caller'])&&r.format===REQUEST&&exactKeys(r.source,['language','file','sha256','astSHA'])&&
  r.source.language==='C++'&&r.source.file===SOURCE&&hash(r.source.sha256)&&hash(r.source.astSHA)&&
  ['collectRetired','publish'].includes(r.entry),'CPPQUAL_REQUEST');
 need(r.source.sha256===SHA&&r.source.astSHA===AST_SHA,'CPPQUAL_ARCHIVED_SOURCE_OR_AST_REQUIRED');
 const c=r.caller;
 need(exactKeys(c,['id','contract','points'])&&id(c.id)&&c.contract===CONTRACT&&Array.isArray(c.points)&&c.points.length>0&&c.points.length<=64,
  'CPPQUAL_CALLER_SCOPE');
 for(const p of c.points){
  need(exactKeys(p,['before','params'])&&validCell(p.before),'CPPQUAL_CALLER_POINT');
  // publish symbols are proposed opaque argument labels only. No physical
  // ownership/alias relation is derived from the string.
  need(r.entry==='collectRetired'?exactKeys(p.params,[]):exactKeys(p.params,['sessionSymbol'])&&
   ['A','B','N'].includes(p.params.sessionSymbol),'CPPQUAL_CALLER_PARAMETER');
 }
 need(new Set(c.points.map(digest)).size===c.points.length,'CPPQUAL_DUPLICATE_CALLER_POINT');
}
function scope(request,old){
 return {callerId:request.caller.id,contract:CONTRACT,clockKind:'SERIAL_METHOD_COMPLETION',actorKind:'CONTROL_OWNER',
  clock:'one complete serial method boundary in the fixed historical fixture, not a callback or microstep',
  entryKind:request.entry==='collectRetired'?'METHOD_ENTRY':'UNQUALIFIED_OWNERSHIP_ARGUMENT_ENTRY',
  conditions:old,
  declaredBeforeProjection:{readerCount:'recorded uint32_t reader count',retiredNonempty:'nonempty bit of same owner retired vector'},
  declaredPoints:request.caller.points,
  referent:'same single owner in retained external A/B fixture epoch; no new physical identity assigned to caller symbol',
  interpretation:'known projected input point only within old reachable serial fixture carrier; no state or environment extrapolation',
  exclusions:['actual allocation/stack failure, physical destruction and shared ownership alias changes',
   'real audio callbacks, concurrent interleaving, arbitrary vectors/owner/caller, uncaptured library body behavior',
   'other source versions, unbounded fuel, global C++ exceptions and effects'],
  liveRuntime:'UNKNOWN',mayPromoteLive:false,policyFiltered:false};
}
function open(p,reason){
 return {...p,status:'UNKNOWN',reason,after:null,outcome:null,exit:null,journal:null,
  Rminus:[],Rplus:{kind:'OPEN',carrierClosed:false,reason},liveRuntime:'UNKNOWN'};
}
export function compileSource(request,D){
 validate(request);need(sha(D.raw)===request.source.sha256&&D.parserConfig.astRawSHA===request.source.astSHA,'CPPQUAL_SOURCE_OR_AST_DRIFT');
 const id_=request.entry==='collectRetired'?'collect-retired':'publish-untranslated';
 const plan=D.oldPlans.find(p=>p.action.id===id_),old=D.oldResults.find(r=>r.action.id===id_);
 need(plan&&old,'CPPQUAL_OLD_METHOD_SCOPE');
 const front=inspect(D,request.entry),anchors=front.anchors,sourceRef=digest(request.source),scopeObject=scope(request,plan.scope),
  scopeRef=digest(scopeObject),requestRef=digest(request),
  semantic={language:'C++',parserConfig:D.parserConfig,compilerRule:'ARCHIVED_DIRECT_THIS_ATOMIC_LOAD_CLEAR_EMPTY_V1',
   sourceIRSHA:ARCHIVE.sourceIR,scalarIRSHA:PINS['src/compile/ir.mjs'],oldCutCheckerSHA:PINS['src/qualified_cut/compile.mjs'],
   qualificationTools:Object.fromEntries(['admission.mjs','frontend.mjs','compile.mjs'].map(x=>'src/cpp_qualification/'+x).map(p=>[p,sha(bytes(p,262144))])),
   templateAuthority:'INDEPENDENT_NARROW_ARCHIVED_CLANG_AST_ROSTER_BOUND_TO_EXISTING_STAGE42_WAVE_CUT',
   resultAuthority:'OLD_ISOLATED_NATIVE_FIXTURE_PROJECTION_ONLY',
   raiseSemantics:'no RAISE qualified in this admitted complete-method fixture; outside assumptions remains OPEN'},
  semanticRef=digest(semantic),qualificationRef=digest({sourceRef,scopeRef,semanticRef,front,anchors,oldCutRef:old.cutRef}),
  actorRef=digest({scopeRef,actor:scopeObject.callerId,oldActorRef:old.actorRef}),actionRef=digest({sourceRef,qualificationRef,scopeRef,actorRef,entry:request.entry}),
  lineage={stage42Seal:D.oldSeal,stage38Seal:D.coverage.oldSeal,sourceRef:old.sourceRef,scopeRef:old.scopeRef,
   qualificationRef:old.qualificationRef,actionRef:old.actionRef,actorRef:old.actorRef,cutRef:old.cutRef,relationDigest:digest(old)},
  root={format:'sbs.cpp-qualified-call-relation/1',request,requestRef,sourceRef,scope:scopeObject,scopeRef,semantic,semanticRef,
   qualificationRef,actorRef,actionRef,anchors,frontend:front,lineage,
   authority:'CONDITIONAL_ARCHIVED_FIXTURE_PROJECTED_SOURCE_ONLY',policyFiltered:false,composition:'NOT_QUALIFIED',
   outsideCarrier:'OPEN_NOT_A_SOURCE_REJECT',actualRuntime:'UNKNOWN',mayPromoteLive:false};
 const points=request.caller.points.map(({before,params})=>{
  const p={sourceRef,scopeRef,actorRef,actionRef,qualificationRef,params,before,
   entry:{kind:scopeObject.entryKind,actor:scopeObject.callerId,clock:scopeObject.clockKind,occurrence:'one hypothetical fixed archived fixture method boundary'}};
  return {...p,pointRef:digest(p)};
 });
 if(front.status==='UNKNOWN'){
  need(old.status==='UNKNOWN'&&old.lowerCount===0&&old.gap.Rplus.kind==='OPEN'&&!old.gap.Rplus.carrierClosed,'CPPQUAL_PUBLISH_OLD_SCOPE');
  return {...root,status:'UNKNOWN',reason:front.reason,scalarIRs:null,locations:null,rows:points.map(p=>open(p,front.reason)),
   controlCoverage:{kind:'OPEN_NO_COMPLETE_QUALIFICATION',reason:front.reason,sourceRoster:front.sourceRoster},
   counts:{qualified:0,returned:0,raised:0,unknown:points.length},outerKind:'OPEN'};
 }
 need(old.status==='QUALIFIED_PROJECTED'&&old.lowerCount===6&&old.domainCells===6&&old.outsideCount===0&&
  front.sourceRoster.completeness==='EXACT_NARROW_ARCHIVED_AST_BRANCH_ROSTER'&&same(old.action.anchor,anchors.entry.ref),
  'CPPQUAL_COLLECT_OLD_SCOPE');
 const branches=front.sourceRoster.branches.map(b=>({...b,points:[]}));
 const fields=front.sourceRoster.receiverFields;
 need(old.locations.length===2&&old.locations.every(x=>fields[x.slot]&&x.anchor===anchors[fields[x.slot].declaration].ref),
  'CPPQUAL_OLD_FIELD_LOCATION_BINDING');
 // Cross-check independently derived AST control/effect roster with the exact
 // old admitted compiler plan. This is stronger than merely replaying old
 // return values: omit clear even on an already-empty vector -> rejection.
 need(plan.branches.length===branches.length&&new Set(branches.map(b=>b.id)).size===2,'CPPQUAL_OLD_BRANCH_COUNT');
 for(const b of branches){
  const prior=plan.branches.find(x=>x.id===b.id);
  const events=b.events.map(x=>({...x,anchor:anchors[x.anchor].ref}));
  const zero=['eq',['var','readerCount'],['lit',0]],guard=b.guardValue?zero:['not',zero];
  need(prior&&same(prior.guard,guard)&&same(prior.events,events)&&prior.exit.kind==='RETURN'&&prior.exit.next==='caller',
   'CPPQUAL_AST_OLD_EFFECT_ROSTER');
 }
 const map=new Map(old.rows.map(r=>[digest(r.before),r]));
 need(map.size===6,'CPPQUAL_OLD_POINT_IDENTITY');
 const historyMap=new Map(D.history.map(h=>[digest(h.record.before),h]));
 need(historyMap.size===6,'CPPQUAL_HISTORY_POINT_IDENTITY');
 let known=0,unknown=0;
 const rows=points.map(p=>{
  const r=map.get(digest(p.before));
  if(!r){unknown++;return open(p,'outside-fixed-serial-fixture-projected-carrier');}
  const b=branches.find(x=>x.guardValue===(p.before.readerCount===0));
  need(b&&r.branch===b.id&&r.status==='QUALIFIED_PROJECTED_EXACT'&&r.Rminus.length===1&&
   r.Rminus[0]===r.relationRef&&same(r.Rplus.rows,[r.relationRef])&&r.exit.kind==='RETURN'&&r.outcome.observedAt==='RETURN',
   'CPPQUAL_POINT_BRANCH_OR_EXIT');
  const expected=b.events.map(x=>({...x,anchor:anchors[x.anchor].ref}));
  need(same(r.journal.map(({access,slot,operation,order,anchor})=>({access,slot,operation,order,anchor})),expected),
   'CPPQUAL_POINT_EFFECT_ORDER');
  const h=historyMap.get(digest(p.before));
  need(h&&same(h.record,{before:r.before,after:r.after,value:r.outcome.value})&&h.count>0,'CPPQUAL_HISTORY_JOIN');
  // Source guard and return structure independently imply exactly this projected
  // update; old compiler is the BIL evaluator, no second solver.
  const post={readerCount:p.before.readerCount,retiredNonempty:b.guardValue?false:p.before.retiredNonempty};
  need(same(post,r.after)&&typeof r.outcome.value==='boolean'&&r.outcome.value===!post.retiredNonempty&&
   (b.guardValue?r.journal[1].access==='WRITE'&&r.journal[1].after===false:r.journal.every(e=>e.access!=='WRITE')),
   'CPPQUAL_AST_POST_OR_CLEAR_EFFECT');
  b.points.push(p.pointRef);known++;
  const outcome={kind:'RETURN',type:'bool',value:r.outcome.value},exit={kind:'RETURN_TO_CALLER',completedBoundary:true},
   journal=r.journal,priorRow={pointRef:r.pointRef,relationRef:r.relationRef,branch:r.branch,exit:r.exit,
    meaning:'same fixed projected old cell, not a new actual invocation'};
  const edge={pointRef:p.pointRef,sourceRef,scopeRef,qualificationRef,actionRef,actorRef,after:r.after,outcome,exit,journal,branch:b.id,priorRow},
   relationRef=digest(edge);
  return {...p,status:'QUALIFIED_CONDITIONAL_EXACT',after:r.after,outcome,exit,journal,branch:b.id,priorRow,relationRef,
   Rminus:[relationRef],Rplus:{kind:'EXACT_ONLY_ON_DECLARED_CONDITIONAL_POINT',rows:[relationRef],carrierClosed:true},liveRuntime:'UNKNOWN'};
 });
 const coverage=branches.map(b=>({id:b.id,guardValue:b.guardValue,exitKind:b.exitKind,
  status:b.points.length?'QUALIFIED_ALL_MATCHING_DECLARED_POINTS':'NO_POINTS_IN_EXACT_DECLARED_DOMAIN_NOT_GLOBAL_UNREACHABILITY',
  pointRefs:b.points}));
 const covered=coverage.flatMap(c=>c.pointRefs),openPoints=rows.filter(x=>x.status==='UNKNOWN').map(r=>r.pointRef);
 need(covered.length===known&&new Set(covered).size===known&&openPoints.length===unknown&&known+unknown===points.length&&
  covered.every(p=>!openPoints.includes(p)),'CPPQUAL_CALLER_POINT_COVERAGE');
 const status=unknown?(known?'PARTIAL_CONDITIONAL':'UNKNOWN'):'QUALIFIED_CONDITIONAL';
 return {...root,status,reason:unknown?'outside-fixed-serial-fixture-projected-carrier':null,
  scalarIRs:old.scalarIRs,locations:old.locations,
  rows,controlCoverage:{kind:unknown?'PARTIAL_CONDITIONAL_AST_BRANCH_ROSTER':'EXACT_CONDITIONAL_AST_BRANCH_ROSTER_ON_DECLARED_DOMAIN',
   branches:coverage,sourceRoster:front.sourceRoster,openPoints,
   externalLibraryAuthority:'ASSUMED_FIXED_FIXTURE_CONTRACT; C++ EXTERNAL LIBRARY BODIES AND LIFECYCLE NOT QUALIFIED'},
  counts:{qualified:known,returned:known,raised:0,unknown},outerKind:unknown?'OPEN':'EXACT_ONLY_IN_DECLARED_CONDITIONAL_SCOPE'};
}
export function attachHistory(relations,D){
 const main=relations.find(r=>r.id==='wave-collect-six-cells')?.relation;
 need(main?.status==='QUALIFIED_CONDITIONAL'&&main.counts.qualified===6,'CPPQUAL_HISTORICAL_SIX_CELLS');
 const h=new Map(D.history.map(e=>[digest(e.record.before),e])),rows=[];
 for(const p of main.rows){
  const c=h.get(digest(p.before));need(c&&same(c.record,{before:p.before,after:p.after,value:p.outcome.value}),'CPPQUAL_HISTORICAL_ROW');
  rows.push({pointRef:p.pointRef,relationRef:p.relationRef,priorRelationRef:p.priorRow.relationRef,before:p.before,
   qualification:'ARCHIVED_ISOLATED_NATIVE_PROJECTED_BEFORE_AFTER_RETURN',
   actualRows:c.count,actualExamples:c.examples,outcome:p.outcome,after:p.after,oldCellEvidence:digest(c)});
  h.delete(digest(p.before));
 }
 const total=rows.reduce((n,r)=>n+r.actualRows,0);
 need(h.size===0&&total===252,'CPPQUAL_HISTORICAL_PROJECTED_CARRIER');
 return {sourceEvidence:{stage38Seal:D.coverage.oldSeal,stage42Seal:D.oldSeal,sourceSHA:SHA,astSHA:AST_SHA,
  nativeSHA:ARCHIVE.native,sourceIRSHA:ARCHIVE.sourceIR,authority:D.archiveAuthority,
  historicalCoverage:'252 recorded outer method before/after/return rows, 6 projected cells; ordered inner events are source-conditional, not observed'},
  rows,archivedObserved:total,archivedProjectedCells:rows.length,archivedReturns:total,archivedRaises:0,
  newNativeInvocations:0,actualRuntime:'UNKNOWN',mayPromoteLive:false};
}

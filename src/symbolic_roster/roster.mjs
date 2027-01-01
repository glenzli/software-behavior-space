import {digest,same,need} from './admission.mjs';
import {typedKey,baseCells,tsTape,pyTape,decoration} from './tape.mjs';
import {prepareIR,stepModel,exact,interval,singleton} from '../compile/ir.mjs';
const work=()=>({expressionVisits:0,modelSteps:0});
const run=(model,name,domain,w)=>{
 const v=stepModel(model,new Map([[name,domain]]),w);
 need(v.type==='outcome'&&v.state.size===0,'SYMROSTER_BIL_DOMAIN');
 const y=singleton(v.result);need(y!==undefined,'SYMROSTER_BIL_NOT_CONSTANT');return y;
};
function blocks(values){
 const result=[];
 for(const x of [...values].sort((a,b)=>a-b)){
  const last=result.at(-1);
  if(last&&BigInt(x)===BigInt(last[1])+1n)last[1]=x;else result.push([x,x]);
 }
 return result;
}
function point(r,x){
 const p={sourceRef:r.sourceRef,scopeRef:r.scopeRef,actorRef:r.actorRef,actionRef:r.actionRef,qualificationRef:r.qualificationRef,
  params:{[r.request.caller.parameter]:x},before:{},
  entry:{kind:'DECLARED_DIRECT_CALL',actor:r.scope.callerId,clock:r.scope.clockKind,
   occurrence:'one arbitrary isolated invocation, not a physical event ID'}};
 return {...p,pointRef:digest(p)};
}
export function expandQualified(r,tape,x){
 const name=r.request.caller.parameter;
 need(r.request.caller.values.some(y=>typedKey(y)===typedKey(x))&&
  r.rows.filter(y=>typedKey(y.params[name])===typedKey(x)&&y.status==='QUALIFIED_CONDITIONAL_EXACT').length===1,
  'SYMROSTER_OUTSIDE_QUALIFIED_DECLARED_DOMAIN');
 const p=point(r,x),{journal,outcome,exit,branch}=decoration(r,tape,x);
 const edge={pointRef:p.pointRef,sourceRef:p.sourceRef,scopeRef:p.scopeRef,qualificationRef:p.qualificationRef,
  actionRef:p.actionRef,actorRef:p.actorRef,after:{},outcome,exit,journal,branch},ref=digest(edge);
 return {...p,status:'QUALIFIED_CONDITIONAL_EXACT',after:{},outcome,exit,journal,branch,relationRef:ref,Rminus:[ref],
  Rplus:{kind:'EXACT_ONLY_ON_DECLARED_CONDITIONAL_POINT',rows:[ref],carrierClosed:true},liveRuntime:'UNKNOWN'};
}
function expandOpen(r,x,reason){
 return {...point(r,x),status:'UNKNOWN',reason,after:null,outcome:null,exit:null,journal:null,
  Rminus:[],Rplus:{kind:'OPEN',carrierClosed:false,reason},liveRuntime:'UNKNOWN'};
}
function bilEvidence(r,cells,expanded){
 const name=r.request.caller.parameter,ts=r.request.source.language==='TypeScript';
 const raw=ts?r.returnIR:r.guardIR;
 const model=prepareIR(raw),overall={pointGuardOrReturn:work(),groupGuardOrReturn:work(),pointNormal:work(),groupNormal:work()};
 const groups=[],normal=!ts&&r.returnIR?prepareIR(r.returnIR):null;
 for(const p of expanded){
  const x=p.params[name],actual=run(model,name,exact(x),overall.pointGuardOrReturn);
  if(ts)need(actual===p.outcome.value,'SYMROSTER_TS_POINT_BIL');
  else{
   need(actual===(p.outcome.kind==='RAISE'),'SYMROSTER_PY_POINT_GUARD');
   if(!actual)need(normal&&run(normal,name,exact(x),overall.pointNormal)===p.outcome.value,'SYMROSTER_PY_POINT_RETURN');
  }
 }
 for(const c of cells){
  if(!c.members.length)continue;
  const rs=expanded.filter(p=>c.members.some(x=>typedKey(x)===typedKey(p.params[name])));
  need(rs.length===c.members.length,'SYMROSTER_BIL_MEMBER_JOIN');
  if(ts){
   const value=run(model,name,{type:'string',values:c.members},overall.groupGuardOrReturn);
   need(rs.every(p=>p.outcome.value===value),'SYMROSTER_TS_GROUP_BIL');
   groups.push({cell:c.id,domain:{type:'string',values:c.members},result:value});
  }else{
   const ranges=blocks(c.members);
   need(ranges.reduce((sum,[a,b])=>sum+Number(BigInt(b)-BigInt(a)+1n),0)===c.members.length,'SYMROSTER_INTEGER_INTERVAL_COVER');
   for(const [a,b] of ranges){
    const value=run(model,name,interval(a,b),overall.groupGuardOrReturn);
    need(rs.every(p=>p.outcome.kind===(value?'RAISE':'RETURN')),'SYMROSTER_PY_GROUP_GUARD');
    groups.push({cell:c.id,domain:{type:'int',min:a,max:b},guardValue:value});
   }
   if(rs[0].outcome.kind==='RETURN'){
    need(rs.length===1&&normal,'SYMROSTER_PY_TABLE_CELL');
    const value=run(normal,name,exact(c.members[0]),overall.groupNormal);
    need(value===rs[0].outcome.value,'SYMROSTER_PY_GROUP_RETURN');
    groups.at(-1).normalReturn=value;
   }
  }
 }
 return {operator:'EXISTING_SCALAR_BIL_STEP_MODEL',groups,...overall,
  note:'point audit and group proof counted separately; source requalification, expansion and proof checks not included'};
}
export function buildRelation(provider,id,r){
 const D0=r.request.caller.values,name=r.request.caller.parameter,source=r.request.source.language;
 need(D0.length>0&&r.rows.length===D0.length&&r.actualRuntime==='UNKNOWN'&&r.mayPromoteLive===false&&
  r.policyFiltered===false&&r.composition==='NOT_QUALIFIED'&&r.scope.clockKind==='SERIAL_FUNCTION_CALL_COMPLETION',
  'SYMROSTER_SOURCE_SCOPE');
 const old=new Map(r.rows.map(x=>[typedKey(x.params[name]),x]));
 need(old.size===D0.length&&D0.every(x=>old.has(typedKey(x)))&&new Set(D0.map(typedKey)).size===D0.length,
  'SYMROSTER_DECLARED_DOMAIN_COVER');
 const D=D0.filter(x=>old.get(typedKey(x)).status==='QUALIFIED_CONDITIONAL_EXACT');
 const unqualified=D0.filter(x=>!D.some(y=>typedKey(x)===typedKey(y))),unknown=[];
 for(const x of unqualified){
  const row=old.get(typedKey(x));
  need(row.status==='UNKNOWN'&&same(row,expandOpen(r,x,row.reason)),'SYMROSTER_OPEN_RECONSTRUCTION');
  unknown.push({input:x,pointRef:row.pointRef,rowDigest:digest(row),reason:row.reason,
   status:'UNKNOWN',outcome:null,after:null,exit:null,journal:null,Rminus:[],Rplus:row.Rplus});
 }
 const identity={sourceRef:r.sourceRef,scopeRef:r.scopeRef,semanticRef:r.semanticRef,qualificationRef:r.qualificationRef,
  actorRef:r.actorRef,actionRef:r.actionRef,requestRef:r.requestRef,sourceReceipt:provider.receiptPath,
  sourceReceiptSeal:provider.receipt.seal,sourceRelationDigest:digest(r),
  clock:r.scope.clockKind,actualRuntime:'UNKNOWN',mayPromoteLive:false,composition:'NOT_QUALIFIED'};
 const root={id,language:source,identity,scope:r.scope,sourceAuthority:r.authority,policyFiltered:false,declaredDomain:D0,qualifiedDomain:D,paramName:name,openPoints:unknown,
  sourceRosterDigest:digest(r.frontend.sourceRoster),sourceStatus:r.status,
  outsideCarrier:'OPEN_NOT_A_SOURCE_REJECT',semanticRosterClosed:r.status==='QUALIFIED_CONDITIONAL'&&unknown.length===0};
 if(!D.length){
  need(r.status==='UNKNOWN','SYMROSTER_EMPTY_SOURCE');
  return {serial:{...root,tape:null,cells:[],branchCoverage:[],historical:[],bil:null,
   counts:{declared:D0.length,qualified:0,open:D0.length,nonemptyCells:0,tapeSlots:0,perCellTemplateSlots:0,expandedJournalEvents:0}},
   relation:r,expanded:[],tape:null,cells:[]};
 }
 const tape=source==='Python'?pyTape(r):tsTape(r);
 const cells=baseCells(tape,D),expanded=D.map(x=>expandQualified(r,tape,x));
 const by=new Map(expanded.map(p=>[typedKey(p.params[name]),p]));
 for(const p of expanded)need(same(p,old.get(typedKey(p.params[name]))),'SYMROSTER_FULL_ROW_RECONSTRUCTION');
 const cellReports=[];
 for(const c of cells){
  if(!c.members.length){cellReports.push({...c,activeSlots:[],branch:null,outcomeTerm:null,points:[]});continue;}
  const decorations=c.members.map(x=>decoration(r,tape,x)),first=decorations[0];
  need(decorations.every(d=>same(d.activeSlots,first.activeSlots)&&same(d.outcomeTerm,first.outcomeTerm)&&
   d.branch===first.branch&&same(d.exit,first.exit)),'SYMROSTER_STRUCTURAL_CLASS_NONCONSTANT');
  const pts=c.members.map(x=>{const p=by.get(typedKey(x));return {input:x,pointRef:p.pointRef,relationRef:p.relationRef,
   journalRef:digest(p.journal),rowDigest:digest(p)};});
  cellReports.push({...c,activeSlots:first.activeSlots,branch:first.branch,outcomeTerm:first.outcomeTerm,exit:first.exit,points:pts});
 }
 // The old AST roster, not the candidate's grouping, decides which paths
 // exist. Reattach exact point refs for every path, including empty branches.
 const branches=r.frontend.sourceRoster.branches.map(b=>{
  const points=expanded.filter(p=>p.branch===b.id).map(p=>p.pointRef);
  const oldBranch=r.controlCoverage.branches.find(x=>x.id===b.id);
  need(oldBranch&&same(points,oldBranch.pointRefs),'SYMROSTER_BRANCH_COVERAGE');
  return {id:b.id,pointRefs:points,disposition:points.length?'COVERED_QUALIFIED_CURRENT_DOMAIN':'EMPTY_IN_CURRENT_QUALIFIED_DOMAIN_ONLY'};
 });
 need(branches.reduce((n,b)=>n+b.pointRefs.length,0)===D.length,'SYMROSTER_BRANCH_TOTAL');
 const hist=[];
 // Only the main source relation owns the old historical rows. Mixed scope
 // and other entries must not inherit a different physical observation by x.
 const mainId=source==='Python'?'shadow-orientation':'paint-selection';
 if(id===mainId){
  need(provider.receipt.historical.rows.length===D.length,'SYMROSTER_HISTORY_DOMAIN');
  for(const p of expanded){
   const h=provider.receipt.historical.rows.find(x=>x.pointRef===p.pointRef);
   need(h&&h.relationRef===p.relationRef&&(h.outcome===null||same(h.outcome,p.outcome)),'SYMROSTER_HISTORY_IDENTITY');
   hist.push({pointRef:p.pointRef,relationRef:p.relationRef,qualification:h.qualification,recordRef:digest(h),evidence:h.evidence});
  }
 }
 const bil=bilEvidence(r,cellReports,expanded),
  nonempty=cellReports.filter(c=>c.members.length>0);
 const serial={...root,tape,cells:cellReports,branchCoverage:branches,historical:hist,bil,
  counts:{declared:D0.length,qualified:D.length,open:unknown.length,nonemptyCells:nonempty.length,tapeSlots:tape.slots.length,
   perCellTemplateSlots:nonempty.reduce((n,c)=>n+c.activeSlots.length,0),expandedJournalEvents:expanded.reduce((n,p)=>n+p.journal.length,0)}};
 return {serial,relation:r,expanded,tape,cells:cellReports};
}

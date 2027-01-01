// A thin local-cut qualification envelope over the existing scalar BIL.
// Not a new solver, action policy or source parser.
import {declarations,infer,typeMap,normalizeIR,prepareIR,stepModel,evaluate,exact,singleton} from '../compile/ir.mjs';
import {digest,same,need} from './admission.mjs';

const exactKeys=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&same(Object.keys(x).sort(),[...keys].sort());
const token=x=>typeof x==='string'&&x.length>0&&x.length<=512;
const sorted=x=>[...x].sort();
function stateReads(expr,states,out=new Set()){
 if(expr[0]==='var'){if(states.has(expr[1]))out.add(expr[1]);return out;}
 if(expr[0]!=='lit')for(const x of expr.slice(1))if(Array.isArray(x))stateReads(x,states,out);
 return out;
}
function values(decl){
 if(decl.values)return decl.values;
 if(decl.type==='bool')return [false,true];
 need(decl.type==='int'&&Number.isSafeInteger(decl.min)&&Number.isSafeInteger(decl.max)&&decl.max-decl.min<4096,'CUT_FINITE_DOMAIN');
 return Array.from({length:decl.max-decl.min+1},(_,i)=>decl.min+i);
}
function enumerate(fields){
 let product=[{}];
 for(const [name,decl] of fields){
  const domain=values(decl);need(product.length*domain.length<=4096,'CUT_PRODUCT_BUDGET');
  product=product.flatMap(p=>domain.map(v=>({...p,[name]:v})));
 }
 return product;
}
function exactValue(expr,env){
 const value=evaluate(expr,env),v=singleton(value);need(value.type!=='unknown'&&v!==undefined,'CUT_UNQUALIFIED_SCALAR');return v;
}
function anchorMap(plan){
 need(Array.isArray(plan.anchors)&&plan.anchors.length>0&&plan.anchors.length<=128,'CUT_ANCHOR_DOMAIN');
 const seen=new Map();
 for(const x of plan.anchors){
  const {ref,...a}=x;need(exactKeys(a,['file','sourceSHA','start','end','startLine','endLine','sha256'])&&ref===digest(a)&&
    /^[a-f0-9]{64}$/.test(a.sourceSHA)&&/^[a-f0-9]{64}$/.test(a.sha256)&&Number.isInteger(a.start)&&Number.isInteger(a.end)&&
    a.start>=0&&a.end>a.start&&a.startLine>=1&&a.endLine>=a.startLine&&!seen.has(ref),'CUT_ANCHOR_ID');
  need(plan.source.files[a.file]===a.sourceSHA,'CUT_ANCHOR_SOURCE');seen.set(ref,x);
 }
 return seen;
}
function coveredBy(a,outer){return a.file===outer.file&&a.sourceSHA===outer.sourceSHA&&a.start>=outer.start&&a.end<=outer.end;}
function bind(plan){
 need(exactKeys(plan,['format','source','scope','action','anchors','status','reason','params','state','locations','precondition','branches','resultType','resultProjection','outsideReason','externalCoverage','liveRuntime','mayPromoteLive'])&&plan.format==='sbs.qualified-local-cut/1'&&['QUALIFIED','UNKNOWN'].includes(plan.status)&&plan.liveRuntime==='UNKNOWN'&&
      plan.mayPromoteLive===false&&plan.source&&plan.scope&&plan.action,'CUT_FORMAT');
 const scope=plan.scope,action=plan.action;
 need(exactKeys(scope,['authority','clock','clockKind','actor','actorKind','resource','epoch','distinctLocations','assumptions','exclusions'])&&exactKeys(action,['id','entry','entryKind','controlRequires','anchor','actor','actorKind','clock','clockKind'])&&token(scope.clock)&&token(scope.resource)&&token(scope.epoch)&&token(scope.actor)&&token(scope.authority)&&
      Array.isArray(scope.assumptions)&&scope.assumptions.length>0&&scope.assumptions.every(token)&&Array.isArray(scope.exclusions)&&
      scope.exclusions.every(token)&&token(action.id)&&token(action.entry)&&token(action.actor)&&
      action.actor===scope.actor&&action.actorKind===scope.actorKind&&action.clock===scope.clock&&action.clockKind===scope.clockKind&&
      ['SERIAL_METHOD_COMPLETION','ATOMIC_MICROSTEP','UNQUALIFIED'].includes(scope.clockKind)&&['CONTROL_OWNER','INVOCATION_PHASE'].includes(scope.actorKind)&&
      ['METHOD_ENTRY','QUALIFIED_LOOKUP','PRIOR_SCOPED_EXIT','UNQUALIFIED_ENTRY'].includes(action.entryKind),'CUT_SCOPE_OR_CLOCK');
 const c=action.controlRequires;
 if(action.entryKind==='METHOD_ENTRY')need(exactKeys(c,['kind'])&&c.kind==='METHOD_ENTRY','CUT_CONTROL_ENTRY');
 else if(action.entryKind==='QUALIFIED_LOOKUP')need(exactKeys(c,['kind','fact'])&&c.kind==='SOURCE_ASSUMPTION'&&token(c.fact),'CUT_CONTROL_ENTRY');
 else if(action.entryKind==='PRIOR_SCOPED_EXIT')need(exactKeys(c,['kind','actionId','result','sameResource','sameInvocation'])&&c.kind==='PRIOR_SCOPED_EXIT'&&token(c.actionId)&&token(c.result)&&c.sameResource===true&&c.sameInvocation===true,'CUT_CONTROL_ENTRY');
 else need(exactKeys(c,['kind','reason'])&&c.kind==='UNQUALIFIED'&&token(c.reason),'CUT_CONTROL_ENTRY');
 if(plan.status==='QUALIFIED')need((scope.clockKind==='SERIAL_METHOD_COMPLETION'&&action.entryKind==='METHOD_ENTRY')||(scope.clockKind==='ATOMIC_MICROSTEP'&&['QUALIFIED_LOOKUP','PRIOR_SCOPED_EXIT'].includes(action.entryKind)),'CUT_UNQUALIFIED_CLOCK_ENTRY');
 need(plan.source.files&&token(plan.source.language)&&token(plan.source.evidenceRef)&&scope.distinctLocations===true,'CUT_SOURCE');
 const sourceRef=digest({language:plan.source.language,files:plan.source.files}),qualificationRef=digest(plan.source),scopeRef=digest(scope),actorRef=digest({actor:scope.actor,scopeRef}),actionRef=digest({sourceRef,qualificationRef,scopeRef,action,params:plan.params,resultType:plan.resultType,resultProjection:plan.resultProjection});
 const anchors=anchorMap(plan),outer=anchors.get(action.anchor);
 need(outer,'CUT_ACTION_SOURCE');
 return {sourceRef,qualificationRef,scopeRef,actorRef,actionRef,anchors,outer};
}
function slotsOf(plan,binding){
 const declarations_=declarations(plan.state,'cut state',{finite:true});
 need(Array.isArray(plan.locations)&&plan.locations.length===declarations_.size,'CUT_LOCATION_DOMAIN');
 const names=new Set(),physical=new Set(),locs=new Map();
 for(const loc of plan.locations){
  need(exactKeys(loc,['slot','selector','projection','anchor'])&&declarations_.has(loc.slot)&&!names.has(loc.slot)&&
       token(loc.selector)&&token(loc.projection)&&binding.anchors.has(loc.anchor),'CUT_LOCATION');
  const identity={sourceRef:binding.sourceRef,scopeRef:binding.scopeRef,resource:plan.scope.resource,epoch:plan.scope.epoch,selector:loc.selector,anchor:loc.anchor};
  const locRef=digest(identity),physicalKey=digest({resource:identity.resource,epoch:identity.epoch,selector:identity.selector});
  need(!physical.has(physicalKey),'CUT_UNQUALIFIED_ALIAS');physical.add(physicalKey);names.add(loc.slot);
  locs.set(loc.slot,{...loc,identity,locationRef:locRef});
 }
 return {declarations_,locs};
}
function branchOf(plan,binding,branch,envTypes,states){
 need(exactKeys(branch,['id','guard','result','updates','exit','events'])&&token(branch.id)&&
      infer(branch.guard,envTypes)==='bool'&&exactKeys(branch.exit,['kind','label','next'])&&token(branch.exit?.kind)&&token(branch.exit?.label)&&token(branch.exit?.next)&&
      ['RETURN','CONTROL_CONTINUATION','PREFIX_BOUNDARY'].includes(branch.exit.kind),'CUT_BRANCH');
 // Existing pure scalar BIL is kept as a projection of the typed effect cut.
 // Its empty external effect list must never stand for an empty source journal.
 const scalarIR=normalizeIR({params:plan.params,state:plan.state,result:plan.resultType,expr:branch.result,updates:branch.updates,effects:[]});
 const model=prepareIR(scalarIR),read=new Set(),guardRead=new Set(),writes=new Set(),refs=new Set();
 const guardReads=stateReads(branch.guard,states),expectedReads=new Set(guardReads);
 stateReads(branch.result,states,expectedReads);
 for(const e of Object.values(branch.updates))stateReads(e,states,expectedReads);
 need(Array.isArray(branch.events)&&branch.events.length>0&&branch.events.length<=32,'CUT_EVENT_DOMAIN');
 let position=-1,exits=0;
 for(const [index,event] of branch.events.entries()){
  need(exactKeys(event,['access','slot','operation','order','anchor'])&&['READ','WRITE','RMW','EXIT'].includes(event.access)&&
       token(event.operation)&&token(event.order),'CUT_EVENT');
  const a=binding.anchors.get(event.anchor);
  need(a&&coveredBy(a,binding.outer)&&a.start>=position,'CUT_EVENT_SOURCE_ORDER');position=a.start;
  refs.add(event.anchor);
  if(event.access==='EXIT'){
   need(event.slot===null&&index===branch.events.length-1,'CUT_CONTROL_EXIT_ORDER');exits++;continue;
  }
  need(states.has(event.slot),'CUT_UNKNOWN_EFFECT_TARGET');
  if(event.access==='READ'||event.access==='RMW'){if(!writes.has(event.slot))read.add(event.slot);if(!writes.size)guardRead.add(event.slot);}
  if(event.access==='WRITE'||event.access==='RMW'){
   need(!writes.has(event.slot),'CUT_MULTIPLE_WRITES_REQUIRE_FINER_IR');writes.add(event.slot);
  }
 }
 need(exits===1&&same(sorted(writes),Object.keys(branch.updates).sort()),'CUT_EFFECT_UPDATE_COVERAGE');
 need([...expectedReads].every(x=>read.has(x))&&[...guardReads].every(x=>guardRead.has(x)),'CUT_UNQUALIFIED_STATE_READ');
 return {branch,scalarIR,model,anchors:sorted(refs)};
}
function trace(branch,before,after,result,locs){
 const state={...before},journal=[];
 for(const e of branch.events){
  if(e.access==='EXIT'){journal.push({...e,value:result,control:branch.exit});continue;}
  const entry={...e,locationRef:locs.get(e.slot).locationRef};
  if(e.access==='READ'||e.access==='RMW')entry.observed=state[e.slot];
  if(e.access==='WRITE'||e.access==='RMW'){entry.before=state[e.slot];entry.after=after[e.slot];state[e.slot]=after[e.slot];}
  journal.push(entry);
 }
 need(same(state,after),'CUT_FRAME_JOURNAL');
 return journal;
}
function openRow(reason){
 return {status:'UNKNOWN',reason,Rminus:[],Rplus:{kind:'OPEN',carrierClosed:false,reason},
         after:null,exit:null,journal:null,liveRuntime:'UNKNOWN'};
}
export function compileCut(plan){
 const bind_=bind(plan),cutRef=digest(plan),base={format:'sbs.qualified-local-relation/1',cutRef,sourceRef:bind_.sourceRef,qualificationRef:bind_.qualificationRef,scopeRef:bind_.scopeRef,
  actorRef:bind_.actorRef,actionRef:bind_.actionRef,action:plan.action,authority:plan.scope.authority,
  clock:plan.scope.clock,clockKind:plan.scope.clockKind,actorKind:plan.scope.actorKind,liveRuntime:'UNKNOWN',mayPromoteLive:false,policyFiltered:false,composition:'NOT_QUALIFIED',outsideCarrier:'OPEN_UNQUALIFIED',journalAuthority:'DERIVED_FROM_QUALIFIED_SOURCE_IR_NOT_NATIVE_TRACE'};
 if(plan.status==='UNKNOWN'){
  need(token(plan.reason)&&plan.branches===null&&plan.state===null&&plan.params===null&&plan.locations===null&&
        plan.resultType===null&&plan.precondition===null&&plan.resultProjection===null&&plan.externalCoverage==='UNKNOWN','CUT_UNKNOWN_MUST_NOT_SUPPLY_SUCCESSOR');
  return {...base,status:'UNKNOWN',locations:null,lowerCount:0,outerKind:'OPEN',gap:openRow(plan.reason),rows:[]};
 }
 need(plan.reason===null&&Array.isArray(plan.params)&&Array.isArray(plan.state)&&token(plan.resultType)&&token(plan.resultProjection)&&
  plan.externalCoverage==='ONLY_DECLARED_CUT_LOCAL_EFFECTS'&&token(plan.outsideReason),'CUT_UNQUALIFIED_ACTION');
 const {declarations_:states,locs}=slotsOf(plan,bind_),params=declarations(plan.params,'cut parameters',{finite:true});
 for(const p of params.keys())need(!states.has(p),'CUT_PARAM_STATE_CONFLATION');
 const all=new Map([...params,...states]),envTypes=typeMap(all);
 need(infer(plan.precondition,envTypes)==='bool','CUT_PRECONDITION');
 need(Array.isArray(plan.branches)&&plan.branches.length>0&&plan.branches.length<=32&&
   new Set(plan.branches.map(b=>b.id)).size===plan.branches.length,'CUT_BRANCH_COVERAGE');
 const bs=plan.branches.map(b=>branchOf(plan,bind_,b,envTypes,states)),rows=[];
 for(const cell of enumerate(all)){
  const entry={before:Object.fromEntries([...states.keys()].map(k=>[k,cell[k]])),params:Object.fromEntries([...params.keys()].map(k=>[k,cell[k]])),
    cutRef,control:{entry:plan.action.entry,kind:plan.action.entryKind,requires:plan.action.controlRequires},actorRef:bind_.actorRef,actionRef:bind_.actionRef,scopeRef:bind_.scopeRef};
  const pointRef=digest(entry),env=new Map(Object.entries(cell).map(([k,v])=>[k,exact(v)]));
  if(!exactValue(plan.precondition,env)){
   rows.push({...entry,pointRef,status:'OUTSIDE_DECLARED_CUT',reason:plan.outsideReason,Rminus:[],
              Rplus:{kind:'NOT_ADMITTED_BY_THIS_SCOPE',notAReject:true},after:null,exit:null,journal:null});
   continue;
  }
  const chosen=bs.filter(x=>exactValue(x.branch.guard,env));
  need(chosen.length===1,'CUT_GUARDS_NOT_DISJOINT_TOTAL');
  const {branch,model}=chosen[0],out=stepModel(model,env);
  need(out.type==='outcome','CUT_SCALAR_POST_UNQUALIFIED');
  const result=singleton(out.result),after=Object.fromEntries([...out.state].map(([k,v])=>[k,singleton(v)]));
  need(result!==undefined&&Object.values(after).every(v=>v!==undefined),'CUT_NON_EXACT_RESULT');
  const journal=trace(branch,entry.before,after,result,locs),transition={pointRef,actorRef:bind_.actorRef,actionRef:bind_.actionRef,qualificationRef:bind_.qualificationRef,after,outcome:{type:plan.resultType,value:result,
       observedAt:branch.exit.kind},exit:branch.exit,journal,sourceRef:bind_.sourceRef,scopeRef:bind_.scopeRef};
  const relationRef=digest(transition);
  rows.push({...entry,pointRef,status:'QUALIFIED_PROJECTED_EXACT',branch:branch.id,after,outcome:transition.outcome,
    exit:transition.exit,journal,relationRef,Rminus:[relationRef],Rplus:{kind:'EXACT_PROJECTED',rows:[relationRef],onlyUnderScope:true}});
 }
 const lowerCount=rows.filter(r=>r.status==='QUALIFIED_PROJECTED_EXACT').length;
 need(lowerCount>0,'CUT_EMPTY_ADMITTED_DOMAIN');
 return {...base,status:'QUALIFIED_PROJECTED',locations:[...locs.values()],precondition:plan.precondition,
   resultProjection:plan.resultProjection,scalarIRs:bs.map(b=>({branch:b.branch.id,guard:b.branch.guard,
      scalarOnly:true,ir:b.scalarIR})),rows,lowerCount,domainCells:rows.length,
   outsideCount:rows.length-lowerCount,outerKind:'EXACT_ONLY_IN_DECLARED_PROJECTED_SCOPE'};
}

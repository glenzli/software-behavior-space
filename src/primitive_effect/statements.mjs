// Frozen narrow normalized typed statement calculus. Synthetic fixture math,
// not a C++ parser, actual typed declaration admission or runtime authority.
import {digest,same,need} from '../qualified_cut/admission.mjs';
import {initial,CATALOGUE,catalogueRef,vectorObservations,support} from './tape.mjs';
export const SUBSET='9d05a87e184034dde426faf6b33e4dc14dbd23a5d63aa52d57366439088efb32';
export const VERSION='SYNTHETIC_TYPED_SCALAR_ORDERED_STATEMENTS_V1';
const AUTH='DECLARED_SYNTHETIC_TYPED_STATEMENT_MATH_FIXTURE_NOT_ACTUAL_CLANG_AST_OR_CPP_QUALIFICATION';
const RESPONSE='ASSUMED_INDEPENDENT_SYNTHETIC_CONTRACT';
const scopes='SYNTHETIC_CONDITIONAL_PAIR_CARRIER_ALIGNMENT_NOT_RUNTIME';
const v=x=>['var',x],lit=x=>['lit',x],empty=()=>['orderedEmpty'];
const keys=(x,ks)=>x&&Object.getPrototypeOf(x)===Object.prototype&&same(Object.keys(x).sort(),[...ks].sort());
const types=new Set(['u32','bool']);
const id=x=>typeof x==='string'&&x.length<=200&&/^synthetic\/[A-Za-z0-9_/-]+$/.test(x);
const assumptions=[
 'same declared owner epoch and full projected frame through reset and local collect',
 'declared positive reader count equals occupied live slots at initial pair cut',
 'selected slot engaged including active null N distinct from disengaged X',
 'qualified conditional reset completion exactly one unit decrement without wrap with selected slot absent, other ports preserved',
 'distinct retained external owner control blocks A/B and no last-owner deleter/interference/reentry',
 'all admitted primitive responses normal, complete declared projected frame, scalar locals immutable, no exceptional effects or cleanup',
 'complete normal enclosing reset and synthetic collect method completion provide conditional pair clock2 only',
 'old unoffered items retained as OPEN, no physical occurrence claims'];
const roles=['readerCount','retiredVector','slots'];
export function bindSyntheticFixture(f){
 need(keys(f,['sourceFixture','sourceRef','scope','scopeRef','ownerPatternRef','epochPatternRef','locationRoles'])&&
  keys(f.sourceFixture,['format','fixtureName','subsetRef','authority','method','actualRuntime'])&&
  f.sourceFixture.format==='sbs.synthetic-normalized-typed-statement-fixture/1'&&
  f.sourceFixture.subsetRef===SUBSET&&f.sourceFixture.authority===AUTH&&
  typeof f.sourceFixture.fixtureName==='string'&&f.sourceFixture.fixtureName.length<=128&&
  f.sourceFixture.actualRuntime==='UNKNOWN'&&f.sourceRef===digest(f.sourceFixture),'SYNTHETIC_FIXTURE_IDENTITY');
 need(keys(f.scope,['kind','sourceRef','oldInputTemplateReceiptSHA','typedCallerAST','actualInitializedReachability',
  'assumptions','actualRuntime','mayPromoteLive','newActualRows'])&&
  f.scope.kind===scopes&&f.scope.sourceRef===f.sourceRef&&/^[a-f0-9]{64}$/.test(f.scope.oldInputTemplateReceiptSHA)&&
  f.scope.typedCallerAST==='ABSENT_NO_SOURCE_QUALIFICATION'&&f.scope.actualInitializedReachability==='UNKNOWN'&&
  same(f.scope.assumptions,assumptions)&&f.scope.actualRuntime==='UNKNOWN'&&f.scope.mayPromoteLive===false&&
  f.scope.newActualRows===0&&f.scopeRef===digest(f.scope)&&
  f.ownerPatternRef===digest({scopeRef:f.scopeRef,role:'declaredSyntheticOwner'})&&
  f.epochPatternRef===digest({scopeRef:f.scopeRef,role:'declaredSyntheticEpoch'})&&
  keys(f.locationRoles,roles)&&roles.every(k=>f.locationRoles[k]===digest({scopeRef:f.scopeRef,role:k})),
  'SYNTHETIC_SCOPE_RESOURCE_AUTHORITY');
 const method=f.sourceFixture.method,body=method?.statements;
 need(keys(method,['type','directOwner','statements'])&&method.type==='bool()'&&method.directOwner===true&&
  Array.isArray(body)&&body.length>0&&body.length<=24,'STATEMENT_BODY_SHAPE');
 // Independent full structure/lexical roster before symbolic evaluation.
 // No requirement or source result participates.
 const sites=new Map(),binders=new Map();let numIf=0;
 const register=(site,role)=>digest({scopeRef:f.scopeRef,sourceRef:f.sourceRef,site,role});
 const anchor=(x,role)=>{
  need(id(x.site)&&!sites.has(x.site),'STATEMENT_SITE_IDENTITY');
  const sourceAnchorRef=digest({sourceRef:f.sourceRef,site:x.site,syntax:x,role});
  const a={site:x.site,role,sourceAnchorRef};sites.set(x.site,a);return a;
 };
 const primitive=(n,kind,want)=>{
  const op=n.primitive,load=op==='LoadSC',read=kind==='PrimitiveRead';
  need(keys(n,read?['kind','primitive','site','declaredLocationRole','receiverRole','normalPrimitiveResponse','resultType',...(load?['memoryOrder']:[])]:
   ['kind','primitive','site','declaredLocationRole','receiverRole','normalPrimitiveResponse'])&&n.kind===kind&&
   (read?(load||op==='ReadEmpty')&&n.resultType===want&&want===(load?'u32':'bool'):op==='ClearOrdered')&&
   n.receiverRole==='SAME_DECLARED_OWNER'&&n.declaredLocationRole===(load?'readerCount':'retiredVector')&&
   n.normalPrimitiveResponse===RESPONSE&&(!load||n.memoryOrder==='SeqCst')&&
   CATALOGUE[op]?.field===n.declaredLocationRole,'STATEMENT_PRIMITIVE_TYPE_OR_RESOURCE');
  const a=anchor(n,'primitive:'+op);
  return {...n,...a,ownerPatternRef:f.ownerPatternRef,epochPatternRef:f.epochPatternRef,
    locationRef:f.locationRoles[n.declaredLocationRole],
    contractRef:digest({scopeRef:f.scopeRef,catalogueRef,primitive:op,sourceAnchorRef:a.sourceAnchorRef}),
    ...(read?{registerRef:register(n.site,'temporary:'+want)}:{})};
 };
 function expr(n,want){
  need(types.has(want)&&n&&typeof n==='object','STATEMENT_EXPRESSION_TYPE');
  if(n.kind==='PrimitiveRead')return primitive(n,'PrimitiveRead',want);
  need(keys(n,['kind','site','binderRef','type'])&&n.kind==='Use'&&n.type===want&&
   binders.get(n.binderRef)?.type===want,'STATEMENT_UNBOUND_OR_WRONG_TYPE_USE');
  return {...n,...anchor(n,'typed-local-use'),registerRef:binders.get(n.binderRef).registerRef};
 }
 const plan=body.map((s,i)=>{
  need(s&&typeof s==='object','STATEMENT_UNSUPPORTED_SYNTAX');
  if(s.kind==='Return'){
   need(keys(s,['kind','site','type','expression'])&&i===body.length-1&&s.type==='bool','STATEMENT_RETURN_SHAPE');
   const a=anchor(s,'normal-return');return {...s,...a,expression:expr(s.expression,'bool')};
  }
  need(i<body.length-1,'STATEMENT_FINAL_RETURN_REQUIRED');
  if(s.kind==='Declare'){
   need(keys(s,['kind','site','binderRef','type','const','initializer'])&&id(s.binderRef)&&
    !binders.has(s.binderRef)&&types.has(s.type)&&s.const===true,'STATEMENT_IMMUTABLE_SCALAR_DECL_REQUIRED');
   const a=anchor(s,'immutable-scalar-declaration'),rhs=expr(s.initializer,s.type),registerRef=register(s.site,'bound:'+s.type);
   binders.set(s.binderRef,{type:s.type,registerRef,definition:a.sourceAnchorRef});
   return {...s,...a,registerRef,initializer:rhs};
  }
  need(s.kind==='If'&&keys(s,['kind','site','condition','then','else'])&&++numIf<=1&&
   Array.isArray(s.then)&&s.then.length===1&&Array.isArray(s.else)&&s.else.length===0,'STATEMENT_ONLY_ONE_NARROW_IF');
  const a=anchor(s,'if'),c=s.condition;
  need(keys(c,['kind','site','operand','zeroType','zeroValue'])&&c.kind==='EqualTypedZero'&&c.zeroType==='u32'&&
   c.zeroValue===0,'STATEMENT_GUARD_TYPE');
  const ca=anchor(c,'typed-eq-zero'),operand=expr(c.operand,'u32');
  return {...s,...a,condition:{...c,...ca,operand},then:[primitive(s.then[0],'PrimitiveWrite')]};
 });
 need(plan.at(-1)?.kind==='Return','STATEMENT_FINAL_RETURN_REQUIRED');
 const roster={format:'sbs.synthetic-normalized-typed-statement-roster/1',sourceRef:f.sourceRef,scopeRef:f.scopeRef,
  sites:[...sites.values()],localBindings:[...binders].map(([binderRef,b])=>({binderRef,...b})),
  feasibleBranchCountNotAsserted:true,syntacticPaths:numIf?2:1,
  allStatementsAndBindingsAdmitted:true,sourceASTQualification:'ABSENT_SYNTHETIC_NORMALIZED_FIXTURE_ONLY'};
 return {fixture:f,plan,roster:{...roster,seal:digest(roster)}};
}
function freshState(post){return {store:structuredClone(post),regs:new Map(),guards:[],trace:[],path:[],status:'ACTIVE',reads:new Set(),writes:new Set()};}
function trace(p,n,role,extra={}){
 p.trace.push({step:p.trace.length+1,kind:role,sourceAnchorRef:n.sourceAnchorRef,site:n.site,...extra});
}
function emit(p,n,extra={}){
 trace(p,n,'PRIMITIVE',{primitive:n.primitive,locationRef:n.locationRef,ownerPatternRef:n.ownerPatternRef,
  epochPatternRef:n.epochPatternRef,contractRef:n.contractRef,...extra});
}
function stop(p,n){
 p.status='OPEN';p.frontier={site:n.site,sourceAnchorRef:n.sourceAnchorRef,primitive:n.primitive,
  reason:'NORMAL_RESPONSE_OR_COMPLETE_PROJECTED_FRAME_UNQUALIFIED'};
}
function put(p,r,type,term,definition){
 need(!p.regs.has(r),'STATEMENT_SSA_REGISTER_REDEFINED');
 p.regs.set(r,{type,term,definition});return p.regs.get(r);
}
function get(p,r,type){
 const q=p.regs.get(r);need(q?.type===type,'STATEMENT_SSA_DEF_USE_TYPE');return q;
}
function evalExpr(p,n,withdrawn){
 if(n.kind==='Use'){
  const z=get(p,n.registerRef,n.type);
  trace(p,n,'SSA_USE',{binderRef:n.binderRef,registerRef:n.registerRef,resolvedTerm:z.term,definition:z.definition,type:n.type});
  return {ref:n.registerRef,...z};
 }
 if(withdrawn.has(n.site)){stop(p,n);return null;}
 const term=n.primitive==='LoadSC'?p.store.readerCount:['isEmpty',p.store.retiredVector];
 const z=put(p,n.registerRef,n.resultType,term,n.sourceAnchorRef);
 p.reads.add(n.declaredLocationRole);
 emit(p,n,{role:'READ',registerRef:n.registerRef,type:n.resultType,value:term,
  ...(n.primitive==='ReadEmpty'?{vectorAtRead:p.store.retiredVector}:{memoryOrder:n.memoryOrder})});
 return {ref:n.registerRef,...z};
}
function executeClear(p,n,withdrawn){
 if(withdrawn.has(n.site)){stop(p,n);return;}
 emit(p,n,{role:'WRITE',before:p.store.retiredVector,after:empty()});
 p.store.retiredVector=empty();p.writes.add(n.declaredLocationRole);
}
function fork(p){
 return {...p,store:structuredClone(p.store),regs:new Map(p.regs),guards:[...p.guards],trace:[...p.trace],path:[...p.path],
  reads:new Set(p.reads),writes:new Set(p.writes)};
}
// Explicit hypothetical enclosing reset contract for this new fixture,
// derived from the same Stage80 primitive term semantics, not old row values
// or old caller/source identity. No independent destructor completion.
function reset(f){
 const pre=initial(),post={...pre,readerCount:['sub',pre.readerCount,lit(1)],slots:['slotDisengaged',pre.slots,v('slot')]};
 const guard=[['engaged',pre.slots,v('slot')],['positive',pre.readerCount],['countEqualsOccupied',pre.readerCount,pre.slots]];
 const event=(op,loc,x)=>({primitive:op,locationRef:f.locationRoles[loc],ownerPatternRef:f.ownerPatternRef,
  epochPatternRef:f.epochPatternRef,syntheticSiteRef:digest({sourceRef:f.sourceRef,role:'syntheticReset',primitive:op}),
  contractRef:digest({scopeRef:f.scopeRef,primitive:op,catalogueRef}),...x});
 return {pre,post,guard,primitiveEvents:[
  event('QualifiedEngagedCallerGuard','slots',{slot:v('slot'),engaged:lit(true)}),
  event('RMWUnitSubtractSC','readerCount',{old:pre.readerCount,new:post.readerCount,argument:1,oldDiscarded:true,memoryOrder:'SeqCst'}),
  event('QualifiedResetBoundary','slots',{slot:v('slot'),engagedAfter:lit(false),postSlots:post.slots})],
  completedClock:1,authority:'DECLARED_SYNTHETIC_NORMAL_ENCLOSING_RESET_CONTRACT_ONLY'};
}
export function deriveSynthetic(f,withdrawnSites=[]){
 const {plan,roster}=bindSyntheticFixture(f),r=reset(f);
 const withdraw=new Set(withdrawnSites);
 need(Array.isArray(withdrawnSites)&&withdraw.size===withdrawnSites.length&&[...withdraw].every(site=>
  roster.sites.some(z=>z.site===site&&z.role.startsWith('primitive:'))),'STATEMENT_UNKNOWN_WITHDRAWAL_SITE');
 // The private withdrawal control represents unavailable response authority;
 // it is not a public API permitting arbitrary source/response admission.
 let paths=[freshState(r.post)];
 for(const n of plan)paths=paths.flatMap(p=>{
  if(p.status==='OPEN')return [p];
  need(p.status==='ACTIVE','STATEMENT_FALLTHROUGH_AFTER_RETURN');
  if(n.kind==='Declare'){
   const z=evalExpr(p,n.initializer,withdraw);if(!z)return [p];
   put(p,n.registerRef,n.type,z.term,n.sourceAnchorRef);
   trace(p,n,'SSA_BIND',{binderRef:n.binderRef,registerRef:n.registerRef,initializerRegisterRef:z.ref,
    type:n.type,resolvedTerm:z.term,initializerDefinition:z.definition});
   return [p];
  }
  if(n.kind==='If'){
   const z=evalExpr(p,n.condition.operand,withdraw);if(!z)return [p];
   const pred=['eq',z.term,lit(0)];
   return [true,false].map(entered=>{
    const q=fork(p),guard=entered?pred:['not',pred];
    q.guards.push(guard);q.path.push(entered);
    trace(q,n.condition,'GUARD',{operandRegisterRef:z.ref,operandDefinition:z.definition,guard,
     predicateSSA:entered?['eq',['reg',z.ref],lit(0)]:['not',['eq',['reg',z.ref],lit(0)]],entered});
    if(entered)executeClear(q,n.then[0],withdraw);
    return q;
   });
  }
  const z=evalExpr(p,n.expression,withdraw);if(!z)return [p];
  trace(p,n,'PRIMITIVE',{primitive:'NormalReturn',registerRef:z.ref,type:'bool',value:z.term,
   definition:z.definition,contractRef:digest({scopeRef:f.scopeRef,primitive:'NormalReturn',sourceAnchorRef:n.sourceAnchorRef,catalogueRef})});
  p.outcome=z.term;p.returnRegisterRef=z.ref;p.status='COMPLETE';return [p];
 });
 need(paths.length>=1&&paths.length<=roster.syntacticPaths&&
  new Set(paths.map(p=>JSON.stringify(p.path))).size===paths.length&&
  (withdraw.size>0||paths.length===roster.syntacticPaths&&paths.every(p=>p.status==='COMPLETE')),'STATEMENT_PATH_BOUND');
 const completed=[];
 for(const p of paths){
  const primitiveEvents=p.trace.filter(e=>e.kind==='PRIMITIVE');
  const common={path:p.path,guards:p.guards,trace:p.trace,primitiveEvents,ssaRegisters:[...p.regs].map(([registerRef,z])=>({registerRef,...z})),
   resetGuards:r.guard,knownConditionalResetClock:r.completedClock,actualRuntime:'UNKNOWN'};
  if(p.status==='OPEN'){
   completed.push({...common,status:'OPEN',frontier:p.frontier,post:null,outcome:null,methodClock:null,collectClock:null,
    projectedFootprintComplete:false,mayRead:null,mayWrite:null,actualRminus:[],actualRplus:{kind:'OPEN',carrierClosed:false}});continue;
  }
  need(p.status==='COMPLETE','STATEMENT_UNCLOSED_RESPONSE');
  const o=vectorObservations(p.store.retiredVector),clock=r.completedClock+1,count=primitiveEvents.filter(x=>x.primitive==='ClearOrdered').length;
  // Role outputs mechanically project current symbolic terms, not fitted
  // branch/outcome constants from the old source or expected oracle.
  const roleMap={nBefore:r.pre.readerCount,nMiddle:r.post.readerCount,nFinal:p.store.readerCount,
   VBefore:r.pre.retiredVector,VMiddle:r.post.retiredVector,VFinal:p.store.retiredVector,
   bBefore:['not',['isEmpty',r.pre.retiredVector]],bMiddle:['not',['isEmpty',r.post.retiredVector]],
   bFinal:['not',['isEmpty',p.store.retiredVector]],returnBool:p.outcome,
   jointVectorEquality:o.equality,finalMembership:o.membership,clearExpressionCount:lit(count),methodClock:lit(clock)};
  completed.push({...common,status:'COMPLETE_SYNTHETIC_CONDITIONAL_RESPONSE',post:p.store,outcome:p.outcome,
   returnRegisterRef:p.returnRegisterRef,collectClock:1,methodClock:clock,clearExpressionCount:count,roleMap,
   sufficientBranchTermSupports:Object.fromEntries(Object.entries(roleMap).map(([k,t])=>[k,support(t)])),
   projectedFootprintComplete:true,mayRead:[...p.reads],mayWrite:[...p.writes],
   framePreserved:Object.keys(p.store).filter(k=>!p.writes.has(k))});
 }
 return {format:VERSION,sourceRef:f.sourceRef,scopeRef:f.scopeRef,ownerPatternRef:f.ownerPatternRef,
  epochPatternRef:f.epochPatternRef,roster,reset:r,paths:completed,withdrawnSites:[...withdraw],
  sourceASTQualification:'ABSENT_SYNTHETIC_NORMALIZED_FIXTURE_ONLY',sourceQualificationIssued:false,
  newActualRows:0,actualRuntime:'UNKNOWN',mayPromoteLive:false};
}

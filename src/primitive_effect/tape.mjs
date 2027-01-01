// Narrow symbolic interpreter for already-qualified primitive response roles.
// This is not a source frontend, solver, resource alias oracle or physical IR.
import {digest,same,need} from '../qualified_cut/admission.mjs';
export const TERM_VERSION='WAVE_ORDERED_SYMBOLIC_TERMS_V1';
const v=x=>['var',x],lit=x=>['lit',x],empty=['orderedEmpty'],ordered=x=>['orderedInput',x];
export const initial=()=>({readerCount:v('readerCount'),retiredVector:ordered('retired'),fuel:v('fuel'),
 current:v('current'),callback:v('callback'),slots:v('slots')});
const seq=['readerCount','retiredVector','fuel','current','callback','slots'];
const responseScope='CONDITIONAL_COMPLETE_NORMAL_RESPONSE_AND_FULL_PROJECTED_FRAME';
export const CATALOGUE={
 LoadSC:{role:'READ',field:'readerCount',type:'u32',order:'SeqCst',
  meaning:'qualified same-resource load; in this serial/no-interference scope observed value equals current store; separate SSA register'},
 ClearOrdered:{role:'WRITE',field:'retiredVector',type:'ordered retained labels',order:'serial source order',
  meaning:'normal standard vector.clear in retained A/B/no last-owner/no reentry/alias interference/resource-failure scope; visible expression even if unchanged'},
 ReadEmpty:{role:'READ',field:'retiredVector',type:'bool from ordered retained labels',order:'serial source order',
  meaning:'normal standard vector.empty reads current store, not pre-state if prior clear'},
 NormalReturn:{role:'EXIT',field:null,type:'bool',order:'serial source order',
  meaning:'return qualified empty-result SSA; one complete collect boundary only'},
 RMWUnitSubtractSC:{role:'RMW',field:'readerCount',type:'u32',order:'SeqCst',
  meaning:'unit fetch_sub old value read+write; mathematical n-1 only under admitted positive count/no wrap; old result discarded'},
 QualifiedEngagedCallerGuard:{role:'CALLER_GUARD',field:'slots',type:'slot index',order:'caller guard',
  meaning:'explicit reviewed caller text and fixed engaged live occurrence, n=occupied>0; no actual caller AST or disabled reset response'},
 QualifiedResetBoundary:{role:'RESET_COMPLETION',field:'slots',type:'slot index',order:'complete caller boundary',
  meaning:'conditional standard optional reset returns after exactly one typed destructor of bound live slot; selected slot absent; no asserted internal ordering or raw destructor clock'},
 GuardEqualZero:{role:'CONTROL',field:null,type:'bool',order:'source control',
  meaning:'test loaded SSA == typed u32 zero before branching; no second memory read'}
};
export const catalogueRef=digest(CATALOGUE);
export function contextRef(c){return digest(c);}
export function operation(c,primitive,sourceAnchorRef,extra={}){
 const spec=CATALOGUE[primitive];need(spec,'PRIMITIVE_UNSUPPORTED_RULE');
 const binding=spec.field===null?null:c.locations[spec.field];
 return {primitive,sourceAnchorRef,locationRef:binding?.locationRef??null,fieldAnchorRef:binding?.fieldAnchorRef??null,
  ownerRef:c.ownerRef,epochRef:c.epochRef,contractRef:digest({catalogueRef,primitive,contextRef:contextRef(c)}),...extra};
}
function validOp(c,x){
 const spec=CATALOGUE[x.primitive];if(!spec)return false;
 const binding=spec.field===null?null:c.locations[spec.field];
 return same(x.locationRef,binding?.locationRef??null)&&same(x.fieldAnchorRef,binding?.fieldAnchorRef??null)&&
  x.ownerRef===c.ownerRef&&x.epochRef===c.epochRef&&c.primitiveAnchors[x.primitive]===x.sourceAnchorRef&&
  x.contractRef===digest({catalogueRef,primitive:x.primitive,contextRef:contextRef(c)});
}
function stop(reason,events,guards){
 return {status:'OPEN',reason,knownConditionalPrefix:{events,guards},post:null,outcome:null,exit:null,completedClock:null,
  mayRead:null,mayWrite:null,framePreserved:null,footprintComplete:false,Rminus:[],Rplus:{kind:'OPEN',carrierClosed:false},
  actualRuntime:'UNKNOWN',mayPromoteLive:false};
}
const set=(xs,x)=>{if(!xs.includes(x))xs.push(x);};
export function interpret(c,tape,store=initial(),boundary='COLLECT'){
 // Contract is supplied only by the fixed independently typed source adapter.
 // Even this symbolic prefix is not an actual witness, and unknown footprint
 // cannot be bounded by lexical field names or silently treated as identity.
 const events=[],guards=[],controlBindings=[],reads=[],writes=[],regs={},sig={...store};
 if(c.authority!==responseScope||!c.serialNoInterference||!c.completeProjectedFrame||!c.standardResponses||!c.lifetimeAliasRetained)
  return stop('UNQUALIFIED_PRIMITIVE_RESPONSE_OR_FRAME',events,guards);
 if(!same(Object.keys(sig).sort(),[...seq].sort()))return stop('UNQUALIFIED_PROJECTED_STORE',events,guards);
 let outcome=null,exit=null,clock=null,guarded=false,guardCase=null,rmw=false;
 const append=(x,extra={})=>events.push({primitive:x.primitive,sourceAnchorRef:x.sourceAnchorRef,locationRef:x.locationRef,
  contractRef:x.contractRef,...extra});
 for(const x of tape){
  if(exit!==null)return stop('NO_NORMAL_FALLTHROUGH_AFTER_BOUNDARY',events,guards);
  if(!validOp(c,x))return stop('UNQUALIFIED_PRIMITIVE_OR_RESOURCE_BINDING',events,guards);
  switch(x.primitive){
   case 'LoadSC':
    if(regs.r0!==undefined)return stop('NON_FRESH_LOAD_REGISTER',events,guards);
    regs.r0=sig.readerCount;set(reads,'readerCount');append(x,{register:'r0',value:regs.r0});break;
   case 'GuardEqualZero':{
    if(regs.r0===undefined||guarded||typeof x.guardValue!=='boolean')
     return stop('UNQUALIFIED_GUARD_VALUE',events,guards);
    const pred=['eq',regs.r0,lit(0)],resolved=x.guardValue?pred:['not',pred];
    guards.push(resolved);controlBindings.push({sourceAnchorRef:x.sourceAnchorRef,observedRegister:'r0',
     predicateSSA:x.guardValue?['eq',['reg','r0'],lit(0)]:['not',['eq',['reg','r0'],lit(0)]],
     selectedGuardValue:x.guardValue,resolvedPredicate:resolved,sourceReadReused:true});guarded=true;guardCase=x.guardValue;break;}
   case 'ClearOrdered':
    if(!guarded||guardCase!==true)return stop('UNQUALIFIED_CLEAR_CONTROL',events,guards);
    append(x,{before:sig.retiredVector,after:empty});sig.retiredVector=empty;set(writes,'retiredVector');break;
   case 'ReadEmpty':
    if(!guarded||regs.r1!==undefined)return stop('UNQUALIFIED_EMPTY_READ',events,guards);
    regs.r1=['isEmpty',sig.retiredVector];set(reads,'retiredVector');
    append(x,{register:'r1',vector:sig.retiredVector,value:regs.r1});break;
   case 'NormalReturn':
    if(boundary!=='COLLECT'||regs.r1===undefined)return stop('UNQUALIFIED_RETURN_REGISTER',events,guards);
    outcome=regs.r1;append(x,{register:'r1',value:outcome});exit='RETURN_TO_CALLER';clock=1;break;
   case 'QualifiedEngagedCallerGuard':
    if(boundary!=='RESET'||guarded||c.callerAuthority!=='ARCHIVED_TEXT_CONDITIONAL_ENGAGED_RESET')
     return stop('UNQUALIFIED_CALLER_ENTRY',events,guards);
    guards.push(['engaged',sig.slots,v('slot')],['positive',sig.readerCount],['countEqualsOccupied',sig.readerCount,sig.slots]);
    set(reads,'slots');append(x,{slot:v('slot'),engaged:lit(true)});guarded=true;break;
   case 'RMWUnitSubtractSC':
    if(boundary!=='RESET'||!guarded||rmw||x.argument!==1||x.oldDiscarded!==true)
     return stop('UNQUALIFIED_RMW_OR_NO_WRAP',events,guards);
    regs.old=sig.readerCount;sig.readerCount=['sub',regs.old,lit(1)];rmw=true;
    set(reads,'readerCount');set(writes,'readerCount');append(x,{old:regs.old,new:sig.readerCount,argument:1,oldDiscarded:true});break;
   case 'QualifiedResetBoundary':
    if(boundary!=='RESET'||!rmw||c.callerAuthority!=='ARCHIVED_TEXT_CONDITIONAL_ENGAGED_RESET')
     return stop('UNQUALIFIED_OUTER_RESET_COMPLETION',events,guards);
    sig.slots=['slotDisengaged',sig.slots,v('slot')];set(writes,'slots');
    append(x,{slot:v('slot'),engagedBefore:lit(true),engagedAfter:lit(false),postSlots:sig.slots});
    outcome=lit(null);exit='NORMAL_FALLTHROUGH_COMPLETE_RESET';clock=1;break;
   default:return stop('UNSUPPORTED_PRIMITIVE',events,guards);
  }
 }
 if(exit===null)return stop('NORMAL_RESPONSE_NOT_COMPLETE',events,guards);
 return {status:'CONDITIONAL_COMPLETE_SYMBOLIC_RESPONSE',guards,controlBindings,observedSSARegisters:regs,events,post:sig,outcome,exit,completedClock:clock,
   responseCoverage:'EXACT_SYMBOLIC_ONLY_IN_ALREADY_QUALIFIED_PARENT_CONDITIONAL_SCOPE',
   clearExpressionCount:events.filter(x=>x.primitive==='ClearOrdered').length,
   qualifiedProjectedReads:reads,mayRead:reads,mayWrite:writes,framePreserved:seq.filter(k=>!writes.includes(k)),
   footprintComplete:true,footprintAuthority:'COMPLETE_DECLARED_PROJECTED_FRAME_NOT_PHYSICAL_FOOTPRINT',
   actualRuntime:'UNKNOWN',mayPromoteLive:false};
}
// Only this small term grammar is instantiated in the already declared
// carrier. No search, arbitrary code, dynamic expressions or general solver.
export function value(t,s,i,literal='B'){
 const q=x=>value(x,s,i,literal);
 switch(t[0]){
  case 'lit':return t[1];
  case 'var':return t[1]==='readerCount'?s.readers:t[1]==='slot'?i:t[1]==='literal'?literal:s[t[1]];
  case 'orderedInput':need(t[1]==='retired','PRIMITIVE_ORDERED_PORT');return s.retired;
  case 'orderedEmpty':return [];
  case 'sub':return q(t[1])-q(t[2]);
  case 'eq':return same(q(t[1]),q(t[2]));
  case 'not':return !q(t[1]);
  case 'positive':return q(t[1])>0;
  case 'engaged':return q(t[1])[q(t[2])]!=='X';
  case 'countEqualsOccupied':return q(t[1])===q(t[2]).filter(x=>x!=='X').length;
  case 'slotDisengaged':return q(t[1]).map((x,j)=>j===q(t[2])?'X':x);
  case 'isEmpty':return q(t[1]).length===0;
  case 'containsLiteral':return q(t[1]).some(x=>same(x,q(t[2])));
  default:throw Error('PRIMITIVE_TERM_UNSUPPORTED');
 }
}
export function instantiate(post,s,i){return {fuel:value(post.fuel,s,i),current:value(post.current,s,i),
 callback:value(post.callback,s,i),retired:value(post.retiredVector,s,i),readers:value(post.readerCount,s,i),slots:value(post.slots,s,i)};}
export function projectEmpty(t){
 need(t[0]==='isEmpty','PRIMITIVE_PROJECT_EMPTY');
 if(same(t[1],empty))return lit(true);
 need(same(t[1],ordered('retired')),'PRIMITIVE_UNKNOWN_ORDERED_TERM');
 return ['not',v('retiredNonempty')];
}
export function vectorObservations(after,before=ordered('retired')){
 // Exact structural reasoning over the two licensed terms, never raw JS
 // array identity, hashes, marginals or a claim of physical resource identity.
 need(same(before,ordered('retired')),'PRIMITIVE_UNKNOWN_PRE_VECTOR');
 if(same(after,before))return {equality:lit(true),membership:['containsLiteral',before,v('literal')]};
 need(same(after,empty),'PRIMITIVE_UNKNOWN_FINAL_VECTOR');
 return {equality:['isEmpty',before],membership:lit(false)};
}
export function support(t,out=new Set()){
 if(t[0]==='var'||t[0]==='orderedInput')out.add(t[1]);
 else if(t[0]!=='lit')for(const s of t.slice(1))if(Array.isArray(s))support(s,out);
 return [...out].sort();
}

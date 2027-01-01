import {prepareIR,stepModel,normalizeIR,exact,singleton,identifier} from '../compile/ir.mjs';
import {digest,sha,eq,need,PINS,bytes} from './admission.mjs';
import {inspect} from './frontend.mjs';
export const REQUEST='sbs.typescript-raw-qualification-request/1';
export const CONTRACT='ISOLATED_ES2022_EXACT_PRIMITIVE_STRING_OR_NULL_CALL_V1';
const exactKeys=(o,ks)=>o&&Object.getPrototypeOf(o)===Object.prototype&&eq(Object.keys(o).sort(),[...ks].sort());
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const token=x=>typeof x==='string'&&/^[A-Za-z_][A-Za-z0-9_.:-]{0,95}$/.test(x);
const entry=x=>typeof x==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,95}$/.test(x);
const file=x=>typeof x==='string'&&x.length<=256&&/^[A-Za-z0-9_.@/-]+\.ts$/.test(x)&&x.split('/').every(t=>t&&t!=='.'&&t!=='..');
const input=x=>x===null||(typeof x==='string'&&x.length<=256);
export function validate(r){
 need(exactKeys(r,['format','source','entry','caller'])&&r.format===REQUEST&&exactKeys(r.source,['language','file','sha256'])&&
  r.source.language==='TypeScript'&&file(r.source.file)&&hash(r.source.sha256)&&entry(r.entry),'TSQUAL_REQUEST');
 const c=r.caller;
 need(exactKeys(c,['id','contract','parameter','values'])&&c.contract===CONTRACT&&token(c.id)&&entry(c.parameter)&&
  Array.isArray(c.values)&&c.values.length>0&&c.values.length<=128&&c.values.every(input)&&
  new Set(c.values).size===c.values.length,'TSQUAL_CALLER_SCOPE_OR_INPUT_DOMAIN');
 identifier(c.parameter,'caller parameter');
}
function scope(r){
 return {callerId:r.caller.id,contract:CONTRACT,clockKind:'SERIAL_FUNCTION_CALL_COMPLETION',
  clock:'one declared isolated direct function-call boundary including ordinary local helper entry/return; not separate environment steps',
  actorKind:'DECLARED_SERIAL_CONTROL_CALLER',entryKind:'DIRECT_FUNCTION_ENTRY',
  paramIdentity:{name:r.caller.parameter,kind:'EXACT_PRIMITIVE_JS_STRING_OR_NULL',encoding:'JSON_STRING_AS_ES_STRING_OR_JSON_NULL',
   values:r.caller.values},persistentStateProjection:[],persistentStateQualification:'EMPTY_PROJECTION_QUALIFIED_ONLY_IF_AST_CLOSURE_IS_QUALIFIED',
  assumptions:['ordinary selected same-source function declarations in a clean isolated namespace; immutable local function bindings for the invocation',
   'exact primitive string inputs (not String objects/coercions), within the admitted finite declared caller domain and source type roster if present',
   'standard ECMAScript strict string equality and left-to-right short-circuit ||, successful parameter binding and ordinary direct helper calls',
   'no external interruption, stack or resource failure, no dynamic code, getters, imports or module initialization executed'],
  exclusions:['live module state/rebinding, DOM/global object resolution, actual external caller/receiver state, JS object inputs and outside source/caller carrier',
   'unrestricted input domain, runtime type-check guarantees, physical memory, allocation/stack failure and timing'],
  liveRuntime:'UNKNOWN',mayPromoteLive:false,policyFiltered:false};
}
function open(point,reason){
 return {...point,status:'UNKNOWN',reason,after:null,outcome:null,exit:null,journal:null,
  Rminus:[],Rplus:{kind:'OPEN',carrierClosed:false,reason},liveRuntime:'UNKNOWN'};
}
const run=(m,name,x)=>{
 const y=stepModel(m,new Map([[name,exact(x)]]));need(y.type==='outcome'&&y.state.size===0,'TSQUAL_SCALAR_UNQUALIFIED');
 const n=singleton(y.result);need(typeof n==='boolean','TSQUAL_SCALAR_NOT_BOOL');return n;
};
export function compileSource(request,raw){
 validate(request);need(Buffer.isBuffer(raw)&&sha(raw)===request.source.sha256,'TSQUAL_SOURCE_IDENTITY_DRIFT');
 const front=inspect(raw,request.source.file,request.entry),anchors=front.anchors,sourceRef=digest(request.source),
  scopeObject=scope(request),scopeRef=digest(scopeObject),requestRef=digest(request),
  semantic={language:'TypeScript',parserConfig:front.parserConfig,compilerRule:'SINGLE_PRIMITIVE_STRING_RETURN_OR_EQ_LOCAL_CALL_V1',
   archivedAdapterSHA:PINS['experiments/compile/ts/adapter.mjs'],scalarIRSHA:PINS['src/compile/ir.mjs'],
   qualificationTools:Object.fromEntries(['admission.mjs','frontend.mjs','compile.mjs'].map(x=>'src/typescript_qualification/'+x).map(p=>[p,sha(bytes(p,262144))])),
   templateAuthority:'INDEPENDENT_RAW_AST_NARROW_CONTROL_ROSTER_USING_PINNED_STAGE15_PARSER',
   resultAuthority:'CONDITIONAL_ISOLATED_CALL_SEMANTICS_NOT_RUNTIME',
   raiseSemantics:'no RAISE row qualified by this grammar; unsupported throwing/control/effect constructs remain OPEN'},
  semanticRef=digest(semantic),qualificationRef=digest({sourceRef,scopeRef,semanticRef,front,anchors}),
  actorRef=digest({scopeRef,actor:scopeObject.callerId}),actionRef=digest({sourceRef,qualificationRef,scopeRef,actorRef,entry:request.entry}),
  root={format:'sbs.typescript-qualified-call-relation/1',request,requestRef,sourceRef,scope:scopeObject,scopeRef,semantic,semanticRef,
   qualificationRef,actorRef,actionRef,anchors,frontend:front,authority:'CONDITIONAL_ISOLATED_SOURCE_ONLY',policyFiltered:false,
   composition:'NOT_QUALIFIED',outsideCarrier:'OPEN_NOT_A_SOURCE_REJECT',actualRuntime:'UNKNOWN',mayPromoteLive:false};
 const points=request.caller.values.map(x=>{
  const p={sourceRef,scopeRef,actorRef,actionRef,qualificationRef,params:{[request.caller.parameter]:x},before:{},
   entry:{kind:'DECLARED_DIRECT_CALL',actor:scopeObject.callerId,clock:scopeObject.clockKind,occurrence:'one arbitrary isolated invocation, not a physical event ID'}};
  return {...p,pointRef:digest(p)};
 });
 if(!front.ok||front.parameter!==request.caller.parameter){
  const reason=front.ok?'caller-parameter-not-the-qualified-source-binding':front.reason;
  return {...root,status:'UNKNOWN',reason,returnIR:null,rows:points.map(p=>open(p,reason)),
   controlCoverage:{kind:'OPEN_NO_COMPLETE_QUALIFICATION',reason,sourceRoster:front.sourceRoster},
   counts:{qualified:0,returned:0,raised:0,unknown:points.length},outerKind:'OPEN'};
 }
 const {sourceDomain,sourceRoster:roster,tree}=front,param=front.parameter;
 // Keep outside-source carrier as OPEN, including mixed caller requests, not
 // false return or reject. Partial requests never become a closed entire domain.
 const valid=x=>typeof x==='string'&&(sourceDomain===null||sourceDomain.includes(x));
 const values=request.caller.values.filter(valid);
 const returnIR=values.length?normalizeIR({...front.ir,params:[{name:param,type:'string',values}]}):null;
 const model=returnIR?prepareIR(returnIR):null;
 need(roster.completeness==='EXACT_CONDITIONAL_AST_PATH_ROSTER'&&roster.branches.length>0&&
  (!model||(model.params.size===1&&model.state.size===0&&returnIR.effects.length===0&&returnIR.result==='bool')),'TSQUAL_AST_ROSTER_OR_IR');
 const byPath=new Map(),byBranch=new Map();
 function key(e){return [e.kind,e.anchor,...(Object.hasOwn(e,'value')?[e.value]:[])];}
 for(const b of roster.branches){
  need(!byBranch.has(b.id)&&b.exitKind==='RETURN_TO_CALLER'&&typeof b.returnValue==='boolean'&&
   b.events.every(e=>anchors[e.anchor]),'TSQUAL_UNTRUSTED_CONTROL_ROSTER');
  const k=JSON.stringify(b.events.map(key));need(!byPath.has(k),'TSQUAL_DUPLICATE_CONTROL_PATH');
  const c={...b,points:[]};byPath.set(k,c);byBranch.set(b.id,c);
 }
 function simulate(x){
  const journal=[],structural=[];
  const add=(kind,anchor,details={},value=undefined)=>{
   need(anchors[anchor],'TSQUAL_EVENT_SOURCE');
   structural.push({kind,anchor,...(value===undefined?{}:{value})});
   journal.push({kind,anchor:anchors[anchor].ref,...details,...(value===undefined?{}:{value})});};
  function trace(n){
   if(n.kind==='eq'){
    // Direct primitive scalar comparison is independent of the BIL solver.
    const y=x===n.value;add('STRICT_STRING_EQUALITY',n.anchor,{paramSource:anchors[n.left].ref,literalSource:anchors[n.literal].ref,
     operands:[x,n.value]},y);return y;
   }
   if(n.kind==='or'){
    const left=trace(n.left);if(left){add('OR_SHORT_CIRCUIT',n.operator,{rightEvaluated:false},true);return true;}
    add('OR_EVALUATE_RIGHT',n.operator,{rightEvaluated:true},false);return trace(n.right);
   }
   if(n.kind==='call'){
    add('LOCAL_CALL_ENTER',n.anchor,{callee:n.helper.name,argument:x,calleeSource:anchors[n.callee].ref,
     argumentSource:anchors[n.argument].ref,definition:anchors[n.helper.entry].ref,
     clock:'inside outer declared invocation; not an environment step'});
    add('PARAMETER_BOUND',n.helper.param,{type:'EXACT_PRIMITIVE_JS_STRING',input:x,actor:'same-isolated-invocation'});
    const y=trace(n.helper.body);add('LOCAL_CALL_RETURN',n.helper.returnAnchor,{type:'bool',completedOuterBoundary:false},y);return y;
   }
   throw Error('TSQUAL_TRACE_NODE');
  }
  add('PARAMETER_BOUND',tree.param,{type:'EXACT_PRIMITIVE_JS_STRING',input:x,actor:'declared-outer-caller'});
  const value=trace(tree.body);add('RETURN',tree.returnAnchor,{type:'bool'},value);
  return {value,journal,structural};
 }
 let returned=0,unknown=0;
 const rows=points.map(p=>{
  const x=p.params[param];if(!valid(x)){unknown++;return open(p,'outside-qualified-primitive-string-source-domain');}
  const {journal,structural,value}=simulate(x);
  need(value===run(model,param,x),'TSQUAL_BIL_TRACE_DISAGREEMENT');
  const branch=byPath.get(JSON.stringify(structural.map(key)));
  need(branch&&branch.returnValue===value,'TSQUAL_CONTROL_PATH_NOT_IN_SOURCE_ROSTER');
  branch.points.push(p.pointRef);returned++;
  const outcome={kind:'RETURN',type:'bool',value},exit={kind:'RETURN_TO_CALLER',completedBoundary:true};
  const edge={pointRef:p.pointRef,sourceRef,scopeRef,qualificationRef,actionRef,actorRef,after:{},outcome,exit,journal,branch:branch.id},ref=digest(edge);
  return {...p,status:'QUALIFIED_CONDITIONAL_EXACT',after:{},outcome,exit,journal,branch:branch.id,relationRef:ref,Rminus:[ref],
   Rplus:{kind:'EXACT_ONLY_ON_DECLARED_CONDITIONAL_POINT',rows:[ref],carrierClosed:true},liveRuntime:'UNKNOWN'};
 });
 const coverage=[...byBranch.values()].map(b=>({id:b.id,returnValue:b.returnValue,exitKind:b.exitKind,
  status:b.points.length?'QUALIFIED_ALL_MATCHING_DECLARED_POINTS':'NO_POINTS_IN_EXACT_DECLARED_DOMAIN_NOT_GLOBAL_UNREACHABILITY',
  pointRefs:b.points}));
 const selected=coverage.flatMap(c=>c.pointRefs),openPoints=rows.filter(r=>r.status==='UNKNOWN').map(r=>r.pointRef);
 need(selected.length===returned&&new Set(selected).size===returned&&openPoints.length===unknown&&returned+unknown===points.length&&
  selected.every(p=>!openPoints.includes(p)),'TSQUAL_DECLARED_DOMAIN_COVERAGE');
 const status=unknown?(returned?'PARTIAL_CONDITIONAL':'UNKNOWN'):'QUALIFIED_CONDITIONAL';
 return {...root,status,reason:unknown?'outside-qualified-primitive-string-source-domain':null,returnIR,rows,
  controlCoverage:{kind:unknown?'PARTIAL_CONDITIONAL_AST_PATH_ROSTER':'EXACT_CONDITIONAL_AST_PATH_ROSTER_ON_DECLARED_DOMAIN',
   branches:coverage,sourceRoster:roster,openPoints,
   excludedOnlyByScope:'external module state, dynamic binding, resource/stack failure and interruption not qualified'},
  counts:{qualified:returned,returned,raised:0,unknown},outerKind:unknown?'OPEN':'EXACT_ONLY_IN_DECLARED_CONDITIONAL_SCOPE'};
}

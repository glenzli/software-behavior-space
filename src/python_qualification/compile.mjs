// Narrow conditional isolated-call qualification. Reuse scalar BIL; exceptions
// are explicit control exits, never a fake returned bool/int or missing edge.
import {prepareIR,stepModel,normalizeIR,exact,singleton,identifier} from '../compile/ir.mjs';
import {canonical,digest,sha,span,eq,need,typedFrontend,PINS,bytes} from './admission.mjs';
export const REQUEST='sbs.python-raw-qualification-request/1';
const exactKeys=(o,ks)=>o&&Object.getPrototypeOf(o)===Object.prototype&&eq(Object.keys(o).sort(),[...ks].sort());
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const token=x=>typeof x==='string'&&/^[A-Za-z_][A-Za-z0-9_.:-]{0,95}$/.test(x);
const entry=x=>typeof x==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,95}$/.test(x);
const file=x=>typeof x==='string'&&x.length<=256&&/^[A-Za-z0-9_.@/-]+\.py$/.test(x)&&x.split('/').every(t=>t&&t!=='.'&&t!=='..');
const lit=v=>['lit',v],v=n=>['var',n];
export const CONTRACT='ISOLATED_STANDARD_PYTHON_3_14_EXACT_INT_CALL_V1';
function scope(request){
 return {callerId:request.caller.id,contract:CONTRACT,clockKind:'SERIAL_FUNCTION_CALL_COMPLETION',
  clock:'one declared isolated direct function-call boundary; normal RETURN or exception RAISE to caller',
  actorKind:'DECLARED_SERIAL_CONTROL_CALLER',entryKind:'DIRECT_FUNCTION_ENTRY',
  paramIdentity:{name:request.caller.parameter,kind:'EXACT_BUILTIN_PYTHON_INT',encoding:'JSON_SAFE_INTEGER_AS_PYTHON_INT_NO_BOOL_OR_FLOAT',
   values:request.caller.values},persistentStateProjection:[],persistentStateQualification:'EMPTY_PROJECTION_QUALIFIED_ONLY_IF_AST_TEMPLATE_IS_QUALIFIED',
  assumptions:['selected ordinary top-level AST definition in a clean isolated namespace; module code and imports not executed',
   'exact builtin Python int argument (not bool, float, user object, int subclass or custom coercion); finite declared values',
   'standard builtin int, dict membership/lookup, f-string default int formatting and ValueError allocation',
   'successful local literal-table/message/exception allocation, no asynchronous external interruption or altered builtin binding'],
  exclusions:['live module import, external caller/receiver state, monkeypatching, descriptors, subclass effects or altered globals',
   'arbitrary Python integer ranges outside declared safe input domain, actual I/O, physical lifetime, allocation failure, scheduler and timing'],
  liveRuntime:'UNKNOWN',mayPromoteLive:false,policyFiltered:false};
}
function anchorsOf(raw,request,frontend){
 const out={};
 for(const [name,a] of Object.entries(frontend.anchors)){
  need(exactKeys(a,['start','end','startLine','endLine','sha256'])&&token(name),'PYQUAL_AST_ANCHOR');
  out[name]=span(raw,request.source.file,a.start,a.end,a);
 }
 if(frontend.ok){
  need(out.entry&&out.parameter&&out.tableAssignment&&out.tableLiteral&&out.guard&&out.raise&&out.errorConstruct&&out.errorMessage&&out.return&&out.lookup,'PYQUAL_MISSING_SOURCE_SPAN');
  need(Object.values(out).every(a=>a.start>=out.entry.start&&a.end<=out.entry.end),'PYQUAL_SPAN_OUTSIDE_ENTRY');
  need(out.tableAssignment.end<=out.guard.start&&out.guard.end<=out.raise.start&&out.raise.end<=out.return.start,
   'PYQUAL_AST_ORDER');
 }
 return out;
}
export function validate(request){
 need(exactKeys(request,['format','source','entry','caller'])&&request.format===REQUEST&&
  exactKeys(request.source,['language','file','sha256'])&&request.source.language==='Python'&&file(request.source.file)&&hash(request.source.sha256)&&entry(request.entry),
  'PYQUAL_REQUEST');
 const c=request.caller;
 need(exactKeys(c,['id','contract','parameter','values'])&&c.contract===CONTRACT&&token(c.id)&&entry(c.parameter)&&
  Array.isArray(c.values)&&c.values.length>0&&c.values.length<=128&&c.values.every(Number.isSafeInteger)&&
  new Set(c.values).size===c.values.length,'PYQUAL_CALLER_SCOPE_OR_INPUT_DOMAIN');
 identifier(c.parameter,'caller parameter');
}
function runIR(model,name,x){
 const y=stepModel(model,new Map([[name,exact(x)]]));
 need(y.type==='outcome'&&y.state.size===0,'PYQUAL_SCALAR_UNQUALIFIED');
 const n=singleton(y.result);need(n!==undefined,'PYQUAL_SCALAR_NOT_POINT');return n;
}
function open(point,reason){
 return {...point,status:'UNKNOWN',reason,after:null,outcome:null,exit:null,journal:null,
  Rminus:[],Rplus:{kind:'OPEN',carrierClosed:false,reason},liveRuntime:'UNKNOWN'};
}
function event(kind,anchor,payload={}){return {kind,anchor:anchor.ref,...payload};}

export function compileSource(request,raw){
 validate(request);
 need(Buffer.isBuffer(raw)&&sha(raw)===request.source.sha256,'PYQUAL_SOURCE_IDENTITY_DRIFT');
 const front=typedFrontend(raw,request.entry),anchors=anchorsOf(raw,request,front);
 const sourceRef=digest(request.source),scopeObject=scope(request),scopeRef=digest(scopeObject),requestRef=digest(request),
  semantic={language:'Python',python:front.python,parserConfig:front.parserConfig,compilerRule:'GUARDED_LOCAL_INTEGER_TABLE_WITH_TYPED_RAISE_V1',
    astCompilerSHA:front.frontendSHA,scalarIRSHA:PINS['src/compile/ir.mjs'],
    qualificationTools:Object.fromEntries(['frontend.py','compile.mjs','admission.mjs'].map(x=>'src/python_qualification/'+x).map(p=>[p,sha(bytes(p,262144))])),
    templateAuthority:'PINNED_STAGE15_STATIC_AST_TEMPLATE',
    resultAuthority:'CONDITIONAL_ISOLATED_CALL_SEMANTICS_NOT_RUNTIME',
    raiseSemantics:'standard builtin ValueError with default safe exact int decimal formatting only'},
  semanticRef=digest(semantic),qualificationRef=digest({sourceRef,scopeRef,semanticRef,front,anchors}),
  actorRef=digest({scopeRef,actor:scopeObject.callerId}),actionRef=digest({sourceRef,qualificationRef,scopeRef,actorRef,entry:request.entry}),
  root={format:'sbs.python-qualified-call-relation/1',request,requestRef,sourceRef,scope:scopeObject,scopeRef,semantic,semanticRef,
   qualificationRef,actorRef,actionRef,anchors,frontend:front,authority:'CONDITIONAL_ISOLATED_SOURCE_ONLY',policyFiltered:false,
   composition:'NOT_QUALIFIED',outsideCarrier:'OPEN_NOT_A_SOURCE_REJECT',actualRuntime:'UNKNOWN',mayPromoteLive:false};
 const points=request.caller.values.map(x=>{
  const p={sourceRef,scopeRef,actorRef,actionRef,qualificationRef,params:{[request.caller.parameter]:x},before:{},
   entry:{kind:'DECLARED_DIRECT_CALL',actor:scopeObject.callerId,clock:scopeObject.clockKind,occurrence:'one arbitrary isolated invocation, not a physical event ID'}};
  return {...p,pointRef:digest(p)};
 });
 if(!front.ok||front.parameter!==request.caller.parameter){
  const reason=front.ok?'caller-parameter-not-the-qualified-source-binding':front.reason;
  return {...root,status:'UNKNOWN',reason,guardIR:null,returnIR:null,rows:points.map(p=>open(p,reason)),
   controlCoverage:{kind:'OPEN_NO_COMPLETE_QUALIFICATION',reason,sourceRoster:front.sourceRoster},
   counts:{qualified:0,returned:0,raised:0,unknown:points.length},outerKind:'OPEN'};
 }
 need(front.python==='3.14.2'&&front.parserConfig?.implementation==='cpython'&&front.analysis.reads.length===0&&front.analysis.writes.length===0&&
  front.analysis.calls.length===1&&front.analysis.calls[0].callee==='ValueError','PYQUAL_SOURCE_EXTERNAL_EFFECTS');
 const param=front.parameter,table=front.analysis.table,returnIR=normalizeIR(front.ir),
  rmodel=prepareIR(returnIR),admitted=[...rmodel.params.values()][0];
 need(rmodel.params.size===1&&rmodel.state.size===0&&returnIR.effects.length===0&&returnIR.result==='int'&&
  admitted?.name===param&&admitted.type==='int'&&Array.isArray(table)&&table.length>0&&table.length<=32&&
  eq(admitted.values,table.map(r=>r.input))&&table.every(r=>Number.isSafeInteger(r.input)&&Number.isSafeInteger(r.output))&&
  front.analysis.rejection.kind==='ValueError'&&typeof front.analysis.rejection.messagePrefix==='string','PYQUAL_AST_TEMPLATE_OUTPUT');
 // Guard extracted as the exact finite membership predicate over the *caller*
 // domain. Only its true branch enters the old normal-return scalar IR.
 const member=table.map(row=>['eq',v(param),lit(row.input)]).reduce((a,b)=>['or',a,b]);
 const guardIR=normalizeIR({params:[{name:param,type:'int',values:request.caller.values}],
  result:'bool',expr:['not',member],effects:[]});
 const gmodel=prepareIR(guardIR);
 const locationRef=digest({scopeRef,sourceRef,entry:request.entry,anchor:anchors.tableAssignment.ref,
  storage:'fresh local literal table inside each invocation, not persistent state or physical address'});
 const roster=front.sourceRoster,byBranch=new Map();
 need(roster.completeness==='EXACT_CONDITIONAL_AST_TEMPLATE_ROSTER'&&Array.isArray(roster.branches)&&roster.branches.length===2&&
  new Set(roster.branches.map(b=>b.when)).size===2&&roster.branches.every(b=>typeof b.when==='boolean'&&b.test==='guard'&&
   b.exitKind===(b.when?'RAISE_TO_CALLER':'RETURN_TO_CALLER')&&anchors[b.exitAnchor]&&Array.isArray(b.events)&&b.events.every(a=>anchors[a])),
  'PYQUAL_UNTRUSTED_CONTROL_ROSTER');
 for(const b of roster.branches)byBranch.set(b.when,{b,points:[]});
 let returned=0,raised=0;
 const rows=points.map(p=>{
  const x=p.params[param],missing=runIR(gmodel,param,x);
  need(typeof missing==='boolean'&&missing===!table.some(r=>r.input===x),'PYQUAL_MEMBERSHIP_DISAGREEMENT');
  const journal=[event('PARAMETER_BOUND',anchors.parameter,{type:'EXACT_BUILTIN_PYTHON_INT',value:x}),
   event('LOCAL_LITERAL_TABLE_BUILD',anchors.tableAssignment,{locationRef,entries:table.map(z=>[z.input,z.output]),
    scope:'fresh local per invocation; allocation success premise'}),
   event('LOCAL_MEMBERSHIP_GUARD',anchors.guard,{locationRef,operation:'not in',value:missing})];
  let outcome,exit;
  if(missing){
   raised++;const message=front.analysis.rejection.messagePrefix+String(x);
   journal.push(event('BUILTIN_VALUEERROR_CONSTRUCTION',anchors.errorConstruct,{message,type:'builtins.ValueError'}),
    event('RAISE',anchors.raise,{type:'builtins.ValueError',message}));
   outcome={kind:'RAISE',exception:{type:'builtins.ValueError',message}};exit={kind:'RAISE_TO_CALLER',completedBoundary:true};
  }else{
   returned++;const y=runIR(rmodel,param,x),i=table.findIndex(z=>z.input===x);
   need(y===table[i].output,'PYQUAL_RETURN_TABLE_DISAGREEMENT');
   journal.push(event('LOCAL_TABLE_LOOKUP',anchors.lookup,{locationRef,key:x,value:y,keySource:anchors['key'+i].ref,
     valueSource:anchors['value'+i].ref}),event('RETURN',anchors.return,{type:'int',value:y}));
   outcome={kind:'RETURN',type:'int',value:y};exit={kind:'RETURN_TO_CALLER',completedBoundary:true};
  }
  const branch=byBranch.get(missing);
  need(branch&&exit.kind===branch.b.exitKind&&eq(journal.map(e=>e.anchor),branch.b.events.map(a=>anchors[a].ref)),
   'PYQUAL_CONTROL_ROSTER_EFFECT_COVERAGE');
  branch.points.push(p.pointRef);
  const edge={pointRef:p.pointRef,sourceRef,scopeRef,qualificationRef,actionRef,actorRef,after:{},outcome,exit,journal,branch:branch.b.id},ref=digest(edge);
  return {...p,status:'QUALIFIED_CONDITIONAL_EXACT',after:{},outcome,exit,journal,branch:branch.b.id,relationRef:ref,Rminus:[ref],
   Rplus:{kind:'EXACT_ONLY_ON_DECLARED_CONDITIONAL_POINT',rows:[ref],carrierClosed:true},liveRuntime:'UNKNOWN'};
 });
 const coverage=[...byBranch.values()].map(({b,points})=>({id:b.id,guardValue:b.when,exitKind:b.exitKind,
  status:points.length?'QUALIFIED_ALL_MATCHING_DECLARED_POINTS':'NO_POINTS_IN_EXACT_DECLARED_DOMAIN_NOT_GLOBAL_UNREACHABILITY',
  pointRefs:points}));
 need(coverage.reduce((n,c)=>n+c.pointRefs.length,0)===points.length&&new Set(coverage.flatMap(c=>c.pointRefs)).size===points.length,
  'PYQUAL_DECLARED_DOMAIN_COVERAGE');
 return {...root,status:'QUALIFIED_CONDITIONAL',reason:null,guardIR,returnIR,rows,
  controlCoverage:{kind:'EXACT_CONDITIONAL_AST_BRANCH_ROSTER_ON_DECLARED_DOMAIN',branches:coverage,sourceRoster:roster,
   excludedOnlyByScope:'allocation failure, asynchronous interruption and live module environment not qualified'},
  counts:{qualified:rows.length,returned,raised,unknown:0},outerKind:'EXACT_ONLY_IN_DECLARED_CONDITIONAL_SCOPE'};
}

// Shared recursive ordinary scalar lowering. Existing IR is the sole value engine.
import {readFileSync,readSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {canonicalJSON as canonical,jsonDigest as digest} from '../transfer/challenge.mjs';
import {infer,normalizeIR,executeIR,scalarType} from '../compile/ir.mjs';
import {inspect as tsInspect} from './typescript_frontend.mjs';
const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
const sha=b=>createHash('sha256').update(b).digest('hex');
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const record=o=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype;
const keys=(o,ks)=>record(o)&&canonical(Object.keys(o).sort())===canonical([...ks].sort());
const sort=t=>t==='int'||t==='bool';
const name=x=>typeof x==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(x)&&!['__proto__','prototype','constructor'].includes(x);
const token=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,96}$/.test(x);
const pointValue=(v,t)=>scalarType(v)===t&&!Object.is(v,-0);
export const REQUEST='sbs.scalar-call-request/1',QUALIFICATION='sbs.scalar-call-qualification/1';
export const CONTRACTS={Python:'ISOLATED_PYTHON_EXACT_BUILTIN_SAFE_SCALARS_V1',TypeScript:'ISOLATED_ES2022_PRIMITIVE_SAFE_SCALARS_V1'};
// C++ is an explicit offline API, never added to the ordinary CLI contracts.
export const CPP_CONTRACT='ISOLATED_CPP20_CANONICAL_I32_BOOL_V1',CPP_QUALIFICATION='sbs.cpp-scalar-qualification/1';
export const RUST_CONTRACT='ISOLATED_RUST2024_CLOSED_I32_BOOL_V1',RUST_QUALIFICATION='sbs.rust-scalar-qualification/1';
export const CLOCK='SERIAL_FUNCTION_CALL_COMPLETION';
const AUTHORITY='CONDITIONAL_ISOLATED_SOURCE_ONLY';
const TOOL_FILES=['src/scalar_qualification/python_frontend.py','src/scalar_qualification/typescript_frontend.mjs','src/scalar_qualification/compile.mjs','src/compile/ir.mjs','src/transfer/challenge.mjs'];
const OLD_CORE={'src/compile/ir.mjs':'88579aa37087e1ddd178ef6465496ffebe90e9cfb517ac8fd57b8c456d7624b6','src/transfer/challenge.mjs':'106f3ec7da43b766a65e3ff928ec9668c5abbb781c5648454cc2914920229719'};
const CPP_FILES=['src/scalar_qualification/cpp_frontend.mjs','src/scalar_qualification/reached_i32.mjs'];
const RUST_FILES=['src/scalar_qualification/rust_frontend.mjs','src/scalar_qualification/rust_toolchain_pin.json','src/scalar_qualification/reached_i32.mjs'];
function tools(bounded=false){const pins=Object.fromEntries([...TOOL_FILES,...(bounded?bounded.files:[])].map(f=>[f,sha(readFileSync(join(ROOT,f)))]));need(Object.entries(OLD_CORE).every(([f,h])=>pins[f]===h),'SCALAR_CORE_DRIFT');return pins;}
function need(ok,reason){if(!ok)throw Error(reason);}
class Open extends Error{}
function admit(ok,reason){if(!ok)throw new Open(reason);}
export function validateRequest(q,raw){return validateFor(q,raw,CONTRACTS);}
function validateFor(q,raw,contracts){
 need(keys(q,['format','source','entry','caller'])&&q.format===REQUEST&&name(q.entry),'SCALAR_REQUEST');
 const s=q.source,c=q.caller;
 need(keys(s,['language','file','sha256'])&&typeof s.language==='string'&&Object.hasOwn(contracts,s.language)&&hash(s.sha256)&&typeof s.file==='string'&&s.file.length<=200&&/^[A-Za-z0-9_.@/-]+$/.test(s.file)&&s.file.split('/').every(t=>t&&t!=='.'&&t!=='..')&&s.file.endsWith(s.language==='Python'?'.py':s.language==='TypeScript'?'.ts':s.language==='C++'?'.cpp':'.rs'),'SCALAR_SOURCE_ID');
 need(Buffer.isBuffer(raw)&&0<raw.length&&raw.length<=8192&&sha(raw)===s.sha256,'SCALAR_SOURCE_BYTES');
 need(keys(c,['id','contract','params','returnType','points'])&&token(c.id)&&c.contract===contracts[s.language]&&sort(c.returnType)&&Array.isArray(c.params)&&1<=c.params.length&&c.params.length<=4,'SCALAR_CALLER');
 need(c.params.every(p=>keys(p,['name','type'])&&name(p.name)&&sort(p.type))&&new Set(c.params.map(p=>p.name)).size===c.params.length,'SCALAR_PARAM_TYPES');
 need(Array.isArray(c.points)&&1<=c.points.length&&c.points.length<=64&&c.points.every(p=>keys(p,c.params.map(x=>x.name))&&c.params.every(x=>pointValue(p[x.name],x.type)))&&new Set(c.points.map(canonical)).size===c.points.length,'SCALAR_POINT_DOMAIN');
 return q;
}
function pyInspect(raw,entry){
 const source=raw.toString('utf8');
 if(!Buffer.from(source,'utf8').equals(raw))return {ok:false,reason:'PY_SCALAR_SOURCE_ENCODING',parser:null,tree:null};
 const r=spawnSync('python3',['-I','-S','-B',join(ROOT,'src/scalar_qualification/python_frontend.py')],{input:JSON.stringify({source,entry,sha256:sha(raw)}),encoding:'utf8',timeout:5000,maxBuffer:1<<20});
 if(r.error||r.status!==0)return {ok:false,reason:'PY_SCALAR_FRONTEND_UNAVAILABLE',parser:null,tree:null};
 return JSON.parse(r.stdout);
}
function checkAnchor(a,raw,outer=null){
 admit(keys(a,['start','end','sha256'])&&Number.isInteger(a.start)&&Number.isInteger(a.end)&&a.start>=0&&a.start<a.end&&a.end<=raw.length&&hash(a.sha256)&&sha(raw.subarray(a.start,a.end))===a.sha256&&(!outer||(outer.start<=a.start&&a.end<=outer.end)),'SCALAR_ANCHOR');return a;
}
const ops=new Set(['add','sub','lt','le','gt','ge','eq','ne','not','and','or','if']);
function lowerTree(tree,q,raw,bounded=false){
 const entry=checkAnchor(tree.entry,raw);const anch=a=>checkAnchor(a,raw,entry);
 admit(Array.isArray(tree.params)&&tree.params.length===q.caller.params.length,'SCALAR_SOURCE_PARAMETERS');
 const env=new Map();
 for(let i=0;i<tree.params.length;i++){
  const actual=tree.params[i],decl=q.caller.params[i];
  admit(actual.name===decl.name&&(actual.hint===null||actual.hint===decl.type),'SCALAR_SOURCE_PARAMETERS');anch(actual.anchor);env.set(decl.name,decl.type);
 }
 admit(tree.returnHint===null||tree.returnHint===q.caller.returnType,'SCALAR_RETURN_HINT');
 let budget=512;
 // AST-to-expression is structural; infer/normalizeIR from the existing IR
 // owns all operand/result types. The adapter never computes a source value.
 function expression(node,depth=0,anchors=null,path=[]){
  admit(node&&depth<=64&&--budget>=0,'SCALAR_LOWERING_BUDGET');anch(node.anchor);
  if(anchors)anchors.push({path,anchor:node.anchor});
  if(node.op==='lit'){admit(pointValue(node.value,scalarType(node.value))&&sort(scalarType(node.value)),'SCALAR_LITERAL');return ['lit',node.value];}
  if(node.op==='var'){admit(name(node.name)&&env.has(node.name),'SCALAR_UNBOUND_NAME');return ['var',node.name];}
  admit(ops.has(node.op)&&Array.isArray(node.args)&&node.args.length===(node.op==='not'?1:node.op==='if'?3:2),'SCALAR_EXPRESSION');
  return [node.op,...node.args.map((x,i)=>expression(x,depth+1,anchors,anchors?[...path,i+1]:path))];
 }
 function typed(node,expected=null){
  const anchors=bounded?[]:null,expr=expression(node,0,anchors);let result,ir;
  try{result=infer(expr,env);ir=normalizeIR({params:[...env].map(([name,type])=>({name,type})),result,expr,effects:[]});}catch{throw new Open('SCALAR_EXPRESSION_TYPES');}
  admit(sort(result)&&(expected===null||expected===result),'SCALAR_EXPRESSION_TYPES');return {anchor:node.anchor,ir,...(bounded?{widthAnchors:anchors}:{})};
 }
 admit(Array.isArray(tree.bindings)&&tree.bindings.length<=4,'SCALAR_BINDINGS');
 const bindings=[];
 for(const b of tree.bindings){
  admit(name(b.name)&&!env.has(b.name),'SCALAR_IMMUTABLE_BINDING');
  const anchor=anch(b.anchor),value=typed(b.expr,b.hint);env.set(b.name,value.ir.result);
  bindings.push({name:b.name,anchor,value});
 }
 const branches=[];
 function terminal(t,path=[],depth=0){
  admit(t&&depth<=16,'SCALAR_TERMINAL_REQUIRED');const anchor=anch(t.anchor);
  if(t.kind==='return'){
   const value=typed(t.expr,q.caller.returnType);const branch='return'+branches.length;
   branches.push({id:branch,exitKind:'RETURN_TO_CALLER',anchor,path});
   return {kind:'return',branch,anchor,value};
  }
  admit(t.kind==='branch','SCALAR_TERMINAL_REQUIRED');const test=typed(t.test,'bool');
  return {kind:'branch',anchor,test,yes:terminal(t.yes,[...path,{anchor:test.anchor,when:true}],depth+1),no:terminal(t.no,[...path,{anchor:test.anchor,when:false}],depth+1)};
 }
 const tail=terminal(tree.terminal);admit(branches.length>0&&branches.length<=32,'SCALAR_BRANCH_BUDGET');
 return {entry,params:tree.params,bindings,terminal:tail,branches};
}
// A separate native IR call for each eager binding and reached terminal test/
// return. This preserves source evaluation obligations even for unused locals.
// The journal is statement-level: no claim of a full instruction trace.
function evaluatePoint(lowered,params,bounded=false){
 const widthChecks=[];
 if(bounded){for(const p of lowered.params){if(p.hint==='int'&&!bounded.fitsI32(params[p.name]))return {open:true,reason:bounded.prefix+'_INPUT_OUTSIDE_I32',nativeReason:null,anchor:p.anchor,phase:'PARAMETER_DOMAIN',widthChecks};}}
 const env={...params},journal=lowered.params.map(p=>({kind:'PARAMETER_BOUND',anchor:p.anchor,name:p.name,value:params[p.name]}));
 function value(t,phase){
  const r=bounded?bounded.checkReachedI32(t,env,bounded.prefix):executeIR(t.ir,Object.fromEntries(t.ir.params.map(p=>[p.name,env[p.name]])));
  if(bounded)widthChecks.push(...r.checks.map(c=>({...c,phase,statementExpression:t.anchor})));
  if(r.kind!=='ok')return {open:true,reason:bounded?r.reason:r.reason==='整数超出安全范围'?'SCALAR_INTERMEDIATE_INTEGER_OUTSIDE_SAFE_RANGE':'SCALAR_REACHED_VALUE_UNQUALIFIED',nativeReason:bounded?r.nativeReason:r.reason,anchor:bounded?r.anchor:t.anchor,phase,...(bounded?{widthChecks,observedIRValue:r.observedIRValue??null}:{})};
  return {open:false,value:r.result,type:t.ir.result};
 }
 for(const b of lowered.bindings){
  const v=value(b.value,'EAGER_LOCAL');if(v.open)return v;
  env[b.name]=v.value;journal.push({kind:'IMMUTABLE_LOCAL_BOUND',anchor:b.anchor,expression:b.value.anchor,name:b.name,type:v.type,value:v.value});
 }
 let t=lowered.terminal;
 while(t.kind==='branch'){
  const v=value(t.test,'TERMINAL_GUARD');if(v.open)return v;
  journal.push({kind:'TERMINAL_GUARD',anchor:t.test.anchor,value:v.value});t=v.value?t.yes:t.no;
 }
 const v=value(t.value,'TERMINAL_RETURN');if(v.open)return v;
 journal.push({kind:'RETURN',anchor:t.anchor,expression:t.value.anchor,type:v.type,value:v.value});
 return {open:false,outcome:{kind:'RETURN',type:v.type,value:v.value},branch:t.branch,journal,...(bounded?{widthChecks}:{})};
}
export function issue(q,raw,compilerPath=null){return issueFor(q,raw,compilerPath,false);}
// Only an explicit offline API invokes the pinned compiler. No AST argument.
export async function issueCpp(q,raw,compilerPath=null){
 validateFor(q,raw,{'C++':CPP_CONTRACT});
 // Load only for this offline path; old public calls never load these modules.
 const [{inspectCpp},width]=await Promise.all([import('./cpp_frontend.mjs'),import('./reached_i32.mjs')]);
 return issueFor(q,raw,compilerPath,{inspect:inspectCpp,...width,contracts:{'C++':CPP_CONTRACT},format:CPP_QUALIFICATION,files:CPP_FILES,prefix:'CPP_SCALAR',callerAuthority:'CONDITIONAL_EXACT_CANONICAL_CXX_TYPES_ONLY'});
}
// The Rust offline route is a closed grammar + real compiler admission, not a
// compiler typed-AST provider. No arbitrary AST or compiler callback exposed.
export async function issueRust(q,raw,compilerPath=null){
 validateFor(q,raw,{Rust:RUST_CONTRACT});
 const [{inspectRust},width]=await Promise.all([import('./rust_frontend.mjs'),import('./reached_i32.mjs')]);
 return issueFor(q,raw,compilerPath,{inspect:inspectRust,...width,contracts:{Rust:RUST_CONTRACT},format:RUST_QUALIFICATION,files:RUST_FILES,prefix:'RUST_SCALAR',callerAuthority:'CONDITIONAL_EXACT_RUST_I32_BOOL_CLOSED_GRAMMAR_AND_COMPILER_ACCEPTANCE'});
}
function issueFor(q,raw,compilerPath,bounded){
 if(bounded)validateFor(q,raw,bounded.contracts);else validateRequest(q,raw);const pins=tools(bounded);
 const s=q.source,sourceRef=digest({source:s,entry:q.entry});
 const scope={contract:q.caller.contract,caller:q.caller,clockKind:CLOCK,authority:AUTHORITY,conditional:'single isolated call with exact declared primitive arguments; no other program context or actual invocation',...(bounded?{integerDomain:[-2147483648,2147483647],widthRule:bounded.WIDTH_RULE,callerAuthority:bounded.callerAuthority}:{})};
 const scopeRef=digest({sourceRef,scope});
 let frontend=bounded?bounded.inspect(raw,q.entry,compilerPath):s.language==='Python'?pyInspect(raw,q.entry):tsInspect(raw,q.entry,compilerPath),lowered=null,reason=frontend.reason;
 if(frontend.ok){try{lowered=lowerTree(frontend.tree,q,raw,bounded);}catch(e){if(!(e instanceof Open))throw e;reason=e.message;}}
 const syntaxClosed=lowered!==null;
 const semanticRef=digest({language:s.language,contract:q.caller.contract,parser:frontend.parser,tools:pins});
 const qualificationRef=digest({sourceRef,scopeRef,semanticRef,lowered,reason});
 const actionRef=digest({sourceRef,scopeRef,entry:q.entry,kind:'ONE_DIRECT_PURE_CALL'}),actorRef=digest({scopeRef,caller:q.caller.id,kind:'DECLARED_CONDITIONAL_CALLER'});
 const allAnchors=[lowered?.entry??{start:0,end:raw.length,sha256:sha(raw)}];
 const records=[],rows=[];
 for(const params of q.caller.points){
  const pointRef=digest({scopeRef,params}),base={sourceRef,scopeRef,qualificationRef,actionRef,actorRef,pointRef,params,historicalEvidence:null};
  const v=lowered?evaluatePoint(lowered,params,bounded):{open:true,reason:reason??'SCALAR_SOURCE_UNQUALIFIED',nativeReason:null,anchor:allAnchors[0],phase:'SOURCE_ADMISSION'};
  if(v.open){
   records.push({...base,kind:'OPEN',firstGap:{anchor:v.anchor,phase:v.phase,reason:v.reason,nativeReason:v.nativeReason??null,...(bounded?{observedIRValue:v.observedIRValue??null}:{})},outcome:null,journal:null,exit:null,...(bounded?{conditionalWidthChecks:v.widthChecks??[]}:{})});
   rows.push({...base,status:'OPEN',reason:v.reason,evidenceClass:'OPEN_CONDITIONAL_SOURCE',outcome:null,completedClock:null,relationRef:null,journalRef:null,branch:null,sourceAnchors:[...allAnchors,v.anchor]});
  }else{
   const journalRef=digest(v.journal),widthChecksRef=bounded?digest(v.widthChecks):null,relationRef=digest({pointRef,qualificationRef,branch:v.branch,outcome:v.outcome,journalRef,...(bounded?{widthChecksRef}:{})});
   records.push({...base,kind:'EXACT_CONDITIONAL_COMPLETION',branch:v.branch,outcome:v.outcome,journal:v.journal,journalRef,relationRef,exit:{kind:'RETURN_TO_CALLER',completedBoundary:true},...(bounded?{conditionalWidthChecks:v.widthChecks,widthChecksRef}:{})});
   rows.push({...base,status:'EXACT_CONDITIONAL_COMPLETION',reason:null,evidenceClass:'QUALIFIED_CONDITIONAL_SOURCE_ONLY',outcome:v.outcome,completedClock:1,relationRef,journalRef,branch:v.branch,...(bounded?{widthChecksRef}:{}),sourceAnchors:v.journal.map(x=>x.anchor)});
  }
 }
 const closed=syntaxClosed&&rows.every(r=>r.status==='EXACT_CONDITIONAL_COMPLETION');
 const roster={sourceRef,scopeRef,qualificationRef,actionRef,actorRef,clock:CLOCK,authority:AUTHORITY,policyFiltered:false,composition:'NOT_QUALIFIED',actualRuntime:'UNKNOWN',mayPromoteLive:false,declaredPoints:q.caller.points,rows,semanticRosterClosed:closed,sourceRosterAnchors:allAnchors};
 const sourceRoster={syntaxComplete:syntaxClosed,semanticRosterClosed:closed,completeTerminalBranches:lowered?.branches??[],branchCoverage:(lowered?.branches??[]).map(b=>{const points=rows.filter(r=>r.branch===b.id).map(r=>r.pointRef);return {id:b.id,points,status:points.length?'QUALIFIED_POINTS_ONLY':closed?'EMPTY_ON_DECLARED_DOMAIN_NOT_GLOBAL_UNREACHABILITY':'NO_QUALIFIED_POINT_EVIDENCE'};}),openPoints:rows.filter(r=>r.status==='OPEN').map(r=>r.pointRef),journalGranularity:'EAGER_BINDINGS_TERMINAL_GUARDS_AND_RETURN_ONLY'};
 need(canonical(tools(bounded))===canonical(pins),'SCALAR_SOURCE_TOOL_DRIFT');
 const body={format:bounded?bounded.format:QUALIFICATION,request:q,requestRef:digest(q),sourceRef,scopeRef,semanticRef,qualificationRef,actorRef,actionRef,scope,parser:frontend.parser,tools:pins,frontendStatus:syntaxClosed?'QUALIFIED_NARROW_SYNTAX':'OPEN',reason,lowered,sourceRoster,records,roster,actualRuntime:'UNKNOWN',mayPromoteLive:false,actualProbeExecuted:false};
 return {...body,seal:digest(body)};
}
// Private fixed subprocess protocol; the only public route is sbs_current.py.
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const buf=Buffer.alloc(131073);let n=0;while(n<buf.length){const z=readSync(0,buf,n,buf.length-n,null);if(!z)break;n+=z;}need(n>0&&n<=131072,'SCALAR_INTERNAL_INPUT_LIMIT');const r=JSON.parse(buf.subarray(0,n).toString('utf8'));
  need(keys(r,['request','source','compilerPath']),'SCALAR_INTERNAL_REQUEST');
  const raw=Buffer.from(r.source,'utf8'),lang=r.request?.source?.language;
  const p=lang==='C++'?await issueCpp(r.request,raw,r.compilerPath):lang==='Rust'?await issueRust(r.request,raw,r.compilerPath):issue(r.request,raw,r.compilerPath);
  const out=canonical(p)+'\n';need(Buffer.byteLength(out)<=2_097_152,'SCALAR_QUALIFICATION_LIMIT');process.stdout.write(out);
 }catch(e){process.stderr.write(String(e.message??e)+'\n');process.exitCode=2;}
}

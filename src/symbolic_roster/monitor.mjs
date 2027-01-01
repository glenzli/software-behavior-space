// Narrow literal preimage checker feeding the EXISTING monitor, not a second
// monitor semantics. Refine independently from source guard partition.
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {ROOT,digest,same,need,pin} from './admission.mjs';
import {typedKey,context,materialize,ARG} from './tape.mjs';
const exactKeys=(o,ks)=>o&&Object.getPrototypeOf(o)===Object.prototype&&same(Object.keys(o).sort(),[...ks].sort());
const scalar=x=>x===null||typeof x==='string'||typeof x==='boolean'||Number.isSafeInteger(x);
const atomLiteral=x=>Array.isArray(x)&&x.length===2&&x[0]==='lit'&&scalar(x[1]);
export const GOAL='ALL_DECLARED_SINGLE_INVOCATION_COMPLETIONS',CLOCK='SERIAL_FUNCTION_CALL_COMPLETION',OBS='QUALIFIED_PARAMS_AND_EXIT_ONLY';
export function atoms(request,param){
 need(exactKeys(request,['format','id','sourceCase','goal','clock','observation','forbidden'])&&
  request.format==='sbs.symbolic-literal-monitor-request/1'&&typeof request.id==='string'&&
  typeof request.sourceCase==='string'&&request.goal===GOAL&&request.clock===CLOCK&&request.observation===OBS,
  'SYMROSTER_MONITOR_REQUEST');
 const result=[];let n=0;
 function parse(e){
  need(Array.isArray(e)&&++n<=128,'SYMROSTER_MONITOR_COMPLEXITY');
  if(e[0]==='lit'){need(e.length===2&&typeof e[1]==='boolean','SYMROSTER_MONITOR_BOOL_LITERAL');return;}
  if(e[0]==='and'){need(e.length>1,'SYMROSTER_MONITOR_AND');for(const x of e.slice(1))parse(x);return;}
  if(e[0]==='not'){need(e.length===2,'SYMROSTER_MONITOR_NOT');parse(e[1]);return;}
  need(['eq','ne'].includes(e[0])&&e.length===3,'SYMROSTER_MONITOR_LITERAL_FRAGMENT');
  let [op,read,lit]=e;
  if(atomLiteral(read)){[read,lit]=[lit,read];}
  need(atomLiteral(lit)&&Array.isArray(read)&&read[0]==='read'&&read.length>=3&&read.slice(1).every(x=>typeof x==='string')&&
   (same(read,['read','params',param])||(read[1]==='outcome'&&read.length<=4&&
     (read.length===3?['kind','type','value'].includes(read[2]):read[2]==='exception'&&['type','message'].includes(read[3])))),
   'SYMROSTER_MONITOR_READ_FRAGMENT');
  result.push({id:'atom'+result.length,op,path:read.slice(1),literal:lit[1]});
 }
 parse(request.forbidden);return result;
}
const MISSING=Symbol('missing-read');
function readTerm(atom,cell,param){
 const [root,...path]=atom.path;
 if(root==='params'){need(same(path,[param]),'SYMROSTER_PARAM_BINDING');return ARG;}
 let term=cell.outcomeTerm;
 for(const key of path){
  if(!term||typeof term!=='object'||!Object.hasOwn(term,key))return MISSING;
  term=term[key];
 }
 return term;
}
function inverseDecimal(prefix,literal){
 if(typeof literal!=='string'||!literal.startsWith(prefix))return null;
 const tail=literal.slice(prefix.length);
 if(!/^(?:0|-?[1-9][0-9]*)$/.test(tail))return null;
 const value=Number(tail);
 return Number.isSafeInteger(value)&&String(value)===tail?value:null;
}
function preimage(atom,cell,tape,param){
 const t=readTerm(atom,cell,param),dict=new Set(cell.members.map(typedKey));
 if(t===MISSING)return {kind:'MISSING_READ',eqMembers:null};
 if(t?.term==='ARG'){
  return {kind:'EXACT_TYPED_PARAMETER_LITERAL_PREIMAGE',eqMembers:dict.has(typedKey(atom.literal))?[atom.literal]:[]};
 }
 if(t?.term==='PY_EXACT_INT_DECIMAL_MESSAGE'){
  const x=inverseDecimal(t.prefix,atom.literal);
  return {kind:'CANONICAL_DECIMAL_MESSAGE_PREIMAGE',prefix:t.prefix,
   inverse:x,eqMembers:x!==null&&dict.has(typedKey(x))?[x]:[]};
 }
 // A literal or an already-qualified rank-/table-dependent scalar is
 // constant in this source cell; verify exact constant over its small
 // current finite member support. No arbitrary expression admitted here.
 need(scalar(t)||t?.term==='RANK_IN'||t?.term==='TABLE_FIELD','SYMROSTER_MONITOR_UNSUPPORTED_TERM');
 const value=materialize(t,context(tape,cell.members[0]));
 need(scalar(value)&&cell.members.every(x=>typedKey(materialize(t,context(tape,x)))===typedKey(value)),
  'SYMROSTER_MONITOR_SOURCE_CELL_NOT_CONSTANT');
 return {kind:'CONSTANT_SOURCE_CELL_READ',value,eqMembers:typedKey(value)===typedKey(atom.literal)?cell.members:[]};
}
function env(p){return {params:p.params,outcome:p.outcome};}
function callMonitor(batch){
 pin('src/feedback/monitor.py');
 const file=join(ROOT,'src/symbolic_roster/monitor_runner.py');
 const p=spawnSync('python3',['-I','-S','-B',file],{input:JSON.stringify(batch),encoding:'utf8',timeout:5000,maxBuffer:2*1024*1024});
 need(!p.error&&p.status===0,'SYMROSTER_EXISTING_MONITOR_FAILED: '+(p.stderr??'').slice(-300));
 const out=JSON.parse(p.stdout);need(Array.isArray(out)&&out.length===batch.length&&
  out.every(x=>[true,false,null].includes(x.value)&&((x.value===null&&typeof x.reason==='string')||(x.value!==null&&x.reason===null))),
  'SYMROSTER_MONITOR_RESULT');return out;
}
const label=r=>r.value===null?'UNKNOWN_OBSERVATION':r.value?'BAD':'PASS';
export function monitor(request,S){
 need(request.sourceCase===S.serial.id,'SYMROSTER_MONITOR_CASE');
 const atomList=atoms(request,S.serial.paramName),refined=[],exp=S.expanded,param=S.serial.paramName;
 const by=new Map(exp.map(p=>[typedKey(p.params[param]),p]));
 for(const base of S.cells){
  if(!base.members.length)continue;
  const preimages=atomList.map(a=>({atom:a.id,...preimage(a,base,S.tape,param)}));
  // Atoms of a constant read need no additional points; variable reads have
  // finite singleton preimages (possibly empty) in the exact typed cell.
  const splits=new Map();
  for(const e of preimages)if(['EXACT_TYPED_PARAMETER_LITERAL_PREIMAGE','CANONICAL_DECIMAL_MESSAGE_PREIMAGE'].includes(e.kind))
   for(const x of e.eqMembers)splits.set(typedKey(x),x);
  // Retain source partition. Monitor-demand refinement does not change tape,
  // source relation, point/row refs or source coverage.
  const subsets=[...splits.values()].map(x=>[x]);
  const rest=base.members.filter(x=>!splits.has(typedKey(x)));if(rest.length)subsets.push(rest);
  need(subsets.length>0,'SYMROSTER_MONITOR_EMPTY_REFINEMENT');
  for(const [i,members] of subsets.entries()){
   const truths=atomList.map((a,j)=>{
    const p=preimages[j];if(p.eqMembers===null)return {id:a.id,defined:false,value:null};
    const yes=new Set(p.eqMembers.map(typedKey));
    const vals=members.map(x=>yes.has(typedKey(x)));
    need(vals.every(v=>v===vals[0]),'SYMROSTER_MONITOR_ATOM_NOT_CONSTANT');
    return {id:a.id,defined:true,value:a.op==='eq'?vals[0]:!vals[0]};
   });
   const row=by.get(typedKey(members[0]));need(row,'SYMROSTER_MONITOR_WITNESS_NOT_IN_DOMAIN');
   refined.push({id:base.id+':'+i,sourceCell:base.id,members,cardinality:members.length,preimages,atomTruths:truths,
    representative:{input:members[0],pointRef:row.pointRef,relationRef:row.relationRef},row});
  }
 }
 const all=refined.flatMap(c=>c.members.map(typedKey));
 need(all.length===exp.length&&new Set(all).size===exp.length&&exp.every(p=>all.includes(typedKey(p.params[param]))),
  'SYMROSTER_MONITOR_REFINEMENT_COVERAGE');
 // With each atom's definedness/truth fixed, structural induction on the
 // supported ordered formula makes the old monitor outcome constant. Keep
 // its own short-circuit order, and independently compare full point audit.
 const groups=refined.map(c=>({forbidden:request.forbidden,environment:env(c.row)}));
 const points=exp.map(p=>({forbidden:request.forbidden,environment:env(p)}));
 const values=callMonitor([...groups,...points]),pointLabels=new Map(exp.map((p,i)=>[typedKey(p.params[param]),values[groups.length+i]]));
 const reports=refined.map((c,i)=>{
  const value=values[i];
  need(c.members.every(x=>same(pointLabels.get(typedKey(x)),value)),'SYMROSTER_MONITOR_GROUP_POINT_DISAGREEMENT');
  const {row,...r}=c;
  return {...r,classification:label(value),diagnostic:value.reason};
 });
 const counts={PASS:0,BAD:0,UNKNOWN_OBSERVATION:0,OPEN_SOURCE:S.serial.openPoints.length},bad=[];
 for(const c of reports){
  counts[c.classification]+=c.cardinality;
  if(c.classification==='BAD')bad.push(c.representative);
 }
 need(Object.values(counts).reduce((a,b)=>a+b,0)===S.serial.declaredDomain.length,'SYMROSTER_MONITOR_COUNT');
 const status=bad.length?'UNSAT':S.serial.semanticRosterClosed&&counts.PASS===S.serial.declaredDomain.length?'SAT':'UNKNOWN';
 return {id:request.id,sourceCase:request.sourceCase,requestRef:digest(request),request,sourceRelationDigest:S.serial.identity.sourceRelationDigest,
  scopeRef:S.serial.identity.scopeRef,clock:request.clock,observation:request.observation,sourceCells:S.serial.counts.nonemptyCells,
  refinedCells:reports,atoms:atomList,counts,conditionalStatus:status,qualifiedBadWitnesses:bad,
  openPoints:S.serial.openPoints.map(x=>({input:x.input,pointRef:x.pointRef,reason:x.reason,completedClock:null})),
  work:{groupMonitorCalls:groups.length,pointAuditMonitorCalls:points.length},
  actualRuntime:'UNKNOWN',mayPromoteLive:false,composition:'NOT_QUALIFIED'};
}

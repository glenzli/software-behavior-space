import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {sourceAuthority} from './archive-authority.mjs';
const issued=new WeakMap();
export function recognitionAuthority(q){const r=issued.get(q);return r&&r.digest===digest(q)?structuredClone(r.authority):null;}
export const digest=x=>createHash('sha256').update(typeof x==='string'||Buffer.isBuffer(x)?x:JSON.stringify(x)).digest('hex');
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),need=(v,m)=>{if(!v)throw Error(m)};
const strip=n=>n&&typeof n==='object'&&!Array.isArray(n)&&Object.hasOwn(n,'form')?strip(n.form):Array.isArray(n)?n.map(strip):n;
const id=(n,mut=false)=>['id',n,mut,false];
const path=(...p)=>['path',p],method=(n,r,...a)=>['method',n,r,a],call=(n,...a)=>['call',path(...(Array.isArray(n)?n:[n])),a];
const stmt=(e,s=false)=>['stmt',e,s],ret=e=>stmt(['return',e],true);
const list=(v)=>Array.isArray(v)?v:[];
const namesIn=x=>{const out=[];const walk=n=>{if(Array.isArray(n)){if(n[0]==='method')out.push(n[1]);for(const k of n)walk(k)}else if(n&&typeof n==='object'){for(const k of Object.values(n))walk(k)}};walk(x);return out;};
function locateRust(a){
 need(a?.functions?.length===1,'one selected source function/method required');
 return a.functions[0];
}
function slotRecognizer(input){
 const f=locateRust(input.ast), b=strip(f.effectBody);
 need(f.params?.length===2&&b.length===3,'slot: closed two-parameter three-statement fragment');
 const [slot,key]=f.params.map(p=>p.name);
 // Generic type role is inferred; names are never selector predicates.
 const sig=f.params[0].type.replace(/\s/g,'');
 const generic=/^&Mutex<Option<\(u32,([A-Za-z_]\w*)\)>>$/.exec(sig)?.[1];
 need(generic&&f.params[1].type==='u32'&&f.result.replace(/\s/g,'')===`Result<${generic},String>`&&slot!==key,'slot: exact Mutex/Option/u32 owned tuple');
 const [lock,branch,tail]=b;
 const guard=lock[1]?.[1],err=lock[2]?.[1]?.[3]?.[0]?.[1]?.[0]?.[1];
 need(typeof guard==='string'&&typeof err==='string'&&guard!==key,'slot: binding roles');
 need(eq(lock,['let',id(guard,true),['try',method('map_err',method('lock',path(slot)),['closure',[id(err)],method('to_string',path(err))])]]),'slot: mutex lifetime / poison branch opaque');
 const condition=branch[1]?.[1],pred=condition?.[3]?.[0],stored=pred?.[1]?.[0]?.[1]?.[0]?.[1],operator=pred?.[2]?.[0];
 need(typeof stored==='string'&&stored!==key&&['eq','ne'].includes(operator),'slot: predicate missing');
 need(eq(condition,method('is_none_or',method('as_ref',path(guard)),['closure',[['tuple',[id(stored),['wild']]]],[operator,['deref',path(stored)],path(key)]])),'slot: same slot/key not proved');
 const rejection=branch[1]?.[2], msg=rejection?.[0]?.[1]?.[1]?.[2]?.[0]?.[2]?.[1];
 need(typeof msg==='string'&&eq(branch,stmt(['if',condition,[ret(call('Err',method('into',['str',msg])))],null])),'slot: rejection path has unknown effects');
 need(eq(tail,stmt(call('Ok',['tupleField',method('unwrap',method('take',path(guard))),1]))),'slot: exact destructive Option::take not proven');
 // Bind to the external source-validator receipt, not a new lexical assertion.
 need(input.sourceAuthority==='PINNED_SOURCE_REPLAY_PASS'||input.sourceAuthority==='SEMANTIC_ONLY','slot: source authority missing');
 const domain={occupancy:['none','present'],comparison:['same','different'],lock:['normal','poison']};
 const rows=[];
 for(const occupancy of domain.occupancy)for(const comparison of domain.comparison)for(const lock of domain.lock){
  const reject=lock==='poison'||occupancy==='none'||(operator==='ne'?comparison==='different':comparison==='same');
  rows.push({pre:{occupancy,comparison,lock},beforeCredit:Number(occupancy==='present'),afterCredit:reject?Number(occupancy==='present'):0,
    effect:reject?'reject':'success_take',consumption:reject?0:1,write:!reject});
 }
 return {schema:'mutex-optional-consume-fixed-epoch/1',roles:{resource:'caller mutex identity',keyType:'u32',payloadType:'owned generic',lock:'lexical guard',compare:operator},
  domain,observations:['lock result','optional occupancy','exact ticket comparison','successful owned take'],
  transition_or_fact_receipt:{rows,credit:'optional presence',numericalGuard:'true success iff normal,present,same ticket',
  frame:'no store write on actual rejection'},subject:{resource:'one concrete Mutex<Option<(u32,T)>> instance',epoch:'one fixed slot grant'},
  assumptions:['standard lock/guard/Option/Result primitives','same concrete resource','no outside refill/reset within epoch'],
  unknowns:['numeric ticket reuse/ABA or hidden generation authorization','outside writers/refill','arbitrary callback and publication/commit','whole application schedule/progress']};
}
function casShape(expr){
 need(expr?.[0]==='method'&&expr[1]==='compare_exchange'&&expr[3]?.length===4,'not a strong CAS');
 const args=expr[3];need(eq(args[2],path('Ordering','AcqRel'))&&eq(args[3],path('Ordering','Acquire')),'CAS orders not recognized');
 need(args[0]?.[0]==='path'&&args[1]?.[0]==='path'&&args[0][1].length===1&&args[1][1].length===1,'CAS constant operand missing');
 return {from:args[0][1][0],to:args[1][1][0],receiver:expr[2],strong:true,successOrder:'AcqRel',failureOrder:'Acquire'};
}
function casRecognizer(input){
 const f=locateRust(input.ast),b=strip(f.effectBody),cf=locateRust(input.cancelAst),cb=strip(cf.effectBody);
 need(b.length===2&&b[0][0]==='let'&&b[1]?.[1]?.[0]==='match','CAS: two-stage matched strong CAS required');
 const first=b[1][1],a=casShape(first[1]),second=first[2]?.[1]?.[2];need(second?.[0]==='match','CAS second stage absent');
 const d=casShape(second[1]);const cancelCond=cb[1]?.[1]?.[1];need(cancelCond?.[0]==='method'&&cancelCond[1]==='is_err'&&cancelCond[3].length===0,'CAS cancel gate control not found');
 const c=casShape(cancelCond[2]);
 const [active,cancelled,terminal]=[c.from,c.to,d.to];need(new Set([active,cancelled,terminal]).size===3&&a.from===active&&d.from===cancelled,'CAS role identity missing');
 const val=n=>{const x=input.ast.constants.filter(k=>k.name===n);need(x.length===1&&x[0].type==='u8'&&!x[0].attrs.length&&x[0].value?.[0]==='integer','CAS state definition unknown');return Number(x[0].value[1]);};
 need(eq([val(active),val(cancelled),val(terminal)],[0,1,2]),'CAS declared state order not monotone encoding');
 need(eq(a.receiver,d.receiver),'CAS receiver within two-stage claim not consistent');
 // Cancel and claim local names need not match; same actual allocation is a scope premise, not name equality.
 need(a.to===active||a.to===terminal,'unsupported first CAS destination role');
 const pat=(tag,n)=>['tupleStruct',[tag],[id(n)]],arm=(p,e)=>['arm',p,e];
 const okTag=node=>{need(node?.[0]==='call'&&eq(node[1],path('Ok'))&&node[2]?.length===1&&node[2][0]?.[0]==='path','CAS return receipt unknown');return node[2][0][1]};
 const completed=okTag(first[2][0][2]),cancelledReceipt=okTag(second[2][0][2]);
 need(completed.join('::')!==cancelledReceipt.join('::'),'CAS outcome labels collapsed');
 const error=second[2][1][2];need(error?.[0]==='call'&&eq(error[1],path('Err'))&&error[2].length===1,'CAS terminal rejection unknown');
 const alternate=['orPat',[['tupleStruct',['Ok'],[['wild']]],['tupleStruct',['Err'],[['wild']]]]];
 const unreachable=node=>Array.isArray(node)&&node[0]==='block'&&node[1]?.length===1&&node[1][0]?.[0]==='stmt'&&
  node[1][0][1]?.[0]==='literalMacro'&&eq(node[1][0][1][1],['unreachable'])&&typeof node[1][0][1][2]==='string';
 need(first[2].length===4&&second[2].length===3&&
  eq(first[2][0],arm(pat('Ok',active),call('Ok',path(...completed))))&&eq(first[2][1][1],pat('Err',cancelled))&&
  eq(first[2][2],arm(pat('Err',terminal),error))&&eq(first[2][3][1],alternate)&&unreachable(first[2][3][2])&&
  eq(second[2][0],arm(pat('Ok',cancelled),call('Ok',path(...cancelledReceipt))))&&eq(second[2][1],arm(pat('Err',terminal),error))&&
  eq(second[2][2][1],alternate)&&unreachable(second[2][2][2]),'CAS receipt branches/conditional impossibility not fully recognized');
 // Full source validator already checked lexical lookup and cancel prefix. The
 // common adapter treats this fact as a precondition, not full registry proof.
 need(input.casPrefixAuthority==='PINNED_PREFIX_REPLAY_PASS'||input.sourceAuthority==='SEMANTIC_ONLY','CAS prefix source not qualified');
 const role=new Map([[active,'active'],[cancelled,'cancelled'],[terminal,'terminal']]);
 const states=['active','cancelled','terminal'],steps=['cancel','claim1','claim2'],descs={cancel:c,claim1:a,claim2:d};
 const rows=[];
 for(const stage of steps)for(const before of states){
  if(stage==='claim2'&&before==='active'){rows.push({pre:{stage,before},unreachable:'conditional monotone phase2 invariant'});continue}
  const descriptor=descs[stage],win=before===role.get(descriptor.from),after=win?role.get(descriptor.to):before;
  const consume=+(stage!=='cancel'&&win);
  const effect=stage==='cancel'?(win?'cancel_gate_won':'cancel_gate_lost'):win?(stage==='claim1'?'completed':'cancelled_receipt'):
    stage==='claim1'&&before==='cancelled'?'retry_phase2':'reject_terminal';
  rows.push({pre:{stage,before},post:{state:after,next:effect==='retry_phase2'?'claim2':'done'},
    beforeCredit:+(before!=='terminal'),afterCredit:+(after!=='terminal'),effect,consumption:consume,write:win&&before!==after});
 }
 return {schema:'atomic-monotone-terminal-claim-lineage/1',roles:{resource:'same AtomicU8 allocation via Arc',stateType:'u8',states:{active:0,cancelled:1,terminal:2},
    cas:{cancel:{from:'active',to:'cancelled'},claim1:{from:'active',to:role.get(a.to)},claim2:{from:'cancelled',to:'terminal'}},orders:{success:'AcqRel',failure:'Acquire',strong:true}},
  subject:{resource:'same atomic allocation',epoch:'fixed entry lineage'},domain:{states,steps},
  assumptions:['same atomic allocation and no outside reset/writer','strong CAS and per-object atomic modification/read-read coherence','phase2 reached only after CAS1 observed cancelled'],
  observations:['cancel gate success','first failed CAS cancelled observation','terminal CAS success+outcome'],
  transition_or_fact_receipt:{rows,credit:'one before terminal, zero after terminal',impossibleConditional:'claim2/active (monotone lineage)',externalCancelTail:'UNKNOWN'},
  unknowns:['token→Arc lookup generation, reuse and wrap','outside writers and reset','actual native/AI stop, UI/cache/publish, fairness/whole app']};
}
const flattenOr=e=>e?.[0]==='or'?[...flattenOr(e[1]),...flattenOr(e[2])]:[e];
const primitive=e=>e?.[0],name=e=>e?.[1],isType=(n,t)=>n?.type===t;
function cppRecognizer(input){
 const functions=Object.values(input.extracted?.functions??{}).filter(f=>f.status==='EXTRACTED'&&Array.isArray(f.ir));
 const statuses=functions.filter(f=>f.ir.length===8&&f.ir[1]?.[0]==='set'&&f.ir[2]?.[2]?.[0]==='max'&&f.ir[5]?.[0]==='reset');
 need(statuses.length===1,'C++: unique guarded status/max/reset shape required');
 const status=statuses[0],s=status.ir,fields=status.fieldBindings,params=status.paramTypes;
 const termGuard=s[4],reject=s[0],phaseField=s[1][1],phaseInput=name(s[1][2]),progress=s[2][1],progressInput=name(s[2][2][2]),
  sticky=s[3][1],stickyInput=name(s[3][2][2]),optional=s[5][1],ready=s[6][2]?.[0]?.[1];
 need(reject[0]==='if'&&reject[2]?.length===1&&reject[2][0][0]==='return'&&termGuard[0]==='if'&&termGuard[2].length===1&&termGuard[2][0][0]==='return','C++ frame/terminating control shape');
 const disj=flattenOr(reject[1]),hasGen=disj.length===5;
 need(hasGen||disj.length===4,'C++ predicate partition');
 const a=disj[0],g=hasGen?disj[1]:null,occ=disj[hasGen?2:1],tok=disj[hasGen?3:2],pv=disj[hasGen?4:3];
 const active=name(a[1]),tokenInput=name(tok[2]),validHelper=pv[1]?.[1],terminalHelper=termGuard[1]?.[1]?.[1];
 need(eq(a,['not',['field',active]])&&eq(occ,['not',['present',['field',optional]]])&&
  eq(tok,['ne',['get',['field',optional]],['param',tokenInput]])&&
  eq(pv,['not',['helper',validHelper,['param',phaseInput]]]),'C++ ordered guard predicates not closed');
 need(fields[active]?.type==='bool'&&fields[optional]?.type==='std::optional<std::uint64_t>'&&params[tokenInput]==='const std::uint64_t','C++ occupancy/token type');
 const fail=functions.find(f=>f.ir.length===4&&f.ir[1]?.[0]==='reset'&&f.ir[1][1]===optional&&f.ir[2]?.[2]?.[0]==='choose');
 need(fail,'C++ fail companion missing');
 const fd=flattenOr(fail.ir[0][1]),generation=hasGen?g:fd[1];
 const genInput=name(generation?.[1]),genField=name(generation?.[2]);
 need(eq(generation,['ne',['param',genInput],['field',genField]])&&fields[genField]?.type==='std::uint64_t'&&params[genInput]==='const std::uint64_t','C++ numeric generation comparison unknown');
 need(eq(fail.ir[0],['if',fd.reduce((x,y)=>['or',x,y]),[['return',['lit',false]]]])&&fd.length===4&&eq(fd,[a,generation,occ,tok]),'C++ fail identity/frame mismatch');
 const enumType=fields[phaseField]?.type;
 need(params[phaseInput]===`const ${enumType}`&&fields[progress]?.type==='std::uint16_t'&&params[progressInput]==='const std::uint16_t'&&
  fields[sticky]?.type==='bool'&&params[stickyInput]==='const bool'&&fields[ready]?.type==='bool','C++ phase/progress/cancel/ready types');
 need(eq(s[1],['set',phaseField,['param',phaseInput]])&&eq(s[2],['set',progress,['max',['field',progress],['param',progressInput]]])&&
  eq(s[3],['set',sticky,['or',['field',sticky],['param',stickyInput]]])&&
  eq(termGuard[1],['not',['helper',terminalHelper,['field',phaseField]]])&&eq(s[5],['reset',optional]),'C++ exact monotone/reset operations absent');
 const readyEnum=s[6][1]?.[2],failChoice=fail.ir[2]?.[2];
 need(readyEnum?.[0]==='enum'&&readyEnum[1]===enumType&&eq(s[6],['if',['eq',['field',phaseField],readyEnum],[['set',ready,['lit',true]]]])&&
  failChoice?.[0]==='choose'&&eq(failChoice[1],['field',sticky])&&failChoice[2]?.[0]==='enum'&&failChoice[3]?.[0]==='enum'&&
  eq(fail.ir[2],['set',phaseField,failChoice])&&eq(fail.ir[3],['return',['lit',true]]),'C++ ready/failure frame unknown');
 // Resolve enum memberships through closed helper IR, independent of enum spelling.
 const byName=new Map(functions.map(x=>[x.name,x]));
 function helperSet(n,seen=new Set()){
  need(!seen.has(n),'recursive helper');const next=new Set([...seen,n]),f=byName.get(n);
  need(f?.ir.length===1&&f.ir[0][0]==='return'&&Object.keys(f.paramTypes).length===1,'helper not pure');
  const pn=Object.keys(f.paramTypes)[0];
  need(f.paramTypes[pn]===`const ${enumType}`,'helper parameter type');
  const selected=[];
  for(const d of flattenOr(f.ir[0][1])){
   if(d[0]==='eq'&&eq(d[1],['param',pn])&&d[2]?.[0]==='enum'&&d[2][1]===enumType)selected.push(d[2][2]);
   else if(d[0]==='helper'&&eq(d[2],['param',pn]))selected.push(...helperSet(d[1],next));
   else throw Error('unhandled enum helper relation');
  }
  need(new Set(selected).size===selected.length,'duplicate helper phase');return selected;
 }
 const valid=helperSet(validHelper),term=helperSet(terminalHelper),readyPhase=readyEnum[2];
 need(term.every(x=>valid.includes(x))&&term.includes(readyPhase)&&term.includes(failChoice[2][2])&&term.includes(failChoice[3][2]),'terminal/valid phase partition');
 const enumMap=status.enumBindings[enumType]?.values;
 need(status.enumBindings[enumType]?.underlying==='std::uint8_t'&&enumMap,'fixed enum domain');
 const phaseClass=Array.from({length:256},(_,i)=>{
  const key=Object.keys(enumMap).find(k=>enumMap[k]===i);
  return !valid.includes(key)?'invalid':!term.includes(key)?'nonterminal':key===readyPhase?'terminal-ready':'terminal-other';
 });
 const shapes=['invalid','nonterminal','terminal-ready','terminal-other'];
 const rows=[];
 for(const active of [false,true])for(const present of [false,true])for(const genEq of [false,true])for(const tokenEq of [false,true])for(const phase of shapes){
  const accepted=active&&present&&(hasGen?genEq:true)&&tokenEq&&phase!=='invalid';
  const term=accepted&&phase.startsWith('terminal');
  rows.push({pre:{action:'status',active,present,genEq,tokenEq,phase},beforeCredit:+present,afterCredit:+(present&&!term),
    effect:!accepted?'stale':term?'terminal_status':'active_status',consumption:+term,write:accepted,
    progress:accepted?'max':'same',sticky:accepted?'or':'same',ready:accepted&&phase==='terminal-ready'?'true':'same'});
 }
 for(const active of [false,true])for(const present of [false,true])for(const genEq of [false,true])for(const tokenEq of [false,true]){
  const ok=active&&present&&genEq&&tokenEq;
  rows.push({pre:{action:'fail',active,present,genEq,tokenEq},beforeCredit:+present,afterCredit:+(present&&!ok),
    effect:ok?'failure_terminal':'reject',consumption:+ok,write:ok,progress:'same',sticky:'same',ready:'same'});
 }
 return {schema:'serialized-generation-token-status-epoch/1',roles:{resource:'same serialized owner',generationType:'u64',tokenType:'optional u64',
    progressType:'u16',phaseType:'fixed u8',validPhaseCount:valid.length,terminalPhaseCount:term.length,generationGuard:hasGen,
    directFields: Object.keys(fields).length,sourceRoleNames:{active,optional,genField,genInput,tokenInput,phaseField,phaseInput,progress,progressInput,sticky,stickyInput,ready}},
  subject:{resource:'same serialized controller object',epoch:'one context lifetime and job grant occurrence'},
  domain:{phaseClass,phaseClasses:shapes,progressOrder:['less','equal','greater']},
  observations:['current generation/token match','stale frame','status enum','progress max','sticky cancellation/ready','terminal clear'],
  assumptions:['same serialized owner; no data race or concurrent mutation','no reset/regrant during fixed job epoch','std optional/uint64/uint16 max and exact enum helper semantics'],
  transition_or_fact_receipt:{rows,credit:'optional token presence',progress:'u16 max by order, no overflow',cancel:'old||incoming',
    frame:'closed direct field writes only, rejecting branches return before writes'},
  unknowns:['generation+token equality alone not hidden owner/lifetime/occurrence freshness across reset/wrap/ABA','outside callers/writers, concurrent safety','materialization/UI/FFI/progress liveness']};
}
const adapters=[{language:'rust-syn-effect/1',hint:i=>namesIn(i.ast).includes('lock')&&namesIn(i.ast).includes('take'),recognize:slotRecognizer},
 {language:'rust-syn-effect/1',hint:i=>namesIn(i.ast).includes('compare_exchange'),recognize:casRecognizer},
 {language:'cpp-clang-effect-ir/1',hint:i=>Object.values(i.extracted?.functions??{}).some(f=>f.ir?.some(x=>x[0]==='set'&&x[2]?.[0]==='max')),recognize:cppRecognizer}];
export function recognize(input){
 const auth=sourceAuthority(input);
 const sanitized={...input,sourceAuthority:auth.kind,casPrefixAuthority:auth.casPrefixAuthority??null};
 const candidates=adapters.filter(a=>a.language===sanitized.language&&a.hint(sanitized));
 let q;
 if(candidates.length!==1)q={status:'UNKNOWN',reason:candidates.length?'ambiguous semantic schema':'no supported AST/effect schema'};
 else try {q={status:'RECOGNIZED_CONDITIONAL',sourceAuthority:auth.kind,...candidates[0].recognize(sanitized)}}
 catch(e){q={status:'UNKNOWN',reason:e.message}}
 issued.set(q,{digest:digest(q),authority:auth});return q;
}

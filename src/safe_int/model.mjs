import {digest,same,need} from './admission.mjs';
import {pyTape} from '../symbolic_roster/tape.mjs';
export const SORT='EXACT_BUILTIN_PYTHON_INT_SAFE_DECIMAL',MAX=(1n<<53n)-1n,MIN=-MAX,DOMAIN='ABSTRACT_SAFE_EXACT_BUILTIN_INT_INTERVAL';
export const N=MAX-MIN+1n;
const exactKeys=(o,ks)=>o&&Object.getPrototypeOf(o)===Object.prototype&&same(Object.keys(o).sort(),[...ks].sort());
export function parseDecimal(s){
 if(typeof s!=='string'||s.length>17||!/^(?:0|-?[1-9][0-9]*)$/.test(s))return null;
 const x=BigInt(s);return x>=MIN&&x<=MAX&&x.toString()===s?x:null;
}
export const isValue=x=>exactKeys(x,['sort','decimal'])&&x.sort===SORT&&parseDecimal(x.decimal)!==null;
export function value(x){
 need(typeof x==='bigint'||Number.isSafeInteger(x)||typeof x==='string','SAFEINT_TYPED_INT');
 const decimal=String(x),p=parseDecimal(decimal);need(p!==null,'SAFEINT_BOUND_OR_CANONICAL');
 return {sort:SORT,decimal};
}
export const sameValue=(a,b)=>isValue(a)&&isValue(b)&&a.decimal===b.decimal;
const found=(xs,x)=>xs.some(y=>sameValue(y,x));
export function domain(){
 return {kind:DOMAIN,min:MIN.toString(),max:MAX.toString(),cardinality:N.toString(),
  representation:{sort:SORT,decimal:'canonical signed base10 integer string (zero 0; no plus, leading zeros, negative zero or whitespace)',
   meaning:'typed abstract exact builtin Python int, not a Python runtime object inferred from JSON',maxMagnitudeDigits:16},
  excludedTypes:['bool','float','subclass','coercible object','outside safe interval'],actualRuntime:'UNKNOWN',physicalCarrier:'OPEN'};
}
export function complementWitness(excluded){
 let x=MIN;
 while(found(excluded,value(x)))x++;
 need(x<=MAX,'SAFEINT_EMPTY_COMPLEMENT');return value(x);
}
const ARG={term:'EXACT_SAFE_BUILTIN_INT_ARGUMENT',sort:SORT};
const MSG=prefix=>({term:'STANDARD_DECIMAL_MESSAGE',prefix,argumentSort:SORT});
function encodeTape(old){
 function encode(t){
  if(Array.isArray(t))return t.map(encode);
  if(t&&typeof t==='object'){
   if(t.term==='ARG')return ARG;
   if(t.term==='PY_EXACT_INT_DECIMAL_MESSAGE')return MSG(t.prefix);
   if(['TABLE_FIELD','TABLE_MISS'].includes(t.term))return t;
   need(!Object.hasOwn(t,'term'),'SAFEINT_TAPE_TERM');
   return Object.fromEntries(Object.entries(t).map(([k,v])=>[k,encode(v)]));
  }
  return t;
 }
 const slots=old.slots.map(s=>{
  const event=encode(s.event);
  if(event.kind==='LOCAL_LITERAL_TABLE_BUILD')event.entries=event.entries.map(([k,v])=>[value(k),value(v)]);
  return {guard:s.guard,event};
 });
 return {kind:'TYPED_SAFE_INT_TABLE_GUARDED_TAPE',slots,outcomes:old.outcomes.map(encode),
  entries:old.entries.map(e=>({input:value(e.input),output:value(e.output),keySource:e.keySource,valueSource:e.valueSource})),
  prefix:old.prefix,locationRef:old.locationRef,locationMeaning:'fresh local allocation source-position pattern in the new abstract invocation scope, not physical address'};
}
function guard(g,entry){
 if(g.kind==='ALL')return true;
 if(g.kind==='MEMBER')return entry!==null;
 if(g.kind==='NOT_MEMBER')return entry===null;
 throw Error('SAFEINT_TAPE_GUARD');
}
function specialize(x,entry){
 if(Array.isArray(x))return x.map(v=>specialize(v,entry));
 if(x&&typeof x==='object'){
  if(x.term==='EXACT_SAFE_BUILTIN_INT_ARGUMENT'||x.term==='STANDARD_DECIMAL_MESSAGE')return x;
  if(x.term==='TABLE_MISS')return entry===null;
  if(x.term==='TABLE_FIELD'){
   need(entry!==null&&['output','keySource','valueSource'].includes(x.field),'SAFEINT_TABLE_FIELD');
   return entry[x.field];
  }
  need(!Object.hasOwn(x,'term'),'SAFEINT_UNKNOWN_TERM');
  return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,specialize(v,entry)]));
 }
 return x;
}
function specializeCell(tape,entry){
 const activeSlots=tape.slots.map((s,i)=>guard(s.guard,entry)?i:null).filter(i=>i!==null),os=tape.outcomes.filter(o=>guard(o.guard,entry));
 need(os.length===1,'SAFEINT_EXIT_ROSTER');
 const {outcome,exit}=specialize(os[0],entry);
 return {activeSlots,journalTemplate:activeSlots.map(i=>specialize(tape.slots[i].event,entry)),outcomeTemplate:outcome,exit,clockConsumption:1,
  branch:entry===null?'not-member':'member'};
}
export function partition(D,scopeRef){
 const {source,r,oldTape}=D,newTape=pyTape({...r,scopeRef});
 need(newTape.locationRef!==oldTape.locationRef&&newTape.prefix===source.messagePrefix,'SAFEINT_NEW_LOCATION_BINDING');
 const tape=encodeTape(newTape),keys=tape.entries.map(e=>e.input);
 need(keys.length===4&&new Set(keys.map(x=>x.decimal)).size===keys.length&&
  same(tape.entries.map(e=>({input:Number(e.input.decimal),output:Number(e.output.decimal)})),source.table),'SAFEINT_TABLE_IDENTITY');
 const cells=tape.entries.map((e,i)=>({id:'key'+i,guard:{kind:'EXACT_TYPED_INT_SINGLETON',literal:e.input},
  cardinality:'1',nonemptyWitness:e.input,...specializeCell(tape,e)}));
 const complementCount=N-BigInt(keys.length);
 need(complementCount>0n,'SAFEINT_COMPLEMENT_EMPTY');
 const w=complementWitness(keys);need(!found(keys,w),'SAFEINT_COMPLEMENT_WITNESS');
 cells.push({id:'complement',guard:{kind:'EXACT_TYPED_INTERVAL_COMPLEMENT',excluded:keys,min:MIN.toString(),max:MAX.toString()},
  cardinality:complementCount.toString(),nonemptyWitness:w,...specializeCell(tape,null)});
 const pairs=[];
 for(let i=0;i<keys.length;i++)for(let j=i+1;j<keys.length;j++){
  need(!sameValue(keys[i],keys[j]),'SAFEINT_DISJOINT_KEYS');pairs.push({left:keys[i],right:keys[j],distinct:true});
 }
 need(cells.reduce((n,c)=>n+BigInt(c.cardinality),0n)===N,'SAFEINT_PARTITION_COUNT');
 return {domain:domain(),typedTable:tape.entries,guardedTape:tape,cells,
  proof:{coverage:'each mathematical integer in the declared interval equals one unique literal key or none',
   disjointness:'distinct exact keys and complement excluding exactly those keys',pairs,
   totalCount:N.toString(),literalCount:String(keys.length),complementCount:complementCount.toString(),
   complementWitness:w,enumeratedComplementForCoverage:0,
   decimalProof:{canonical:'unique signed decimal for mathematical integer; max 16 magnitude digits, optional minus',
    inverse:'parse canonical decimal then exact bound check, no bool/float/int-subclass/coercion',totalUnderIdealContract:true},
   completeExit:'dictionary membership/lookup and default exact integer decimal/standard ValueError construction have ideal total operation semantics; the complete outer RETURN or RAISE follows from source grammar'}};
}
// Independent expected ordered source template. The guarded tape is reused
// from prior rule, but each mathematical cell is checked against this fresh
// AST branch construction, not against a representative execution.
export function checkTemplates(D,P,scopeRef){
 const s=D.source,a=s.anchors,table=s.table.map((e,i)=>({input:value(e.input),output:value(e.output),
  keySource:a['key'+i].ref,valueSource:a['value'+i].ref}));
 const loc=digest({scopeRef,sourceRef:D.r.sourceRef,entry:D.r.request.entry,anchor:a.tableAssignment.ref,
  storage:'fresh local literal table inside each invocation, not persistent state or physical address'});
 const event=(kind,anchor,rest)=>({kind,anchor:a[anchor].ref,...rest}),prefix=s.messagePrefix;
 need(loc===P.guardedTape.locationRef&&same(table,P.typedTable),'SAFEINT_FRESH_TABLE_LOCATION');
 const checked=[];
 for(const c of P.cells){
  const entry=c.guard.kind==='EXACT_TYPED_INT_SINGLETON'?table.find(e=>sameValue(e.input,c.guard.literal)):null;
  const miss=entry===null;
  const journal=[event('PARAMETER_BOUND','parameter',{type:'EXACT_BUILTIN_PYTHON_INT',value:ARG}),
   event('LOCAL_LITERAL_TABLE_BUILD','tableAssignment',{locationRef:loc,entries:table.map(e=>[e.input,e.output]),scope:'fresh local per invocation; allocation success premise'}),
   event('LOCAL_MEMBERSHIP_GUARD','guard',{locationRef:loc,operation:'not in',value:miss})];
  let outcome,exit;
  if(miss){
   journal.push(event('BUILTIN_VALUEERROR_CONSTRUCTION','errorConstruct',{message:MSG(prefix),type:'builtins.ValueError'}),
    event('RAISE','raise',{type:'builtins.ValueError',message:MSG(prefix)}));
   outcome={kind:'RAISE',exception:{type:'builtins.ValueError',message:MSG(prefix)}};
   exit={kind:'RAISE_TO_CALLER',completedBoundary:true};
  }else{
   journal.push(event('LOCAL_TABLE_LOOKUP','lookup',{locationRef:loc,key:ARG,value:entry.output,keySource:entry.keySource,valueSource:entry.valueSource}),
    event('RETURN','return',{type:'int',value:entry.output}));
   outcome={kind:'RETURN',type:'int',value:entry.output};exit={kind:'RETURN_TO_CALLER',completedBoundary:true};
  }
  const b=s.branches.find(b=>b.guardValue===miss);
  need(b&&b.id===c.branch&&b.exitKind===exit.kind&&same(b.events.map(k=>a[k].ref),journal.map(e=>e.anchor))&&
   same(journal,c.journalTemplate)&&same(outcome,c.outcomeTemplate)&&same(exit,c.exit),'SAFEINT_AST_TAPE_PATH_MISMATCH');
  checked.push({cell:c.id,branch:c.branch,events:journal.length,templateRef:digest({journal,outcome,exit})});
 }
 return {checked,method:'independent AST source branch/role construction, exact typed parameterized tape specializations',
  cells:checked.length,enumeratedComplementForCoverage:0};
}
export function cellFor(P,x){
 if(!isValue(x))return null;
 const cells=P.cells.filter(c=>c.guard.kind==='EXACT_TYPED_INT_SINGLETON'?sameValue(c.guard.literal,x):!found(c.guard.excluded,x));
 need(cells.length===1,'SAFEINT_SYMBOLIC_PARTITION');return cells[0];
}
export function materialize(t,x){
 need(isValue(x),'SAFEINT_TYPED_PARAMETER_REQUIRED');
 if(Array.isArray(t))return t.map(v=>materialize(v,x));
 if(t&&typeof t==='object'){
  if(t.term==='EXACT_SAFE_BUILTIN_INT_ARGUMENT')return x;
  if(t.term==='STANDARD_DECIMAL_MESSAGE')return t.prefix+x.decimal;
  need(!Object.hasOwn(t,'term'),'SAFEINT_MATERIALIZE_TERM');
  return Object.fromEntries(Object.entries(t).map(([k,v])=>[k,materialize(v,x)]));
 }
 return t;
}

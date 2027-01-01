// A finite symbolic decoration of independently qualified Stage51/54 ASTs.
// No source execution, no new evaluator. Terms are finite typed substitution
// of the same x; guards select the already-qualified structural path.
import {digest,same,need} from './admission.mjs';
export const ARG={term:'ARG'};
const rankIn=(lo,hi)=>({term:'RANK_IN',lo,hi});
const tableTerm=field=>({term:'TABLE_FIELD',field});
const message=prefix=>({term:'PY_EXACT_INT_DECIMAL_MESSAGE',prefix});
const anchored=(r,kind,anchor,rest)=>{need(r.anchors[anchor]?.ref,'SYMROSTER_SOURCE_ANCHOR');return {kind,anchor:r.anchors[anchor].ref,...rest};};
export function tsTape(r){
 const tree=r.frontend.tree;need(tree?.kind==='function'&&r.frontend.sourceRoster.completeness==='EXACT_CONDITIONAL_AST_PATH_ROSTER',
  'SYMROSTER_TS_SOURCE_TREE');
 function count(n){
  if(n.kind==='eq'){need(typeof n.value==='string','SYMROSTER_TS_LITERAL');return 1;}
  if(n.kind==='call')return count(n.helper.body);
  need(n.kind==='or','SYMROSTER_TS_NODE');return count(n.left)+count(n.right);
 }
 const n=count(tree.body),sentinel=n+1,literals=[],slots=[];
 const emit=(lo,hi,kind,anchor,rest)=>slots.push({guard:{kind:'RANK_INTERVAL',lo,hi},event:anchored(r,kind,anchor,rest)});
 function visit(node,l){
  const rightmost=l+count(node)-1;
  if(node.kind==='eq'){
   literals.push(node.value);
   emit(l,sentinel,'STRICT_STRING_EQUALITY',node.anchor,{paramSource:r.anchors[node.left].ref,
    literalSource:r.anchors[node.literal].ref,operands:[ARG,node.value],value:rankIn(l,l)});
  }else if(node.kind==='or'){
   const u=l+count(node.left)-1;
   visit(node.left,l);
   emit(l,u,'OR_SHORT_CIRCUIT',node.operator,{rightEvaluated:false,value:true});
   emit(u+1,sentinel,'OR_EVALUATE_RIGHT',node.operator,{rightEvaluated:true,value:false});
   visit(node.right,u+1);
  }else{
   need(node.kind==='call','SYMROSTER_TS_NODE');
   const h=node.helper;
   emit(l,sentinel,'LOCAL_CALL_ENTER',node.anchor,{callee:h.name,argument:ARG,calleeSource:r.anchors[node.callee].ref,
    argumentSource:r.anchors[node.argument].ref,definition:r.anchors[h.entry].ref,
    clock:'inside outer declared invocation; not an environment step'});
   emit(l,sentinel,'PARAMETER_BOUND',h.param,{type:'EXACT_PRIMITIVE_JS_STRING',input:ARG,actor:'same-isolated-invocation'});
   visit(h.body,l);
   emit(l,sentinel,'LOCAL_CALL_RETURN',h.returnAnchor,{type:'bool',completedOuterBoundary:false,value:rankIn(l,rightmost)});
  }
 }
 emit(1,sentinel,'PARAMETER_BOUND',tree.param,{type:'EXACT_PRIMITIVE_JS_STRING',input:ARG,actor:'declared-outer-caller'});
 visit(tree.body,1);
 emit(1,sentinel,'RETURN',tree.returnAnchor,{type:'bool',value:rankIn(1,n)});
 need(literals.length===n&&n<=128,'SYMROSTER_TS_LEAF_BUDGET');
 const first=[];
 for(const [i,x] of literals.entries())if(!first.some(e=>e.literal===x))first.push({literal:x,rank:i+1});
 return {kind:'TS_FIRST_EQUALITY_GUARDED_TAPE',parameter:r.frontend.parameter,literals,first,sentinel,slots,
  outcomes:[{guard:{kind:'RANK_INTERVAL',lo:1,hi:sentinel},outcome:{kind:'RETURN',type:'bool',value:rankIn(1,n)},
   exit:{kind:'RETURN_TO_CALLER',completedBoundary:true}}]};
}
export function pyTape(r){
 const f=r.frontend,table=f.analysis?.table;
 need(f.sourceRoster.completeness==='EXACT_CONDITIONAL_AST_TEMPLATE_ROSTER'&&Array.isArray(table)&&table.length>0&&
  table.every(e=>Number.isSafeInteger(e.input)&&Number.isSafeInteger(e.output))&&
  new Set(table.map(e=>e.input)).size===table.length&&f.analysis.rejection.kind==='ValueError','SYMROSTER_PY_SOURCE');
 const prefix=f.analysis.rejection.messagePrefix;need(typeof prefix==='string','SYMROSTER_PY_PREFIX');
 const entries=table.map((e,i)=>({...e,keySource:r.anchors['key'+i].ref,valueSource:r.anchors['value'+i].ref}));
 const loc=digest({scopeRef:r.scopeRef,sourceRef:r.sourceRef,entry:r.request.entry,anchor:r.anchors.tableAssignment.ref,
  storage:'fresh local literal table inside each invocation, not persistent state or physical address'});
 const slots=[],emit=(guard,kind,anchor,rest)=>slots.push({guard:{kind:guard},event:anchored(r,kind,anchor,rest)});
 emit('ALL','PARAMETER_BOUND','parameter',{type:'EXACT_BUILTIN_PYTHON_INT',value:ARG});
 emit('ALL','LOCAL_LITERAL_TABLE_BUILD','tableAssignment',{locationRef:loc,entries:table.map(e=>[e.input,e.output]),
  scope:'fresh local per invocation; allocation success premise'});
 emit('ALL','LOCAL_MEMBERSHIP_GUARD','guard',{locationRef:loc,operation:'not in',value:{term:'TABLE_MISS'}});
 emit('NOT_MEMBER','BUILTIN_VALUEERROR_CONSTRUCTION','errorConstruct',{message:message(prefix),type:'builtins.ValueError'});
 emit('NOT_MEMBER','RAISE','raise',{type:'builtins.ValueError',message:message(prefix)});
 emit('MEMBER','LOCAL_TABLE_LOOKUP','lookup',{locationRef:loc,key:ARG,value:tableTerm('output'),keySource:tableTerm('keySource'),valueSource:tableTerm('valueSource')});
 emit('MEMBER','RETURN','return',{type:'int',value:tableTerm('output')});
 return {kind:'PY_TABLE_GUARDED_TAPE',parameter:f.parameter,entries,prefix,locationRef:loc,slots,
  outcomes:[{guard:{kind:'NOT_MEMBER'},outcome:{kind:'RAISE',exception:{type:'builtins.ValueError',message:message(prefix)}},
   exit:{kind:'RAISE_TO_CALLER',completedBoundary:true}},
   {guard:{kind:'MEMBER'},outcome:{kind:'RETURN',type:'int',value:tableTerm('output')},exit:{kind:'RETURN_TO_CALLER',completedBoundary:true}}]};
}
export const typedKey=x=>JSON.stringify([typeof x,x]);
export function context(tape,x){
 if(tape.kind==='TS_FIRST_EQUALITY_GUARDED_TAPE'){
  need(typeof x==='string','SYMROSTER_TS_TYPE');
  const match=tape.first.find(e=>e.literal===x);return {x,rank:match?.rank??tape.sentinel};
 }
 need(tape.kind==='PY_TABLE_GUARDED_TAPE'&&Number.isSafeInteger(x),'SYMROSTER_PY_TYPE');
 return {x,entry:tape.entries.find(e=>e.input===x)};
}
export function guard(g,c){
 if(g.kind==='RANK_INTERVAL')return c.rank>=g.lo&&c.rank<=g.hi;
 if(g.kind==='ALL')return true;
 if(g.kind==='MEMBER')return c.entry!==undefined;
 if(g.kind==='NOT_MEMBER')return c.entry===undefined;
 throw Error('SYMROSTER_TAPE_GUARD');
}
export function materialize(x,c){
 if(Array.isArray(x))return x.map(v=>materialize(v,c));
 if(x&&typeof x==='object'){
  if(x.term==='ARG')return c.x;
  if(x.term==='RANK_IN')return c.rank>=x.lo&&c.rank<=x.hi;
  if(x.term==='TABLE_MISS')return c.entry===undefined;
  if(x.term==='TABLE_FIELD'){
   need(c.entry&&['output','keySource','valueSource'].includes(x.field),'SYMROSTER_TABLE_TERM');
   return c.entry[x.field];
  }
  if(x.term==='PY_EXACT_INT_DECIMAL_MESSAGE'){
   need(Number.isSafeInteger(c.x)&&typeof x.prefix==='string','SYMROSTER_MESSAGE_TERM');return x.prefix+String(c.x);
  }
  need(!Object.hasOwn(x,'term'),'SYMROSTER_UNKNOWN_TERM');
  return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,materialize(v,c)]));
 }
 return x;
}
export function baseCells(tape,domain){
 const constants=tape.kind==='TS_FIRST_EQUALITY_GUARDED_TAPE'?tape.first.map(e=>e.literal):tape.entries.map(e=>e.input);
 need(new Set(constants.map(typedKey)).size===constants.length&&new Set(domain.map(typedKey)).size===domain.length,'SYMROSTER_DOMAIN_DUPLICATE');
 const by=new Set(constants.map(typedKey));
 const cells=constants.map((literal,i)=>({id:'literal'+i,guard:{kind:'TYPED_LITERAL_EQUALITY',literal},members:domain.filter(x=>typedKey(x)===typedKey(literal))}));
 cells.push({id:'complement',guard:{kind:'TYPED_LITERAL_COMPLEMENT',excluded:constants},members:domain.filter(x=>!by.has(typedKey(x)))});
 const all=cells.flatMap(c=>c.members.map(typedKey));
 need(all.length===domain.length&&new Set(all).size===domain.length&&domain.every(x=>all.includes(typedKey(x))),'SYMROSTER_GUARD_PARTITION');
 return cells.map(c=>({...c,cardinality:c.members.length,disposition:c.members.length?'NONEMPTY_CURRENT_QUALIFIED_CELL':'EMPTY_IN_CURRENT_QUALIFIED_DOMAIN_ONLY'}));
}
function sourceBranch(r,journal,outcome,exit){
 const roster=r.frontend.sourceRoster;
 if(r.request.source.language==='Python'){
  const refs=journal.map(e=>e.anchor),matches=roster.branches.filter(b=>b.exitKind===exit.kind&&
   same(b.events.map(k=>r.anchors[k].ref),refs));
  need(matches.length===1,'SYMROSTER_PY_BRANCH_ROSTER');return matches[0].id;
 }
 const matches=roster.branches.filter(b=>b.exitKind===exit.kind&&b.returnValue===outcome.value&&
  same(b.events.map(e=>({kind:e.kind,anchor:r.anchors[e.anchor].ref,...(Object.hasOwn(e,'value')?{value:e.value}:{})})),
   journal.map(e=>({kind:e.kind,anchor:e.anchor,...(Object.hasOwn(e,'value')?{value:e.value}:{})}))));
 need(matches.length===1,'SYMROSTER_TS_BRANCH_ROSTER');return matches[0].id;
}
export function decoration(r,tape,x){
 const c=context(tape,x);
 const activeSlots=tape.slots.map((e,i)=>guard(e.guard,c)?i:null).filter(i=>i!==null);
 const journal=activeSlots.map(i=>materialize(tape.slots[i].event,c));
 const outcomes=tape.outcomes.filter(o=>guard(o.guard,c));need(outcomes.length===1,'SYMROSTER_OUTCOME_GUARDS');
 const {outcome,exit}=materialize(outcomes[0],c),branch=sourceBranch(r,journal,outcome,exit);
 return {activeSlots,journal,outcome,exit,branch,context:c,outcomeTerm:outcomes[0].outcome};
}

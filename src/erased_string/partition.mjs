// Structural symbolic partition of abstract finite sequences of UTF16 code
// units. No complement enumeration; finite literal witnesses only.
import {digest,same,need} from './admission.mjs';
import {SORT,validUnits,value,equalUnits,units} from './erasure.mjs';
export const DOMAIN='ALL_FINITE_UTF16_CODE_UNIT_SEQUENCES';
const exactKeys=(o,ks)=>o&&Object.getPrototypeOf(o)===Object.prototype&&same(Object.keys(o).sort(),[...ks].sort());
export const isValue=v=>exactKeys(v,['sort','units'])&&v.sort===SORT&&validUnits(v.units);
const contains=(xs,a)=>xs.some(b=>equalUnits(a,b));
const distinct=xs=>xs.every((x,i)=>!contains(xs.slice(0,i),x));
export function domain(){
 return {kind:DOMAIN,alphabet:{min:0,max:65535,cardinality:'65536',type:'unsigned 16-bit mathematical code unit'},
  finiteSequences:'arbitrary finite mathematical length, including empty and unpaired surrogate sequences',
  encoding:{sort:SORT,shape:'{sort,units:[integer code units]}',noUnicodeNormalization:true,
   exactSequenceEquality:'length equality and coordinate-by-coordinate code unit equality',
   transport:'array of numbers 0..65535, no code point iteration, JSON string surrogate decoding or coercion'},
  cardinality:'COUNTABLY_INFINITE_ABSTRACT',physicalRuntimeCarrier:'OPEN',
  resourceBoundary:'mathematical type-erased evaluation only; actual engine capacity, string representability, memory and interruption not certified'};
}
function specialize(x,rank){
 if(Array.isArray(x))return x.map(a=>specialize(a,rank));
 if(x&&typeof x==='object'){
  if(x.term==='EXACT_PRIMITIVE_STRING_ARGUMENT'){need(x.sort===SORT,'ERASEDSTR_ARGUMENT_SORT');return x;}
  if(x.term==='RANK_IN')return rank>=x.lo&&rank<=x.hi;
  need(!Object.hasOwn(x,'term'),'ERASEDSTR_UNSUPPORTED_TAPE_TERM');
  // source comparison literals are represented as typed code-unit sequences;
  // preserve source metadata/anchor strings as metadata, not argument values.
  return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,specialize(v,rank)]));
 }
 return x;
}
function encodeTape(tape){
 function encode(x){
  if(Array.isArray(x))return x.map(encode);
  if(x&&typeof x==='object'){
   if(x.term==='ARG')return {term:'EXACT_PRIMITIVE_STRING_ARGUMENT',sort:SORT};
   if(x.term==='RANK_IN')return x;
   need(!Object.hasOwn(x,'term'),'ERASEDSTR_UNSUPPORTED_TAPE_TERM');
   return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,encode(v)]));
  }
  return x;
 }
 const slots=tape.slots.map(s=>{
  const event=encode(s.event);
  if(event.kind==='STRICT_STRING_EQUALITY'){
   need(Array.isArray(event.operands)&&event.operands.length===2&&event.operands[0]?.term==='EXACT_PRIMITIVE_STRING_ARGUMENT'&&
    typeof event.operands[1]==='string','ERASEDSTR_TAPE_EQUALITY_OPERANDS');
   event.operands[1]=value(units(event.operands[1]));
  }
  return {guard:s.guard,event};
 });
 return {kind:'TYPED_CODE_UNIT_FIRST_MATCH_GUARDED_TAPE',slots,outcomes:tape.outcomes.map(encode),
  firstRank:tape.first.map(x=>({rank:x.rank,literal:value(units(x.literal))})),sentinel:tape.sentinel};
}
function guardedRank(tape,rank){
 const slots=tape.slots.map((s,i)=>s.guard.kind==='RANK_INTERVAL'&&rank>=s.guard.lo&&rank<=s.guard.hi?i:null).filter(i=>i!==null);
 const os=tape.outcomes.filter(o=>o.guard.kind==='RANK_INTERVAL'&&rank>=o.guard.lo&&rank<=o.guard.hi);
 need(os.length===1,'ERASEDSTR_RANK_OUTCOME');
 const {outcome,exit}=specialize(os[0],rank),journal=slots.map(i=>specialize(tape.slots[i].event,rank));
 need(outcome.kind==='RETURN'&&outcome.type==='bool'&&typeof outcome.value==='boolean'&&exit.kind==='RETURN_TO_CALLER'&&
  exit.completedBoundary===true&&journal.at(-1)?.kind==='RETURN'&&journal.at(-1).value===outcome.value&&
  journal.filter(e=>e.kind==='RETURN').length===1,'ERASEDSTR_COMPLETE_OUTER_RETURN');
 return {activeSlots:slots,journalTemplate:journal,outcome,exit,clockConsumption:1};
}
const longerThan=xs=>Array(Math.max(0,...xs.map(x=>x.length))+1).fill(0);
export function partition(source,tape){
 need(source.status==='QUALIFIED_ABSTRACT_ERASED_BODY_GRAMMAR'&&tape.kind==='TS_FIRST_EQUALITY_GUARDED_TAPE'&&
  source.leaves.length===tape.literals.length&&tape.sentinel===source.leaves.length+1,'ERASEDSTR_SOURCE_TAPE');
 const literals=source.leaves.map(l=>l.codeUnits);
 need(literals.every(validUnits)&&same(literals,tape.literals.map(units)),'ERASEDSTR_LITERAL_ENCODING');
 const first=[];
 for(const [i,a] of literals.entries())if(!first.some(x=>equalUnits(a,x.units)))first.push({rank:i+1,units:a});
 need(distinct(first.map(x=>x.units)),'ERASEDSTR_DUPLICATE_LITERAL_CLASS');
 const constants=first.map(x=>x.units),guardedTape=encodeTape(tape);
 const cells=first.map(({rank,units:a},i)=>({id:'literal'+i,rank,guard:{kind:'EXACT_CODE_UNIT_SINGLETON',literal:value(a)},
  cardinality:'1',nonemptyWitness:value(a),...guardedRank(guardedTape,rank)}));
 const witness=contains(constants,[])?longerThan(constants):[];
 const rest={id:'complement',rank:tape.sentinel,guard:{kind:'EXACT_DOMAIN_COMPLEMENT',excluded:constants.map(value)},
  cardinality:'COUNTABLY_INFINITE_ABSTRACT',nonemptyWitness:value(witness),...guardedRank(guardedTape,tape.sentinel)};
 cells.push(rest);
 need(!contains(constants,witness)&&cells.length===constants.length+1&&cells.every(c=>c.outcome.value===(c.rank<tape.sentinel)),
  'ERASEDSTR_PARTITION_PATH');
 // Finite certificate data checking the set algebra proof: distinct literal
 // singletons; complement excludes exactly that set; every sequence either
 // equals a unique literal or, by negation, lies in the complement. The
 // latter itself is not enumerated.
 const pairs=[];
 for(let i=0;i<constants.length;i++)for(let j=i+1;j<constants.length;j++){
  need(!equalUnits(constants[i],constants[j]),'ERASEDSTR_PAIRWISE_DISJOINT');
  const a=constants[i],b=constants[j],differentAt=a.length===b.length?a.findIndex((u,k)=>u!==b[k]):null;
  need(a.length!==b.length||differentAt>=0,'ERASEDSTR_LITERAL_INEQUALITY_WITNESS');
  pairs.push({left:'literal'+i,right:'literal'+j,reason:a.length!==b.length?'LENGTH_DIFFERS':'CODE_UNIT_DIFFERS',
   lengths:[a.length,b.length],differentAt});
 }
 const infiniteWitness={rule:'all zero code-unit sequences of length greater than every excluded literal; distinct lengths give infinitely many complement members',
  minLength:Math.max(0,...constants.map(x=>x.length))+1,unit:0};
 return {domain:domain(),sourceLiterals:source.leaves.map(l=>({rank:l.rank,value:value(l.codeUnits),anchor:l.literalSource})),
  firstOccurrences:first.map(x=>({rank:x.rank,value:value(x.units)})),guardedTape,cells,
  proof:{coverage:'ALL_FINITE_SEQUENCES: either equals one of the distinct constants or none',
   disjointness:'distinct singleton witnesses; complement excludes exactly every singleton',
   pairs,complementExcluded:constants.map(value),complementNonemptyWitness:value(witness),
   complementInfinitude:infiniteWitness,domainCountability:'countable union over natural lengths of finite alphabets',
   enumeratedComplementForCoverage:0,actualRuntime:'UNKNOWN'}};
}
export function cellFor(P,input){
 if(!isValue(input))return null;
 const found=P.cells.filter(c=>c.guard.kind==='EXACT_CODE_UNIT_SINGLETON'?equalUnits(input.units,c.guard.literal.units):
  !c.guard.excluded.some(v=>equalUnits(input.units,v.units)));
 need(found.length===1,'ERASEDSTR_SYMBOLIC_PARTITION');return found[0];
}
export function boundedCorollary(P,L){
 need(Number.isSafeInteger(L)&&L>=0&&L<=32,'ERASEDSTR_COUNT_BUDGET');
 let n=0n,p=1n;
 for(let k=0;k<=L;k++){n+=p;p*=65536n;}
 const literals=P.firstOccurrences.filter(x=>x.value.units.length<=L).length;
 need(n>=BigInt(literals),'ERASEDSTR_BOUNDED_COUNT');
 return {maxCodeUnits:L,mathematicalCount:n.toString(),literalSingletons:String(literals),
  complementCount:(n-BigInt(literals)).toString(),authority:'MATHEMATICAL_LENGTH_BOUNDED_COROLLARY_NOT_ENGINE_CAPACITY'};
}

// Independent symbolic path walker. It runs for the finitely many reachable
// RANKS, not for sample or enumerated strings. Equality is true at the first
// matching leaf rank; higher matching occurrences cannot be reached under
// short circuit. Compare the complete ordered guarded tape after specializing
// only that rank, retaining ARG as an exact typed parameter term.
export function checkRankTemplates(source,P,r){
 const tree=r.frontend.tree,refs=r.anchors,leafBy=new Map(source.leaves.map(x=>[x.anchor,x])),ARG={term:'EXACT_PRIMITIVE_STRING_ARGUMENT',sort:SORT};
 need(leafBy.size===source.leaves.length,'ERASEDSTR_DISTINCT_LEAF_ANCHORS_REQUIRED');
 const seen=[];
 for(const cell of P.cells){
  const rank=cell.rank,journal=[];
  function event(kind,anchor,rest){need(refs[anchor],'ERASEDSTR_RANK_PATH_ANCHOR');journal.push({kind,anchor:refs[anchor].ref,...rest});}
  function visit(n){
   if(n.kind==='eq'){
    const l=leafBy.get(refs[n.anchor].ref);need(l,'ERASEDSTR_RANK_PATH_LEAF');
    const ok=rank===l.rank;event('STRICT_STRING_EQUALITY',n.anchor,{paramSource:refs[n.left].ref,literalSource:refs[n.literal].ref,
     operands:[ARG,value(l.codeUnits)],value:ok});return ok;
   }
   if(n.kind==='or'){
    if(visit(n.left)){event('OR_SHORT_CIRCUIT',n.operator,{rightEvaluated:false,value:true});return true;}
    event('OR_EVALUATE_RIGHT',n.operator,{rightEvaluated:true,value:false});return visit(n.right);
   }
   need(n.kind==='call','ERASEDSTR_RANK_PATH_NODE');
   const h=n.helper;
   event('LOCAL_CALL_ENTER',n.anchor,{callee:h.name,argument:ARG,calleeSource:refs[n.callee].ref,argumentSource:refs[n.argument].ref,
    definition:refs[h.entry].ref,clock:'inside outer declared invocation; not an environment step'});
   event('PARAMETER_BOUND',h.param,{type:'EXACT_PRIMITIVE_JS_STRING',input:ARG,actor:'same-isolated-invocation'});
   const result=visit(h.body);event('LOCAL_CALL_RETURN',h.returnAnchor,{type:'bool',completedOuterBoundary:false,value:result});return result;
  }
  event('PARAMETER_BOUND',tree.param,{type:'EXACT_PRIMITIVE_JS_STRING',input:ARG,actor:'declared-outer-caller'});
  const result=visit(tree.body);event('RETURN',tree.returnAnchor,{type:'bool',value:result});
  need(same(journal,cell.journalTemplate)&&result===cell.outcome.value,'ERASEDSTR_RANK_WALK_TAPE_MISMATCH');
  seen.push({cell:cell.id,rank,events:journal.length,outcome:result,templateRef:digest({journal,outcome:cell.outcome,exit:cell.exit})});
 }
 return {checkedReachableRanks:seen,method:'independent structural first-match-rank path walk vs guarded tape with symbolic ARG retained',
  exactSymbolicPaths:seen.length,enumeratedComplementForCoverage:0};
}

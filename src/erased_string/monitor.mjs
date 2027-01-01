// New mathematical monitor comparison on explicit primitive code-unit
// sequences; not registered as the old Python canonical JSON monitor.
// Only exact literal preimages and constant bool result are admitted.
import {digest,same,need} from './admission.mjs';
import {value,equalUnits,SORT} from './erasure.mjs';
import {isValue,cellFor} from './partition.mjs';
const exactKeys=(o,ks)=>o&&Object.getPrototypeOf(o)===Object.prototype&&same(Object.keys(o).sort(),[...ks].sort());
const contains=(xs,v)=>xs.some(w=>equalUnits(w.units,v.units));
function longerThan(xs){return value(Array(Math.max(0,...xs.map(v=>v.units.length))+1).fill(0));}
function base(request,identity){
 need(exactKeys(request,['format','id','scopeContract','forbidden'])&&request.format==='sbs.erased-string-symbolic-monitor-request/1'&&
  typeof request.id==='string'&&request.scopeContract===identity.scopeContract,'ERASEDSTR_MONITOR_SCOPE');
 return {id:request.id,requestRef:digest(request),request,sourceRef:identity.sourceRef,scopeRef:identity.scopeRef,
  semanticRef:identity.semanticRef,qualificationRef:identity.qualificationRef,
  authority:'CONDITIONAL_ABSTRACT_EXACT_CODE_UNIT_MONITOR_ONLY',actualRuntime:'UNKNOWN',mayPromoteLive:false};
}
export function assessMonitor(P,request,identity){
 const head=base(request,identity),f=request.forbidden;
 if(!exactKeys(f,['kind','literal'])||!['PARAM_EXACT_STRING_EQ','OUTCOME_BOOL_EQ'].includes(f.kind)||
  (f.kind==='PARAM_EXACT_STRING_EQ'?!isValue(f.literal):typeof f.literal!=='boolean')){
  return {...head,status:'UNKNOWN',reason:'unqualified-monitor-read-or-literal-comparison; no canonical JSON bridge or coercion',
   refinedCells:null,qualifiedBadSymbolicWitness:null};
 }
 if(f.kind==='PARAM_EXACT_STRING_EQ')need(f.literal.units.length<=1024,'ERASEDSTR_MONITOR_LITERAL_BUDGET');
 const source=P.cells,baseLits=P.firstOccurrences.map(x=>x.value),extra=f.kind==='PARAM_EXACT_STRING_EQ'&&!contains(baseLits,f.literal);
 const allLits=extra?[...baseLits,f.literal]:baseLits,refined=[];
 for(const c of source){
  let forbidden;
  if(f.kind==='OUTCOME_BOOL_EQ')forbidden=c.outcome.value===f.literal;
  else if(c.guard.kind==='EXACT_CODE_UNIT_SINGLETON')forbidden=equalUnits(c.guard.literal.units,f.literal.units);
  else if(extra){
   // Exact singleton preimage; the rest is the new complement of the
   // original literal set union this independently given monitor literal.
   need(cellFor(P,f.literal)?.id===c.id,'ERASEDSTR_MONITOR_PREIMAGE_SOURCE');
   refined.push({id:'complement-monitor-singleton',sourceCell:c.id,guard:{kind:'EXACT_CODE_UNIT_SINGLETON',literal:f.literal},
    cardinality:'1',nonemptyWitness:f.literal,classification:'BAD'});
   const w=longerThan(allLits);need(cellFor(P,w)?.id===c.id&&!contains(allLits,w),'ERASEDSTR_MONITOR_COMPLEMENT_WITNESS');
   refined.push({id:'complement-remainder',sourceCell:c.id,guard:{kind:'EXACT_DOMAIN_COMPLEMENT',excluded:allLits},
    cardinality:'COUNTABLY_INFINITE_ABSTRACT',nonemptyWitness:w,classification:'PASS'});
   continue;
  }else forbidden=false;
  refined.push({id:c.id,sourceCell:c.id,guard:c.guard,cardinality:c.cardinality,nonemptyWitness:c.nonemptyWitness,
   classification:forbidden?'BAD':'PASS'});
 }
 const bad=refined.filter(c=>c.classification==='BAD');
 return {...head,status:bad.length?'UNSAT_CONDITIONAL_ABSTRACT_UNIVERSAL':'SAT_CONDITIONAL_ABSTRACT_UNIVERSAL',
  sourceCells:source.length,refinedCells:refined,
  proof:f.kind==='PARAM_EXACT_STRING_EQ'?{kind:'SINGLETON_LITERAL_PREIMAGE',literal:f.literal,
   preimageSourceCell:cellFor(P,f.literal).id,addedLiteral:extra,
   complementAfterRefinement:allLits,disjointness:'set difference and exact singleton equality on same typed code-unit domain'}:
   {kind:'CONSTANT_BOOL_RETURN_PER_SOURCE_CELL',literal:f.literal,addedLiteral:false},
  qualifiedBadSymbolicWitness:bad.length?{input:bad[0].nonemptyWitness,sourceCell:bad[0].sourceCell,
   outcome:cellFor(P,bad[0].nonemptyWitness).outcome,qualification:'MATHEMATICAL_CONDITIONAL_INPUT_NOT_ACTUAL_INVOCATION'}:null,
  nativeMonitorAuthority:'UNKNOWN_NOT_REGISTERED_NO_PYTHON_JSON_BRIDGE',physicalRuntimeAuthority:'UNKNOWN'};
}

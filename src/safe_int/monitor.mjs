// Only explicit typed mathematical literal preimages; not arbitrary monitor
// DSL, Python canonical JSON bridge or a new actual provider.
import {digest,same,need} from './admission.mjs';
import {isValue,value,sameValue,parseDecimal,cellFor,complementWitness,N,MIN,MAX,materialize} from './model.mjs';
const exactKeys=(o,ks)=>o&&Object.getPrototypeOf(o)===Object.prototype&&same(Object.keys(o).sort(),[...ks].sort());
function messageInverse(prefix,string){
 if(typeof string!=='string'||!string.startsWith(prefix))return null;
 const candidate=parseDecimal(string.slice(prefix.length));
 return candidate===null?null:value(candidate);
}
export function assess(P,request,identity){
 need(exactKeys(request,['format','id','scopeContract','forbidden'])&&request.format==='sbs.safe-int-symbolic-monitor-request/1'&&
  typeof request.id==='string'&&request.scopeContract===identity.scopeContract,'SAFEINT_MONITOR_SCOPE');
 const root={id:request.id,request,requestRef:digest(request),sourceRef:identity.sourceRef,scopeRef:identity.scopeRef,
  semanticRef:identity.semanticRef,qualificationRef:identity.qualificationRef,
  authority:'CONDITIONAL_ABSTRACT_TYPED_LITERAL_PREIMAGE_ONLY',actualRuntime:'UNKNOWN',mayPromoteLive:false};
 const f=request.forbidden,k=f?.kind;
 if(!exactKeys(f,['kind','literal'])||!['PARAM_EXACT_INT_EQ','GUARDED_RAISE_MESSAGE_EQ','UNGUARDED_RAISE_MESSAGE_EQ','OUTCOME_KIND_EQ','GUARDED_RETURN_INT_EQ'].includes(k)||
  (['PARAM_EXACT_INT_EQ','GUARDED_RETURN_INT_EQ'].includes(k)?!isValue(f.literal):
   k==='OUTCOME_KIND_EQ'?!['RETURN','RAISE'].includes(f.literal):typeof f.literal!=='string'||f.literal.length>4096)){
  return {...root,status:'UNKNOWN',reason:'unqualified typed monitor read/literal/representation or bridge',refinedCells:null,
   qualifiedBadSymbolicWitness:null};
 }
 const baseKeys=P.typedTable.map(e=>e.input),prefix=P.guardedTape.prefix;
 const inverse=k==='PARAM_EXACT_INT_EQ'?f.literal:k.endsWith('RAISE_MESSAGE_EQ')?messageInverse(prefix,f.literal):null;
 // A message literal may invert to a valid exact integer that instead
 // returns normally, so it has no RAISE preimage.
 const preimage=inverse!==null&&(k==='PARAM_EXACT_INT_EQ'||cellFor(P,inverse).branch==='not-member')?inverse:null;
 const extra=preimage!==null&&cellFor(P,preimage).id==='complement',refined=[];
 for(const c of P.cells){
  let classification;
  if(k==='OUTCOME_KIND_EQ')classification=c.outcomeTemplate.kind===f.literal?'BAD':'PASS';
  else if(k==='GUARDED_RETURN_INT_EQ')classification=c.outcomeTemplate.kind==='RETURN'&&sameValue(c.outcomeTemplate.value,f.literal)?'BAD':'PASS';
  else if(k.endsWith('RAISE_MESSAGE_EQ')&&c.branch==='member')classification=k==='UNGUARDED_RAISE_MESSAGE_EQ'?'UNKNOWN_OBSERVATION':'PASS';
  else if(c.guard.kind==='EXACT_TYPED_INT_SINGLETON')classification=preimage!==null&&sameValue(c.guard.literal,preimage)?'BAD':'PASS';
  else if(extra){
   const excluded=[...baseKeys,preimage],rem=BigInt(c.cardinality)-1n;
   need(rem>0n,'SAFEINT_MONITOR_COMPLEMENT_EMPTY');
   const w=complementWitness(excluded);
   need(cellFor(P,w).id===c.id&&!sameValue(w,preimage),'SAFEINT_MONITOR_REMAINDER_WITNESS');
   refined.push({id:'complement-monitor-singleton',sourceCell:c.id,guard:{kind:'EXACT_TYPED_INT_SINGLETON',literal:preimage},
    cardinality:'1',nonemptyWitness:preimage,classification:'BAD'});
   refined.push({id:'complement-remainder',sourceCell:c.id,guard:{kind:'EXACT_TYPED_INTERVAL_COMPLEMENT',excluded,min:MIN.toString(),max:MAX.toString()},
    cardinality:rem.toString(),nonemptyWitness:w,classification:'PASS'});
   continue;
  }else classification='PASS';
  refined.push({id:c.id,sourceCell:c.id,guard:c.guard,cardinality:c.cardinality,nonemptyWitness:c.nonemptyWitness,
   classification,...(classification==='UNKNOWN_OBSERVATION'?{reason:'normal RETURN has no exception.message field'}:{})});
 }
 const counts={PASS:0n,BAD:0n,UNKNOWN_OBSERVATION:0n};
 for(const c of refined)counts[c.classification]+=BigInt(c.cardinality);
 need(Object.values(counts).reduce((a,b)=>a+b,0n)===N,'SAFEINT_MONITOR_COVERAGE_COUNT');
 const bad=refined.find(c=>c.classification==='BAD');
 return {...root,status:bad?'UNSAT_CONDITIONAL_ABSTRACT_UNIVERSAL':counts.UNKNOWN_OBSERVATION>0n?'UNKNOWN':'SAT_CONDITIONAL_ABSTRACT_UNIVERSAL',
  sourceCells:P.cells.length,refinedCells:refined,counts:Object.fromEntries(Object.entries(counts).map(([k,v])=>[k,v.toString()])),
  proof:{kind:k,canonicalDecimalInverse:inverse,actualMatchingPreimage:preimage,addedLiteral:extra,
   reasoning:k.endsWith('RAISE_MESSAGE_EQ')?'fixed prefix + unique canonical decimal inverse, bound and RAISE branch membership; guarded normal skips missing field, unguarded normal UNKNOWN':
    k==='PARAM_EXACT_INT_EQ'?'exact typed parameter equality singleton in bounded interval':'constant typed outcome read in each source cell',
   noComplementEnumeration:true,sourceRelationUnchanged:true},
  qualifiedBadSymbolicWitness:bad?{input:bad.nonemptyWitness,sourceCell:bad.sourceCell,
   outcome:materialize(cellFor(P,bad.nonemptyWitness).outcomeTemplate,bad.nonemptyWitness),
   qualification:'MATHEMATICAL_CONDITIONAL_INPUT_NOT_ACTUAL_INVOCATION'}:null,
  physicalRuntimeAuthority:'UNKNOWN',nativeMonitorAuthority:'UNKNOWN_NOT_REGISTERED_NO_GENERAL_PYTHON_MONITOR_BRIDGE'};
}

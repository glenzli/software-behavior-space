// Fixed offline synthetic experiment only. Independent archived template
// inputs and independent oracle comparison, after symbolic derivation.
import {readFileSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,digest,sha,same,need} from '../qualified_cut/admission.mjs';
import {instantiate,value} from './tape.mjs';
import {deriveSynthetic,SUBSET} from './statements.mjs';
export const FORMAT='sbs.synthetic-typed-ssa-statement-effect-proof/1';
export const DIR='experiments/ssa-statement/archive/';
export const PARENT='experiments/raii-release/receipts/proof.json';
export const PREVIOUS='experiments/wave-primitive-effect/receipts/proof.json';
export const FIXED={
 [DIR+'SUBSET.md']:SUBSET,
 [DIR+'FIXTURES.json']:'304168992942f9919e5c82af8bb76a63f7aa615639a9ab6febad2c59e3f7c2fb',
 [DIR+'ORACLE.json']:'f4278ad663f9a33cabf2e55d312fb35691134885ffacd90edea8ea98647219d4',
 [PARENT]:'707f67fb2e8bacb1cbfa82e57168480ee7609754f2fb84ec92500cb8690fc2c1',
 [PREVIOUS]:'2b5c4d2efacce7ba17bce762a45f5af946d5b07f1becd0b788faa407ef012d3e',
 'src/primitive_effect/tape.mjs':'2bb23451f9549bd8fd75f70f068c9448f6eb2eb33c1e2b74608306d3559bfec7',
 'src/qualified_cut/admission.mjs':'c6047cfbe870872c1b6d304313508a853f24bab76eefcd940e6b23611748bb8c',
 'src/transfer/challenge.mjs':'106f3ec7da43b766a65e3ff928ec9668c5abbb781c5648454cc2914920229719'};
const own=['src/primitive_effect/statements.mjs','src/primitive_effect/statement_certificate.mjs','scripts/ssa_statement_effect.mjs'];
function bytes(path,max=8*1024*1024){
 const p=join(ROOT,path),s=lstatSync(p);need(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=max,'SSA_FIXTURE_FILE_BOUND');
 const b=readFileSync(p);need(b.length<=max,'SSA_FIXTURE_FILE_BOUND');return b;
}
function fixed(p){const b=bytes(p);need(sha(b)===FIXED[p],'SSA_FIXTURE_PIN_DRIFT');return b;}
function json(p){return JSON.parse(fixed(p));}
function ownpins(){return Object.fromEntries(own.map(p=>[p,sha(bytes(p,262144))]));}
function sealed(p){need(p.seal===digest(Object.fromEntries(Object.entries(p).filter(([k])=>k!=='seal'))),'SSA_PARENT_SEAL');}
export function fixtureInputs(){fixed(DIR+'SUBSET.md');return json(DIR+'FIXTURES.json');}
const label={LoadSC:'atomic load',ReadEmpty:'vector empty',ClearOrdered:'vector clear',NormalReturn:'EXIT'};
function generatedRows(d,carrier){
 // This evaluation uses only the original independent *input values*,
 // never old qualified release/collect outcomes/journals or oracle.
 const generated=[],rawByTemplate=new Map();
 for(const x of carrier){
  const s=x.state,n=s.readers;
  need(Number.isInteger(n)&&n>=0&&n<=2&&s.slots.length===2&&s.slots.every(v=>['X','N','A','B'].includes(v))&&
   n===s.slots.filter(v=>v!=='X').length&&Array.isArray(s.retired)&&s.retired.every(v=>['A','B'].includes(v)),
   'SSA_TEMPLATE_CARRIER_INVARIANT');
  for(const i of [0,1]){
   const beforeStateRef=digest({syntheticScopeRef:d.scopeRef,state:s});
   const p={sourceRef:d.sourceRef,scopeRef:d.scopeRef,ownerPatternRef:d.ownerPatternRef,epochPatternRef:d.epochPatternRef,
    beforeStateRef,params:{slot:i},authority:'SYNTHETIC_CONDITIONAL_TEMPLATE_POINT_NOT_ACTUAL_OCCURRENCE'};
   const point={...p,pointRef:digest(p)};
   const offer=d.reset.guard.every(t=>value(t,s,i)===true);
   let row,raw;
   if(!offer){
    row={...point,offer,status:'OPEN_UNOFFERED_SYNTHETIC_TEMPLATE',outcome:null,middleStateRef:null,finalStateRef:null,
     branch:null,methodClock:null,primitiveOrder:null,conditionalRows:[],actualRuntime:'UNKNOWN'};
    raw={row,s,i};
   }else{
    const paths=d.paths.filter(z=>z.guards.every(t=>value(t,s,i)===true));
    need(paths.length===1,'SSA_UNIQUE_ACTIVE_SYNTHETIC_PATH');const path=paths[0];
    need(path.status==='COMPLETE_SYNTHETIC_CONDITIONAL_RESPONSE','SSA_FIXED_FIXTURE_NOT_COMPLETE');
    const middle=instantiate(d.reset.post,s,i),final=instantiate(path.post,s,i),outcome=value(path.outcome,s,i);
    const j=value(path.roleMap.jointVectorEquality,s,i),memberB=value(path.roleMap.finalMembership,s,i,'B');
    need(typeof outcome==='boolean'&&typeof j==='boolean'&&typeof memberB==='boolean','SSA_SYNTHETIC_OUTCOME_TYPE');
    const body={...point,offer,status:'COMPLETE_SYNTHETIC_CONDITIONAL_TEMPLATE',
     middleStateRef:digest({syntheticScopeRef:d.scopeRef,state:middle}),
     finalStateRef:digest({syntheticScopeRef:d.scopeRef,state:final}),
     outcome:{kind:'RETURN',type:'bool',value:outcome},branch:path.path,
     methodClock:path.methodClock,clearExpressionCount:path.clearExpressionCount,
     primitiveOrder:path.primitiveEvents.map(x=>label[x.primitive]),
     generatedRoleValues:{nBefore:value(path.roleMap.nBefore,s,i),nMiddle:value(path.roleMap.nMiddle,s,i),nFinal:value(path.roleMap.nFinal,s,i),
      bBefore:value(path.roleMap.bBefore,s,i),bMiddle:value(path.roleMap.bMiddle,s,i),bFinal:value(path.roleMap.bFinal,s,i),
      jointVectorEquality:j,finalMemberB:memberB},primitiveCount:d.reset.primitiveEvents.length+path.primitiveEvents.length,
     generatedPathRef:digest(path),actualRuntime:'UNKNOWN'};
    const relationRef=digest(body);row={...body,relationRef,conditionalRows:[relationRef]};
    raw={row,s,i,middle,final,path};
   }
   generated.push(row);
   const k=x.stateRef+':'+i;need(!rawByTemplate.has(k),'SSA_DUPLICATE_INPUT_TEMPLATE');rawByTemplate.set(k,raw);
  }
 }
 need(rawByTemplate.size===generated.length&&generated.length===504&&
  new Set(generated.map(x=>x.pointRef)).size===generated.length,'SSA_SYNTHETIC_POINT_COVER');
 return {generated,rawByTemplate};
}
const add=(x,k,n=1)=>x[k]=(x[k]??0)+n;
function compare(d1,d2,a1,a2,parent,previous,oracle){
 const r=parent.relation,oo=new Map(oracle.calibrationRows.map(x=>[x.oldCarrierStateRefCalibrationOnly+':'+x.slot,x]));
 need(r.known.length===352&&r.open.length===152&&oo.size===352&&
  previous.parent.receiptSHA===FIXED[PARENT]&&previous.comparison.qualifiedOriginalPairsCompared===352&&
  d1.sourceRef!==d2.sourceRef&&d1.scopeRef!==d2.scopeRef&&
  d1.sourceRef!==r.sourceRef&&d2.sourceRef!==r.sourceRef&&d1.scopeRef!==r.scopeRef&&d2.scopeRef!==r.scopeRef,
  'SSA_SYNTHETIC_SCOPE_SEPARATION');
 const state=new Map(r.carrier.map(x=>[x.stateRef,x.state])),ids=new Set(),known=[],open=[];
 const oldIDs=new Set([...r.known.map(x=>x.release.pointRef),...r.open.map(x=>x.pointRef)]);
 const delta={oldTrue:0,newTrue:0,changed:0,clear:0,endpointUnchanged:0,primitiveOrderChanged:0,
  emptyReadChangedValue:0,sameOutputButReordered:0},events={old:0,new:0},cells=new Map();
 const goals={G1Old:{},G1New:{},G1AllOld:{},G1AllNew:{},G2LocalNew:{},G3SingleNew:{},G2RepeatStillOpenNew:{},G3RepeatStillOpenNew:{},
  JointEqualityTrue:0,JointEqualityFalse:0,MemberBTrue:0,MemberBFalse:0};
 function point(ref,slot){
  const k=ref+':'+slot;need(!ids.has(k),'SSA_CALIBRATION_DUPLICATE');ids.add(k);
  const a=a1.rawByTemplate.get(k),b=a2.rawByTemplate.get(k);need(a&&b&&a.row.pointRef!==b.row.pointRef&&
   !oldIDs.has(a.row.pointRef)&&!oldIDs.has(b.row.pointRef)&&same(a.s,b.s),'SSA_CALIBRATION_POINT_IDENTITY');
  return [a,b,oo.get(k)];
 }
 for(const chain of r.known){
  const x=chain.release,y=chain.collect,[a,b,o]=point(x.stateRef,x.params.slot),A=a.row,B=b.row;
  need(A.offer&&B.offer&&o&&o.oldPointRefCalibrationOnly===x.pointRef&&o.oldJointRelationRefCalibrationOnly===chain.jointRelationRef&&
   same(a.middle,b.middle)&&same(a.middle,state.get(x.afterStateRef))&&same(a.final,b.final)&&same(a.final,state.get(y.afterStateRef))&&
   A.outcome.value===y.outcome.value&&A.outcome.value===o.oldBool&&B.outcome.value===o.syntheticPredictedBool&&
   A.clearExpressionCount===o.clearCount&&B.clearExpressionCount===o.clearCount&&
   A.methodClock===o.declaredSyntheticCompletePairClock&&B.methodClock===A.methodClock&&
   same(A.primitiveOrder,o.oldCollectPrimitiveOrder)&&same(B.primitiveOrder,o.newCollectPrimitiveOrder)&&
   A.generatedRoleValues.jointVectorEquality===B.generatedRoleValues.jointVectorEquality&&
   A.generatedRoleValues.finalMemberB===B.generatedRoleValues.finalMemberB,'SSA_INDEPENDENT_ORACLE_DERIVATION_MISMATCH');
  const change=A.outcome.value!==B.outcome.value,order=!same(A.primitiveOrder,B.primitiveOrder),n=B.generatedRoleValues.nBefore,bl=B.generatedRoleValues.bBefore;
  const uniqueRead=p=>{const x=p.primitiveEvents.filter(e=>e.primitive==='ReadEmpty');need(x.length===1,'SSA_EXPECTED_EXACT_EMPTY_READ');return value(x[0].value,b.s,b.i);};
  const key=JSON.stringify([n,bl]);cells.set(key,(cells.get(key)??0)+1);
  delta.oldTrue+=Number(A.outcome.value);delta.newTrue+=Number(B.outcome.value);delta.changed+=Number(change);
  delta.clear+=B.clearExpressionCount;delta.endpointUnchanged++;delta.primitiveOrderChanged+=Number(order);
  delta.emptyReadChangedValue+=Number(uniqueRead(a.path)!==uniqueRead(b.path));delta.sameOutputButReordered+=Number(order&&!change);
  events.old+=A.primitiveCount;events.new+=B.primitiveCount;
  // Independent existing formula calibrations, not source derivation and not
  // a new monitor owner. Repeated seam remains OPEN even for true return.
  const mark=(g,bool)=>add(g,bool?'PASS':'BAD');
  if(n===1&&bl){mark(goals.G1Old,A.outcome.value);mark(goals.G1New,B.outcome.value);}
  if(n>0&&bl){mark(goals.G1AllOld,A.outcome.value);mark(goals.G1AllNew,B.outcome.value);}
  if(!bl)mark(goals.G2LocalNew,!B.generatedRoleValues.bFinal);
  if(n===1)mark(goals.G3SingleNew,B.clearExpressionCount===1);
  const repeat=B.outcome.value?'OPEN_CONTINUATION':'OUTSIDE_SUCCESS_FILTER';
  add(goals.G2RepeatStillOpenNew,repeat);if(n===1)add(goals.G3RepeatStillOpenNew,repeat);
  goals[B.generatedRoleValues.jointVectorEquality?'JointEqualityTrue':'JointEqualityFalse']++;
  goals[B.generatedRoleValues.finalMemberB?'MemberBTrue':'MemberBFalse']++;
  known.push({oldPointRefCalibrationOnly:x.pointRef,oldJointRelationRefCalibrationOnly:chain.jointRelationRef,
   baselineSyntheticPointRef:A.pointRef,variantSyntheticPointRef:B.pointRef,baselineSyntheticRelationRef:A.relationRef,variantSyntheticRelationRef:B.relationRef});
 }
 for(const x of r.open){
  const [a,b,o]=point(x.stateRef,x.params.slot),A=a.row,B=b.row;
  need(!o&&!A.offer&&!B.offer&&A.outcome===null&&B.outcome===null&&
   A.methodClock===null&&B.methodClock===null&&same(A.conditionalRows,[])&&same(B.conditionalRows,[]),'SSA_UNOFFERED_REMAINS_OPEN');
  const n=b.s.readers,bl=Boolean(b.s.retired.length),out='OUTSIDE_ENTERED_DOMAIN';
  if(n===1&&bl){add(goals.G1Old,out);add(goals.G1New,out);}
  if(n>0&&bl){add(goals.G1AllOld,out);add(goals.G1AllNew,out);}
  if(!bl)add(goals.G2LocalNew,out);
  if(n===1){add(goals.G3SingleNew,out);add(goals.G3RepeatStillOpenNew,out);}
  add(goals.G2RepeatStillOpenNew,out);
  open.push({oldPointRefCalibrationOnly:x.pointRef,baselineSyntheticPointRef:A.pointRef,variantSyntheticPointRef:B.pointRef});
 }
 const weights=[...cells].map(([k,weight])=>{const [n,b]=JSON.parse(k);return {n,b,weight};}).sort((x,y)=>x.n-y.n||Number(x.b)-Number(y.b));
 need(ids.size===504&&same(weights,oracle.cellCounts)&&same(delta,oracle.delta)&&same(events,oracle.totalOldNewPrimitiveEvents)&&
  same(goals,oracle.conditionalGoals),'SSA_INDEPENDENT_ORACLE_AGGREGATE_MISMATCH');
 return {kind:'OLD_TEMPLATE_AND_INDEPENDENT_ARITHMETIC_ORACLE_COMPARE_AFTER_DERIVATION',known:known.length,open:open.length,
  weights,delta,events,conditionalGoalFormulaCalibration:goals,repeatedSeam:'OPEN',
  matchedKnown:known,matchedOpen:open,actualRuntime:'UNKNOWN'};
}
export function issue(){
 const tools=ownpins();for(const p of Object.keys(FIXED))if(p!==DIR+'ORACLE.json'&&p!==PARENT&&p!==PREVIOUS)fixed(p);
 // Freeze grammar and fixture identity; generate symbolic terms first.
 const f=fixtureInputs();need(same(Object.keys(f).sort(),['baseline','variant']),'SSA_FIXED_FIXTURE_CATALOGUE');
 const baseline=deriveSynthetic(f.baseline),variant=deriveSynthetic(f.variant);
 const parent=json(PARENT),previous=json(PREVIOUS);sealed(parent);sealed(previous);
 need(parent.actualRuntime==='UNKNOWN'&&parent.newActualSourceRows===0&&
  parent.relation.carrier.length===252&&f.baseline.scope.oldInputTemplateReceiptSHA===FIXED[PARENT]&&
  f.variant.scope.oldInputTemplateReceiptSHA===FIXED[PARENT],'SSA_FIXED_INPUT_TEMPLATE_RECEIPT');
 const A=generatedRows(baseline,parent.relation.carrier),B=generatedRows(variant,parent.relation.carrier);
 // Independent expected values loaded only after all generated terms and
 // synthetic rows have been constructed.
 const oracle=json(DIR+'ORACLE.json');
 need(oracle.subsetRef===SUBSET&&oracle.baselineSourceRef===baseline.sourceRef&&oracle.variantSourceRef===variant.sourceRef&&
  oracle.originalCarrierReceiptSHA===FIXED[PARENT]&&oracle.stage80GeneratedProofSHA===FIXED[PREVIOUS],'SSA_INDEPENDENT_ORACLE_SCOPE');
 const comparison=compare(baseline,variant,A,B,parent,previous,oracle);
 const body={format:FORMAT,tools,readPins:FIXED,sourceASTQualification:'ABSENT_SYNTHETIC_NORMALIZED_FIXTURE_ONLY',
   admission:'FIXED_SYNTHETIC_NORMALIZED_TYPED_STATEMENT_MATH_TEST_ONLY',
   derived:{baseline,variant},syntheticRows:{baseline:A.generated,variant:B.generated},comparison,
   actualRuntime:'UNKNOWN',actualInitializedReachability:'UNKNOWN',newSourceQualificationIssued:false,newActualRows:0,
   actualRminus:[],actualRplus:{kind:'OPEN',carrierClosed:false},mayPromoteLive:false,currentSourceVerifierInvocations:0,
   clangInvocations:0,applicationInvocations:0};
 need(same(tools,ownpins()),'SSA_TOOL_DRIFT');for(const p of Object.keys(FIXED))fixed(p);
 const result={...body,seal:digest(body)};
 need(Buffer.byteLength(JSON.stringify(result))+1<=4*1024*1024,'SSA_PROOF_BOUND');return result;
}
export function summary(p){
 const c=p.comparison;return {format:'sbs.synthetic-typed-ssa-statement-effect-report/1',checked:true,seal:p.seal,
  syntheticScopeRefs:[p.derived.baseline.scopeRef,p.derived.variant.scopeRef],known:c.known,open:c.open,delta:c.delta,events:c.events,
  conditionalGoalFormulaCalibration:c.conditionalGoalFormulaCalibration,sourceASTQualification:p.sourceASTQualification,
  newSourceQualificationIssued:false,newActualRows:0,actualRuntime:'UNKNOWN',mayPromoteLive:false};
}
export function check(candidate){
 sealed(candidate);need(candidate.format===FORMAT&&candidate.actualRuntime==='UNKNOWN'&&candidate.mayPromoteLive===false,'SSA_SCOPE');
 const p=issue();need(same(candidate,p),'SSA_PROOF_REPLAY');return summary(p);
}

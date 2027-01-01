// Versioned, additive interpreter admission for fixed archived Wave AST.
// Existing independently verified source qualification supplies conditional
// primitive response/frame authority. No current caller/source checker, clang,
// application, native execution or new actual row.
import {readFileSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {PINS as ADMIT_PINS,ARCHIVE_PINS,ROOT,load,header,testBytes,sha,digest,same,need} from '../raii_release/admission.mjs';
import {inspectRelease,fixtureCaller} from '../raii_release/frontend.mjs';
import {inspect as cppInspect} from '../cpp_qualification/frontend.mjs';
import {normalizeIR,prepareIR,infer,typeMap,exact,singleton,evaluate,stepModel} from '../compile/ir.mjs';
import {CATALOGUE,catalogueRef,TERM_VERSION,initial,operation,interpret,value,instantiate,projectEmpty,vectorObservations,support} from './tape.mjs';

export const FORMAT='sbs.wave-ordered-primitive-symbolic-derivation/1';
export const PARENT='experiments/raii-release/receipts/proof.json';
export const RECEIPT='experiments/wave-primitive-effect/receipts/proof.json';
export const ORACLE='experiments/wave-primitive-effect/archive/independent-derivation.json';
const CPP='experiments/cpp-qualification/receipts/proof.json';
const ARCH='experiments/state-erasure/archive/';
const LIMIT=8*1024*1024;
export const FIXED={
 ...ADMIT_PINS,
 [PARENT]:'707f67fb2e8bacb1cbfa82e57168480ee7609754f2fb84ec92500cb8690fc2c1',
 [ORACLE]:'a7d7c383ac374643fae8bf5c05a1d2e12f6dbcf5d5fc6169f7bd826598897cec',
 'src/raii_release/frontend.mjs':'4142f264acaf7f6678bddbc2e267dee4f32116045b6814e4f5923f61bce0e354',
 'src/raii_release/admission.mjs':'f26753589a9bf0a91f74345ec24b8cb30ce53f56ecff69b7d5c607ce89b92537',
 'src/compile/ir.mjs':'88579aa37087e1ddd178ef6465496ffebe90e9cfb517ac8fd57b8c456d7624b6',
 'src/behavior/ir.mjs':'4b967c8c81815d60caa431374947b6d599751931e00b19a8d741852858a55910',
 'src/behavior/difference.mjs':'2f216bb83665cb1c221b86f724fdcacb232a2c015561adad7862b4f474f1796c',
 'src/contracts/quotient.mjs':'55da0d196962042230d6ff6a8f7e14103334f4cd10c36c7786f95e9611c2d4da',
 'src/state_erasure/source.mjs':'80a3b10490cb25f720a5126af472f36ec1696b12df5e76f65ec7b2c044d64119',
 'src/state_erasure/certificate.mjs':'f6c622768332bac2fb116067df94b4df2d0758d85e746626623c3d25a27508dc',
 'src/state_erasure/projections.mjs':'465d20543c5c5f1efb2f612c2005f1d789f7b714c407391816dc56a8332ecd96',
 'src/qualified_cut/frontends.mjs':'7bcbc2d64c3c5a222190a635bc93b3aaddb08974eab4732dfe532b19fe03aaa4',
 'src/qualified_cut/compile.mjs':'7e6493dee40450cdea31d9965d6721c2c4960ccb5cf541cd42f37ff666062b2f',
 [ARCH+'original.hpp']:ARCHIVE_PINS.header,
 [ARCH+'ast.raw.jsonseq.gz']:ARCHIVE_PINS.astCompressed,
 [ARCH+'source-ir.json']:ARCHIVE_PINS.sourceIR,
 [ARCH+'probe.cpp']:ARCHIVE_PINS.probe,
 [ARCH+'graph.json.gz']:ARCHIVE_PINS.carrierCompressed,
 [ARCH+'echo/audio/playback_stream.hpp']:ARCHIVE_PINS.stub
};
const own=['src/primitive_effect/tape.mjs','src/primitive_effect/wave.mjs','scripts/wave_primitive_effect.mjs'];
function bytes(p,limit=LIMIT){
 const path=join(ROOT,p),s=lstatSync(path);need(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=limit,'WAVE_TAPE_FILE_BOUND');
 const b=readFileSync(path);need(b.length<=limit,'WAVE_TAPE_FILE_BOUND');return b;
}
function fixed(p){const b=bytes(p);need(sha(b)===FIXED[p],'WAVE_TAPE_ARCHIVE_DRIFT '+p);return b;}
function toolPins(){return Object.fromEntries(own.map(p=>[p,sha(bytes(p,262144))]));}
const v=x=>['var',x],lit=x=>['lit',x];
const primitives=[
 {primitive:'LoadSC',access:'READ',slot:'readerCount',operation:'atomic load',order:'SeqCst',anchor:'guard'},
 {primitive:'ClearOrdered',access:'WRITE',slot:'retiredNonempty',operation:'vector clear',order:'serial source order',anchor:'clear'},
 {primitive:'ReadEmpty',access:'READ',slot:'retiredNonempty',operation:'vector empty (observed bit is nonempty)',order:'serial source order',anchor:'return'},
 {primitive:'NormalReturn',access:'EXIT',slot:null,operation:'return bool',order:'serial source order',anchor:'return'}
];
const roles=primitives.map(({primitive,...role})=>role);
function branchPorts(front,c){
 const r=front.collect.sourceRoster,as=front.collect.anchors;
 need(r.completeness==='EXACT_NARROW_ARCHIVED_AST_BRANCH_ROSTER'&&r.guard.kind==='EQUAL_ZERO'&&
  r.guard.anchor==='guard'&&r.commonExit.kind==='RETURN_BOOL'&&r.commonExit.anchor==='return'&&
  r.branches.length===2&&new Set(r.branches.map(x=>x.guardValue)).size===2,'WAVE_TAPE_BRANCH_ROSTER');
 const paths=[];
 for(const b of r.branches){
  const roleOrder=b.guardValue===true?[roles[0],roles[1],roles[2],roles[3]]:[roles[0],roles[2],roles[3]];
  need(typeof b.guardValue==='boolean'&&b.exitKind==='RETURN_TO_CALLER'&&
   same(b.events,roleOrder),'WAVE_TAPE_COMPLETE_ORDERED_RESPONSE_ROSTER');
  const tape=[];
  for(const event of b.events){
   const spec=primitives.find(({primitive,...x})=>same(x,event));need(spec,'WAVE_TAPE_PRIMITIVE_BINDING');
   tape.push(operation(c,spec.primitive,as[event.anchor].ref));
   if(spec.primitive==='LoadSC')tape.push(operation(c,'GuardEqualZero',as[r.guard.anchor].ref,{guardValue:b.guardValue}));
  }
  paths.push({branch:b.id,guardValue:b.guardValue,tape});
 }
 return paths;
}
function ports(parent,front,caller){
 const r=parent.relation,f=front.anchors;
 need(r.scope.authority==='CONDITIONAL_FIXED_SERIAL_FIXTURE_SOURCE_AND_DECLARED_CARRIER'&&
  r.scope.clockKind==='SERIAL_FIXTURE_ACTION_COMPLETION'&&r.scopeRef===digest(r.scope)&&
  r.scope.callerSyntaxAuthority===caller.authority&&r.scopeRef&&r.scope.assumptions.owner&&r.scope.assumptions.occupied&&
  r.scope.assumptions.count&&r.scope.assumptions.atomic&&r.scope.assumptions.reset&&r.scope.assumptions.frame&&
  r.scope.assumptions.collect&&r.scope.assumptions.seam&&
  caller.callerAST==='ABSENT_PINNED_TEXT_AND_CONDITIONAL_STANDARD_OPTIONAL_RULE'&&front.status==='QUALIFIED_TYPED_DESTRUCTOR_SKELETON'&&
  front.collect.status==='QUALIFIED_CONDITIONAL_SOURCE_ROSTER'&&r.newActualSourceRows===0&&r.actualRuntime==='UNKNOWN'&&
  r.priorCollectComposition==='NOT_QUALIFIED'&&r.mayPromoteLive===false,'WAVE_TAPE_PARENT_CONDITIONAL_SCOPE');
 const [rmw]=front.destructorBodyEvents;
 need(front.destructorBodyEvents.length===1&&rmw.kind==='ATOMIC_RMW'&&rmw.operation==='fetch_sub'&&rmw.order==='SeqCst'&&rmw.delta===-1&&
  rmw.field===f.field_readers_.ref&&rmw.anchor===f.releaseRMW.ref&&front.collect.anchors.readerField.ref===rmw.field&&
  front.collect.anchors.retiredField.ref===f.field_retired_.ref,'WAVE_TAPE_SAME_OWNER_ATOMIC_DECLARATION');
 const loc=(field,anchor,which,locationRef)=>({fieldAnchorRef:anchor.ref,scopeRole:which,declaredField:field,
  ownerRef:r.ownerRef,epochRef:r.epochRef,locationRef:locationRef??digest({scopeRef:r.scopeRef,ownerRef:r.ownerRef,anchor:anchor.ref,field})});
 const scope={parentScopeRef:r.scopeRef,parentQualificationRef:r.qualificationRef,sourceRef:r.sourceRef,ownerRef:r.ownerRef,epochRef:r.epochRef,
  framePremises:r.scope.assumptions,callerAuthority:'ARCHIVED_TEXT_CONDITIONAL_ENGAGED_RESET',
  authority:'CONDITIONAL_COMPLETE_NORMAL_RESPONSE_AND_FULL_PROJECTED_FRAME',serialNoInterference:true,completeProjectedFrame:true,
  standardResponses:true,lifetimeAliasRetained:true,actualRuntime:'UNKNOWN',physicalFrame:'UNKNOWN',
  locations:{
   readerCount:loc('readers_',f.field_readers_,'TYPED_OWNER_FIELD',r.locations.readers),
   retiredVector:loc('retired_',f.field_retired_,'TYPED_OWNER_FIELD',r.locations.retired),
   current:loc('current_',f.field_current_,'TYPED_OWNER_FIELD'),
   callback:loc('callback_',f.field_callback_,'TYPED_OWNER_FIELD'),
   slots:{...loc('slots',caller.anchors.slots,'CALLER_PROJECTED_PORT'),perSelectedSlotRefs:r.locations.slots},
   fuel:{fieldAnchorRef:null,scopeRole:'DECLARED_FIXTURE_MODEL_PORT_NOT_HEADER_FIELD',declaredField:'fuel',
    ownerRef:r.ownerRef,epochRef:r.epochRef,locationRef:digest({scopeRef:r.scopeRef,callerPort:'fuel'})}
  },
  typedNestedReference:{readLocalOwnerRef:f.field_owner_.ref,readLocalSessionRef:f.field_session_.ref,
   ownerConstructorBindingRef:f.ownerInitParameter.ref},
  primitiveAnchors:{LoadSC:front.collect.anchors.guard.ref,GuardEqualZero:front.collect.anchors.guard.ref,
   ClearOrdered:front.collect.anchors.clear.ref,ReadEmpty:front.collect.anchors.return.ref,NormalReturn:front.collect.anchors.return.ref,
   RMWUnitSubtractSC:rmw.anchor,QualifiedEngagedCallerGuard:caller.anchors.guard.ref,QualifiedResetBoundary:caller.anchors.reset.ref}
 };
 const resetTape=[
  operation(scope,'QualifiedEngagedCallerGuard',caller.anchors.guard.ref),
  operation(scope,'RMWUnitSubtractSC',rmw.anchor,{argument:1,oldDiscarded:true}),
  operation(scope,'QualifiedResetBoundary',caller.anchors.reset.ref)
 ];
 return {context:scope,collectPaths:branchPorts(front,scope),resetTape,
  destructorPrimitiveOnly:{typedAnchor:rmw.anchor,ownerRef:r.ownerRef,epochRef:r.epochRef,fieldAnchorRef:rmw.field,
   independentMethodCompletion:false,completedClock:null,normalCallerResponse:'requires qualified enclosing optional reset'},
 };
}
export function sourceInputs(){
 // Fixed old source byte/AST admission and existing typed frontends, not
 // current source check or original Stage72 issue/check invocation.
 for(const p of Object.keys(FIXED))fixed(p);
 const parent=JSON.parse(fixed(PARENT)),cpp=JSON.parse(fixed(CPP));
 const {seal,...body}=parent;
 need(seal===digest(body)&&parent.format==='sbs.raii-release-source-qualification/1'&&seal==='2b7d746c7c208b404b307926ae1e6001b086fcb28d8f2a6e01236c3c145f8d2c'&&
  parent.actualRuntime==='UNKNOWN'&&parent.mayPromoteLive===false&&parent.newActualSourceRows===0,'WAVE_TAPE_PARENT_SEAL');
 const D=load(header(),testBytes()),front=inspectRelease(D),caller=fixtureCaller(D),publish=cppInspect(D,'publish');
 need(same(front,parent.frontend)&&same(caller,parent.caller)&&D.parser.fixtureCallerAST==='ABSENT'&&D.parser.testCallerAST==='ABSENT',
  'WAVE_TAPE_INDEPENDENT_TYPED_PORTS');
 const old=cpp.relations.find(x=>x.id==='wave-collect-six-cells').relation;
 const oldPublish=cpp.relations.find(x=>x.id==='wave-publish-unsupported').relation;
 need(same(publish,oldPublish.frontend)&&publish.status==='UNKNOWN'&&publish.sourceRoster.completeness==='OPEN_SYNTAX_ONLY_NO_SEMANTIC_ROSTER'&&
  publish.sourceRoster.syntaxSites.length===12&&oldPublish.counts.qualified===0&&oldPublish.counts.unknown===1,
  'WAVE_TAPE_PUBLISH_SCOPE');
 return {parent,old,oldPublish,front,caller,publish,D,ports:ports(parent,front,caller)};
}
function scalarProjection(x){
 const updates={};if(!same(x.post.retiredVector,initial().retiredVector)){
  need(same(x.post.retiredVector,['orderedEmpty']),'WAVE_TAPE_SCALAR_VECTOR_PROJECTION');updates.retiredNonempty=lit(false);
 }
 const ir=normalizeIR({params:[],result:'bool',expr:projectEmpty(x.outcome),effects:[],
  state:[{name:'readerCount',type:'int',values:[0,1,2]},{name:'retiredNonempty',type:'bool'}],updates});
 need(infer(x.guards[0],typeMap(prepareIR(ir).state))==='bool','WAVE_TAPE_SCALAR_GUARD_TYPE');
 return {branch:x.branch,guard:x.guards[0],scalarOnly:true,ir};
}
export function derive(input){
 const {context:c,collectPaths,resetTape,destructorPrimitiveOnly}=input.ports;
 need(collectPaths.length===2&&same(collectPaths.map(x=>x.guardValue).sort(),[false,true]),'WAVE_TAPE_BRANCH_COVERAGE');
 const reset=interpret(c,resetTape,initial(),'RESET');
 need(reset.status==='CONDITIONAL_COMPLETE_SYMBOLIC_RESPONSE'&&reset.exit==='NORMAL_FALLTHROUGH_COMPLETE_RESET'&&reset.completedClock===1,
  'WAVE_TAPE_RESET_FALLTHROUGH');
 const local=[],composed=[];
 for(const path of collectPaths){
  const a=interpret(c,path.tape),b=interpret(c,path.tape,reset.post);
  need(a.status==='CONDITIONAL_COMPLETE_SYMBOLIC_RESPONSE'&&b.status===a.status&&b.completedClock===1,
   'WAVE_TAPE_COLLECT_COMPLETION');
  local.push({branch:path.branch,...a});
  const obs=vectorObservations(b.post.retiredVector),clock=reset.completedClock+b.completedClock;
  const events=[...reset.events,...b.events];
  const roleMap={nBefore:initial().readerCount,nMiddle:reset.post.readerCount,nFinal:b.post.readerCount,
   VBefore:initial().retiredVector,VMiddle:reset.post.retiredVector,VFinal:b.post.retiredVector,
   bBefore:['not',['isEmpty',initial().retiredVector]],bMiddle:['not',['isEmpty',reset.post.retiredVector]],
   bFinal:['not',['isEmpty',b.post.retiredVector]],
   beforeSlots:initial().slots,middleSlots:reset.post.slots,finalSlots:b.post.slots,
   releaseGuard:reset.guards,collectGuard:b.guards[0],returnBool:b.outcome,
   jointVectorEquality:obs.equality,finalMembership:obs.membership,clearExpressionCount:lit(b.clearExpressionCount),
   methodClock:lit(clock)};
  composed.push({branch:path.branch,guard:b.guards[0],controlBindings:b.controlBindings,observedSSARegisters:b.observedSSARegisters,
   precondition:reset.guards,middle:reset.post,post:b.post,outcome:b.outcome,
   orderedEvents:events,methodClock:clock,clearExpressionCount:b.clearExpressionCount,roleMap,
   proofSupport:{parentScopeRef:c.parentScopeRef,parentQualificationRef:c.parentQualificationRef,
    primitiveCatalogueRef:catalogueRef,contextRef:digest(c),guardTapeRef:digest(path.tape),resetTapeRef:digest(resetTape),
    responseCoverage:'EXACT_SYMBOLIC_IN_EXISTING_CONDITIONAL_PARENT_SCOPE_NOT_NEW_SOURCE_QUALIFICATION'},
   sufficientTermSupports:Object.fromEntries(Object.entries(roleMap).filter(([k])=>!['releaseGuard'].includes(k)).map(([k,t])=>[k,support(t)])),
   projectedMayRead:[...new Set([...reset.mayRead,...b.mayRead])],
   projectedMayWrite:[...new Set([...reset.mayWrite,...b.mayWrite])],
   preservedProjectedFrame:reset.framePreserved.filter(k=>b.framePreserved.includes(k)),
   clockAuthority:'NORMAL_ENCLOSING_RESET_COMPLETION_PLUS_NORMAL_COLLECT_METHOD_RETURN_NOT_EVENT_COUNT'});
 }
 return {termVersion:TERM_VERSION,catalogue:CATALOGUE,catalogueRef,context:c,resetTape,collectPaths,destructorPrimitiveOnly,
  reset,local,composed,generatedScalarProjection:local.map(scalarProjection),
  roleMapVersion:'WAVE_CONDITIONAL_PAIR_SYMBOLIC_ROLE_MAP_V1',actualRuntime:'UNKNOWN',mayPromoteLive:false};
}

function journalProjection(x,s,i,context,occurrenceRef){
 const q=t=>value(t,s,i),anchor=x.sourceAnchorRef;
 switch(x.primitive){
  case 'QualifiedEngagedCallerGuard':return {kind:'CALLER_GUARD',anchor,locationRef:context.locations.slots.perSelectedSlotRefs[i],
   slot:q(x.slot),engaged:q(x.engaged),occurrenceRef};
  case 'RMWUnitSubtractSC':return {kind:'ATOMIC_RMW',operation:'fetch_sub',order:'SeqCst',anchor,locationRef:x.locationRef,
   old:q(x.old),new:q(x.new),argument:x.argument,oldValueDiscarded:x.oldDiscarded,occurrenceRef};
  case 'QualifiedResetBoundary':return {kind:'RESET_COMPLETION',anchor,locationRef:context.locations.slots.perSelectedSlotRefs[i],
   slot:q(x.slot),engagedBefore:q(x.engagedBefore),engagedAfter:q(x.engagedAfter),occurrenceRef,
   meaning:'caller post-state observation after the contained destructor, not a claim about internal optional disengage ordering'};
  case 'LoadSC':return {kind:'READ',operation:'atomic load',order:'SeqCst',anchor,locationRef:x.locationRef,observed:q(x.value)};
  case 'ClearOrdered':return {kind:'WRITE',operation:'vector clear',order:'serial source order',anchor,locationRef:x.locationRef,
   before:q(x.before),after:q(x.after)};
  case 'ReadEmpty':return {kind:'READ',operation:'vector empty',order:'serial source order',anchor,locationRef:x.locationRef,
   observedNonempty:!q(x.value)};
  case 'NormalReturn':return {kind:'EXIT',anchor,value:q(x.value)};
  default:throw Error('WAVE_TAPE_UNKNOWN_JOURNAL_PROJECTION');
 }
}
function targetMatches(derived,old){
 need(same(derived.generatedScalarProjection,old.scalarIRs),'WAVE_TAPE_SCALAR_IR_AGREEMENT');
 const models=derived.generatedScalarProjection.map(x=>({branch:x.branch,guard:x.guard,model:prepareIR(x.ir)}));
 let cells=0;
 for(const row of old.rows){
  const env=new Map(Object.entries(row.before).map(([k,v])=>[k,exact(v)]));
  const matches=models.filter(m=>singleton(evaluate(m.guard,env))===true);
  need(matches.length===1&&matches[0].branch===row.branch,'WAVE_TAPE_SCALAR_BRANCH_CELL');
  const x=stepModel(matches[0].model,env);
  need(x.type==='outcome'&&same(singleton(x.result),row.outcome.value)&&
       same(Object.fromEntries([...x.state].map(([k,v])=>[k,singleton(v)])),row.after),
       'WAVE_TAPE_SCALAR_CELL_AGREEMENT');
  cells++;
 }
 need(cells===6,'WAVE_TAPE_SCALAR_CELL_COVERAGE');return cells;
}
export function calibrate(input,derived){
 // Comparison *after* symbolic derivation, not effect inference from old
 // source rows, observed results, requirement counts or fitted formulas.
 const r=input.parent.relation,ctx=derived.context,states=new Map(r.carrier.map(x=>[x.stateRef,x.state]));
 need(states.size===252&&r.known.length===352&&r.open.length===152,'WAVE_TAPE_PARENT_ROSTER');
 const keys=new Set(),seenPoints=new Set(),counts={zero:0,nonzero:0},witnesses=[],matches=[];
 let events=0,releaseEvents=0,collectEvents=0,clear=0,returnsTrue=0;
 function point(a){
  const k=a.stateRef+':'+a.params.slot;
  need(states.has(a.stateRef)&&[0,1].includes(a.params.slot)&&!keys.has(k)&&!seenPoints.has(a.pointRef)&&
   a.ownerRef===r.ownerRef&&a.epochRef===r.epochRef&&a.scopeRef===r.scopeRef,'WAVE_TAPE_POINT_COVERAGE');
  keys.add(k);seenPoints.add(a.pointRef);
 }
 for(const chain of r.known){
  const a=chain.release,b=chain.collect,j=chain.bridge;point(a);
  const s=states.get(a.stateRef),i=a.params.slot,mid=states.get(a.afterStateRef),final=states.get(b.afterStateRef);
  need(a.offer.offered===true&&a.completedClock===1&&b.completedClock===1&&j.completedClock===2&&
   a.afterStateRef===b.stateRef&&b.stateRef===j.intermediateStateRef&&
   a.ownerRef===b.ownerRef&&a.ownerRef===j.ownerRef&&a.epochRef===b.epochRef&&a.epochRef===j.epochRef&&
   a.scopeRef===b.scopeRef&&a.scopeRef===j.scopeRef&&a.relationRef===j.releaseRelationRef&&b.relationRef===j.collectRelationRef&&
   same(a.Rminus,[a.relationRef])&&same(a.Rplus.rows,a.Rminus)&&a.Rplus.carrierClosed===true&&
   same(b.Rminus,[b.relationRef])&&same(b.Rplus.rows,b.Rminus)&&b.Rplus.carrierClosed===true&&
   a.exit.kind==='RESET_COMPLETED_TO_FIXTURE_CALLER'&&b.exit.kind==='RETURN_TO_CALLER',
   'WAVE_TAPE_QUALIFIED_SAME_WORLD_BRIDGE');
  const chosen=derived.composed.filter(x=>x.precondition.every(t=>value(t,s,i)===true)&&value(x.guard,s,i)===true);
  need(chosen.length===1,'WAVE_TAPE_UNIQUE_COMPOSED_GUARD');const x=chosen[0];counts[x.branch]++;
  const m=instantiate(x.middle,s,i),f=instantiate(x.post,s,i),ret=value(x.outcome,s,i);
  need(same(m,mid)&&same(f,final)&&ret===b.outcome.value&&x.methodClock===j.completedClock&&
   value(x.roleMap.jointVectorEquality,s,i)===same(s.retired,final.retired)&&
   ['A','B','N'].every(L=>value(x.roleMap.finalMembership,s,i,L)===final.retired.includes(L)),
   'WAVE_TAPE_COMPOSED_FULL_FRAME_RESULT');
  // Old occurrence marker is *not* a new lower occurrence. Validate it on
  // the archived row, then compare every typed event/value field at its
  // original occurrence role; retain exact row refs as calibration lineage.
  need(a.journal.length===3&&a.journal.every(e=>e.occurrenceRef===a.occurrenceRef),'WAVE_TAPE_PARENT_OCCURRENCE');
  const projected=x.orderedEvents.map(e=>journalProjection(e,s,i,ctx,a.occurrenceRef));
  need(same(projected,[...a.journal,...b.journal]),'WAVE_TAPE_ORDERED_JOURNAL_AGREEMENT');
  const c=b.journal.filter(e=>e.operation==='vector clear').length;
  need(c===x.clearExpressionCount,'WAVE_TAPE_CLEAR_OCCURRENCE');
  events+=projected.length;releaseEvents+=a.journal.length;collectEvents+=b.journal.length;clear+=c;returnsTrue+=Number(ret);
  matches.push({parentPointRef:a.pointRef,parentJointRelationRef:chain.jointRelationRef,
   symbolicBranch:x.branch,sourceJournalRef:digest(projected),beforeStateRef:a.stateRef,middleStateRef:a.afterStateRef,
   finalStateRef:b.afterStateRef,completedClock:x.methodClock});
  if(witnesses.filter(w=>w.branch===x.branch).length<1)witnesses.push({branch:x.branch,before:s,middle:m,final:f,
   orderedEventValues:projected,conditionalReturn:ret,methodClock:x.methodClock,clearExpressionCount:c,
   jointVectorEquality:value(x.roleMap.jointVectorEquality,s,i),membershipB:value(x.roleMap.finalMembership,s,i,'B')});
 }
 for(const a of r.open){
  point(a);need(a.status==='OPEN_OUTSIDE_DECLARED_FIXTURE_ACTION_DOMAIN'&&a.offer.offered===false&&
   derived.composed.every(x=>!x.precondition.every(t=>value(t,states.get(a.stateRef),a.params.slot)===true))&&
   a.completedClock===null&&a.outcome===null&&a.after===null&&a.exit===null&&a.journal===null&&
   same(a.Rminus,[])&&same(a.Rplus,{kind:'OPEN',carrierClosed:false}),'WAVE_TAPE_ORIGINAL_OPEN_RETAINED');
 }
 const six=targetMatches(derived,input.old);
 need(keys.size===504&&[...states.keys()].every(s=>keys.has(s+':0')&&keys.has(s+':1'))&&
  same(counts,{zero:104,nonzero:248})&&events===2216&&releaseEvents===1056&&collectEvents===1160&&clear===104&&returnsTrue===160,
  'WAVE_TAPE_AGREEMENT_COUNTS');
 const oracle=JSON.parse(fixed(ORACLE));
 for(const x of derived.local){
  const a=oracle.localCollectDerived.find(y=>y.branch===x.branch);
  need(a&&same(x.guards[0],a.guard)&&same(x.post,a.store)&&same(x.outcome,a.outcome)&&x.clearExpressionCount===a.clearExpressionCount&&
    same(x.mayWrite,a.projectedMayWrite),'WAVE_TAPE_INDEPENDENT_LOCAL_DERIVATION');
 }
 for(const x of derived.composed){
  const a=oracle.conditionalPairDerived.find(y=>y.branch===x.branch);
  need(a&&same(x.guard,a.guard)&&same(x.post,a.store)&&same(x.outcome,a.outcome)&&x.clearExpressionCount===a.clearExpressionCount&&
   same(x.roleMap.jointVectorEquality,a.jointVectorEquality)&&same(x.roleMap.finalMembership,a.finalMembership),
   'WAVE_TAPE_INDEPENDENT_COMPOSED_DERIVATION');
 }
 need(same(counts,oracle.sourceBranchCounts)&&events===oracle.sourceJournalEventsCounted&&six===6&&
  oracle.staticOriginalUnofferedOpen===152&&oracle.staticPairRowsChecked===352,
  'WAVE_TAPE_INDEPENDENT_COUNTS');
 return {scope:'STATIC_COMPARISON_TO_EXISTING_CONDITIONAL_SOURCE_RELATION_NOT_NEW_SOURCE_ROWS',
  parentScopeRef:r.scopeRef,parentReceiptSHA:FIXED[PARENT],scalarIRGuardUpdatesAndResultEqual:true,sixProjectedCellsCompared:six,
  completeOriginalPointCatalogue:504,qualifiedOriginalPairsCompared:352,unofferedOriginalOpen:152,
  branchCounts:counts,releaseEvents,collectEvents,sourceJournalEvents:events,clearExpressions:clear,returnTrue:returnsTrue,
  matchedRowRefs:matches,witnesses,independentDerivationSHA:FIXED[ORACLE],actualRuntime:'UNKNOWN'};
}

function publishFrontier(p){
 const a=p.anchors,site=p.sourceRoster.syntaxSites;
 need(site.length===12&&a.site8.start<a.site9.start&&a.site9.end<a.site8.end&&
  a.site4.start<a.site5.start&&a.site5.end<a.site4.end,'WAVE_TAPE_SYNTAX_DEPENDENCY_CENSUS');
 return {status:'OPEN',authority:'EXACT_TYPED_SYNTAX_CENSUS_ONLY_EXTERNAL_RESPONSE_AND_FRAME_UNQUALIFIED',
  syntaxSites:site.map(x=>({...x,sourceAnchorRef:a[x.anchor].ref})),
  dependencyObligations:[
   {outer:a.site8.ref,operand:a.site9.ref,meaning:'operand get value required before any qualified store; preorder is not effect sequence'},
   {outer:a.site4.ref,operand:a.site5.ref,meaning:'std::move syntax alone is not qualified shared ownership transfer'},
   {returnExpression:a.site11.ref,meaning:'outer false still nested collect; parameter cleanup/overload/normal response unqualified'}
  ],semanticRows:0,qualifiedProjectedReads:null,mayWrite:null,footprintComplete:false,framePreserved:null,
  Rminus:[],Rplus:{kind:'OPEN',carrierClosed:false},after:null,outcome:null,exit:null,completedClock:null,
  actualRuntime:'UNKNOWN',mayPromoteLive:false};
}
export function issue(){
 const t=toolPins(),i=sourceInputs(),d=derive(i),comparison=calibrate(i,d);
 const body={format:FORMAT,tools:t,fixedPins:FIXED,admission:'FIXED_ARCHIVED_TYPED_HEADER_AND_PREVIOUSLY_VERIFIED_CONDITIONAL_PARENT_ONLY',
  parent:{receiptSHA:FIXED[PARENT],seal:i.parent.seal,scopeRef:i.parent.relation.scopeRef,
   qualificationRef:i.parent.relation.qualificationRef,semanticRef:i.parent.relation.semanticRef,
   oldStage58ScopeRef:i.old.scopeRef,typedFrontendRef:digest(i.front),callerTextContractRef:digest(i.caller),
   fixtureCallerAST:'ABSENT',productionCallerQualification:'UNKNOWN'},
  derivation:d,comparison,publish:publishFrontier(i.publish),
  qualifications:{newSourceQualificationIssued:false,newActualRows:0,currentSourceVerifierInvocations:0,clangInvocations:0,
   applicationInvocations:0,actualInitializedReachability:'UNKNOWN',actualRuntime:'UNKNOWN',
   actualRminus:[],actualRplus:{kind:'OPEN',carrierClosed:false},mayPromoteLive:false},
  actualRuntime:'UNKNOWN',mayPromoteLive:false};
 need(same(t,toolPins()),'WAVE_TAPE_TOOL_DRIFT');
 for(const p of Object.keys(FIXED))fixed(p);
 const res={...body,seal:digest(body)};
 need(Buffer.byteLength(JSON.stringify(res))+1<=4*1024*1024,'WAVE_TAPE_OUTPUT_LIMIT');return res;
}
export function summary(c){
 return {format:'sbs.wave-ordered-primitive-symbolic-report/1',checked:true,seal:c.seal,
   conditionalSourceScope:c.parent.scopeRef,termVersion:c.derivation.termVersion,roleMapVersion:c.derivation.roleMapVersion,
   scalarProjectionEqual:c.comparison.scalarIRGuardUpdatesAndResultEqual,qualifiedPairs:c.comparison.qualifiedOriginalPairsCompared,
   sourceEvents:c.comparison.sourceJournalEvents,branches:c.comparison.branchCounts,unofferedOpen:c.comparison.unofferedOriginalOpen,
   publish:c.publish.status,newSourceQualificationIssued:false,currentSourceVerifierInvocations:0,
   actualRuntime:'UNKNOWN',mayPromoteLive:false};
}
export function check(candidate){
 need(candidate?.format===FORMAT&&candidate.actualRuntime==='UNKNOWN'&&candidate.mayPromoteLive===false,'WAVE_TAPE_RECEIPT_SCOPE');
 const {seal,...body}=candidate;need(seal===digest(body),'WAVE_TAPE_RECEIPT_SEAL');
 const result=issue();need(same(candidate,result),'WAVE_TAPE_RECEIPT_REPLAY');return summary(result);
}

// Private conditional premise calculus, not source qualification or actual source execution.
import {openSync,closeSync,readSync,fstatSync,lstatSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {digest,same,sha} from '../../src/qualified_cut/admission.mjs';
import {operation,interpret,initial,value,instantiate} from '../../src/primitive_effect/tape.mjs';

assert.equal(process.argv.length,2,'FIXED_ARCHIVE_REPLAY_NO_ARGUMENTS');
const ROOT=realpathSync(fileURLToPath(new URL('../../',import.meta.url)));
const HERE='experiments/wave-evidence-dependency/';
const PIN_PATH=HERE+'READ_PINS.sha256';
const PIN_SHA='5ec73a49a12c4289fdb32e247ccc67eb30215e5ddad57dc9a19d215d5e4a5013';
const LIMIT=8*1024*1024;
function fixedBytes(p,limit=LIMIT){
 assert(typeof p==='string'&&/^[A-Za-z0-9_.\/-]+$/.test(p)&&p.split('/').every(x=>x&&x!=='.'&&x!=='..'),'ARCHIVE_RELATIVE_PATH');
 let path=ROOT;
 for(const part of p.split('/')){path=join(path,part);assert(!lstatSync(path).isSymbolicLink(),'ARCHIVE_NOT_SYMLINK');}
 assert(realpathSync(path)===path,'ARCHIVE_PATH_BINDING');
 const fd=openSync(path,'r');
 try{
  const f=fstatSync(fd);assert(f.isFile()&&f.size>0&&f.size<=limit,'ARCHIVE_FILE_BOUND');
  const buf=Buffer.alloc(f.size+1);let n=0;
  while(n<buf.length){const k=readSync(fd,buf,n,buf.length-n,null);if(!k)break;n+=k;}
  assert(n===f.size&&n<=limit,'ARCHIVE_BYTE_BOUND_OR_DRIFT');
  return buf.subarray(0,n);
 }finally{closeSync(fd);}
}
const pinBytes=fixedBytes(PIN_PATH,16384);assert.equal(sha(pinBytes),PIN_SHA,'ARCHIVE_PIN_LIST_DRIFT');
const bytes={},pinHashes={};
for(const l of pinBytes.toString('utf8').trim().split('\n')){
 const m=/^([0-9a-f]{64})  ([A-Za-z0-9_.\/-]+)$/.exec(l);assert(m&&!Object.hasOwn(bytes,m[2]),'ARCHIVE_PIN_FORMAT');
 const [,h,p]=m;const b=fixedBytes(p);assert.equal(sha(b),h,'ARCHIVE_PIN_DRIFT '+p);bytes[p]=b;pinHashes[p]=h;
}
assert.equal(Object.keys(bytes).length,27,'ARCHIVE_PIN_COUNT');
const load=p=>JSON.parse(bytes[p]);
const P=load('experiments/raii-release/receipts/proof.json'),r=P.relation;
const T=load('experiments/wave-primitive-effect/receipts/proof.json'),d=T.derivation;
assert.equal(P.seal,'2b7d746c7c208b404b307926ae1e6001b086fcb28d8f2a6e01236c3c145f8d2c');
assert.equal(T.seal,'2162464375706c5d7e144f850e90c944e2a17874df0afaaaf39c6373b208f727');
assert.equal(T.parent.receiptSHA,sha(bytes['experiments/raii-release/receipts/proof.json']));
assert.equal(T.qualifications.newSourceQualificationIssued,false);
assert.equal(r.actualRuntime,'UNKNOWN');
const lineage={sourceRef:r.sourceRef,parentScopeRef:r.scopeRef,parentQualificationRef:r.qualificationRef,parentOwnerPattern:r.ownerRef,
 parentEpochPattern:r.epochRef,parentSourceReceiptSeal:P.seal,archivedTapeSeal:T.seal,clock:r.scope.clockKind};
const carrier=structuredClone(r.carrier); // No r.known/r.open rows read in this derivation.
const sourceBindings={locations:structuredClone(d.context.locations),primitiveAnchors:structuredClone(d.context.primitiveAnchors)};
assert.equal(d.context.parentScopeRef,r.scopeRef);
assert.equal(d.context.parentQualificationRef,r.qualificationRef);
assert.equal(d.context.ownerRef,r.ownerRef);
assert.equal(d.context.epochRef,r.epochRef);
assert.equal(carrier.length,252);
const getTape=t=>t.map(x=>{
 // Copy syntax binding and exact typed role arguments, NOT old result/frame/contract authority.
 assert.equal(x.sourceAnchorRef,sourceBindings.primitiveAnchors[x.primitive]);
 assert.equal(x.ownerRef,r.ownerRef);assert.equal(x.epochRef,r.epochRef);
 const o={primitive:x.primitive,anchor:x.sourceAnchorRef,extra:{}};
 for(const k of ['guardValue','argument','oldDiscarded'])if(Object.hasOwn(x,k))o.extra[k]=x[k];
 return o;
});
const resetTape=getTape(d.resetTape),ct=Object.fromEntries(d.collectPaths.map(x=>[x.branch,getTape(x.tape)]));
const kinds=t=>t.map(x=>x.primitive);
assert.deepEqual(kinds(resetTape),['QualifiedEngagedCallerGuard','RMWUnitSubtractSC','QualifiedResetBoundary']);
assert.deepEqual(kinds(ct.zero),['LoadSC','GuardEqualZero','ClearOrdered','ReadEmpty','NormalReturn']);
assert.deepEqual(kinds(ct.nonzero),['LoadSC','GuardEqualZero','ReadEmpty','NormalReturn']);
assert.equal(ct.zero[1].extra.guardValue,true);assert.equal(ct.nonzero[1].extra.guardValue,false);
assert.equal(resetTape[1].extra.argument,1);assert.equal(resetTape[1].extra.oldDiscarded,true);

// Actual source identities are pinned by the archive. The other facts are the
// independently named *conditional premise* ledger, not self-reported external proof.
// The old whole collect rule, complete projected frame, result terms and old rows
// are intentionally not in the proof premises. No automatic entitlement to N or W.
const defs=[],add=(name,basis,statement,anchor=null)=>defs.push({name,basis,statement,anchor,id:digest({lineage,name,basis,statement,anchor})});
const primitiveNames=[...new Set([...resetTape,...ct.zero,...ct.nonzero].map(x=>x.primitive))];
for(const k of primitiveNames)add('B:'+k,'PINNED_ARCHIVED_TYPED_ROLE_BINDING',
 'Exact checked source occurrence/receiver/typed role in fixed archived caller/header tape, not response or physical authority',sourceBindings.primitiveAnchors[k]);
add('D:carrier','PINNED_DECLARED_CARRIER','252 declared projected states and slot labels; independent membership/offer formula, no old transitions');
add('E:offer','CONDITIONAL_DECLARED_ENTRY_PREMISE','one live selected Read occurrence per engaged slot, n=occupied>0, no repeat/alias/underflow; active N is engaged');
add('E:owner','CONDITIONAL_LIFETIME_BINDING_PREMISE','same stable symbolic owner and epoch, bound ctor reference, owner outlives selected Read; no cross-trial physical identity');
add('E:retained','CONDITIONAL_RESOURCE_PREMISE','designated stable A/B strong owner/control-block and no unsupported owning alias for this projection; does not grant ClearOrdered normal/footprint');
add('E:serialReset','CONDITIONAL_INTERVAL_PREMISE','no external effects during reset on declared projected locations');
add('E:seam','CONDITIONAL_INTERVAL_PREMISE','independent successful outer reset boundary joins next same owner collect entry, same complete projected state, no external interposed effect');
add('E:serialRead','CONDITIONAL_INTERVAL_PREMISE','no external interference on known projected positions while qualified collect load/read/return occurs; not a closed unknown clear effect');
add('N:guard','CONDITIONAL_CONTROL_RULE','independent exact load-register comparison to zero forms exhaustive typed complementary branches; no second load');
add('J:order','PINNED_ARCHIVED_SOURCE_ORDER','exact complete conditional source branch roster and event order; no claim unknown effect succeeds');
add('N:rmw','CONDITIONAL_PRIMITIVE_RESPONSE','unit SeqCst successful uint32 fetch_sub, old count n>0, mathematical n−1 with no wrap, old register discarded');
add('W:rmw','CONDITIONAL_PRIMITIVE_PROJECTED_FOOTPRINT','only same readers_ field changes; other projected fields preserved under live owner/serial reset contract');
add('N:reset','CONDITIONAL_PRIMITIVE_RESPONSE','engaged optional.reset completes exactly one typed matching destructor; selected slot absent at enclosing boundary');
add('W:reset','CONDITIONAL_PRIMITIVE_PROJECTED_FOOTPRINT','selected slot disengages after contained RMW; other projected fields unchanged except already certified reader count');
add('C:reset','CONDITIONAL_CLOCK_BOUNDARY','one completed enclosing reset fixture action=1; destructor body alone not a completion');
add('N:load','CONDITIONAL_PRIMITIVE_RESPONSE','successful same-resource SeqCst load current counter into fresh SSA; under declared serial seam observes current value');
add('W:load','CONDITIONAL_PRIMITIVE_PROJECTED_FOOTPRINT','read only projected count, preserves all modeled fields under independent serial proof');
add('N:clear','CONDITIONAL_PRIMITIVE_RESPONSE','standard qualified vector.clear normal response and ordered target V becomes Empty, not inferred from AST or empty endpoint');
add('W:clear','CONDITIONAL_PRIMITIVE_PROJECTED_FOOTPRINT','only same retired projected vector cleared, no other projected write or alias/reentry/last-owner effects in retained resource scope');
add('N:empty','CONDITIONAL_PRIMITIVE_RESPONSE','standard successful vector.empty returns boolean isEmpty(current ordered V), not earlier V');
add('W:empty','CONDITIONAL_PRIMITIVE_PROJECTED_FOOTPRINT','read only current retired vector, no other modeled effects under independent serial proof');
add('N:return','CONDITIONAL_PRIMITIVE_RESPONSE','normal return reads the produced bool SSA, complete method return to declared caller');
add('W:return','CONDITIONAL_PRIMITIVE_PROJECTED_FOOTPRINT','return has no further modeled write under independently qualified normal response/return frame; no unknown cleanup');
add('C:return','CONDITIONAL_CLOCK_BOUNDARY','one completed enclosing collect method action=1, not count of source events');
const byName=Object.fromEntries(defs.map(z=>[z.name,z]));
const common=['D:carrier','E:offer','E:owner','E:retained','J:order'];
const deps={
 QualifiedEngagedCallerGuard:[...common,'E:serialReset'],
 RMWUnitSubtractSC:[...common,'E:serialReset','N:rmw','W:rmw'],
 QualifiedResetBoundary:[...common,'E:serialReset','N:rmw','W:rmw','N:reset','W:reset','C:reset'],
 LoadSC:[...common,'E:seam','E:serialRead','N:load','W:load'],
 GuardEqualZero:[...common,'E:seam','E:serialRead','N:load','W:load','N:guard'],
 ClearOrdered:[...common,'E:seam','E:serialRead','N:guard','N:clear','W:clear'],
 ReadEmpty:[...common,'E:seam','E:serialRead','N:guard','N:empty','W:empty'],
 NormalReturn:[...common,'E:seam','E:serialRead','N:empty','W:empty','N:return','W:return','C:return']
};
for(const [k,x] of Object.entries(deps))deps[k]=['B:'+k,...x].map(n=>{assert(byName[n]);return byName[n].id;});
const catalogue={format:'private.wave.independent-conditional-premise-catalogue/1',lineage,
 basis:'qualified source role identity plus explicitly scoped ideal primitive/lifecycle assumptions; not separately observed external library responses',
 definitions:defs,dependencies:deps,actualRuntime:'UNKNOWN',newSourceQualificationIssued:false};
const catalogueRef=digest(catalogue);
function bundle(withdrawn){
 assert(Array.isArray(withdrawn)&&new Set(withdrawn).size===withdrawn.length&&withdrawn.every(x=>byName[x]));
 return {format:'private.wave.evidence-view-request/1',catalogueRef,lineage,
 premises:defs.map(z=>({id:z.id,status:withdrawn.includes(z.name)?'WITHDRAWN':'CONDITIONAL_PREMISE_AVAILABLE'}))};
}
function admit(b){
 assert(b&&same(Object.keys(b).sort(),['catalogueRef','format','lineage','premises'])&&b.format==='private.wave.evidence-view-request/1'
       &&b.catalogueRef===catalogueRef&&same(b.lineage,lineage),'NO_INDEPENDENT_PREMISE_DECOMPOSITION');
 assert(Array.isArray(b.premises)&&b.premises.length===defs.length,'NO_INDEPENDENT_PREMISE_DECOMPOSITION');
 for(let i=0;i<defs.length;i++){
  const x=b.premises[i];assert(same(Object.keys(x).sort(),['id','status'])&&x.id===defs[i].id&&['WITHDRAWN','CONDITIONAL_PREMISE_AVAILABLE'].includes(x.status),'PREMISE_ID_OR_STATUS');
 }
 return new Set(b.premises.filter(x=>x.status==='CONDITIONAL_PREMISE_AVAILABLE').map(x=>x.id));
}
function rebindContext(viewRef,used,kind,authorizedPrefix){
 const ownerRef=digest({viewRef,parentOwnerPattern:r.ownerRef}),epochRef=digest({viewRef,parentEpochPattern:r.epochRef});
 const locations=Object.fromEntries(Object.entries(sourceBindings.locations).map(([k,z])=>[k,{...z,ownerRef,epochRef,
   locationRef:digest({viewRef,parentLocationPattern:z.locationRef}),...(z.perSelectedSlotRefs?{perSelectedSlotRefs:z.perSelectedSlotRefs.map(parent=>digest({viewRef,parentSlotPattern:parent}))}:{})}]));
 // These booleans are private interpreter admission for the ALREADY dependency-gated
 // retained fragment/prefix only. Never attest old whole collect or dead/unknown suffix.
 return {parentScopeRef:r.scopeRef,parentQualificationRef:r.qualificationRef,sourceRef:r.sourceRef,ownerRef,epochRef,
  viewRef,boundaryKind:kind,authorizedFragment:authorizedPrefix,framePremises:defs.filter(z=>used.has(z.id)),
  authority:'CONDITIONAL_COMPLETE_NORMAL_RESPONSE_AND_FULL_PROJECTED_FRAME',
  serialNoInterference:true,completeProjectedFrame:true,standardResponses:true,lifetimeAliasRetained:true,
  callerAuthority:'ARCHIVED_TEXT_CONDITIONAL_ENGAGED_RESET',actualRuntime:'UNKNOWN',physicalFrame:'UNKNOWN',
  locations,primitiveAnchors:sourceBindings.primitiveAnchors};
}
function gate(tape,active,viewRef,kind,store=initial(),inherited=new Set()){
 const used=new Set(inherited),prefix=[];let firstOpen=null;
 for(const op of tape){
  const ids=deps[op.primitive],missing=ids.filter(x=>!active.has(x));
  if(missing.length){
   firstOpen={primitive:op.primitive,sourceAnchorRef:op.anchor,missingPremiseRefs:missing,missingNames:defs.filter(z=>missing.includes(z.id)).map(z=>z.name)};
   break;
  }
  prefix.push(op);for(const id of ids)used.add(id);
 }
 assert([...used].every(x=>active.has(x)),'WITHDRAWN_USED');
 const context=rebindContext(viewRef,used,kind,kinds(prefix));
 const rebound=prefix.map(op=>operation(context,op.primitive,op.anchor,op.extra));
 const result=interpret(context,rebound,store,kind);
 assert(firstOpen?result.status==='OPEN':result.status==='CONDITIONAL_COMPLETE_SYMBOLIC_RESPONSE','FRAGMENT_RESPONSE_MISMATCH');
 const support=[...used].sort();
 const fragment={kind,viewRef,support,firstOpen,authorizedPrimitives:kinds(prefix),
  contextRef:digest(context),normal:!firstOpen,typedResult:result,actualRuntime:'UNKNOWN',notSourceReceipt:true};
 return {...fragment,ref:digest(fragment)};
}
function valid(s){return Object.keys(s).sort().join(',')==='callback,current,fuel,readers,retired,slots'&&
 Number.isInteger(s.fuel)&&s.fuel>=0&&s.fuel<=3&&['N','A','B'].includes(s.current)&&s.callback===s.current&&
 Array.isArray(s.retired)&&s.retired.length<=3-s.fuel&&s.retired.every(x=>['A','B'].includes(x))&&
 Array.isArray(s.slots)&&s.slots.length===2&&s.slots.every(x=>['X','N','A','B'].includes(x))&&
 Number.isInteger(s.readers)&&s.readers===s.slots.filter(x=>x!=='X').length;
}
function originalIdentity(s,i){
 // Reconstruct the original input point identity using only independent declared
 // carrier and scope metadata. Never consult archived completed response rows.
 const offered=s.state.slots[i]!=='X',offer={kind:'EXACT_DECLARED_FIXTURE_OFFER',offered,selectedEngaged:offered,
  readerCountMatchesOccupied:true,readerCountPositive:s.state.readers>0,meaning:'fixture guard, not actual destructor/rejection behavior'};
 const actorRef=digest({scopeRef:r.scopeRef,ownerRef:r.ownerRef,role:'serial fixture driver reset of one live optional slot'});
 const p0={scopeRef:r.scopeRef,sourceRef:r.sourceRef,callerSourceRef:r.callerSourceRef,semanticRef:r.semanticRef,qualificationRef:r.qualificationRef,
  ownerRef:r.ownerRef,epochRef:r.epochRef,actorRef,actionRef:r.releaseActionRef,stateRef:s.stateRef,oldStateIndex:s.oldStateIndex,params:{slot:i},offer,
  entry:{kind:'FIXTURE_SLOT_RESET_ENTRY',clock:r.scope.clockKind}};
 return {parentPointRef:digest(p0),offer};
}
function view(b){
 const active=admit(b),viewRef=digest(b);
 // Missing entry-decomposition facts cannot be silently treated as offered.
 assert(['D:carrier','E:offer','E:owner'].every(x=>active.has(byName[x].id)),'ENTRY_PREMISES_WITHDRAWN_NO_OFFER_QUALIFICATION');
 const reset=gate(resetTape,active,viewRef,'RESET'),collect={};
 if(reset.normal){
  for(const branch of ['zero','nonzero'])
   collect[branch]=gate(ct[branch],active,viewRef,'COLLECT',reset.typedResult.post,new Set(reset.support));
 }
 const rows=[];
 const prefixEvents=f=>f.typedResult.events??f.typedResult.knownConditionalPrefix.events;
 const guardTerms=f=>f.typedResult.guards??f.typedResult.knownConditionalPrefix.guards;
 const O={kind:'OPEN',carrierClosed:false};
 for(const s of carrier){
  assert(valid(s.state));assert(s.stateRef===digest({scopeRef:r.scopeRef,ownerRef:r.ownerRef,epochRef:r.epochRef,state:s.state}));
  for(const i of [0,1]){
   const x=s.state,orig=originalIdentity(s,i),base={...orig,viewRef,viewPointRef:digest({viewRef,parentPointRef:orig.parentPointRef}),
    parentStateRef:s.stateRef,index:s.oldStateIndex,before:x,params:{slot:i},actualRuntime:'UNKNOWN',actualRminus:[],actualRplus:O};
   const open=(status,firstOpen,knownPrefix)=>({...base,status,firstOpen,
    knownPrefix:knownPrefix?{...knownPrefix,prefixProofRef:digest({viewRef,pointRef:base.viewPointRef,knownPrefix})}:null,
    outcome:null,after:null,completedClock:null,conditionalTargetRminus:[],conditionalTargetRplus:O});
   if(!orig.offer.offered){rows.push(open('ORIGINAL_MISSING_OPEN',null,null));continue;}
   if(!reset.normal){
    rows.push(open('OPEN_RESET',reset.firstOpen,{completedClock:null,sourceEvents:prefixEvents(reset).map(e=>e.primitive),support:reset.support,fragmentRef:reset.ref}));
    continue;
   }
   assert(reset.typedResult.guards.every(t=>value(t,x,i)===true));
   const middle=instantiate(reset.typedResult.post,x,i);assert(valid(middle));
   const rp={completedClock:1,middle,sourceEvents:prefixEvents(reset).map(e=>e.primitive),support:reset.support,fragmentRef:reset.ref};
   // Only use branch predicates if both actual load and guard prefix are
   // independently gated. Do not infer branch from entry counts otherwise.
   const guards=Object.values(collect).map(f=>guardTerms(f));
   const available=guards.every(g=>g.length===1);
   if(!available){
    assert(guards.every(g=>g.length===0)&&same(collect.zero.firstOpen,collect.nonzero.firstOpen));
    const f=collect.zero;rows.push(open('OPEN_COLLECT_GUARD',f.firstOpen,{...rp,
       sourceEvents:[...rp.sourceEvents,...prefixEvents(f).map(e=>e.primitive)],support:f.support,collectFragmentRef:f.ref,branch:null}));continue;
   }
   const chosen=Object.entries(collect).filter(([,f])=>value(guardTerms(f)[0],x,i)===true);
   assert.equal(chosen.length,1);const [branch,f]=chosen[0];
   const seq=[...rp.sourceEvents,...prefixEvents(f).map(e=>e.primitive)];
   const observed=prefixEvents(f).find(e=>e.primitive==='LoadSC');
   assert(observed);const observedLoad=value(observed.value,x,i);
   if(!f.normal){rows.push(open(f.firstOpen.primitive==='ClearOrdered'?'OPEN_CLEAR_RESPONSE':'OPEN_COLLECT_SUFFIX',f.firstOpen,
     {...rp,branch,observedLoad,sourceEvents:seq,support:f.support,collectFragmentRef:f.ref}));continue;}
   const final=instantiate(f.typedResult.post,x,i);assert(valid(final));const ret=value(f.typedResult.outcome,x,i);
   const outcome={kind:'RETURN',type:'bool',value:ret,releaseOutcome:{kind:'VOID_COMPLETION',type:'void',oldFixtureMarker:null},
     clearExpressionCount:f.typedResult.clearExpressionCount};
   const body={viewRef,pointRef:base.viewPointRef,branch,middle,after:final,outcome,completedClock:2,sourceEvents:seq,
     support:f.support,resetFragmentRef:reset.ref,collectFragmentRef:f.ref};
   const relationRef=digest(body);
   rows.push({...base,...body,status:branch==='zero'?'COMPLETE_CLEAR':'COMPLETE_NONCLEAR',relationRef,
     conditionalTargetRminus:[relationRef],conditionalTargetRplus:{kind:'EXACT_CONDITIONAL_VIEW_UNDER_EXPLICIT_PREMISES',rows:[relationRef],carrierClosed:true}});
  }
 }
 assert.equal(rows.length,504);assert.equal(new Set(rows.map(x=>x.viewPointRef)).size,504);
 assert.equal(new Set(rows.map(x=>x.parentPointRef)).size,504);
 for(const z of rows){
  const used=z.support??z.knownPrefix?.support??[];assert(used.every(x=>active.has(x)));
 }
 const counts={};for(const z of rows)counts[z.status]=(counts[z.status]??0)+1;
 return {format:'private.wave.conditional-evidence-view/1',lineage,catalogueRef,viewRef,
  basis:'EXPLICIT_DECOMPOSED_CONDITIONAL_PREMISES_NOT_NEW_SOURCE_QUALIFICATION',request:b,reset,collect,counts,rows,
  actualRuntime:'UNKNOWN',newSourceQualificationIssued:false,newActualRows:0,actualRminus:[],actualRplus:O};
}
const canonical=(o)=>JSON.stringify(o);
function compareArchive(file,o){
 const expected=bytes[HERE+'archive/'+file];
 assert(expected&&Buffer.from(canonical(o)+'\n').equals(expected),'ARCHIVE_DERIVATION_CHANGED '+file);
}
const cc=['N:clear','W:clear'];
const V=view(bundle(cc));assert.deepEqual(V.counts,{ORIGINAL_MISSING_OPEN:152,OPEN_CLEAR_RESPONSE:104,COMPLETE_NONCLEAR:248});
const positives=view(bundle([]));assert.deepEqual(positives.counts,{ORIGINAL_MISSING_OPEN:152,COMPLETE_CLEAR:104,COMPLETE_NONCLEAR:248});
const trials=[];
for(const [name,w,expected] of [
 ['only-normal-withheld',['N:clear'],{ORIGINAL_MISSING_OPEN:152,OPEN_CLEAR_RESPONSE:104,COMPLETE_NONCLEAR:248}],
 ['only-footprint-withheld',['W:clear'],{ORIGINAL_MISSING_OPEN:152,OPEN_CLEAR_RESPONSE:104,COMPLETE_NONCLEAR:248}],
 ['load-response-withheld',['N:load'],{ORIGINAL_MISSING_OPEN:152,OPEN_COLLECT_GUARD:352}],
 ['load-footprint-withheld',['W:load'],{ORIGINAL_MISSING_OPEN:152,OPEN_COLLECT_GUARD:352}],
 ['reset-outer-response-withheld',['N:reset'],{ORIGINAL_MISSING_OPEN:152,OPEN_RESET:352}],
 ['reset-clock-withheld',['C:reset'],{ORIGINAL_MISSING_OPEN:152,OPEN_RESET:352}],
 ['return-response-withheld',['N:return'],{ORIGINAL_MISSING_OPEN:152,OPEN_COLLECT_SUFFIX:352}]]){
 const q=view(bundle(w));assert.deepEqual(q.counts,expected);
 const open=q.rows.filter(x=>x.firstOpen);
 assert(open.every(x=>x.completedClock===null&&x.outcome===null&&same(x.conditionalTargetRminus,[])&&!x.conditionalTargetRplus.carrierClosed));
 trials.push({name,withdrawn:w,counts:q.counts,sample:open[0].firstOpen,prefixClock:open[0].knownPrefix.completedClock,prefixEvents:open[0].knownPrefix.sourceEvents});
}
assert.throws(()=>view({format:'private.wave.evidence-view-request/1',catalogueRef,lineage,standardResponses:true,completeProjectedFrame:true}),/NO_INDEPENDENT_PREMISE_DECOMPOSITION/);
const fake=bundle(cc);fake.premises[0].id='OLD_BUNDLED_COMPLETE_COLLECT_PROOF';assert.throws(()=>view(fake),/PREMISE_ID_OR_STATUS/);
const short=bundle(cc);short.premises.pop();assert.throws(()=>view(short),/NO_INDEPENDENT_PREMISE_DECOMPOSITION/);
assert.throws(()=>view(bundle(['E:offer'])),/ENTRY_PREMISES_WITHDRAWN_NO_OFFER_QUALIFICATION/);
assert(V.rows.filter(x=>x.status==='OPEN_CLEAR_RESPONSE').every(x=>x.firstOpen.primitive==='ClearOrdered'&&x.firstOpen.missingNames.length===2&&
 x.knownPrefix.completedClock===1&&x.knownPrefix.sourceEvents.length===4&&x.outcome===null&&x.completedClock===null&&x.knownPrefix.observedLoad===0));
for(const z of V.rows.filter(x=>x.status==='COMPLETE_NONCLEAR')){
 const full=positives.rows.find(y=>y.parentPointRef===z.parentPointRef);assert(full&&same([z.middle,z.after,z.outcome,z.completedClock,z.sourceEvents],[full.middle,full.after,full.outcome,full.completedClock,full.sourceEvents]));
}
compareArchive('CATALOGUE.json',{...catalogue,catalogueRef});compareArchive('VIEW.json',V);
compareArchive('CONTROLS.json',{positive:positives.counts,negative:trials,rejected:['global blanket flags','old bundled identity substitution','missing catalogue leaf','withdrawn entry offer'],
 noOldResponseRowsReadByDerivation:true,actualRuntime:'UNKNOWN'});
assert(fixedBytes(PIN_PATH,16384).equals(pinBytes),'ARCHIVE_PIN_LIST_DRIFT');
for(const [p,h] of Object.entries(pinHashes))assert.equal(sha(fixedBytes(p)),h,'ARCHIVE_PIN_DRIFT '+p);
console.log(JSON.stringify({catalogue:catalogueRef,viewRef:V.viewRef,counts:V.counts,controls:trials.length+4,act:'UNKNOWN'}));

// Lift a source-qualified RAII reset into an explicit full projected fixture
// frame; compose only along the same symbolic owner/epoch and complete seam.
// Old graph provides carrier states, not the new transition formula or history.
import {digest,same,need,SOURCE,SHA,AST_SHA,GRAPH_SHA,PROBE_FILE,PROBE_SHA,TEST_FILE,TEST_SHA} from './admission.mjs';
export const CONTRACT='WAVE_FIXED_SERIAL_ENGAGED_READ_RESET_THEN_COLLECT_V1';
const ownKeys=(o,ks)=>o&&Object.getPrototypeOf(o)===Object.prototype&&same(Object.keys(o).sort(),[...ks].sort());
const labels=['A','B','N'];
export function requestShape(){return {format:'sbs.raii-release-source-request/1',contract:CONTRACT,
 source:{language:'C++',file:SOURCE,sha256:SHA,astSHA:AST_SHA},caller:{id:'wave-fixed-serial-reset-and-collect-declared',file:PROBE_FILE,sha256:PROBE_SHA,
  ownerCount:1,slots:[0,1],publicationFuel:3,carrierSHA:GRAPH_SHA,lifetime:'one owner epoch; each engaged slot holds exactly one live Read from that owner, consumed once',
  frame:'serial whole fixture actions, no overlap/no interference across release and subsequent collect, external A/B retained'},
 testCaller:{file:TEST_FILE,sha256:TEST_SHA,authority:'OPEN_SYNTAX_ONLY'},
 clock:'SERIAL_FIXTURE_ACTION_COMPLETION',join:'RELEASE_RESET_COMPLETION_TO_SAME_OWNER_COLLECT_ENTRY'};}
function key(s){return digest([s.fuel,s.current,s.callback,s.retired,s.readers,s.slots]);}
function occupied(s){return s.slots.filter(x=>x!=='X').length;}
function valid(s){return ownKeys(s,['fuel','current','callback','retired','readers','slots'])&&Number.isInteger(s.fuel)&&0<=s.fuel&&s.fuel<=3&&labels.includes(s.current)&&s.current===s.callback&&
 Array.isArray(s.retired)&&s.retired.length<=3-s.fuel&&s.retired.every(x=>x==='A'||x==='B')&&Array.isArray(s.slots)&&s.slots.length===2&&s.slots.every(x=>x==='X'||labels.includes(x))&&
 s.readers===occupied(s)&&Number.isInteger(s.readers)&&0<=s.readers&&s.readers<=2;}
function sourceScope(req,front,caller,D){return {contract:CONTRACT,source:req.source,caller:req.caller,clockKind:req.clock,join:req.join,
 assumptions:{owner:'same stable symbolic fixture owner and epoch for each hypothetical pair, not physical invocation identity; owner outlives all Read occurrences; ctor reference bound to this owner',
  occupied:'exactly one live Read occurrence per engaged slot; only own reset once; no copy/move/reuse/double teardown; active N=null borrowed pointer still occupied',
  count:'at quiescent complete fixture caller boundaries readerCount equals number of outstanding live qualified slot occurrences, 0..2; not an invariant during C++ lifetime microsteps. Release requires n>0 and selected engaged slot; no other increments/decrements',
  atomic:'standard uint32_t SeqCst fetch_sub(1) is a single successful RMW, old count n decremented to n−1 without wrap; returned old value discarded',
  reset:'std::optional<Read>::reset on engaged selected slot completes exactly one destructor of its contained object, slot disengaged at caller boundary; no asserted internal timing',
  frame:'only modeled owner fields and slot occupancies: same owner/epoch; A/B are distinct stable designated pointees and strong control blocks; every current/retired A/B symbol shares its designated retained external strong owner, no alternative same-pointee control block or unsupported owning alias. No last-owner deletion/payload destructor/reentry, allocation/resource failure or other effects changing modeled fields; whole-action serial no interference',
  collect:'old projected collect rule under same retained owner/epoch and standard qualified vector clear/empty; whole ordered vector clears only if n=0, otherwise unchanged; other modeled fields unchanged',
  seam:'release after complete reset joins next same-owner collect entry with exact full projected state, no external intermediate interference'},
 projections:['fuel','current','callback','retired (ordered A/B vector)','readers','slots (X absent vs N live null borrow)'],
 authority:'CONDITIONAL_FIXED_SERIAL_FIXTURE_SOURCE_AND_DECLARED_CARRIER',clock:'one complete fixture release reset or collect return; no separate destructor body or internal library clock',
 priorCollectScopeRef:D.collect.scopeRef,priorCollectComposition:D.collect.composition,callerSyntaxAuthority:caller.authority,
 excludes:['unadmitted/double reset or arbitrary raw destructor invocations','underflow, invalid aliases, arbitrary owners/allocator/lifetimes and reentry',
 'actual callback/thread interleavings or real product/test caller; last-owner custom deleter/exception/physical frame','other states/actions or publish outside fixed carrier'],
 actualRuntime:'UNKNOWN',mayPromoteLive:false,policyFiltered:false};}
function verifyCollectProjection(r,f,s){
 const match=r.rows.filter(x=>same(x.before,{readerCount:s.readers,retiredNonempty:s.retired.length>0}));need(match.length===1,'RAII_RELEASE_COLLECT_PROJECTION_PORT');const p=match[0];
 const branch=s.readers===0?'zero':'nonzero',b=f.sourceRoster.branches.find(x=>x.id===branch);
 need(p.status==='QUALIFIED_CONDITIONAL_EXACT'&&p.branch===branch&&p.Rminus.length===1&&p.Rminus[0]===p.relationRef&&same(p.Rplus.rows,p.Rminus)&&p.Rplus.carrierClosed===true&&
  p.exit.kind==='RETURN_TO_CALLER'&&p.exit.completedBoundary===true&&p.scopeRef===r.scopeRef&&p.sourceRef===r.sourceRef&&
  p.outcome.kind==='RETURN'&&p.outcome.type==='bool'&&typeof p.outcome.value==='boolean'&&b&&
  same(p.journal.map(({access,slot,operation,order,anchor})=>({access,slot,operation,order,anchor})),b.events.map(e=>({...e,anchor:f.anchors[e.anchor].ref}))),
 'RAII_RELEASE_COLLECT_BRANCH_REUSE');
 return p;
}
export function derive(D,req,front,caller){
 need(same(req,requestShape()),'RAII_RELEASE_INDEPENDENT_REQUEST_SCOPE');
 const scope=sourceScope(req,front,caller,D),scopeRef=digest(scope),sourceRef=digest(req.source),callerSourceRef=digest({file:PROBE_FILE,sha256:PROBE_SHA}),
  semanticRef=digest({rule:CONTRACT,parser:D.parser,destructor:front.destructorBodyEvents,caller:caller.authority,priorCollect:D.collect.semanticRef}),
  qualificationRef=digest({sourceRef,callerSourceRef,scopeRef,semanticRef,front,caller,priorCollect:D.collect.qualificationRef});
 need(sourceRef===D.collect.sourceRef,'RAII_RELEASE_COLLECT_SOURCE_ID');
 const epochRef=digest({scopeRef,pattern:'one fixture lifetime, not physical generation ID'}),ownerRef=digest({scopeRef,epochRef,pattern:'same live owner reference in all qualified ports'}),
  releaseActorRef=digest({scopeRef,ownerRef,role:'serial fixture driver reset of one live optional slot'}),collectActorRef=digest({scopeRef,ownerRef,role:'same fixture owner control collector'}),
  releaseActionRef=digest({sourceRef,callerSourceRef,qualificationRef,scopeRef,releaseActorRef,action:'release:i'}),
  collectActionRef=digest({sourceRef,qualificationRef,scopeRef,collectActorRef,action:'collectRetired'}),
  joinRef=digest({scopeRef,ownerRef,epochRef,releaseActionRef,collectActionRef,kind:'SAME_FIXED_OWNER_FULL_PROJECTED_RESET_TO_COLLECT_ENTRY_NO_INTERFERENCE'});
 const loc={readers:digest({scopeRef,ownerRef,sourceField:front.anchors.field_readers_.ref}),retired:digest({scopeRef,ownerRef,sourceField:front.anchors.field_retired_.ref}),
  slots:[0,1].map(i=>digest({scopeRef,ownerRef,callerField:caller.anchors.slots.ref,slot:i}))};
 need(new Set([loc.readers,loc.retired,...loc.slots]).size===4,'RAII_RELEASE_DISTINCT_LOCATIONS');
 const states=D.graph.full.states;need(states.length===252&&D.graph.full.initial===0&&new Set(states.map(key)).size===states.length&&states.every(valid)&&
  same(states[0],{fuel:3,current:'N',callback:'N',retired:[],readers:0,slots:['X','X']}),'RAII_RELEASE_FIXED_CARRIER');
 const carrier=states.map((s,i)=>({oldStateIndex:i,stateRef:digest({scopeRef,ownerRef,epochRef,state:s}),state:s})),by=new Map(carrier.map(x=>[key(x.state),x]));
 const target=s=>{const t=by.get(key(s));need(t&&same(t.state,s),'RAII_RELEASE_SOURCE_TRANSITION_NOT_IN_DECLARED_CARRIER');return t;};
 const known=[],open=[],counts={releaseBySlot:[0,0],disabledBySlot:[0,0],n1empty:0,n1nonempty:0,n2empty:0,n2nonempty:0,collectTrue:0,collectFalse:0,nullBorrow:0};
 for(const s of carrier)for(const i of [0,1]){
  const before=s.state,offered=before.slots[i]!=='X'&&before.readers===occupied(before)&&before.readers>0,
   offer={kind:'EXACT_DECLARED_FIXTURE_OFFER',offered,selectedEngaged:before.slots[i]!=='X',readerCountMatchesOccupied:before.readers===occupied(before),readerCountPositive:before.readers>0,
   meaning:'fixture guard, not actual destructor/rejection behavior'},point={scopeRef,sourceRef,callerSourceRef,semanticRef,qualificationRef,ownerRef,epochRef,actorRef:releaseActorRef,actionRef:releaseActionRef,
   stateRef:s.stateRef,oldStateIndex:s.oldStateIndex,params:{slot:i},offer,entry:{kind:'FIXTURE_SLOT_RESET_ENTRY',clock:req.clock}},pointRef=digest(point);
  if(!offered){
   need(before.slots[i]==='X','RAII_RELEASE_FIXED_OFFER_INVARIANT');counts.disabledBySlot[i]++;open.push({...point,pointRef,status:'OPEN_OUTSIDE_DECLARED_FIXTURE_ACTION_DOMAIN',reason:'slot absent; underlying optional/throw behavior not qualified',
    after:null,outcome:null,exit:null,journal:null,completedClock:null,Rminus:[],Rplus:{kind:'OPEN',carrierClosed:false},actualRuntime:'UNKNOWN'});continue;
  }
  // Source rule, independent of old graph edge table and native observations.
  const n=before.readers,b=before.retired.length>0;need(n===occupied(before)&&n>=1&&n<=2&&before.slots[i]!=='X','RAII_RELEASE_LIVE_OCCURRENCE_AND_NO_UNDERFLOW');
  const after=structuredClone(before);after.readers=n-1;after.slots[i]='X';need(valid(after)&&
   same([after.fuel,after.current,after.callback,after.retired,after.slots[1-i]],[before.fuel,before.current,before.callback,before.retired,before.slots[1-i]]),
  'RAII_RELEASE_FULL_FRAME');const middle=target(after);
  const occurrenceRef=digest({scopeRef,ownerRef,epochRef,pointRef,slot:i,kind:'symbolic selected live Read occurrence at this hypothetical entry; not physical event ID'});
  const outRelease={kind:'VOID_COMPLETION',type:'void',oldFixtureMarker:null},exitRelease={kind:'RESET_COMPLETED_TO_FIXTURE_CALLER',completedBoundary:true,clockConsumption:1};
  const releaseJournal=[{kind:'CALLER_GUARD',anchor:caller.anchors.guard.ref,locationRef:loc.slots[i],slot:i,engaged:true,occurrenceRef},
   {kind:'ATOMIC_RMW',operation:'fetch_sub',order:'SeqCst',anchor:front.anchors.releaseRMW.ref,locationRef:loc.readers,old:n,new:n-1,argument:1,oldValueDiscarded:true,occurrenceRef},
   {kind:'RESET_COMPLETION',anchor:caller.anchors.reset.ref,locationRef:loc.slots[i],slot:i,engagedBefore:true,engagedAfter:false,
    occurrenceRef,meaning:'caller post-state observation after the contained destructor, not a claim about internal optional disengage ordering'}];
  const e={...point,pointRef,occurrenceRef,afterStateRef:middle.stateRef,outcome:outRelease,exit:exitRelease,journal:releaseJournal,frame:'preserve fuel/current/callback/ordered retired/other slot'};
  const relationRef=digest(e);
  const release={...e,relationRef,Rminus:[relationRef],Rplus:{kind:'EXACT_ONLY_IN_CONDITIONAL_DECLARED_FIXTURE_POINT',carrierClosed:true,rows:[relationRef]},
   status:'QUALIFIED_CONDITIONAL_EXACT',completedClock:1,actualRuntime:'UNKNOWN'};
  // Exact same stateful seam. Reuse prior scalar collect row, and independently
  // lift ordered vector clear and full frame under this new explicit contract.
  const p=verifyCollectProjection(D.collect,front.collect,after),end=structuredClone(after);
  if(after.readers===0)end.retired=[];const final=target(end),value=end.retired.length===0;
  need(valid(end)&&same(p.after,{readerCount:end.readers,retiredNonempty:end.retired.length>0})&&p.outcome.value===value&&
   same([end.fuel,end.current,end.callback,end.readers,end.slots],[after.fuel,after.current,after.callback,after.readers,after.slots])&&value===(!b||n===1)&&
   (end.retired.length>0)===(b&&n>1),'RAII_RELEASE_COLLECT_LIFT_OR_FRAME');
  const collectEntry={scopeRef,sourceRef,semanticRef,qualificationRef,ownerRef,epochRef,actorRef:collectActorRef,actionRef:collectActionRef,stateRef:middle.stateRef,entry:{kind:'COLLECT_METHOD_ENTRY',clock:req.clock}};
  const collectPointRef=digest(collectEntry),journal=[{kind:'READ',operation:'atomic load',order:'SeqCst',anchor:front.collect.anchors.guard.ref,locationRef:loc.readers,observed:after.readers}];
  if(after.readers===0)journal.push({kind:'WRITE',operation:'vector clear',order:'serial source order',anchor:front.collect.anchors.clear.ref,locationRef:loc.retired,before:after.retired,after:[]});
  journal.push({kind:'READ',operation:'vector empty',order:'serial source order',anchor:front.collect.anchors.return.ref,locationRef:loc.retired,observedNonempty:end.retired.length>0},
   {kind:'EXIT',anchor:front.collect.anchors.return.ref,value});
  const ce={...collectEntry,pointRef:collectPointRef,afterStateRef:final.stateRef,priorCollectScopeRef:p.scopeRef,priorCollectRelationRef:p.relationRef,
   priorMeaning:'same old projected input/output cell under retained fixture, not old invocation or composition promotion',outcome:{kind:'RETURN',type:'bool',value},
   exit:{kind:'RETURN_TO_CALLER',completedBoundary:true,clockConsumption:1},journal,frame:'preserve fuel/current/callback/readers/both slots; only vector clear when count zero'};
  const cr=digest(ce),collect={...ce,relationRef:cr,Rminus:[cr],Rplus:{kind:'EXACT_ONLY_IN_CONDITIONAL_DECLARED_FIXTURE_POINT',carrierClosed:true,rows:[cr]},status:'QUALIFIED_CONDITIONAL_EXACT',completedClock:1,actualRuntime:'UNKNOWN'};
  need(release.afterStateRef===collect.stateRef&&release.ownerRef===collect.ownerRef&&release.epochRef===collect.epochRef&&release.scopeRef===collect.scopeRef,
   'RAII_RELEASE_TYPED_SEAM');const bridge={joinRef,ownerRef,epochRef,scopeRef,intermediateStateRef:middle.stateRef,releaseRelationRef:relationRef,collectRelationRef:cr,
   condition:'complete reset then same owner collect entry in serial fixture; no external interference; exact full state seam',completedClock:2};
  known.push({release,collect,bridge,jointRelationRef:digest(bridge)});
  counts.releaseBySlot[i]++;counts['n'+n+(b?'nonempty':'empty')]++;if(before.slots[i]==='N')counts.nullBorrow++;counts[value?'collectTrue':'collectFalse']++;
 }
 need(known.length===352&&open.length===152&&counts.releaseBySlot[0]===176&&counts.releaseBySlot[1]===176,'RAII_RELEASE_DECLARED_ROSTER');
 // Coverage only of the declared complete-action roster; no disabled point is
 // fabricated as an actual reject or harmless no-op, and all other states OPEN.
 const unique=new Set([...known.map(r=>r.release.pointRef),...open.map(r=>r.pointRef)]);need(unique.size===504,'RAII_RELEASE_POINT_COVERAGE');
 return {format:'sbs.raii-release-source-qualified-frame/1',scope,scopeRef,sourceRef,callerSourceRef,semanticRef,qualificationRef,ownerRef,epochRef,releaseActionRef,collectActionRef,
  locations:loc,joinRef,carrier,sourceRoster:{kind:'EXACT_CONDITIONAL_DECLARED_ENGAGED_RESET_POINTS_AND_SAME_OWNER_COLLECT',declaredPoints:504,qualifiedCompleteReleasePoints:352,
   openOutsideActionDomain:152,offerAuthority:'EXACT_DECLARED_GUARD_IN_FIXED_CARRIER; SEMANTICS_OF_DISABLED_RESET/THROW_OPEN',selectedFixtureGuard:'i=0 or1; selected engaged slot; n=occupied and n>0; fixed live same owner/epoch'},known,open,counts,
  composition:'QUALIFIED_ONLY_NEW_SERIAL_SAME_OWNER_FULL_PROJECTED_RESET_TO_COLLECT_SCOPE',priorCollectComposition:D.collect.composition,
  theorem:{releaseRetiredUnchanged:true,releaseReaderCount:'n−1',collectRetiredNonempty:'b AND n>1',collectReturn:'NOT b OR n=1',clock:2},
  outsideCarrier:'OPEN_NOT_A_SOURCE_REJECT',actualRuntime:'UNKNOWN',mayPromoteLive:false,policyFiltered:false,newActualSourceRows:0};
}

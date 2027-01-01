import {digest,same,need} from '../qualified_cut/admission.mjs';
import {step,initial} from './model.mjs';
import {verify} from './lift.mjs';

const copy=x=>JSON.parse(JSON.stringify(x));
function byFrom(g){const by=new Map(g.states.map(s=>[s.id,[]]));for(const e of g.edges)by.get(e.from).push(e);return by;}
function prefixes(g){
 const out=byFrom(g),memo=new Map(),active=new Set();
 function work(id){
  if(memo.has(id))return memo.get(id);
  need(!active.has(id),'WEAK_DIRECT_REFERENCE_CYCLE');active.add(id);
  const set=new Set(['[]']);
  for(const e of out.get(id))for(const suffix of work(e.to)){
   const w=JSON.parse(suffix);if(e.label!==null)w.unshift(e.label);
   set.add(JSON.stringify(w));need(set.size<=512,'WEAK_DIRECT_WORD_BUDGET');
  }
  active.delete(id);memo.set(id,set);return set;
 }
 for(const s of g.states)work(s.id);
 return memo;
}
function maxOwnSteps(g){
 const out=byFrom(g),memo=new Map(),active=new Set();
 function work(s){if(memo.has(s))return memo.get(s);need(!active.has(s),'WEAK_DIRECT_REFERENCE_CYCLE');active.add(s);
  const n=Math.max(0,...out.get(s).map(e=>1+work(e.to)));active.delete(s);memo.set(s,n);return n;}
 return work(g.initial);
}
export function languageReference(fine,macro,map){
 const a=prefixes(fine),b=prefixes(macro);
 for(const [s,words] of a)need(same([...words].sort(),[...b.get(map[s])].sort()),'WEAK_DIRECT_WORD_LANGUAGE');
 const words=a.get(fine.initial).size,own=maxOwnSteps(fine);
 need(words===65&&own===6,'WEAK_REFERENCE_EXPECTED');
 return {checkedFibers:a.size,initialDistinctVisiblePrefixes:words,maxDeclaredOwnCASSteps:own,notActualWallTimeOrMethodCompletion:true};
}
const MON=[false,true].flatMap(seen=>[false,true].map(bad=>[seen,bad]));
function stronger(event,q){
 let [seen,bad]=q;
 if(event.actor==='claim0'&&event.result==='observed_cancelled')seen=true;
 if(event.result==='Cancelled'&&!seen)bad=true;
 return [seen,bad];
}
function trace(d,actors){
 let s=initial(d);const visible=[],events=[];
 for(const actor of actors){
  const e=step(d,s,actor);events.push(e.event);if(e.label!==null)visible.push(e.label);s=e.target;
 }
 const transfer=MON.map(q=>events.reduce((x,e)=>stronger(e,x),q));return {visible,events,transfer,terminal:s,fromFreshResidual:transfer[0]};
}
function refusal(f,reason){
 let rejected=false;try{f();}catch(e){need(String(e.message).includes(reason),'WEAK_WRONG_REFUSAL '+e.message);rejected=true;}
 need(rejected,'WEAK_NEGATIVE_ACCEPTED '+reason);return true;
}
export function controls(d,fine,macro,map,proof){
 // Same selected word despite interposed terminal CAS and different first-C
 // read. A prior token is still owned by claim0 while claim1 wins.
 const a=trace(d,['gate0','claim0','claim1','claim1','claim0']),
       b=trace(d,['gate0','claim1','claim1','claim0']);
 need(same(a.visible,b.visible)&&a.events.length===5&&b.events.length===4&&!same(a.fromFreshResidual,b.fromFreshResidual)&&
      a.events.at(-1).action==='claim2'&&b.events.at(-1).action==='claim1'&&a.events.at(-1).pre===2,'WEAK_STRONG_OBSERVER_WITNESS');
 const hidden=a.events[1],strongerHidden=MON.map(q=>stronger(hidden,q));need(!same(MON,strongerHidden),'WEAK_STRONG_MONITOR_DISTINGUISHES');
 const base=step(d,step(d,initial(d),'gate0').target,'claim0').target;
 const other=step(d,step(d,base,'claim1').target,'claim1'),own=step(d,other.target,'claim0');
 need(same(base.claims[0].prior,other.target.claims[0].prior)&&other.target.lifecycle===2&&own.target.claims[0].prior===null
      &&own.event.action==='claim2'&&own.event.result==='TerminalAlreadyClaimed','WEAK_INTERPOSED_PRIOR_IDENTITY');
 const interference={prior:base.claims[0].prior,afterInterposedTerminal:other.target.claims[0].prior,
      interposedRow:other.event.rowRef,consumerRow:own.event.rowRef,consumedAtOwnExit:true};
 const p=[['alpha',0,'inv0',1],['beta',0,'inv1',1]],q=[['alpha',0,'inv1',1],['beta',0,'inv0',1]];
 const scalarMatches=p.reduce((n,x)=>n+q.filter(y=>x[3]===y[3]).length,0),
       fullMatches=p.reduce((n,x)=>n+q.filter(y=>same(x,y)).length,0);
 need(scalarMatches===4&&fullMatches===0,'WEAK_SCALAR_JOIN');
 const bad=copy(base);bad.claims[0].prior.invocation='claim1';
 const stale=copy(base);stale.claims[0].prior.lineageOccurrence='different lineage';
 const foreign=copy(base);foreign.claims[0].prior.resourceOccurrence='different allocation';
 const missing=copy(base);missing.claims[0].prior=null;
 const regressed=copy(base);regressed.lifecycle=0;
 const spent=step(d,base,'claim0').target;
 const negative={wrongInvocation:refusal(()=>step(d,bad,'claim0'),'WEAK_PRIOR_TOKEN'),
   staleEpoch:refusal(()=>step(d,stale,'claim0'),'WEAK_PRIOR_TOKEN'),differentAllocation:refusal(()=>step(d,foreign,'claim0'),'WEAK_PRIOR_TOKEN'),
   missingToken:refusal(()=>step(d,missing,'claim0'),'WEAK_PRIOR_TOKEN'),unqualifiedRegression:refusal(()=>step(d,regressed,'claim0'),'WEAK_PRIOR_TOKEN'),
   consumedTokenReplay:refusal(()=>step(d,spent,'claim0'),'WEAK_INVOCATION_ALREADY_SELECTED')};
 // Alter the transfer on an incoming residual not currently reached at
 // a hidden edge. Its actual reachable row remains unchanged, but the
 // independently required all-residual neutral map fails.
 const changed=copy(fine),e=changed.edges.find(x=>x.label===null);need(e,'WEAK_EXPECTED_HIDDEN');
 const actual=changed.states.find(s=>s.id===e.from).view.monitor;
 const j=changed.monitorDomain.findIndex(q=>!same(q,actual));e.transfer[j]=(j+1)%changed.monitorDomain.length;
 const badProof={...proof,fineRef:digest(changed)};
 negative.hiddenNonneutralAtOtherResidual=refusal(()=>verify(d.scope,changed,macro,map,badProof),'WEAK_HIDDEN_MONITOR_NOT_NEUTRAL');
 const missingLift={...proof,lifts:proof.lifts.slice(1)};
 negative.missingFiberLift=refusal(()=>verify(d.scope,fine,macro,map,missingLift),'WEAK_LIFT_COVERAGE');
 const stuck=copy(fine);stuck.edges=stuck.edges.filter(x=>x.from!==stuck.initial);
 negative.pendingDeadlock=refusal(()=>verify(d.scope,stuck,macro,map,{...proof,fineRef:digest(stuck)}),'WEAK_PENDING_NONEMPTY');
 const wrongOwner=copy(macro);wrongOwner.edges[0].owner='USER_CONTROL';
 negative.ownershipChange=refusal(()=>verify(d.scope,fine,wrongOwner,map,{...proof,macroRef:digest(wrongOwner)}),'WEAK_EDGE_SHAPE_OR_OWNERSHIP');
 negative.strategyRequest=refusal(()=>verify({...d.scope,requestKind:'CONTROL_STRATEGY'},fine,macro,map,proof),'WEAK_STRATEGY_OR_AUTHORITY_NOT_PROVED');
 const wrongClock=copy(macro);wrongClock.clockKind='SERIAL_METHOD_COMPLETION';
 negative.completedMethodClock=refusal(()=>verify(d.scope,fine,wrongClock,map,{...proof,macroRef:digest(wrongClock)}),'WEAK_GRAPH_SCOPE');
 need(d.gaps.lookup.Rplus.kind==='OPEN'&&d.gaps['cancel-tail'].Rplus.kind==='OPEN'&&
      d.gaps.lookup.completedMethodWitnessLower.length===0&&d.gaps['cancel-tail'].actualMethodCompletion==='UNKNOWN','WEAK_OPEN_FRONTIER');
 // Synthetic alternatives illustrate information loss, never factually
 // claim the real source permits these continuations.
 const openAlternatives=[['won-prefix','deliver','return'],['won-prefix','return'],['won-prefix','diverge']];
 return {negative,interference,identityMismatch:{scalarMatches,fullMatches},negativeObserver:{sameVisibleWord:a.visible,first:a,second:b,strongerHiddenTransfer:strongerHidden,distinguishingIncomingResidual:[false,false]},
         openPrefixInformationControl:{syntheticOnly:true,alternatives:openAlternatives,actualCompletion:'UNKNOWN'},
         incompatibleCrossClock:d.incompatibleWave};
}

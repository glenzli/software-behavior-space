// Exact two-claim/two-gate conditional protocol materialized from Stage42 rows.
import {digest,same,need} from '../qualified_cut/admission.mjs';

export const DOMAIN=[0,1,2].flatMap(c=>[false,true].map(b=>[c,b]));
export const OWNER='DECLARED_MODEL_ENVIRONMENT_SELECTED_PHASE';
const copy=x=>JSON.parse(JSON.stringify(x));
const indexOf=(q,domain=DOMAIN)=>{const i=domain.findIndex(v=>same(v,q));need(i>=0,'WEAK_MONITOR_DOMAIN');return i;};
export function creditTransfer(row){
 // Evaluate the ordered, already qualified CAS journal. A failed read
 // or exit contributes no terminal credit; only the terminal RMW does.
 const charges=row.journal.map(e=>Number(e.access==='RMW'&&e.after===2&&row.action!=='cancel-gate'));
 need(charges.reduce((a,b)=>a+b,0)===row.increment,'WEAK_MONITOR_JOURNAL_CREDIT');
 return DOMAIN.map(([count,sticky])=>{
  let c=count,b=sticky;
  for(const inc of charges){c=Math.min(2,c+inc);b=b||(inc>0&&c===2);}
  return indexOf([c,b]);
 });
}
function phaseRank(s){return s.claims.reduce((n,x)=>n+(x.phase==='FIRST'?2:x.phase==='SECOND'?1:0),0)+s.gates.filter(v=>!v.selected).length;}
function pending(s){return s.claims.some(c=>c.phase!=='SELECTED')||s.gates.some(g=>!g.selected);}
export function token(d,i){
 return {sourceRef:d.scope.sourceRef,scopeRef:d.scope.scopeRef,locationRef:d.scope.locationRef,
    resourceOccurrence:d.scope.resourceOccurrence,lineageOccurrence:d.scope.lineageOccurrence,
    invocation:'claim'+i,occurrence:'claim'+i+':only-claim1-exit',
    priorAction:'claim1',priorRowRef:d.rows['claim1:1'].rowRef,priorResult:'observed_cancelled',priorLifecycle:1};
}
export function initial(d){
 return {lifecycle:0,claims:Array.from({length:d.scope.nClaims},(_,i)=>({id:'claim'+i,phase:'FIRST',prior:null})),
         gates:Array.from({length:d.scope.nGates},(_,i)=>({id:'gate'+i,selected:false})),monitor:[0,false]};
}
export function validate(d,s){
 need(Number.isInteger(s.lifecycle)&&s.lifecycle>=0&&s.lifecycle<=2&&s.claims.length===d.scope.nClaims&&s.gates.length===d.scope.nGates,'WEAK_STATE_CARRIER');
 need(s.monitor[0]+Number(s.lifecycle!==2)===1&&s.monitor[1]===false,'WEAK_CREDIT_INVARIANT');
 for(const [i,c] of s.claims.entries()){
  need(c.id==='claim'+i&&['FIRST','SECOND','SELECTED'].includes(c.phase),'WEAK_INVOCATION_OCCURRENCE');
  if(c.phase==='SECOND')need(s.lifecycle!==0&&same(c.prior,token(d,i)),'WEAK_PRIOR_TOKEN_OR_INTERFERENCE');
  else need(c.prior===null,'WEAK_PRIOR_CONSUMPTION');
 }
 for(const [i,g] of s.gates.entries())need(g.id==='gate'+i&&typeof g.selected==='boolean','WEAK_GATE_OCCURRENCE');
}
export function project(d,s){
 return {resource:d.scope.resourceOccurrence,epoch:d.scope.lineageOccurrence,lifecycle:s.lifecycle,
   claims:s.claims.map(c=>({id:c.id,pending:c.phase!=='SELECTED'})),
   gates:copy(s.gates),monitor:copy(s.monitor)};
}
const terminal=v=>v.claims.every(c=>!c.pending)&&v.gates.every(g=>g.selected);
const label=(actor,r)=>[actor,r.result,r.post,r.exit];
function event(actor,r){return {actor,action:r.action,pre:r.pre,post:r.post,result:r.result,exit:r.exit,rowRef:r.rowRef,journalRef:r.journalRef};}
export function step(d,s,actor){
 validate(d,s);const t=copy(s),c=t.claims.find(z=>z.id===actor),g=t.gates.find(z=>z.id===actor);
 let a;
 if(c){
  need(c.phase!=='SELECTED','WEAK_INVOCATION_ALREADY_SELECTED');
  a=c.phase==='FIRST'?'claim1':'claim2';
  if(a==='claim2')need(same(c.prior,token(d,t.claims.indexOf(c)))&&[1,2].includes(s.lifecycle),'WEAK_PRIOR_TOKEN_REQUIRED');
 }else{
  need(g&&!g.selected,'WEAK_GATE_ALREADY_SELECTED');a='cancel-gate';
 }
 const row=d.rows[a+':'+s.lifecycle];need(row,'WEAK_UNQUALIFIED_SOURCE_EDGE');
 t.lifecycle=row.post;const transfer=creditTransfer(row);t.monitor=copy(DOMAIN[transfer[indexOf(s.monitor)]]);
 if(c){
  if(row.exit==='CONTROL_CONTINUATION'){
   need(a==='claim1'&&row.result==='observed_cancelled'&&c.prior===null,'WEAK_PRIOR_CREATION');
   c.phase='SECOND';c.prior=token(d,t.claims.indexOf(c));
  }else{c.phase='SELECTED';c.prior=null;}
 }else g.selected=true;
 // Foreign pending invocations retain their own phase and token; interposed
 // source CAS effects never reset or change resource/epoch, and are monotone.
 for(let i=0;i<t.claims.length;i++)if(t.claims[i].id!==actor)need(same(s.claims[i],t.claims[i]),'WEAK_INTERFERENCE_TOKEN_FRAME');
 validate(d,t);need(phaseRank(t)<phaseRank(s),'WEAK_LOCAL_OWN_STEP_RANK');
 return {target:t,label:row.exit==='CONTROL_CONTINUATION'?null:label(actor,row),transfer,owner:OWNER,actor,
         event:event(actor,row)};
}
function fineNeighbors(d,s){
 return [...s.claims.filter(x=>x.phase!=='SELECTED'),...s.gates.filter(x=>!x.selected)].map(x=>step(d,s,x.id));
}
function macroNeighbors(d,s){
 const out=[];
 for(const [i,c] of s.claims.entries()){
  if(!c.pending)continue;
  // This is the supplied result-level interface, not a search for a
  // quotient. At C, first/second phases require different finite lifts.
  const row=d.rows[(s.lifecycle===1?'claim2':'claim1')+':'+s.lifecycle];
  const t=copy(s),transfer=creditTransfer(row);t.lifecycle=row.post;t.claims[i].pending=false;
  t.monitor=copy(DOMAIN[transfer[indexOf(s.monitor)]]);
  out.push({target:t,label:label(c.id,row),transfer,owner:OWNER,actor:c.id,event:null});
 }
 for(const [i,g] of s.gates.entries()){
  if(g.selected)continue;const row=d.rows['cancel-gate:'+s.lifecycle],t=copy(s),transfer=creditTransfer(row);
  t.lifecycle=row.post;t.gates[i].selected=true;t.monitor=copy(DOMAIN[transfer[indexOf(s.monitor)]]);
  out.push({target:t,label:label(g.id,row),transfer,owner:OWNER,actor:g.id,event:null});
 }
 return out;
}
function graph(d,start,neighbors,view,clock){
 const states=[],edges=[],ids=new Map();
 function add(x){
  const key=digest(x);if(ids.has(key)){const id=ids.get(key);need(same(states[Number(id.slice(1))].data,x),'WEAK_STATE_DIGEST_COLLISION');return id;}
  need(states.length<64,'WEAK_GRAPH_BUDGET');const id='s'+states.length;ids.set(key,id);
  const v=view(x);states.push({id,view:v,localEnd:terminal(v),data:x});return id;
 }
 const initial=add(start);
 for(let n=0;n<states.length;n++){
  const s=states[n];for(const e of neighbors(s.data)){
   need(edges.length<256,'WEAK_EDGE_BUDGET');
   edges.push({id:'e'+edges.length,from:s.id,to:add(e.target),label:e.label,transfer:e.transfer,owner:e.owner,actor:e.actor,event:e.event});
  }
 }
 return {format:'sbs.finite-weak-cut/1',scopeRef:digest(d.scope),clockKind:clock,owner:OWNER,initial,states,edges,monitorDomain:DOMAIN};
}
export function materialize(d){
 const a=initial(d);
 const fine=graph(d,a,s=>fineNeighbors(d,s),s=>project(d,s),'ATOMIC_MICROSTEP');
 const macro=graph(d,project(d,a),s=>macroNeighbors(d,s),s=>s,'LOCAL_SELECTED_RESULT');
 need(fine.states.length===d.oldGraph.reachableStates&&fine.edges.length===d.oldGraph.edges&&macro.states.length===16&&macro.edges.length===32,
      'WEAK_FIXED_GRAPH_SCOPE');
 const by=new Map(macro.states.map(s=>[digest(s.view),s.id]));
 const mapping=Object.fromEntries(fine.states.map(s=>[s.id,by.get(digest(s.view))]));
 need(Object.values(mapping).every(v=>typeof v==='string'),'WEAK_PROJECTED_COVERAGE');
 return {fine,macro,mapping};
}

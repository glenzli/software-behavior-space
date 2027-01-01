// Sharp declared finite example. Analytic lower, supplied timed-code upper.
import {canonical,digest,need,eq} from './admission.mjs';
import {compile} from './model.mjs';
import {fixedSchedules} from './fixed.mjs';
const key=canonical;
export function fixture(n){
 need(Number.isInteger(n)&&n>=3&&n<=6,'SAMPLING_MODE_BOUND');
 const H=n+1,initial=[0,-1,-1],states=[],rows=[],todo=[initial],seen=new Set([key(initial)]);
 for(const u of todo){
  const [t,j,b]=u,q=t===1?['mode',j]:t===j+1&&t>=2?['bit',b]:['X'];
  states.push({id:u,time:t,q,y:b,evidence:digest({declared:n,u})});
  const next=t===H?[]:t===0?Array.from({length:n},(_,i)=>['choose:'+(i+1),[1,i+1,-1]]):
   t===j?[['bit:0',[t+1,j,0]],['bit:1',[t+1,j,1]]]:[['wait',[t+1,j,b]]];
  for(const [action,v] of next){rows.push({from:u,to:v,action,evidence:digest({declared:n,u,action,v})});
   if(!seen.has(key(v))){seen.add(key(v));todo.push(v);}
  }
 }
 return {states,rows,initial:[initial],scope:{authority:'DECLARED_SYNTHETIC_ONLY',carrierClosed:true,mayPromoteLive:false,observed:'ANALYSIS_ONLY',
  outputQualification:'ALL_REQUESTED_LABELS_KNOWN_ON_ADMITTED_DOMAIN',clock:'one declared primitive environment tick',
  tick:'ONE_RELIABLE_PRIMITIVE_ADMITTED_COMMAND_BOUNDARY_INCLUDING_NOOP',
  qDelivery:'PAID_Q_AT_CURRENT_BOUNDARY_ONLY_IF_READ_CHOSEN_BEFORE_VALUE',actionAndReturn:'HIDDEN',
  observerMayChooseOrBlockBaseAction:false,freeQ:false,price:{skip:0,read:1,unit:'ILLUSTRATIVE_READ_COUNT'},
  actualReadAuthority:'UNKNOWN',memoryBound:'UNRESTRICTED_AUXILIARY_BELIEF_FOR_MINIMAX'}};
}
function sig(u){const [t,j,b]=u;return t===0?['boot']:b>=0?['done',b]:['pending',j];}
export function verifyTradeoff(n){
 const M=fixture(n),H=n+1,g=compile(M,M.states.map(s=>s.id),H),
  schedules=fixedSchedules(g,'terminal');
 need(schedules.minimumWorstReads===n,'SAMPLING_MODE_FIXED');
 // Produce all legal complete mode/bit words and validate exposure precisely.
 // This is a linear-size data family (2*n), not a general policy search.
 const traces=new Map(),queue=[{state:0,states:[0]}];
 for(const p of queue){
  const u=g.S[p.state].id;
  if(u[0]===H){
   const [t,j,b]=u,k=key([j,b]);need(!traces.has(k),'SAMPLING_MODE_DUPLICATE_WORD');
   const q=p.states.map(i=>g.S[i].q);need(q.length===H+1&&eq(q[1],['mode',j])&&eq(q[j+1],['bit',b])&&
    q.every((v,t)=>t===1||t===j+1||eq(v,['X'])),'SAMPLING_MODE_EXPOSURE');
   traces.set(k,{mode:j,bit:b,qs:q,terminalOutput:g.S[p.state].y});
  }else for(const e of g.edges[p.state])queue.push({state:e.to,states:[...p.states,e.to]});
 }
 need(traces.size===2*n,'SAMPLING_MODE_TRACE_COVERAGE');
 for(let j=1;j<=n;j++){
  const a=traces.get(key([j,0])),b=traces.get(key([j,1]));need(a&&b&&a.terminalOutput===0&&b.terminalOutput===1&&
   a.qs.every((v,t)=>t===j+1||eq(v,b.qs[t])),'SAMPLING_MODE_HIDDEN_BIT');
 }
 // At tick2, finished mode1 -> two distinct retained outputs; all other
 // pending modes -> distinct required future read times. No future observation
 // occurs except paid reads and free clock. With budget2, mode1 cannot afford a
 // third read; pending modes cannot skip their unique windows. See theorem docs.
 const signatureLayers=[];
 for(let t=0;t<=H;t++){
  const layer=M.states.filter(s=>s.time===t).map(s=>sig(s.id)),unique=new Map(layer.map(x=>[key(x),x]));
  const values=[...unique.values()].sort((a,b)=>key(a).localeCompare(key(b)));
  signatureLayers.push(values);
 }
 const critical=signatureLayers[2];need(critical.length===n+1&&critical.filter(x=>x[0]==='done').length===2&&
   critical.filter(x=>x[0]==='pending').length===n-1,'SAMPLING_MODE_CRITICAL_LAYER');
 const code=(t,s)=>signatureLayers[t].findIndex(x=>eq(x,s)),K=Math.max(...signatureLayers.map(x=>x.length));need(K===n+1,'SAMPLING_MODE_MEMORY_UPPER');
 const start=0,pending=[{s:start,m:code(0,['boot']),cost:0}],seen=new Set([key(pending[0])]);
 const choices=new Map(),updates=new Map();let checks=0,worst=0,terminal=0;
 // Timed register functions read the old code and free clock, and on a paid
 // read only the returned q. The checker separately uses hidden state.
 for(const x of pending){
  const u=g.S[x.s],t=u.time,s=signatureLayers[t][x.m];need(s,'SAMPLING_MODE_CODE');
  if(t===H){need(s[0]==='done'&&s[1]===u.y,'SAMPLING_MODE_OUTPUT');worst=Math.max(worst,x.cost);terminal++;continue;}
  const tick=t+1,read=s[0]==='boot'||s[0]==='pending'&&s[1]+1===tick;
  const k=key([tick,x.m]);if(choices.has(k))need(choices.get(k)===read,'SAMPLING_MODE_HIDDEN_CHOICE');choices.set(k,read);
  for(const e of g.edges[x.s]){
   const v=g.S[e.to],observed=read?v.q:null;
   let next=s;
   if(read){
    if(s[0]==='boot'){need(observed[0]==='mode','SAMPLING_MODE_BOOT_READ');next=['pending',observed[1]];}
    else {need(observed[0]==='bit','SAMPLING_MODE_WINDOW_READ');next=['done',observed[1]];}
   }
   const m=code(tick,next),d=x.cost+Number(read);need(m>=0&&eq(signatureLayers[tick][m],sig(v.id))&&d<=2,'SAMPLING_MODE_UPDATE_OR_BUDGET');
   const uk=key([tick,x.m,read,observed]);if(updates.has(uk))need(updates.get(uk)===m,'SAMPLING_MODE_HIDDEN_UPDATE');updates.set(uk,m);
   checks++;const p={s:e.to,m,cost:d},pk=key(p);if(!seen.has(pk)){seen.add(pk);pending.push(p);}
  }
 }
 need(worst===2&&terminal===2*n,'SAMPLING_MODE_ATTAINED_UPPER');
 return {n,H,sourceStates:M.states.length,qualifiedWords:traces.size,fixed:schedules,
  minimumAdaptiveReads:2,readLowerReason:'a single read has predetermined time before any information; fixed min n>1',
  minimumRegisterValuesAtBudget2:K,criticalLayer:2,criticalSignatures:critical,
  memoryLowerReason:'read mode at tick1 forced; distinct future pending windows and two finished bits pairwise incompatible at tick2 under budget2',
  upperClosure:{checkedTransitions:checks,productStates:pending.length,choiceRows:choices.size,updateRows:updates.size,attainedWorst:worst,terminal},
  traceRef:digest([...traces.values()]),clockFree:true,freeQOrTranscript:false,freeAccumulatedPrice:false,terminalResultRetention:'NO_FREE_EXTERNAL_OUTPUT_CACHE',liveRuntime:'UNKNOWN'};
}

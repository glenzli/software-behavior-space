// Source admission and monitor lift; Astra provides tables, never source transitions.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {admitted as sourceAdmission,sha,digest,canonical,need,eq} from '../persistent_observer/admission.mjs';
export {sha,digest,canonical,need,eq};
export const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
const ARCH='experiments/adaptive-sampling/archive/astra-tables.json.gz';
const PRIOR='experiments/persistent-observer/receipts/proof.json';
const RAW='72b7a0108bdfdc4a31e9ecf4ae19de4a6242a1b664a5e6e2ed131ba050625204';
export const PINS={
 [ARCH]:'84984d94d42775d398a12d92c3c1abc7bf78717b887226c8a7aa08edbdbd166d',
 [PRIOR]:'66c6f49d8321726c9a1996913329e1366cb239dd45984ed64b1dc9592aaab280',
 'src/persistent_observer/admission.mjs':'6f327b910b0dc6dc07d4e4af3336512ab6128864e83077a5757a3b35bb4acab7',
 'src/incoming_window/admission.mjs':'9eedbca9b3e5e18348f901238c75f7236e94f48564480376014c4aa8476409ac',
 'src/incoming_window/storybook.py':'b20a9e668331956382f37b58345390078750f406c9f0e7a9a0012f3e6efc0409',
 'experiments/incoming-window/receipts/proof.json':'640f6b52a39977827e9635d8f57bd655f78d60aa8322a37182bdb4223413c636',
};
const key=canonical;
function bytes(p){const b=readFileSync(join(ROOT,p));need(sha(b)===PINS[p],'SAMPLING_SOURCE_OR_TOOL_DRIFT: '+p);return b;}
function index(s){
 const states=new Map(s.states.map(s=>[key(s.id),s])),rows=new Map(s.states.map(s=>[key(s.id),[]]));
 for(const e of s.rows)rows.get(key(e.from)).push(e);
 return {states,rows};
}
function commonScope(source,prior,lift){
 return {...source.scope,clock:source.scope.clock,priorObserverSeal:prior,monitorLift:lift,
   tick:'ONE_RELIABLE_PRIMITIVE_ADMITTED_COMMAND_BOUNDARY_INCLUDING_NOOP',
   qDelivery:'PAID_Q_AT_CURRENT_BOUNDARY_ONLY_IF_READ_CHOSEN_BEFORE_VALUE',
   actionAndReturn:'HIDDEN',observerMayChooseOrBlockBaseAction:false,freeQ:false,
   price:{skip:0,read:1,unit:'ILLUSTRATIVE_READ_COUNT'},actualReadAuthority:'UNKNOWN',
   memoryBound:'UNRESTRICTED_AUXILIARY_BELIEF_FOR_MINIMAX',carrierClosed:true,mayPromoteLive:false};
}
function plain(source,prior){
 return {states:source.states.map(s=>({id:s.id,q:s.q,y:s.current,time:null,evidence:s.evidence})),
  rows:source.rows.map(e=>({from:e.from,to:e.to,action:e.word[0],evidence:e.evidence})),
  initial:source.initial,scope:commonScope(source,prior,'CURRENT_ENDPOINT')};
}
function lift(source,prior,kind,H,threshold=null){
 const {states,rows}=index(source),start=kind==='event'?[source.initial[0],[]]:[source.initial[0],0,0,0];
 const pending=[start],seen=new Set([key(start)]),S=[],E=[];
 for(const u of pending){
  const s=states.get(key(u[0])),timed=kind!=='event',time=timed?u[1]:null;
  const y=kind==='event'?[s.current,u[1]]:threshold===null?[u[2],u[3]]:u[2]>=threshold;
  S.push({id:u,q:s.q,y,time,evidence:{sourceState:s.evidence,lift:u.slice(1)}});
  if(timed&&time===H)continue; // No artificial end self-loop; terminal clock ends at H.
  for(const e of rows.get(key(s.id))){
   need(Array.isArray(e.event)&&e.event.every(j=>Array.isArray(j)&&j.length===2&&['create','fulfil'].includes(j[0])),'SAMPLING_UNQUALIFIED_JOURNAL');
   const v=kind==='event'?[e.to,e.event]:
    [e.to,time+1,u[2]+e.event.filter(j=>j[0]==='create').length,u[3]+e.event.filter(j=>j[0]==='fulfil').length];
   E.push({from:u,to:v,action:e.word[0],evidence:{sourceEdge:e.evidence,liftedJournal:e.event}});
   const k=key(v);if(!seen.has(k)){seen.add(k);pending.push(v);}
  }
 }
 return {states:S,rows:E,initial:[start],scope:commonScope(source,prior,kind==='event'?'CURRENT_AND_JUST_CONSUMED_EDGE_EVENT':
  threshold===null?'CUMULATIVE_CREATE_AND_FULFIL_COUNTS':{kind:'CUMULATIVE_CREATE_THRESHOLD',threshold})};
}
export function admitted(){
 for(const p of Object.keys(PINS))bytes(p);
 const p=JSON.parse(bytes(PRIOR)),{seal,...body}=p;
 need(seal===digest(body)&&p.liveRuntime==='UNKNOWN'&&p.mayPromoteLive===false&&
  p.result.accepted['wave/qOnly/fullRetiredVector'].minimumAuxiliaryRegisterStates===4&&
  p.result.accepted['storybook/qOnly/both'].minimumAuxiliaryRegisterStates===2,'SAMPLING_PRIOR_OBSERVER');
 const raw=gunzipSync(bytes(ARCH),{maxOutputLength:5*1024*1024});need(sha(raw)===RAW,'SAMPLING_ASTRA_ARCHIVE_DRIFT');
 const tables=JSON.parse(raw),{source}=sourceAdmission(),S=source.storybook,W=source.wave;
 need(['sourceRef','scopeRef','carrierRef','basisRef'].every(k=>S.scope[k]===p.result.accepted['storybook/qOnly/both'].scope[k]&&
  W.scope[k]===p.result.accepted['wave/qOnly/fullRetiredVector'].scope[k]),'SAMPLING_PRIOR_SCOPE_DRIFT');
 const models={'Storybook/current':plain(S,seal),'Storybook/current-and-latest-event':lift(S,seal,'event',8),
  'Wave/retired-vector':plain(W,seal),'Storybook/counts':lift(S,seal,'count',8)};
 for(const threshold of [1,2,3])models['Storybook/create>='+threshold]=lift(S,seal,'count',8,threshold);
 need(models['Storybook/current-and-latest-event'].states.length===13&&
  models['Storybook/counts'].states.length===153,'SAMPLING_LIFT_COVERAGE');
 return {tables,models,source,rawArchiveSHA:RAW};
}

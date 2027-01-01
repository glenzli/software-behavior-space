// Finite support algebra. All environmental edges remain possible; only paid q can partition.
import {canonical,digest,need,eq} from './admission.mjs';
const key=canonical,own=(x,k)=>Object.hasOwn(x,k);
export function* members(B){
 while(B){const low=B&-B;yield low.toString(2).length-1;B^=low;}
}
// At most 512 bits; caching finite supports avoids repeated expansion across receipt rows.
export function compile(model,order,H){
 const {scope,states,rows,initial}=model;
 need(scope?.carrierClosed===true&&scope.mayPromoteLive===false&&scope.observed==='ANALYSIS_ONLY'&&
  scope.outputQualification==='ALL_REQUESTED_LABELS_KNOWN_ON_ADMITTED_DOMAIN'&&
  scope.tick==='ONE_RELIABLE_PRIMITIVE_ADMITTED_COMMAND_BOUNDARY_INCLUDING_NOOP'&&
  scope.qDelivery==='PAID_Q_AT_CURRENT_BOUNDARY_ONLY_IF_READ_CHOSEN_BEFORE_VALUE'&&
  scope.actionAndReturn==='HIDDEN'&&scope.observerMayChooseOrBlockBaseAction===false&&scope.freeQ===false&&
  scope.actualReadAuthority==='UNKNOWN'&&eq(scope.price,{skip:0,read:1,unit:'ILLUSTRATIVE_READ_COUNT'})&&
  typeof scope.clock==='string'&&scope.clock.length>0,'SAMPLING_UNQUALIFIED_SCOPE');
 need(Number.isInteger(H)&&H>=1&&H<=8&&Array.isArray(states)&&states.length>0&&states.length<=512&&
  Array.isArray(order)&&order.length===states.length&&new Set(order.map(key)).size===order.length&&
  Array.isArray(rows)&&rows.length<=32768&&Array.isArray(initial)&&initial.length>0,'SAMPLING_MODEL_LIMIT');
 const raw=new Map(states.map(s=>[key(s.id),s]));
 need(raw.size===states.length&&order.every(s=>raw.has(key(s)))&&states.every(s=>own(s,'q')&&own(s,'y')&&own(s,'time')&&own(s,'evidence')),'SAMPLING_STATE_ORDER');
 const S=order.map(s=>raw.get(key(s))),ids=new Map(order.map((s,i)=>[key(s),i])),edges=S.map(()=>[]),adj=S.map(()=>0n);
 const timed=S.every(s=>Number.isInteger(s.time)&&s.time>=0&&s.time<=H);
 need(timed||S.every(s=>s.time===null),'SAMPLING_MIXED_CLOCK');
 const fromId=id=>{const i=ids.get(key(id));need(i!==undefined,'SAMPLING_UNKNOWN_STATE');return i;};
 const bit=i=>1n<<BigInt(i),full=(1n<<BigInt(S.length))-1n;
 const seen=new Set();
 for(const e of rows){
  const s=fromId(e.from),t=fromId(e.to);
  need(typeof e.action==='string'&&e.action.length>0&&own(e,'evidence')&&(!timed||S[t].time===S[s].time+1),'SAMPLING_EDGE_CLOCK');
  const id=key([s,e.action,t]);need(!seen.has(id),'SAMPLING_DUPLICATE_EDGE');seen.add(id);
  edges[s].push({to:t,action:e.action,evidence:e.evidence});adj[s]|=bit(t);
 }
 need(S.every((s,i)=>timed&&s.time===H?edges[i].length===0:edges[i].length>0),'SAMPLING_EARLY_DEADLOCK');
 const start=initial.reduce((B,s)=>B|bit(fromId(s)),0n);
 need(initial.length===[...members(start)].length&&(!timed||[...members(start)].every(i=>S[i].time===0)),'SAMPLING_INIT');
 const qs=new Map(),ys=new Map();
 for(const [i,s] of S.entries()){
  const q=key(s.q),y=key(s.y);qs.set(q,(qs.get(q)??0n)|bit(i));ys.set(y,(ys.get(y)??0n)|bit(i));
 }
 const pc=new Map(),partc=new Map(),okc=new Map();
 function valid(B){need(typeof B==='bigint'&&B>0n&&(B&full)===B,'SAMPLING_SUPPORT_DOMAIN');return B;}
 function validAt(B,h){valid(B);need(Number.isInteger(h)&&h>=0&&h<=H&&(!timed||[...members(B)].every(i=>S[i].time===H-h)),'SAMPLING_SUPPORT_CLOCK');}
 function post(B){
  valid(B);if(pc.has(B))return pc.get(B);
  let N=0n;for(const i of members(B)){need(adj[i]!==0n,'SAMPLING_NO_SUCCESSOR');N|=adj[i];}
  pc.set(B,N);return N;
 }
 function split(N){
  valid(N);if(!partc.has(N)){const P=[];for(const B of qs.values()){const C=B&N;if(C)P.push(C);}partc.set(N,P);}
  return partc.get(N);
 }
 function ok(B){
  valid(B);if(!okc.has(B)){
   // Direct requested value equality; hidden state or q equality alone is insufficient.
   const first=members(B).next().value;
   okc.set(B,(ys.get(key(S[first].y))&B)===B);
  }
  return okc.get(B);
 }
 function mask(list){
  need(Array.isArray(list)&&list.length>0,'SAMPLING_EMPTY_SUPPORT');
  let B=0n;for(const n of list){const b=bit(fromId(n));need(!(B&b),'SAMPLING_DUPLICATE_SUPPORT');B|=b;}return B;
 }
 function parse(s){need(typeof s==='string'&&/^0x[1-9a-f][0-9a-f]*$/.test(s)&&s.length<=130,'SAMPLING_MASK_FORMAT');return valid(BigInt(s));}
 return {model,S,edges,start,full,H,timed,bit,post,split,ok,mask,parse,validAt,fromId,
  qGroups:qs.size,ref:digest({model,order,H}),work:()=>({uniquePostSupports:pc.size,uniquePartitions:partc.size,uniqueOutputTests:okc.size})};
}
export const demand=(mode,h,read)=>h===1||mode==='online'||(mode==='checkpoint'&&read);
export function choices(g,B,read){const N=g.post(B);return read?g.split(N):[N];}
export const node=(h,B)=>h+':'+B.toString(16);
export const supportNames=(g,B)=>[...members(B)].map(i=>g.S[i].id);

// An arbitrary finite cover, possibly overlapping; directly check every original edge.
import {canonical,need,eq} from './admission.mjs';
import {of,from,pathTo} from './model.mjs';
const key=canonical,exact=(o,fields)=>o&&Object.getPrototypeOf(o)===Object.prototype&&eq(Object.keys(o).sort(),[...fields].sort());
export function verifyCover(g,c){
 need(exact(c,['registerStates','sets','updates','initialization','directConcreteClosureChecks'])&&Number.isInteger(c.registerStates)&&
  c.registerStates>=1&&c.registerStates<=256&&Array.isArray(c.sets)&&Array.isArray(c.updates)&&Array.isArray(c.initialization)&&
  c.sets.length<=65536&&c.updates.length<=131072,'PERSISTENT_COVER_FORMAT');
 const K=c.registerStates,isM=m=>Number.isInteger(m)&&m>=0&&m<K,U=new Map(),D=new Map(),I=new Map();
 let memberships=0;
 for(const r of c.sets){
  need(exact(r,['q','m','concrete','readout'])&&isM(r.m)&&Array.isArray(r.concrete)&&r.concrete.length>0&&
   new Set(r.concrete.map(key)).size===r.concrete.length,'PERSISTENT_COVER_MEMBER');
  const k=key([r.q,r.m]);need(!U.has(k),'PERSISTENT_DUPLICATE_COVER_SET');
  const S=new Set(r.concrete.map(key));memberships+=S.size;
  need(memberships<=131072,'PERSISTENT_MEMBERSHIP_LIMIT');
  for(const id of r.concrete){
   const s=of(g,id);need(s&&eq(s.q,r.q)&&eq(s.current,r.readout),'PERSISTENT_INHOMOGENEOUS_COVER');
  }
  U.set(k,{r,S});
 }
 for(const d of c.updates){
  need(exact(d,['q','m','visible','nextM','event'])&&isM(d.m)&&isM(d.nextM)&&Array.isArray(d.visible)&&d.visible.length===3,
   'PERSISTENT_UPDATE_FORMAT');
  const k=key([d.q,d.m,d.visible]);need(!D.has(k),'PERSISTENT_NONDETERMINISTIC_UPDATE');D.set(k,d);
 }
 const actualInit=new Map();
 for(const s of g.model.initial){const q=key(of(g,s).q);if(!actualInit.has(q))actualInit.set(q,new Set());actualInit.get(q).add(key(s));}
 for(const i of c.initialization){
  need(exact(i,['q','m','support'])&&isM(i.m)&&Array.isArray(i.support)&&new Set(i.support.map(key)).size===i.support.length,'PERSISTENT_INIT_FORMAT');
  const q=key(i.q),s=actualInit.get(q),u=U.get(key([i.q,i.m]));
  need(!I.has(q)&&s&&u&&i.support.length===s.size&&i.support.every(x=>s.has(key(x))&&u.S.has(key(x))),
   'PERSISTENT_INIT_SUPPORT_NOT_COVERED');I.set(q,i);
 }
 need(I.size===actualInit.size,'PERSISTENT_MISSING_INITIAL_Q');
 let edgeChecks=0;const used=new Set(),assigned=new Map();
 for(const {r,S} of U.values())for(const id of r.concrete){
  assigned.set(key(id),(assigned.get(key(id))??0)+1);
  for(const e of from(g,id)){
   need(++edgeChecks<=1048576,'PERSISTENT_CLOSURE_LIMIT');const k=key([r.q,r.m,e.visible]),d=D.get(k);
   need(d&&eq(d.event,e.event),'PERSISTENT_MISSING_OR_MIXED_EDGE_READOUT');used.add(k);
   const target=U.get(key([of(g,e.to).q,d.nextM]));
   need(target&&target.S.has(key(e.to)),'PERSISTENT_COVER_NOT_CLOSED');
  }
 }
 need(edgeChecks===c.directConcreteClosureChecks&&used.size===D.size,'PERSISTENT_CLOSURE_COUNT_OR_UNUSED_UPDATE');
 need(g.reached.every(s=>assigned.has(key(s))),'PERSISTENT_REACHED_STATE_UNCOVERED');
 return {status:'VERIFIED_SUPPLIED_CLOSED_COVER',registerUpper:K,registerBitsUpper:Math.ceil(Math.log2(K)),
  memberships,coverSets:U.size,updates:D.size,concreteClosureChecks:edgeChecks,initialQGroups:I.size,
  reachedConcreteStates:g.reached.length,overlappingStates:[...assigned.values()].filter(n=>n>1).length,liveAuthority:'UNKNOWN'};
}

// Lower certificate: clique of reached equal-q histories with common observed
// continuations giving different requested output. Missing legality alone never suffices.
function follow(g,start,words){
 need(Array.isArray(words)&&words.length<=128,'PERSISTENT_LOWER_WORD');
 let s=start,path=[];for(const word of words){
  const e=from(g,s).filter(e=>eq(e.word,word));need(e.length===1,'PERSISTENT_LOWER_NOT_CONCRETE_EDGE');
  path.push(e[0]);s=e[0].to;
 }
 return {path,end:s};
}
export function verifyClique(g,c){
 need(c&&Array.isArray(c.members)&&c.members.length>0&&c.members.length<=256&&new Set(c.members.map(key)).size===c.members.length&&
  Array.isArray(c.witnesses),'PERSISTENT_CLIQUE_FORMAT');
 const q=of(g,c.members[0])?.q,memberSet=new Set(c.members.map(key)),groups=new Set(),prefixes=[];
 for(const s of c.members){need(of(g,s)&&eq(of(g,s).q,q),'PERSISTENT_CLIQUE_NOT_SAME_Q');prefixes.push({state:s,path:pathTo(g,s)});}
 const evidence=[];
 for(const w of c.witnesses){
  need(w&&Array.isArray(w.pair)&&w.pair.length===2&&w.pair[0]!==w.pair[1]&&w.pair.every(s=>memberSet.has(key(s)))&&
   Array.isArray(w.left)&&Array.isArray(w.right)&&w.left.length===w.right.length&&['CURRENT','LATEST_EDGE'].includes(w.kind),'PERSISTENT_CLIQUE_WITNESS');
  const p=key(w.pair.map(key).sort());need(!groups.has(p),'PERSISTENT_DUPLICATE_CLIQUE_PAIR');groups.add(p);
  const L=follow(g,w.pair[0],w.left),R=follow(g,w.pair[1],w.right);
  need(L.path.every((e,i)=>eq(e.visible,R.path[i].visible)),'PERSISTENT_LOWER_NOT_COMMON_VISIBLE_WORD');
  let values;
  if(w.kind==='CURRENT'){
   need(g.model.query.current,'PERSISTENT_LOWER_UNREQUESTED');
   values=[of(g,L.end).current,of(g,R.end).current];
  }else{
   need(g.model.query.edge&&L.path.length>0,'PERSISTENT_LOWER_UNREQUESTED_EVENT');
   values=[L.path.at(-1).event,R.path.at(-1).event];
  }
  need(!eq(values[0],values[1]),'PERSISTENT_CLIQUE_NO_OUTPUT_DIFFERENCE');
  evidence.push({...w,values,visible:L.path.map(e=>e.visible),leftEdges:L.path,rightEdges:R.path});
 }
 const k=c.members.length;need(groups.size===k*(k-1)/2,'PERSISTENT_CLIQUE_NOT_COMPLETE');
 return {registerLower:k,q,prefixes,evidence};
}

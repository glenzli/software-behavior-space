// Check a supplied initialized transducer, not a general minimum-memory solver.
import {canonical,need,eq} from './admission.mjs';
export function verifyMemory(g,t,m){
 need(t.kind==='state'&&m&&Array.isArray(m.memory)&&m.memory.length>0&&m.memory.length<=32&&
  new Set(m.memory.map(canonical)).size===m.memory.length,'WINDOW_MEMORY_DOMAIN');
 const {states,rows,initial}=g.relation,key=canonical,domain=new Set(m.memory.map(key));
 need(domain.has(key(m.initial))&&m.delivery==='BEFORE_NEXT_BOUNDARY_QUERY_WITHOUT_GAPS','WINDOW_MEMORY_INIT');
 function table(values,n){
  need(Array.isArray(values)&&values.length<=65536,'WINDOW_MEMORY_TABLE');
  const map=new Map();
  for(const row of values){
   need(Array.isArray(row)&&row.length===2&&Array.isArray(row[0])&&row[0].length===n&&!map.has(key(row[0])),'WINDOW_MEMORY_TABLE_ROW');
   map.set(key(row[0]),row[1]);
  }return map;
 }
 const out=table(m.output,2),update=table(m.update,5),usedOut=new Set(),usedUpdate=new Set(),seen=new Set(),todo=[[initial,m.initial]];
 seen.add(key(todo[0]));let checks=0;
 for(const [s,mem] of todo){
  const q=states[s].q,k=key([mem,q]);need(out.has(k)&&eq(out.get(k),t.val(s)),'WINDOW_MEMORY_WRONG_READOUT');
  usedOut.add(k);
  for(const [a,e] of Object.entries(rows[s])){
   checks++;const u=key([mem,q,a,e.visible,states[e.to].q]);need(update.has(u)&&domain.has(key(update.get(u))),'WINDOW_MEMORY_MISSING_UPDATE');
   usedUpdate.add(u);const next=[e.to,update.get(u)],n=key(next);if(!seen.has(n)){seen.add(n);todo.push(next);}
  }
 }
 need(usedOut.size===out.size&&usedUpdate.size===update.size,'WINDOW_MEMORY_UNUSED_ENTRY');
 // A single memory state observes only current q, so a same-q, unequal
 // reachable endpoint pair disproves all one-state observers in this protocol.
 const impossibleOne=t.bad.size>0;
 return {status:'VERIFIED_SUPPLIED_MEMORY',memoryStates:m.memory.length,productStates:todo.length,edgeChecks:checks,
  initialKnown:true,delivery:m.delivery,minimumMemoryStates:m.memory.length===1?1:m.memory.length===2&&impossibleOne?2:'NOT_ESTABLISHED',
  oneStateImpossible:impossibleOne,liveAuthority:'UNKNOWN'};
}

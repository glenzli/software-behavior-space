// Construct and independently verify exact ancestor bounds or a concrete lasso.
import {need,eq} from './admission.mjs';
import {trace,badEvidence} from './pairs.mjs';

function ancestors(g,bad){
 const d=new Map([...bad].map(x=>[x,0])),queue=[...bad];
 for(const v of queue)for(const [u] of g.incoming.get(v))if(!d.has(u)){d.set(u,d.get(v)+1);queue.push(u);}
 return d;
}
export function issueRank(g,t){
 if(!t.bad.size)return {kind:'FINITE',priorActions:0,records:[],witness:null};
 const d=ancestors(g,t.bad),rank=new Map([...d.keys()].map(v=>[v,0])),pred=new Map(),
  indeg=new Map([...d.keys()].map(v=>[v,g.incoming.get(v).length])),visited=[];
 const queue=[...d.keys()].filter(v=>indeg.get(v)===0);
 for(const u of queue){
  visited.push(u);
  for(const e of g.out.get(u)){
   const v=e[2];if(!d.has(v))continue;
   if(rank.get(v)<rank.get(u)+1){rank.set(v,rank.get(u)+1);pred.set(v,e);}
   indeg.set(v,indeg.get(v)-1);if(indeg.get(v)===0)queue.push(v);
  }
 }
 if(visited.length===d.size){
  const bad=[...t.bad].reduce((b,v)=>rank.get(v)>rank.get(b)?v:b);
  const steps=[];let start=bad;
  while(pred.has(start)){const e=pred.get(start);steps.push(e);start=e[0];}
  return {kind:'FINITE',priorActions:rank.get(bad)+1,
   records:[...d].sort((a,b)=>a[0]-b[0]).map(([v,z])=>[v,z,rank.get(v)]),
   witness:{bad,start,steps:steps.reverse()}};
 }
 // Kahn remainder contains a cyclic ancestor; follow remaining predecessors
 // until repeated. Follow strictly decreasing distance-to-bad for a finite tail.
 let v=[...d.keys()].find(x=>indeg.get(x)>0),back=[],seen=new Map([[v,0]]),cycle;
 for(;;){
  const e=g.incoming.get(v).find(x=>d.has(x[0])&&indeg.get(x[0])>0);
  need(e,'WINDOW_CYCLE_CONSTRUCTION');back.push(e);v=e[0];
  if(seen.has(v)){cycle=back.slice(seen.get(v)).reverse();break;}seen.set(v,back.length);
 }
 const start=v,tail=[];
 while(d.get(v)>0){const e=g.out.get(v).find(x=>d.get(x[2])===d.get(v)-1);need(e,'WINDOW_TAIL_CONSTRUCTION');tail.push(e);v=e[2];}
 return {kind:'NO_FINITE_WINDOW',start,cycle,tail,bad:v};
}

export function verifyRank(g,t,c){
 need(c&&['FINITE','NO_FINITE_WINDOW'].includes(c.kind),'WINDOW_RANK_FORMAT');
 if(c.kind==='NO_FINITE_WINDOW'){
  need(Object.keys(c).length===5&&Array.isArray(c.cycle)&&c.cycle.length>0&&t.bad.has(c.bad),'WINDOW_CYCLE_FORMAT');
  const cycle=trace(g,c.start,c.cycle),tail=trace(g,c.start,c.tail);
  need(cycle.start===cycle.end&&tail.end===c.bad,'WINDOW_NOT_LASSO');
  return {minimumUniformWindow:'NO_FINITE_WINDOW',priorActions:'NO_FINITE_WINDOW',
   certificate:{kind:c.kind,cycle,tail,bad:badEvidence(g,t,c.bad)}};
 }
 need(Object.keys(c).length===4&&Number.isInteger(c.priorActions)&&c.priorActions>=0&&Array.isArray(c.records)&&c.records.length<=g.ids.length,'WINDOW_FINITE_FORMAT');
 const rec=new Map();
 for(const r of c.records){
  need(Array.isArray(r)&&r.length===3&&g.out.has(r[0])&&!rec.has(r[0])&&
   r.slice(1).every(x=>Number.isInteger(x)&&x>=0&&x<g.ids.length),'WINDOW_RANK_RECORD');
  rec.set(r[0],r.slice(1));
 }
 // Backward closure ensures no missing bad-reaching ancestor. Strict decreasing
 // d-to-bad proves exactness; local longest equations on reverse-closed graph
 // force acyclicity and certify every length upper bound.
 need([...t.bad].every(v=>rec.has(v)),'WINDOW_MISSING_BAD');
 let edgeChecks=0;
 for(const [v,[d,L]] of rec){
  need(t.bad.has(v)?d===0:d>0&&g.out.get(v).some(e=>rec.get(e[2])?.[0]===d-1),'WINDOW_NOT_ANCESTOR');
  let max=0;
  for(const [u] of g.incoming.get(v)){
   edgeChecks++;need(rec.has(u),'WINDOW_ANCESTOR_NOT_REVERSE_CLOSED');max=Math.max(max,rec.get(u)[1]+1);
  }
  need(L===max,'WINDOW_LONGEST_RANK');
 }
 if(!t.bad.size){
  need(rec.size===0&&c.priorActions===0&&c.witness===null,'WINDOW_EMPTY_BAD');
  return {minimumUniformWindow:t.extra,priorActions:0,certificate:{kind:c.kind,rankNodes:0,edgeChecks,witness:null}};
 }
 const longest=[...t.bad].reduce((m,v)=>Math.max(m,rec.get(v)[1]),0);
 need(c.priorActions===longest+1,'WINDOW_MINIMUM_RANK');
 const w=c.witness;
 need(w&&Object.keys(w).length===3&&t.bad.has(w.bad)&&Array.isArray(w.steps)&&w.steps.length===longest,'WINDOW_ATTAINING_WITNESS');
 const path=trace(g,w.start,w.steps);need(path.end===w.bad,'WINDOW_ATTAINING_END');
 return {minimumUniformWindow:c.priorActions+t.extra,priorActions:c.priorActions,
  certificate:{kind:c.kind,rankNodes:rec.size,edgeChecks,longestBadLength:longest,witness:{...path,bad:badEvidence(g,t,w.bad)}}};
}

// Independent small-reference descending image; never routine acceptance.
export function reference(g,t){
 let now=new Set(g.ids),k=0;const history=[];
 for(;;){
  const bad=[...now].filter(v=>t.bad.has(v)).length;history.push({k,pairs:now.size,bad});
  if(!bad)return {minimumUniformWindow:k+t.extra,history};
  const next=new Set([...now].flatMap(v=>g.out.get(v).map(e=>e[2])));
  need([...next].every(v=>now.has(v)),'WINDOW_REFERENCE_NOT_DESCENDING');
  if(next.size===now.size)return {minimumUniformWindow:'NO_FINITE_WINDOW',history};
  now=next;k++;
 }
}

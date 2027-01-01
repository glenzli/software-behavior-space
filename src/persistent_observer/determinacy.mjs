// Polynomial paired-history reachability; no belief enumeration or synthesis.
import {canonical,digest,need,eq} from './admission.mjs';
import {of,view} from './model.mjs';
const key=canonical;
export function fullHistory(g){
 const P=new Map(),todo=[];
 function intern(p,parent){
  const k=key(p);if(!P.has(k)){need(P.size<131072,'PERSISTENT_PAIR_LIMIT');P.set(k,{p,parent});todo.push(p);}
 }
 for(const s of g.model.initial)for(const t of g.model.initial)if(eq(of(g,s).q,of(g,t).q))intern([s,t],null);
 let edges=0;const startPairs=todo.length;
 function fail(kind,p,values,last=null){
  const history=[];let cur=p;
  while(P.get(key(cur)).parent){const z=P.get(key(cur)).parent;history.push(z);cur=z.before;}
  return {status:'IMPOSSIBLE_ON_ADMITTED_HISTORY',kind,startPair:cur,commonHistory:history.reverse(),badPair:p,values,last,
   initialPairs:startPairs,reachedPairsBeforeWitness:P.size,pairedEdgeChecks:edges,liveAuthority:'UNKNOWN'};
 }
 for(const p of todo){
  const [a,b]=p,s=of(g,a),t=of(g,b);
  need(eq(s.q,t.q),'PERSISTENT_PAIR_Q');
  if(g.model.query.current&&!eq(s.current,t.current))return fail('CURRENT',p,[s.current,t.current]);
  const ls=view(g,a),rs=view(g,b);
  for(const [x,le] of ls){
   const re=rs.get(x);if(!re)continue;
   for(const l of le)for(const r of re){
    need(++edges<=1048576,'PERSISTENT_PAIR_EDGE_LIMIT');
    const next=[l.to,r.to],step={before:p,after:next,visible:l.visible,left:l,right:r};
    if(g.model.query.edge&&!eq(l.event,r.event))return fail('LATEST_EDGE',p,[l.event,r.event],step);
    intern(next,step);
   }
  }
 }
 return {status:'EXACT_FULL_HISTORY_DETERMINATE',initialPairs:startPairs,closedPairs:P.size,
  diagonalPairs:todo.filter(p=>p[0]===p[1]).length,pairedEdgeChecks:edges,
  closureRef:digest(todo),liveAuthority:'UNKNOWN'};
}

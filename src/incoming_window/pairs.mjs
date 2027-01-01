// Deterministic admitted finite relation only. No guessing unknown edges or observer rights.
import {canonical,digest,need,eq} from './admission.mjs';
const own=(x,k)=>Object.hasOwn(x,k), ordered=xs=>[...xs].sort((a,b)=>a-b);
export function paired(relation){
 const {states,rows,initial,scope}=relation,n=states?.length;
 need(Number.isInteger(n)&&n>0&&n<=512&&Array.isArray(rows)&&rows.length===n&&Number.isInteger(initial)&&initial>=0&&initial<n,'WINDOW_CARRIER');
 need(scope?.observed==='ANALYSIS_ONLY'&&scope.carrierClosed===true&&scope.mayPromoteLive===false&&
  scope.historyStart==='ANY_INDIVIDUALLY_REACHABLE_STATE'&&typeof scope.clock==='string'&&scope.clock.length>0&&
  typeof scope.boundary==='string'&&scope.boundary.length>0&&typeof scope.visibleReturn==='boolean','WINDOW_OPEN_OR_UNQUALIFIED_SCOPE');
 need(new Set(states.map(s=>s.id)).size===n&&states.every(s=>typeof s.id==='string'&&own(s,'q')&&own(s,'evidence')),'WINDOW_STATE_IDENTITY');
 const blocks=new Map();for(const [i,s] of states.entries()){
  const key=canonical(s.q);if(!blocks.has(key))blocks.set(key,[]);blocks.get(key).push(i);
 }
 let edgeCount=0;const actions=new Set();
 for(const row of rows){
  need(row&&Object.getPrototypeOf(row)===Object.prototype,'WINDOW_ROW');
  for(const [a,e] of Object.entries(row)){
   need(a&&e&&Number.isInteger(e.to)&&e.to>=0&&e.to<n&&own(e,'visible')&&own(e,'evidence')&&
    (scope.visibleReturn||e.visible===null),'WINDOW_EDGE');
   canonical(e.visible);canonical(e.evidence);actions.add(a);edgeCount++;
  }
 }
 need(actions.size<=128&&edgeCount<=32768,'WINDOW_WORK_LIMIT');
 // Individual finite histories must actually start at an admitted initial. This is
 // not a demand that the forgotten prefixes of the two strands be identical.
 const paths=Array(n).fill(null),todo=[initial];paths[initial]=[];
 for(const i of todo)for(const a of Object.keys(rows[i]).sort()){
  const j=rows[i][a].to;if(paths[j]===null){paths[j]=[...paths[i],a];todo.push(j);}
 }
 need(todo.length===n,'WINDOW_UNREACHABLE_START');
 const ids=[],out=new Map(),incoming=new Map(),pair=(i,j)=>i*n+j,decode=p=>[Math.floor(p/n),p%n];
 let count=0,congruent=true;
 for(const C of blocks.values()){
  need(ids.length+C.length*C.length<=131072,'WINDOW_PAIR_LIMIT');
  const sig=i=>canonical(Object.keys(rows[i]).sort().map(a=>[a,states[rows[i][a].to].q,rows[i][a].visible]));
  congruent&&=C.every(i=>sig(i)===sig(C[0]));
  for(const i of C)for(const j of C){const k=pair(i,j);ids.push(k);out.set(k,[]);incoming.set(k,[]);}
 }
 ids.sort((a,b)=>a-b);
 for(const k of ids){
  const [i,j]=decode(k);
  for(const a of Object.keys(rows[i]).sort()){
   if(!own(rows[j],a))continue;
   const l=rows[i][a],r=rows[j][a],v=pair(l.to,r.to);
   if(!out.has(v)||!eq(l.visible,r.visible))continue;
   need(++count<=262144,'WINDOW_PAIR_EDGE_LIMIT');
   out.get(k).push([k,a,v]);incoming.get(v).push([k,a,v]);
  }
 }
 return {relation,n,ids,out,incoming,decode,paths,edgeCount,count,congruent,classes:blocks.size,
   ref:digest({relation,historyConvention:'k admitted actions with k+1 boundary readouts and declared visible outcomes'})};
}
function point(g,i,a=null){
 const {states,rows}=g.relation;
 if(a===null)return {state:states[i].id,index:i,q:states[i].q,prefix:g.paths[i],evidence:states[i].evidence};
 const e=rows[i][a];return {...point(g,i),action:a,target:states[e.to].id,visible:e.visible,edgeEvidence:e.evidence};
}
export function trace(g,start,steps){
 let here=start;need(g.out.has(start)&&Array.isArray(steps)&&steps.length<=g.ids.length,'WINDOW_PATH_DOMAIN');
 const from=g.decode(here),prefixes=from.map(i=>point(g,i));
 const rows=[];
 for(const step of steps){
  need(Array.isArray(step)&&step.length===3&&step[0]===here&&g.out.get(here).some(e=>eq(e,step)),'WINDOW_PATH_EDGE');
  const [i,j]=g.decode(here);rows.push([point(g,i,step[1]),point(g,j,step[1])]);here=step[2];
 }
 return {start,end:here,prefixes,rows};
}
export function targets(g,request){
 const {kind,labels}=request,{rows,states}=g.relation;
 need(['state','edge'].includes(kind)&&Array.isArray(labels),'WINDOW_TARGET');
 const entries=new Map(),key=(i,a)=>canonical([i,a]),bad=new Set(),conflicts=new Map(),unknown=[];
 for(const p of labels){
  const {state:i,action:a,label}=p;
  need(Number.isInteger(i)&&i>=0&&i<g.n&&
   (kind==='state'?a===null:typeof a==='string'&&own(rows[i],a))&&!entries.has(key(i,a)),'WINDOW_TARGET_DOMAIN');
  need(label?.status==='KNOWN'&&own(label,'value')||label?.status==='UNKNOWN'&&typeof label.reason==='string'&&label.reason.length>0,'WINDOW_TARGET_LABEL');
  canonical(label);entries.set(key(i,a),label);
  if(label.status==='UNKNOWN')unknown.push({...point(g,i,a),reason:label.reason});
 }
 // A missing state target or undeclared edge applicability is not a false result.
 if(kind==='state')need(entries.size===g.n,'WINDOW_TARGET_COVERAGE');
 else {
  const eligible=request.observer?.actions;
  need(Array.isArray(eligible)&&eligible.length>0&&new Set(eligible).size===eligible.length,'WINDOW_EDGE_TARGET_SCOPE');
  let expected=0;for(const [i,r] of rows.entries())for(const a of eligible)if(own(r,a)){
   expected++;need(entries.has(key(i,a)),'WINDOW_TARGET_COVERAGE');
  }
  need(entries.size===expected,'WINDOW_TARGET_COVERAGE');
 }
 if(!entries.size||unknown.length)return {status:'UNKNOWN',applicable:entries.size,unknown:unknown.length,firstGap:unknown[0]??{reason:'NO_APPLICABLE_POINT'}};
 const val=(i,a=null)=>entries.get(key(i,a))?.value;
 for(const p of g.ids){
  const [i,j]=g.decode(p);
  if(kind==='state'){if(!eq(val(i),val(j)))bad.add(p);}
  else for(const [u,a,v] of g.out.get(p)){
   if(!entries.has(key(i,a)))continue;
   need(entries.has(key(j,a)),'WINDOW_ASYMMETRIC_EDGE_APPLICABILITY');
   if(!eq(val(i,a),val(j,a))){bad.add(p);if(!conflicts.has(p))conflicts.set(p,[]);conflicts.get(p).push([u,a,v]);}
  }
 }
 return {status:'KNOWN',kind,entries,applicable:entries.size,val,bad,conflicts,
  extra:kind==='edge'?1:0,distinctConflicts:[...conflicts.values()].reduce((sum,es)=>sum+es.length,0)};
}
export function badEvidence(g,t,p){
 need(t.bad.has(p),'WINDOW_NOT_BAD_PAIR');
 const [i,j]=g.decode(p),a=t.kind==='state'?null:t.conflicts.get(p)[0][1];
 return {pair:p,action:a,points:[point(g,i,a),point(g,j,a)],values:[t.val(i,a),t.val(j,a)]};
}
// Direct incoming criterion uses only preq,a[,return]. Postq is not added.
export function incoming(g,t){
 if(t.kind!=='state')return null;
 const groups=new Map(),mix=[];
 for(const [i,row] of g.relation.rows.entries())for(const [a,e] of Object.entries(row)){
  const key=[g.relation.states[i].q,a,e.visible],k=canonical(key),b=t.val(e.to),r=[point(g,i,a),b];
  if(!groups.has(k))groups.set(k,{key,first:r});
  const x=groups.get(k);if(!eq(x.first[1],b)&&!x.second)x.second=r;
 }
 for(const x of groups.values())if(x.second)mix.push(x);
 return {groups:groups.size,mixedGroups:mix.length,oneStepIncoming:mix.length===0,mixedWitness:mix[0]??null,
  eta:mix.length?null:[...groups.values()].map(x=>[x.key,x.first[1]])};
}
export function summary(g,t){
 return {graphRef:g.ref,states:g.n,classes:g.classes,admittedEdges:g.edgeCount,pairs:g.ids.length,
  synchronousEdges:g.count,qCongruent:g.congruent,badPairs:t.bad.size,differingLastEdges:t.distinctConflicts,
  incoming:incoming(g,t),initialReadout:t.kind==='state'?{qualifiedInitial:g.relation.states[g.relation.initial].id,
   value:t.val(g.relation.initial),onlyIfInitialized:true}:null};
}

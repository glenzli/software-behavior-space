import assert from 'node:assert/strict';
export const terminals=['bad','unknown'];
const sig=x=>JSON.stringify(x);
const sorted=x=>[...new Set(x)].sort((a,b)=>a-b);
function classify(xs){const m=new Map();return xs.map(x=>{let k=sig(x);if(!m.has(k))m.set(k,m.size);return m.get(k)})}
export const initialPartition=(model,read=()=>0)=>classify(model.rows.map(read));
function members(m,map){
 assert.equal(map.length,m.rows.length);assert(map.every(x=>Number.isInteger(x)&&x>=0));
 const q=Array.from({length:Math.max(...map)+1},()=>[]);map.forEach((b,i)=>q[b].push(i));assert(q.every(x=>x.length));return q;
}
function profile(row,map,kind){
 if(kind==='labeled')return row.edges.map(e=>e.kind==='pass'?['pass',map[e.to]]:[e.kind]);
 assert.equal(kind,'unlabeled');
 return [terminals.filter(t=>row.edges.some(e=>e.kind===t)),sorted(row.edges.filter(e=>e.kind==='pass').map(e=>map[e.to]))];
}
export function exact(model,map,kind){
 const q=members(model,map);
 return q.every(b=>b.every(i=>sig(profile(model.rows[i],map,kind))===sig(profile(model.rows[b[0]],map,kind))));
}
export function refine(model,seed,kind){
 let map=seed.slice(),levels=[new Set(map).size],first=null;
 while(true){
  const p=model.rows.map((r,i)=>[map[i],profile(r,map,kind)]);
  const next=classify(p);
  if(next.every((x,i)=>x===map[i]))break;
  if(!first){
   const q=members(model,map);
   for(const b of q){const i=b[0],j=b.find(j=>next[j]!==next[i]);if(j!==undefined){first={left:model.rows[i].id,right:model.rows[j].id,leftProfile:p[i][1],rightProfile:p[j][1]};break}}
  }
  assert(new Set(next).size>new Set(map).size,'not a strict partition refinement');map=next;levels.push(new Set(map).size);
 }
 assert(exact(model,map,kind));return {map,levels,first};
}
function tokens(row,map){return new Set(row.edges.map(e=>e.kind==='pass'?'p:'+map[e.to]:e.kind))}
function intersect(sets){return [...sets[0]].filter(x=>sets.every(s=>s.has(x)))}
function union(sets){return [...new Set(sets.flatMap(s=>[...s]))]}
function asEdges(ts){return ts.map(t=>t.startsWith('p:')?{kind:'pass',to:Number(t.slice(2))}:{kind:t})}
// No graphInput on directional partial relations. Absence here simply means
// no robust/may edge, NOT region graph's synthesized typed unknown.
export function boundsGraphs(model,map){
 const groups=members(model,map);
 const may=[],mustAdaptive=[],mustUniform=[];
 for(const block of groups){
  const rows=block.map(i=>model.rows[i]),ss=rows.map(r=>tokens(r,map));
  may.push(asEdges(union(ss)));mustAdaptive.push(asEdges(intersect(ss)));
  const common=rows[0].edges.flatMap((e,j)=>{
   const token=e.kind==='pass'?'p:'+map[e.to]:e.kind;
   const compatible=rows.every(row=>{const f=row.edges[j];return (f.kind==='pass'?'p:'+map[f.to]:f.kind)===token});
   return compatible?[token]:[];
  });
  mustUniform.push(asEdges([...new Set(common)]));
 }
 return {may,mustAdaptive,mustUniform};
}
export function shortest(rows,t){
 const incoming=rows.map(()=>[]),d=rows.map(()=>null),q=[];
 for(let i=0;i<rows.length;i++)for(const e of rows[i])if(e.kind==='pass'){assert(rows[e.to]);incoming[e.to].push(i)}
 for(let i=0;i<rows.length;i++)if(rows[i].some(e=>e.kind===t)){d[i]=1;q.push(i)}
 for(let j=0;j<q.length;j++)for(const i of incoming[q[j]])if(d[i]===null){d[i]=d[q[j]]+1;q.push(i)}
 return d;
}
const both=r=>Object.fromEntries(terminals.map(t=>[t,shortest(r,t)]));
// Cover upper: each individual fine state may choose its own action and
// target block, provided the target is already strictly lower rank. This
// is a quantifier over witness existence, NOT a uniform environment policy.
function coverUpper(model,map,t){
 const groups=members(model,map),rank=groups.map(()=>null);
 for(let h=1;h<=groups.length;h++){
  const add=[];
  for(let c=0;c<groups.length;c++)if(rank[c]===null&&groups[c].every(i=>
    model.rows[i].edges.some(e=>e.kind===t||e.kind==='pass'&&rank[map[e.to]]!==null&&rank[map[e.to]]<h)))add.push(c);
  if(!add.length)break;
  for(const c of add)rank[c]=h;
 }
 return rank;
}
export function directional(model,map){
 const g=boundsGraphs(model,map),out=Object.fromEntries(Object.entries(g).map(([k,v])=>[k,both(v)]));
 out.mustCover=Object.fromEntries(terminals.map(t=>[t,coverUpper(model,map,t)]));return out;
}
export function intervalVerdict(bounds,index,h){
 const L=t=>bounds.may[t][index]??Infinity,U=t=>bounds.mustCover[t][index]??Infinity;
 if(U('bad')<=h)return 'bad';
 if(L('bad')>h&&U('unknown')<=h)return 'unknown';
 if(L('bad')>h&&L('unknown')>h)return 'safe';
 return 'UNRESOLVED_ABSTRACTION';
}
export function liftExact(model,map,kind,supportsDistance){
 assert(exact(model,map,kind),'not a qualified exact quotient');
 const b=directional(model,map);
 const output={};
 for(const t of terminals){
  assert.deepEqual(b.may[t],b.mustAdaptive[t]);
  if(kind==='labeled')assert.deepEqual(b.may[t],b.mustUniform[t]);
  const distance=Int32Array.from(map,c=>b.may[t][c]??0);
  const first=model.rows.map(({edges},i)=>edges.find(e=>supportsDistance(e,distance,distance[i],t))?.action??null);
  // For every original fine Bellman equation and canonical first action,
  // independent check on original table, not trusting the quotient graph.
  for(let i=0;i<model.rows.length;i++){
   const candidates=model.rows[i].edges.map(e=>e.kind===t?1:e.kind==='pass'&&distance[e.to]>0?distance[e.to]+1:Infinity);
   const best=Math.min(...candidates);
   assert.equal(distance[i]||Infinity,best);
   const index=candidates.findIndex(x=>x===best&&x!==Infinity);
   assert.equal(first[i],index<0?null:model.actions[index]);
  }
  output[t]={distance,first};
 }
 return output;
}
// Goal-specific distance refinement: no need to settle every graph/action
// mismatch. A may-shortest path at a lower/upper gap must contain some
// edge absent from adaptive-must, or it would lift from every state and
// close the gap. Split only that source fiber by availability of the
// particular target-class/terminal token. Termination: strict split.
export function closeDistances(model,seed){
 let map=seed.slice(),levels=[new Set(map).size],splits=[];
 for(;;){
  const graphs=boundsGraphs(model,map),L=both(graphs.may),U=Object.fromEntries(terminals.map(t=>[t,coverUpper(model,map,t)]));
  let pair=null;
  for(const t of terminals){const c=L[t].findIndex((d,i)=>d!==U[t][i]);if(c>=0){pair={t,c};break}}
  if(!pair)return {map,levels,splits};
  const {t,c}=pair;let b=c,d=L[t][b];assert(d!==null&&(U[t][b]===null||d<U[t][b]));
  const startDistance=d,path=[];
  let split=null;
  const token=e=>e.kind==='pass'?'p:'+e.to:e.kind;
  while(d>0){
   const a=graphs.may[b].find(e=>e.kind===t&&d===1||e.kind==='pass'&&L[t][e.to]!==null&&L[t][e.to]+1===d);
   assert(a,'missing shortest may witness');
   const tok=token(a);path.push({block:b,token:tok});
   if(!graphs.mustAdaptive[b].some(e=>token(e)===tok)){
    split={block:b,token:tok};break;
   }
   assert.equal(a.kind,'pass','entire may witness would be adaptive-must');
   b=a.to;d--;
  }
  assert(split);
  const has=i=>tokens(model.rows[i],map).has(split.token);
  const q=members(model,map)[split.block],yes=q.find(has),no=q.find(i=>!has(i));
  assert(yes!==undefined&&no!==undefined);
  const next=classify(map.map((old,i)=>[old,old===split.block?has(i):null]));
  assert.equal(new Set(next).size,new Set(map).size+1,'one split not strict');
  splits.push({requestedTerminal:t,gapStartBlock:c,lower:startDistance,upper:U[t][c],mayPathPrefix:path,splitBlock:split.block,token:split.token,
    yesState:model.rows[yes].id,noState:model.rows[no].id});
  map=next;levels.push(new Set(map).size);
 }
}
// This proof path only needs lower and adaptive upper distance equality.
// It is weaker than exact labeled/unlabeled transition congruence.
export function liftClosedBounds(model,map,supportsDistance){
 const b=directional(model,map),out={};
 for(const t of terminals){
  assert.deepEqual(b.may[t],b.mustCover[t],'unclosed distance interval');
  const distance=Int32Array.from(map,c=>b.may[t][c]??0);
  const first=model.rows.map(({edges},i)=>edges.find(e=>supportsDistance(e,distance,distance[i],t))?.action??null);
  for(let i=0;i<model.rows.length;i++){
   const costs=model.rows[i].edges.map(e=>e.kind===t?1:e.kind==='pass'&&distance[e.to]>0?distance[e.to]+1:Infinity);
   const best=Math.min(...costs);assert.equal(distance[i]||Infinity,best);
   const index=costs.findIndex(x=>x===best&&x!==Infinity);
   assert.equal(first[i],index<0?null:model.actions[index]);
  }
  out[t]={distance,first};
 }
 return out;
}

// Canonical post-merge from a closed partition. Every original state has
// exact distance pair, known without fine BFS. Identify exactly equal
// pairs (and seed ID if a caller requires seed refinement); check cover
// closure again. Exact distance-preserving quotient cannot merge unequal
// pairs, so the resulting partition is genuinely minimal in this scope.
export function minimizeClosedDistances(model,seed,closedMap){
 const b=directional(model,closedMap);
 for(const t of terminals)assert.deepEqual(b.may[t],b.mustCover[t]);
 const map=classify(closedMap.map((c,i)=>[seed[i],...terminals.map(t=>b.may[t][c])]));
 const next=directional(model,map);
 for(const t of terminals)assert.deepEqual(next.may[t],next.mustCover[t]);
 return map;
}

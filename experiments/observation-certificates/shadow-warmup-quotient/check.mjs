import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('.', import.meta.url));
const repo=process.env.SBS_REPO_ROOT??'/Users/g4i/lab/code-formalization';
const shadow=process.env.SBS_SHADOW_ROOT??'/Users/g4i/lab/shadow';
const terms=['bad','unknown'];
const inf=x=>x===null?Infinity:x;
export const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
export function canonical(x){if(x===null||typeof x!=='object')return JSON.stringify(x);if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';}
export const digest=x=>sha(canonical(x));
export const same=(x,y,msg)=>assert.equal(canonical(x),canonical(y),msg);
const readJSON=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const readRepo=p=>fs.readFileSync(repo+'/'+p);
const gateFields=['active','state_task_running','preview_running','preview_scheduled','detail_running','detail_scheduled','warmup_running','scope_running','scope_pending'];
const fixedRevision='cbc18af56eeef1a584e92fabc4081fe6d8af2423';
export function pinCheck(pins){
 assert.equal(pins.shadow_revision,fixedRevision);for(const [path,h] of Object.entries(pins.files)){assert.equal(sha(readRepo(path)),h,'local source drift '+path);assert.equal(sha(execFileSync('git',['-C',repo,'show',`${pins.repo_head}:${path}`],{maxBuffer:16*1024*1024})),h,'pinned source drift '+path);}
 assert.equal(sha(fs.readFileSync(dir+'quotient.mjs')),pins.driver24_quotient_sha256,'driver24 code drift');
}
const expectedSource=state=>state.active&&gateFields.slice(1).every(k=>!state[k]);
const byInput=a=>new Map(a.map(r=>[canonical(r.input),r]));
export function sourceAuthority(pins){
 pinCheck(pins);
 const archive=n=>readJSON(repo+'/experiments/compile/evidence/'+n+'.json');
 const plan=archive('plan'),run=archive('run'),audit=archive('audit'),freeze=archive('freeze');
 const select=cases=>cases.find(c=>c.id==='shadow_warmup').revisions[0];
 const item=plan.cases.find(c=>c.id==='shadow_warmup');const rev=select(plan.cases);
 assert.equal(rev.revision,fixedRevision);assert.equal(item.entry,'admitsIdleDetailWarmup');assert.equal(item.file,'apps/desktop/src/edit_work_scheduler.cpp');
 const sourceRows=rev.extraction.sources;
 assert.equal(sourceRows.length,6);
 const sourceChecks=sourceRows.map(s=>{
  const bytes=execFileSync('git',['-C',shadow,'show',`${fixedRevision}:${s.file}`],{maxBuffer:4*1024*1024});
  const blob=execFileSync('git',['-C',shadow,'rev-parse',`${fixedRevision}:${s.file}`],{encoding:'utf8'}).trim();
  assert.equal(blob,s.blob);assert.equal(sha(bytes),s.sha256);
  if(s.file===item.file){const lines=bytes.toString('utf8').split('\n').slice(11,20).join('\n');const plain=lines.replace(/\s+/g,' ');
   assert(plain.includes('return state.active && !state.preview_running && !state.preview_scheduled && !state.detail_running && !state.detail_scheduled && !state.warmup_running && !state.scope_running;'));assert(plain.includes('return admitsDisplayScope(state) && !state.state_task_running && !state.scope_pending;'));
  }
  return {file:s.file,blob,sha256:s.sha256};
 });
 const p=byInput(rev.nativePlan),a=byInput(select(run.cases).rows),b=byInput(select(audit.replay.cases).rows);assert.equal(p.size,512);assert.equal(a.size,512);assert.equal(b.size,512);
 const inputMap=new Map();
 for(let mask=0;mask<512;mask++){
  const input=Object.fromEntries(gateFields.map((k,i)=>[k,Boolean(mask&(1<<i))]));const key=canonical(input);
  const r=p.get(key),first=a.get(key),cold=b.get(key);assert(r&&first&&cold,'input grid hole');
  const result=expectedSource(input);
  assert.equal(r.calls,1);assert.equal(r.model.trace.length,1);same(r.model.trace[0].state,input);assert.equal(r.model.trace[0].result,result);
  for(const row of [first,cold]){assert.equal(row.status,'observed');assert.equal(row.agreement,'agrees');assert.equal(row.frames.length,1);assert.equal(row.frames[0].id,'once');same(row.frames[0].input,input);same(row.frames[0].state,input);assert.equal(row.frames[0].result,result);}
  inputMap.set(key,{id:r.id,result});
 }
 return {inputMap,summary:{sourceChecks,seals:{freeze:freeze.seal,plan:plan.seal,run:run.seal,audit:audit.seal},irDigest:digest(rev.extraction.ir),inputs:512,nativePaired:512,admittedTrue:[...inputMap.values()].filter(x=>x.result).length}};
}
export function normalize(graph){
 assert.equal(new Set(graph.actions).size,graph.actions.length);assert(graph.actions.length>0);
 const ids=new Map(graph.states.map((s,i)=>[s.id,i]));assert.equal(ids.size,graph.states.length);
 return graph.states.map(s=>{const e=new Map();for(const row of s.edges){assert(graph.actions.includes(row.action)&&!e.has(row.action),'ambiguous/duplicate admitted action');assert(['pass','bad','unknown'].includes(row.kind));assert(row.kind==='pass'?ids.has(row.to):!Object.hasOwn(row,'to'));e.set(row.action,row)}return graph.actions.map(action=>{
  const row=e.get(action);return row?{action,kind:row.kind,to:row.kind==='pass'?ids.get(row.to):null,missing:false,reason:row.reason??null}:{action,kind:'unknown',to:null,missing:true,reason:'missing admitted edge'};
 })});
}
export const classify=xs=>{const m=new Map();return xs.map(x=>{const k=canonical(x);if(!m.has(k))m.set(k,m.size);return m.get(k);})};
function group(map){assert(map.length>0&&map.every(i=>Number.isInteger(i)&&i>=0));const by=Array.from({length:Math.max(...map)+1},()=>[]);map.forEach((j,i)=>by[j].push(i));assert(by.every(a=>a.length));return by;}
const token=(e,map)=>e.kind==='pass'?'p:'+map[e.to]:e.kind;
const tokens=(s,map)=>new Set(s.map(e=>token(e,map)));
function outward(members,rows,map){return members.map(g=>g.map(i=>tokens(rows[i],map)));}
const asEdge=t=>t.startsWith('p:')?{kind:'pass',to:Number(t.slice(2))}:{kind:t,to:null};
// Experimental oracle: explicit forward BFS from every concrete start.
// The certificate checker below does not use this fine BFS.
export function forwardDistance(rows,start,terminal){const queue=[{i:start,d:0,first:null}],seen=new Set([start]);for(let j=0;j<queue.length;j++){const {i,d,first}=queue[j];for(const e of rows[i]){if(e.kind===terminal)return {distance:d+1,first:first??e.action??null};if(e.kind==='pass'&&!seen.has(e.to)){seen.add(e.to);queue.push({i:e.to,d:d+1,first:first??e.action??null});}}}return {distance:null,first:null};}
export function bounds(rows,map){const g=group(map),sets=outward(g,rows,map),may=sets.map(xs=>[...new Set(xs.flatMap(x=>[...x]))].map(asEdge));const adaptive=sets.map(xs=>[...xs[0]].filter(t=>xs.every(x=>x.has(t))).map(asEdge));const uniform=g.map(xs=>[...new Set(rows[xs[0]].map((e,j)=>xs.every(i=>token(rows[i][j],map)===token(e,map))?token(e,map):null).filter(x=>x!==null))].map(asEdge));const result={may:{},mustAdaptive:{},mustUniform:{},mustCover:{}};
 for(const t of terms){for(const [name,edges] of [['may',may],['mustAdaptive',adaptive],['mustUniform',uniform]])result[name][t]=g.map((_,i)=>forwardDistance(edges,i,t).distance);
  const ranks=g.map(()=>null);for(let h=1;h<=g.length;h++){const ready=g.flatMap((members,c)=>ranks[c]===null&&members.every(i=>rows[i].some(e=>e.kind===t||e.kind==='pass'&&ranks[map[e.to]]!==null&&ranks[map[e.to]]<h))?[c]:[]);if(!ready.length)break;for(const c of ready)ranks[c]=h;}
  result.mustCover[t]=ranks;
 }
 return result;
}
const verdict=(bad,unknown,h)=>inf(bad)<=h?'bad':inf(unknown)<=h?'unknown':'safe';
const intervalVerdict=(b,c,h)=>inf(b.mustCover.bad[c])<=h?'bad':inf(b.may.bad[c])>h&&inf(b.mustCover.unknown[c])<=h?'unknown':inf(b.may.bad[c])>h&&inf(b.may.unknown[c])>h?'safe':'UNRESOLVED_ABSTRACTION';
export function count(xs){return Object.fromEntries([...new Set(xs)].sort().map(x=>[x,xs.filter(v=>v===x).length]));}
export function fieldMinimum(graph,rows,d,fields){
 const n=graph.states.length,m=fields.length,constraints=new Set();
 const pairs=d.map(v=>canonical([v.bad,v.unknown]));const pair=i=>pairs[i];
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(pair(i)!==pair(j)){let mask=0;for(let f=0;f<m;f++)if(graph.states[i].fields[fields[f]]!==graph.states[j].fields[fields[f]])mask|=1<<f;constraints.add(mask)}
 const pop=x=>x.toString(2).replace(/0/g,'').length;const good=[];for(let x=0;x<1<<m;x++)if([...constraints].every(c=>(x&c)!==0))good.push(x);
 if(!good.length)return {status:'UNOBSERVABLE',fields,conflictMasks:[...constraints].sort((a,b)=>a-b)};
 const min=Math.min(...good.map(pop));const minimal=good.filter(x=>pop(x)===min).map(x=>fields.filter((_,f)=>(x&1<<f)!==0));return {status:'EXACT_FIELD_MINIMUM',fields,leastCount:min,minimal,conflictMasks:[...constraints].sort((a,b)=>a-b)};
}
function exactLocal(rows,map,D,first){
 const groups=group(map);for(const t of terms){assert.equal(D[t].length,groups.length);assert(D[t].every(x=>x===null||Number.isInteger(x)&&x>=1&&x<=rows.length));}
 let checkedEdgeObligations=0,finiteWitnesses=0;
 // Lower bound: every admissible edge preserves the distance inequality.
 // Upper bound: a finite label must admit a strictly descending path (or terminal).
 for(let i=0;i<rows.length;i++)for(const t of terms){const d=inf(D[t][map[i]]);let witness=false;for(const e of rows[i]){
  checkedEdgeObligations++;
  if(e.kind===t){assert(d<=1,'terminal lower inequality');if(d===1)witness=true;}
  if(e.kind==='pass'){const next=inf(D[t][map[e.to]]);assert(d<=1+next,'pass lower inequality');if(Number.isFinite(d)&&next<d)witness=true;}
 }
 if(Number.isFinite(d)){assert(witness,'missing strictly descending witness');finiteWitnesses++;}
 const pick=rows[i].find(e=>Number.isFinite(d)&&(e.kind===t&&d===1||e.kind==='pass'&&inf(D[t][map[e.to]])+1===d))?.action??null;
 assert.equal(first[t][i],pick,'canonical fine first action');}
 return {checkedEdgeObligations,finiteWitnesses};
}
function verifySplits(rows,graph,seed,proof){let map=seed.slice();const levels=[group(map).length];for(const s of proof.splits){const b=bounds(rows,map),t=s.requestedTerminal;assert(terms.includes(t));const c=s.gapStartBlock;assert.equal(b.may[t][c],s.lower);assert.equal(b.mustCover[t][c],s.upper);assert(inf(s.lower)<inf(s.upper));let block=c,dist=s.lower;assert(s.mayPathPrefix.length>0);const groups=group(map);
 for(const [j,step] of s.mayPathPrefix.entries()){assert.equal(step.block,block);const sets=outward(groups,rows,map)[block];assert(sets.some(ts=>ts.has(step.token)));const last=j===s.mayPathPrefix.length-1;if(last){assert.equal(step.token,s.token);assert.equal(block,s.splitBlock);assert(!sets.every(ts=>ts.has(step.token)));if(step.token===t)assert.equal(dist,1);else{assert(step.token.startsWith('p:'));assert.equal(b.may[t][Number(step.token.slice(2))],dist-1);}}else{assert(sets.every(ts=>ts.has(step.token)));assert(step.token.startsWith('p:'));block=Number(step.token.slice(2));dist--;assert.equal(b.may[t][block],dist);}}
 const has=i=>tokens(rows[i],map).has(s.token);const yes=graph.states.findIndex(row=>row.id===s.yesState),no=graph.states.findIndex(row=>row.id===s.noState);assert(yes>=0&&no>=0&&map[yes]===s.splitBlock&&map[no]===s.splitBlock&&has(yes)&&!has(no));const next=classify(map.map((j,i)=>[j,j===s.splitBlock?has(i):null]));assert.equal(group(next).length,group(map).length+1);map=next;levels.push(group(map).length);
 }
 same(map,proof.closedMap,'directed map');same(levels,proof.levels,'strict level counts');const b=bounds(rows,map);for(const t of terms)same(b.may[t],b.mustCover[t],'closure not exact');
}
export function verifyPartition(graph,p,horizon){assert.equal(horizon,1,'actual archived compiled scope is one complete contract only');const rows=normalize(graph);assert.equal(p.seed.length,rows.length);assert.equal(p.minMap.length,rows.length);const seed=classify(graph.states.map(s=>p.seedFields.map(f=>s.fields[f])));same(seed,p.seed,'seed projection');
 const start=bounds(rows,seed);same(start,p.initialBounds,'directional bounds');const iv=seed.map(c=>intervalVerdict(start,c,horizon));same(count(iv),p.initialVerdicts,'initial interval verdicts');verifySplits(rows,graph,seed,p);
 const min=p.minMap;for(const members of group(min)){assert(members.every(i=>seed[i]===seed[members[0]]),'not a seed refinement');}
 const local=exactLocal(rows,min,p.distanceByBlock,p.first);const d=rows.map((_,i)=>({id:graph.states[i].id,bad:p.distanceByBlock.bad[min[i]],unknown:p.distanceByBlock.unknown[min[i]],badFirst:p.first.bad[i],unknownFirst:p.first.unknown[i],verdict:verdict(p.distanceByBlock.bad[min[i]],p.distanceByBlock.unknown[min[i]],horizon)}));same(d,p.liftedDistances,'lifted fine evidence');
 const nmin=new Set(d.map((v,i)=>canonical([seed[i],v.bad,v.unknown]))).size;assert.equal(group(min).length,nmin,'claimed minimum fails pair lower bound');assert.equal(p.minimumClasses,nmin);const final=bounds(rows,min);same(final,p.finalBounds,'final bounds');for(const t of terms){same(final.may[t],final.mustCover[t]);same(final.may[t],p.distanceByBlock[t]);}
 for(let i=0;i<rows.length;i++){if(iv[i]!=='UNRESOLVED_ABSTRACTION')assert.equal(iv[i],d[i].verdict);for(const t of terms){assert(inf(start.may[t][seed[i]])<=inf(d[i][t]));assert(inf(d[i][t])<=inf(start.mustCover[t][seed[i]]));assert(inf(start.mustCover[t][seed[i]])<=inf(start.mustAdaptive[t][seed[i]]));assert(inf(start.mustAdaptive[t][seed[i]])<=inf(start.mustUniform[t][seed[i]]));}}
 return {distances:d,local};
}
export function checkSourceGraph(c,authority){assert.equal(c.query.horizon,1);assert.equal(c.source.revision,fixedRevision);assert.equal(c.source.scope,'single-complete-contract-trace');same(c.source.seals,authority.summary.seals);assert.equal(c.source.irDigest,authority.summary.irDigest);assert.equal(c.graph.states.length,512);same(c.graph.actions,['check']);assert.equal(c.graph.identity,c.sourceGraphIdentity??c.graph.identity);const seen=new Set();const edits=new Map((c.controls??[]).map(e=>[e.id,e]));
 for(const row of c.graph.states){const input=canonical(row.fields),rec=authority.inputMap.get(input);assert(rec&&!seen.has(input));seen.add(input);const expects=c.requirement==='original'?true:c.requirement==='blocked'?!rec.result:rec.result;let expected=expects?'pass':'bad';const ctrl=edits.get(row.id);if(ctrl?.type==='missing'){assert.equal(row.edges.length,0,'missing evidence forged as known');continue;}assert.equal(row.edges.length,1);const edge=row.edges[0];if(ctrl?.type==='ambiguous'){assert.equal(edge.kind,'unknown','competing evidence not unknown');assert.equal(edge.reason,'CONTROLLED_CONFLICTING_EVIDENCE');continue;}assert.equal(edge.kind,expected,'archived source/contract mismatch');if(expected==='pass')assert.equal(edge.to,row.id,'one-step pass encoding must self-loop');
 }
 assert.equal(seen.size,512);for(const id of edits.keys())assert(c.graph.states.some(r=>r.id===id));if(c.kind==='archived'){assert.equal(edits.size,0);assert.equal(c.graph.identity,digest({format:'sbs.region-compiled/1',source:c.source,states:c.graph.states}));}else{assert.equal(c.kind,'controlled-evidence-attrition');assert.equal(c.graph.identity,digest({format:'sbs.controlled-evidence-attrition/1',sourceGraph:c.originalGraphIdentity,controls:c.controls,states:c.graph.states}));}
}
export function verifyCase(c,authority){checkSourceGraph(c,authority);assert.equal(digest(c.graph),c.graphDigest);assert.equal(digest(c.source),c.sourceDigest);const results=c.partitions.map(p=>verifyPartition(c.graph,p,c.query.horizon));assert(results.length===2);same(results[0].distances,results[1].distances);const m=normalize(c.graph);const d=results[0].distances;same(fieldMinimum(c.graph,m,d,gateFields),c.fieldMinimum);same(count(d.map(v=>v.verdict)),c.fineCounts);const missing=m.flat().filter(e=>e.missing).length;assert.equal(missing,c.missingEdges);assert.equal(m.flat().filter(e=>e.kind==='unknown'&&!e.missing).length,c.explicitUnknownEdges);return {counts:c.fineCounts,local:results.map(r=>r.local)};}
function run(){const pins=readJSON(dir+'pins.json'),a=sourceAuthority(pins),artifact=readJSON(dir+'artifact.json');assert.equal(artifact.pinsDigest,digest(pins));same(artifact.sourceAuthority,a.summary);const seen=new Map(artifact.cases.map(c=>[c.name,c]));assert.equal(seen.size,artifact.cases.length);for(const c of artifact.cases)if(c.kind==='controlled-evidence-attrition'){const original=seen.get(c.original);assert(original?.kind==='archived');assert.equal(original.graph.identity,c.originalGraphIdentity);same(c.source,original.source);assert.equal(c.requirement,original.requirement);const edits=new Map(c.controls.map(e=>[e.id,e]));for(let i=0;i<c.graph.states.length;i++){const before=original.graph.states[i],after=c.graph.states[i];assert.equal(before.id,after.id);same(before.fields,after.fields);if(!edits.has(before.id))same(before.edges,after.edges);}}
 const report=Object.fromEntries(artifact.cases.map(c=>[c.name,verifyCase(c,a)]));const attacks=[];function reject(name,fn){let rejected=false;try{fn()}catch(e){rejected=true;attacks.push({name,rejected:true,reason:String(e.message).slice(0,160)})}assert(rejected,'checker accepted '+name);}
 const blocked=seen.get('blocked'),partial=seen.get('ambiguous-and-missing');reject('tamper definitive distance',()=>{const c=structuredClone(blocked),p=c.partitions[0],i=p.distanceByBlock.bad.findIndex(x=>x!==null);p.distanceByBlock.bad[i]=null;verifyCase(c,a);});reject('merge bad with safe into valid dense partition',()=>{const c=structuredClone(blocked),p=c.partitions[0],b=p.liftedDistances.findIndex(x=>x.bad===1),s=p.liftedDistances.findIndex((x,i)=>x.bad===null&&p.seed[b]===p.seed[i]);assert(s>=0);const raw=p.minMap.map(i=>i===p.minMap[b]?p.minMap[s]:i);const map=classify(raw);const D=Object.fromEntries(terms.map(t=>[t,group(map).map(g=>p.distanceByBlock[t][raw[g[0]]])]));exactLocal(normalize(c.graph),map,D,p.first);});reject('invent finite path from proven safe block',()=>{const c=structuredClone(blocked),p=c.partitions[0];const i=p.distanceByBlock.bad.findIndex(x=>x===null);p.distanceByBlock.bad[i]=1;verifyCase(c,a);});reject('missing evidence silently pass',()=>{const c=structuredClone(partial),row=c.graph.states.find(r=>!r.edges.length);row.edges=[{action:'check',kind:'pass',to:row.id}];checkSourceGraph(c,a);});reject('conflicting evidence selected pass',()=>{const c=structuredClone(partial),row=c.graph.states.find(r=>r.edges[0]?.reason==='CONTROLLED_CONFLICTING_EVIDENCE');row.edges=[{action:'check',kind:'pass',to:row.id}];checkSourceGraph(c,a);});reject('duplicate admitted action',()=>{const c=structuredClone(blocked.graph);c.states[0].edges.push({action:'check',kind:'bad'});normalize(c);});reject('invalid repeated production horizon',()=>{const c=structuredClone(blocked);c.query.horizon=2;verifyCase(c,a);});
 const result={format:'sbs.shadow-region-independent-check/1',artifactDigest:digest(artifact),sourceAuthority:a.summary,checked:report,negativeControls:attacks,compiler:false,nativeRerun:false,fineBFSInCertificateChecker:false};fs.writeFileSync(dir+'check-result.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])run();

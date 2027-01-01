import assert from 'node:assert/strict';import fs from 'node:fs';import {fileURLToPath} from 'node:url';
import {authority,actual,digest,same,key,initial,plan,evidence,observed,project,actions,repo} from './source.mjs';
import {direct} from './direct.mjs';
const {graphInput,queryInput,verdict}=await import(repo+'/src/region/input.mjs');
const {describeDistances,regionCertificate,projectDistances}=await import(repo+'/src/region/solve.mjs');
const {check}=await import(repo+'/src/region/check.mjs');
const dir=fileURLToPath(new URL('.',import.meta.url));
const monitor={format:'sbs.shadow-isolated-retry-monitor/1',event:'this.setAutosaveFailure',meaning:'first observed sticky autosave failure call, an adverse event not a contract violation',prefixRule:'bad only after known successful call; unknown if unqualified prefix before event',sourceLine:'apps/desktop/src/edit_persistence_coordinator.cpp:618',horizons:[0,1,2,4,100],environment:'isolated controller-probe.cpp actors, fixed Autosave current/stale result scripts; no subscriber/reentry, real worker, or real Qt callback sequencing; running fixed by stub. All external calls ok unless unsupported success prefix. Every pass has exact full projected state update; no production extrapolation',actions,unknownExtension:'finish-current-success not in native fixture; IR returns typed unknown at source continuation'};
const terminals=['bad','unknown'];const count=xs=>Object.fromEntries([...new Set(xs)].sort().map(k=>[k,xs.filter(x=>x===k).length]));
const minClass=xs=>{const m=new Map;return xs.map(x=>{const k=key(x);if(!m.has(k))m.set(k,m.size);return m.get(k)})};
function verifySource(a){
 assert.equal(a.format,'sbs.shadow-isolated-retry-distance-experiment/1');const s=a.evidenceMap;same(s.authority,authority);same(s.monitor,monitor);assert.equal(s.format,'sbs.shadow-isolated-retry-source/1');
 const states=[],seen=new Map(),seedCases={};function add(x){const k=key(x);if(!seen.has(k)){seen.set(k,states.length);states.push(x)}return seen.get(k)}
 for(const [i,c] of plan.controller.entries()){
  const z=initial(c),a=({retryAutosave:'retry',startAutosave:'start',scheduleAutosave:'schedule',finishAutosaveError:c.injected.resultGeneration===c.context.generation?'finish-current-error':'finish-stale-error'})[c.op];seedCases[c.id]=add(z);
  const d=direct(z,a);same({id:c.id,action:c.op,effects:d.effects,observed:observed(d.after)},evidence.controller[i],'independent native oracle');
 }
 same(seedCases,s.seedCases);assert.equal(states.length,s.seedCount);let transitions=0;
 for(let i=0;i<states.length;i++){assert(states.length<1024);same(states[i],s.states[i],'canonical state index');const row=s.records[i];assert.equal(row.length,actions.length);
  for(const [j,action] of actions.entries()){
   const d=direct(states[i],action);const to=d.tag==='pass'?add(d.after):null;
   same(row[j],{action,tag:d.tag,to,after:d.after,effects:d.effects,exit:d.exit,reason:null},'independent source transition');transitions++;
  }
 }
 same(states,s.states);assert.equal(s.records.length,states.length);const graph={identity:digest(s),actions,states:states.map((state,i)=>({id:'stub_'+i,fields:project(state),edges:s.records[i].map(e=>({action:e.action,kind:e.tag,...(e.tag==='pass'?{to:'stub_'+e.to}:{reason:e.tag==='bad'?'monitor event reached':e.reason??'unqualified'})}))}))};
 return {graph,states,seedCases,transitions};
}
function verifyGraph(c,base){
 const g=structuredClone(base.graph);const supplied=c.graph;const names=new Set;
 if(c.name==='closed-error-stub'){same(c.controls,[]);}
 else if(c.name==='open-success-prefix'){
  same(c.controls,[]);g.actions.push('finish-current-success');
  for(const [i,s] of base.states.entries()){const q=actual(s,'finish-current-success');const d=direct(s,'finish-current-success');same({tag:q.tag,after:q.after,effects:q.effects,exit:q.exit},d);assert.equal(q.tag,'unknown');g.states[i].edges.push({action:'finish-current-success',kind:'unknown',reason:q.reason})}
  g.identity=digest({origin:base.graph.identity,extension:monitor.unknownExtension,states:g.states});
 }else if(c.name==='missing-qualified-path'){
  assert.equal(c.controls.length,3);for(const t of c.controls){const k=t.id+'|'+t.action;assert(!names.has(k));names.add(k);const z=g.states.find(x=>x.id===t.id);assert(z);const edge=z.edges.find(e=>e.action===t.action);assert(edge);same(t.original,edge,'edge provenance');
   if(t.kind==='missing'){z.edges=z.edges.filter(e=>e.action!==t.action)}
   else{assert.equal(t.kind,'ambiguous');same(t.competing,['pass','bad']);assert.equal(edge.kind,'pass');z.edges=z.edges.map(e=>e.action===t.action?{action:e.action,kind:'unknown',reason:'CONTROLLED_CONFLICTING_PASS_AND_BAD'}:e)}
  }same(count(c.controls.map(x=>x.kind)),{ambiguous:1,missing:2});g.identity=digest({origin:base.graph.identity,controls:c.controls,states:g.states});
 }else assert.fail('unknown case');
 same(g,supplied,'full qualified graph');assert.equal(c.graphDigest,digest(g));const m=graphInput(g);same(c.original,{states:m.rows.length,actions:m.actions.length,explicit:m.explicit,missing:m.missing});return m;
}
const asInfinity=x=>x===null?Infinity:x;
function verifyPotential(m,p,validateProjection=true){
 const seed=minClass(m.rows.map(r=>p.seedFields.map(f=>r.values[m.fieldIndex.get(f)])));same(seed,p.seed);assert.equal(p.minMap.length,m.rows.length);const n=1+Math.max(...p.minMap);assert(n>=1&&new Set(p.minMap).size===n);assert(p.minMap.every(x=>Number.isInteger(x)&&x>=0&&x<n));const groups=Array.from({length:n},()=>[]);p.minMap.forEach((x,i)=>groups[x].push(i));
 // Structural split transcript check; no shortest-path calculation here.
 let current=seed.slice();assert.equal(p.levels[0],new Set(current).size);assert.equal(p.levels.length,p.splits.length+1);
 const tokens=i=>new Set(m.rows[i].edges.map(e=>e.kind==='pass'?'p:'+current[e.to]:e.kind));
 for(const [j,r] of p.splits.entries()){
  assert(['bad','unknown'].includes(r.requestedTerminal));assert(Number.isInteger(r.lower)&&r.lower>0&&(r.upper===null||r.upper>r.lower));
  const has=i=>tokens(i).has(r.token),yes=m.stateIndex.get(r.yesState),no=m.stateIndex.get(r.noState);
  assert(yes!==undefined&&no!==undefined&&current[yes]===r.splitBlock&&current[no]===r.splitBlock&&has(yes)&&!has(no));
  assert(r.mayPathPrefix.length>=1&&r.mayPathPrefix.length<=r.lower);
  assert.equal(r.mayPathPrefix[0].block,r.gapStartBlock);
  for(const [k,e] of r.mayPathPrefix.entries()){
   const blockMembers=current.flatMap((x,i)=>x===e.block?[i]:[]);
   assert(blockMembers.length&&blockMembers.some(i=>tokens(i).has(e.token)));
   if(k+1<r.mayPathPrefix.length){assert(blockMembers.every(i=>tokens(i).has(e.token)));assert.equal(e.token,'p:'+r.mayPathPrefix[k+1].block)}
   else same(e,{block:r.splitBlock,token:r.token});
  }
  const next=minClass(current.map((c,i)=>[c,c===r.splitBlock?has(i):null]));
  assert.equal(new Set(next).size,new Set(current).size+1);assert.equal(p.levels[j+1],new Set(next).size);current=next;
 }
 same(current,p.closedMap);for(let i=0;i<current.length;i++){const rep=current.indexOf(current[i]);assert.equal(p.minMap[i],p.minMap[rep]);}
 let lower=0,descent=0,canonical=0;const dense={};
 for(const t of terminals){const ds=p.D[t];assert.equal(ds.length,n);assert(ds.every(d=>d===null||Number.isInteger(d)&&d>=1&&d<=m.rows.length));const dist=p.minMap.map(i=>asInfinity(ds[i]));assert.equal(p.first[t].length,dist.length);
  for(const [i,row] of m.rows.entries()){
   const d=dist[i];let chosen=null;
   for(const e of row.edges){let cost=Infinity;if(e.kind===t)cost=1;else if(e.kind==='pass')cost=1+dist[e.to];
    assert(d<=cost,'lower bound inequality');lower++;
    if(cost!==Infinity&&cost===d&&chosen===null)chosen=e.action;
   }
   if(d!==Infinity){assert(chosen!==null,'strict descent witness missing');descent++;}
   assert.equal(p.first[t][i],chosen,'canonical first action');canonical++;
  }
  dense[t]={distance:Int32Array.from(dist.map(x=>x===Infinity?0:x)),first:p.first[t]};
 }
 const least=minClass(p.minMap.map((x,i)=>[seed[i],p.D.bad[x],p.D.unknown[x]]));assert.equal(new Set(least).size,n,'not minimum exact distance+seed classes');for(const members of groups)assert(members.every(i=>seed[i]===seed[members[0]]),'seed mixed');
 if(validateProjection){for(const h of monitor.horizons){const rawQ={horizon:h,observe:['deferred','snapshotEqual','reserved']},q=queryInput(m,rawQ),dist=describeDistances(m,h,dense),cert=regionCertificate(m,q,dist,projectDistances(m,q,dist));assert(check(mRaw(m),rawQ,cert));assert.equal(digest(cert),p.checks[h].certificate);same(count(dist.map(x=>x.verdict)),p.checks[h].verdicts)}}
 return {lower,descent,canonical,classes:n,structuralSplits:p.splits.length};
}
const graphByDigest=new Map();function mRaw(m){const g=graphByDigest.get(m.sha256);assert(g);return g}
const artifact=JSON.parse(fs.readFileSync(dir+'artifact.json'));const base=verifySource(artifact);same(artifact.cases.map(c=>c.name),['closed-error-stub','missing-qualified-path','open-success-prefix']);
const result={sourceTransitions:base.transitions,nativeIndependent:142,distinctSeedStates:new Set(Object.values(base.seedCases)).size,closure:base.states.length,cases:[]};
for(const c of artifact.cases){const m=verifyGraph(c,base);graphByDigest.set(m.sha256,c.graph);same(c.parts.map(p=>p.seedFields),[[],['deferred','snapshotEqual','reserved']]);result.cases.push({name:c.name,checks:c.parts.map(p=>verifyPotential(m,p)),graphDigest:c.graphDigest});}
const mustReject=(name,fn)=>{assert.throws(fn);return name};
const c=artifact.cases[0],m=verifyGraph(c,base),p=c.parts[0];const tests=[];
tests.push(mustReject('erased known distance',()=>{const x=structuredClone(p);x.D.bad[x.minMap.find((_,i)=>p.D.bad[p.minMap[i]]===2)]=null;verifyPotential(m,x,false)}));
tests.push(mustReject('wrong canonical first action',()=>{const x=structuredClone(p);const i=x.first.bad.findIndex(x=>x!==null);x.first.bad[i]='schedule';verifyPotential(m,x,false)}));
tests.push(mustReject('unsupported success projected pass',()=>{const x=structuredClone(artifact.cases[2]);x.graph.states[0].edges.at(-1).kind='pass';x.graph.states[0].edges.at(-1).to='stub_0';verifyGraph(x,base)}));
tests.push(mustReject('wrong missing original record',()=>{const x=structuredClone(artifact.cases[1]);x.controls[0].original.to='stub_0';verifyGraph(x,base)}));
tests.push(mustReject('duplicate conflicting controls',()=>{const x=structuredClone(artifact.cases[1]);x.controls[1]=x.controls[0];verifyGraph(x,base)}));
tests.push(mustReject('changed state-ID provenance',()=>{const x=structuredClone(c);x.graph.states[0].id='stub_1';verifyGraph(x,base)}));
tests.push(mustReject('unqualified production scope',()=>{const x=structuredClone(artifact);x.evidenceMap.monitor.environment='production';verifySource(x)}));
tests.push(mustReject('false native seed mapping',()=>{const x=structuredClone(artifact);x.evidenceMap.seedCases.retry_0=4;verifySource(x)}));
result.tamperRejected=tests;result.artifactDigest=digest(artifact);fs.writeFileSync(dir+'check-result.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));

import assert from 'node:assert/strict';import fs from 'node:fs';import {fileURLToPath} from 'node:url';import {actual,actions,authority,plan,evidence,initial,key,project,observed,same,digest,repo,names} from './source.mjs';import {direct} from './direct.mjs';
import {initialPartition,directional,intervalVerdict,closeDistances,minimizeClosedDistances,liftClosedBounds,exact,terminals} from './quotient.mjs';
const {graphInput,queryInput,verdict}=await import(repo+'/src/region/input.mjs');
const {solve,supportsDistance,describeDistances,regionCertificate,projectDistances}=await import(repo+'/src/region/solve.mjs');
const {check}=await import(repo+'/src/region/check.mjs');
const dir=fileURLToPath(new URL('.',import.meta.url));
const noReason=({tag,after,effects,exit})=>({tag,after,effects,exit});
const count=xs=>Object.fromEntries([...new Set(xs)].sort().map(k=>[k,xs.filter(x=>x===k).length]));
const monitor={format:'sbs.shadow-isolated-retry-monitor/1',event:'this.setAutosaveFailure',meaning:'first observed sticky autosave failure call, an adverse event not a contract violation',prefixRule:'bad only after known successful call; unknown if unqualified prefix before event',sourceLine:'apps/desktop/src/edit_persistence_coordinator.cpp:618',horizons:[0,1,2,4,100],environment:'isolated controller-probe.cpp actors, fixed Autosave current/stale result scripts; no subscriber/reentry, real worker, or real Qt callback sequencing; running fixed by stub. All external calls ok unless unsupported success prefix. Every pass has exact full projected state update; no production extrapolation',actions,unknownExtension:'finish-current-success not in native fixture; IR returns typed unknown at source continuation'};
const actionFor=c=>({retryAutosave:'retry',startAutosave:'start',scheduleAutosave:'schedule',finishAutosaveError:c.injected.resultGeneration===c.context.generation?'finish-current-error':'finish-stale-error'})[c.op];
for(const [i,c] of plan.controller.entries()){const state=initial(c),a=actionFor(c),ir=actual(state,a),ind=direct(state,a);same(noReason(ir),ind,'native case independently mapped '+c.id);same({id:c.id,action:c.op,effects:ir.effects,observed:observed(ir.after)},evidence.controller[i],'sealed native '+c.id);}
const states=[],index=new Map(),seedCases={};
function add(s){const k=key(s);if(!index.has(k)){index.set(k,states.length);states.push(s)}return index.get(k)}
for(const c of plan.controller)seedCases[c.id]=add(initial(c));
const seedCount=states.length,records=[];
for(let i=0;i<states.length;i++){
 assert(states.length<1024,'closure budget');
 const state=states[i],edges=[];
 for(const a of actions){
  const ir=actual(state,a),ind=direct(state,a);same(noReason(ir),ind,'closure source transition '+i+' '+a);
  const next=ir.tag==='pass'?add(ir.after):null;
  edges.push({action:a,tag:ir.tag,to:next,after:ir.after,effects:ir.effects,exit:ir.exit,reason:ir.reason});
 }
 records.push(edges);
}
assert.equal(states.length,records.length);
const evidenceMap={format:'sbs.shadow-isolated-retry-source/1',authority,monitor,seedCases,seedCount,states,records};
const baseGraph={identity:digest(evidenceMap),actions,states:states.map((s,i)=>({id:'stub_'+i,fields:project(s),edges:records[i].map(e=>({action:e.action,kind:e.tag,...(e.tag==='pass'?{to:'stub_'+e.to}:{reason:e.tag==='bad'?'monitor event reached':e.reason??'unqualified'} )}))}))};
const base={name:'closed-error-stub',graph:baseGraph,controls:[]};
const success={name:'open-success-prefix',graph:structuredClone(baseGraph),controls:[]};
success.graph.actions.push('finish-current-success');
for(const [i,s] of states.entries()){const x=actual(s,'finish-current-success'),y=direct(s,'finish-current-success');same(noReason(x),y);assert.equal(x.tag,'unknown');success.graph.states[i].edges.push({action:'finish-current-success',kind:'unknown',reason:x.reason});}
success.graph.identity=digest({origin:baseGraph.identity,extension:monitor.unknownExtension,states:success.graph.states});
const missing={name:'missing-qualified-path',graph:structuredClone(baseGraph),controls:[]};
const seed=seedCases.error_newer_debounced;const state=baseGraph.states[seed];
// The one known shortest path: start or retry updates snapshot; withhold a
// selected pass edge and a known bad edge in a different row. All other records unchanged.
const pass=state.edges.find(e=>e.action==='start');assert.equal(pass.kind,'pass');const target=baseGraph.states.find(s=>s.id===pass.to);const bad=target.edges.find(e=>e.action==='finish-current-error');assert.equal(bad.kind,'bad');
for(const [s,e] of [[state,pass],[target,bad]]){const t=missing.graph.states.find(q=>q.id===s.id);t.edges=t.edges.filter(q=>q.action!==e.action);missing.controls.push({id:s.id,action:e.action,original:e,kind:'missing'})}
const conflictState=baseGraph.states[seedCases.error_newer_deferred_reserved];const conflictEdge=conflictState.edges.find(e=>e.action==='schedule');assert.equal(conflictEdge.kind,'pass');
const cm=missing.graph.states.find(x=>x.id===conflictState.id);cm.edges=cm.edges.map(e=>e.action===conflictEdge.action?{action:e.action,kind:'unknown',reason:'CONTROLLED_CONFLICTING_PASS_AND_BAD'}:e);missing.controls.push({id:cm.id,action:conflictEdge.action,original:conflictEdge,kind:'ambiguous',competing:['pass','bad']});
missing.graph.identity=digest({origin:baseGraph.identity,controls:missing.controls,states:missing.graph.states});
const duplicate=structuredClone(baseGraph);duplicate.states[0].edges.push({...duplicate.states[0].edges[0]});assert.throws(()=>graphInput(duplicate));
function forward(m,i,t){const visited=new Set([i]),q=[{i,d:0,word:[]}];for(let j=0;j<q.length;j++){const x=q[j];for(const e of m.rows[x.i].edges){const word=[...x.word,e.action];if(e.kind===t)return {distance:x.d+1,word};if(e.kind==='pass'&&!visited.has(e.to)){visited.add(e.to);q.push({i:e.to,d:x.d+1,word})}}}return {distance:null,word:[]}}
function certificate(c){
 const m=graphInput(c.graph),oracle=m.rows.map((r,i)=>Object.fromEntries(terminals.map(t=>[t,forward(m,i,t)])));const q= {horizon:2,observe:['deferred','snapshotEqual','reserved']};
 const infos=[];for(const seedFields of [[],q.observe]){
  const seed=initialPartition(m,r=>seedFields.map(f=>r.values[m.fieldIndex.get(f)]));const b=directional(m,seed),closed=closeDistances(m,seed),map=minimizeClosedDistances(m,seed,closed.map),final=directional(m,map),dense=liftClosedBounds(m,map,supportsDistance);
  const D=Object.fromEntries(terminals.map(t=>[t,final.may[t]]));const first=Object.fromEntries(terminals.map(t=>[t,dense[t].first]));const checks={};
  for(const h of monitor.horizons){const qq={...q,horizon:h},norm=queryInput(m,qq),dist=describeDistances(m,h,dense);dist.forEach((x,i)=>{assert.equal(x.bad,oracle[i].bad.distance);assert.equal(x.unknown,oracle[i].unknown.distance);assert.equal(x.badFirst,oracle[i].bad.word[0]??null);assert.equal(x.unknownFirst,oracle[i].unknown.word[0]??null);assert.equal(x.verdict,verdict(x.bad??Infinity,x.unknown??Infinity,h))});const lifted=regionCertificate(m,norm,dist,projectDistances(m,norm,dist));const fine=solve(c.graph,qq);same(lifted,fine,'native region certificate');assert(check(c.graph,qq,lifted));checks[h]={certificate:digest(fine),verdicts:count(dist.map(x=>x.verdict)),initialBounds:count(seed.map(i=>intervalVerdict(b,i,h)))};}
  infos.push({seedFields,seed,closedMap:closed.map,levels:closed.levels,splits:closed.splits,minMap:map,D,first,checks,labeledExact:exact(m,map,'labeled'),unlabeledExact:exact(m,map,'unlabeled')});
 }
 c.graphDigest=digest(c.graph);c.oracleDigest=digest(oracle);c.distances=Object.fromEntries(terminals.map(t=>[t,count(oracle.map(x=>String(x[t].distance)))]));c.parts=infos;c.original={states:m.rows.length,actions:m.actions.length,explicit:m.explicit,missing:m.missing};c.witnesses=Object.fromEntries(['error_newer_debounced','error_newer_deferred','error_newer_deferred_reserved','error_same_snapshot'].map(k=>[k,oracle[seedCases[k]]]));return c;
}
const cases=[base,missing,success].map(certificate);
const artifact={format:'sbs.shadow-isolated-retry-distance-experiment/1',evidenceMap,cases};
fs.writeFileSync(dir+'artifact.json',JSON.stringify(artifact)+'\n');
const summary={format:artifact.format,digest:digest(artifact),planSeal:authority.planSeal,evidenceSeal:authority.evidenceSeal,controllerIR:authority.controllerIR,nativeControllerRows:142,seedCount,closureStates:states.length,closureEdges:states.length*actions.length,caseSummary:cases.map(x=>({name:x.name,graphDigest:x.graphDigest,original:x.original,distances:x.distances,witnesses:x.witnesses,controls:x.controls,partitions:x.parts.map(p=>({seedFields:p.seedFields,levels:p.levels,minimumClasses:new Set(p.minMap).size,checks:p.checks,labeledExact:p.labeledExact,unlabeledExact:p.unlabeledExact}))}))};
fs.writeFileSync(dir+'summary.json',JSON.stringify(summary,null,2)+'\n');console.log(JSON.stringify(summary,null,2));

import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {initialPartition,refine,exact,directional,intervalVerdict,liftExact,closeDistances,liftClosedBounds,minimizeClosedDistances,terminals} from './quotient.mjs';
const repo=process.env.SBS_REPO_ROOT??'/Users/g4i/lab/code-formalization';
const read=p=>fs.readFileSync(repo+'/'+p);
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const pins=JSON.parse(fs.readFileSync(new URL('pins.json',import.meta.url)));
for(const [p,h] of Object.entries(pins))assert.equal(sha(read(p)),h,'drift '+p);
const imp=p=>import(pathToFileURL(repo+'/'+p).href);
const {historyMachine}=await imp('experiments/refinement/history.mjs');
const {jsonDigest}=await imp('src/transfer/challenge.mjs');
const {monitor,augment}=await imp('src/region/compile.mjs');
const {graphInput,queryInput,verdict}=await imp('src/region/input.mjs');
const {solve,check,replay,regionCertificate,describeDistances,projectDistances,supportsDistance}=await imp('src/region/solve.mjs');
const {planProbes}=await imp('src/region/probes.mjs');
const plan=JSON.parse(read('experiments/assurance/evidence/history/plan.json'));
const reqs=['buttons','cursor','opaque'].map(n=>[n,JSON.parse(read('experiments/region/requests/'+n+'.json'))]);
// Copy exactly the small pure graph adapter slice from the pinned actual
// module; never import historyContext (it verifies a broad plan), call
// native capture, Git or external processes.
const source=read('experiments/region/history/model.mjs').toString();
const x=source.indexOf('export const stateId =');
assert(x>=0);
const slice=source.slice(x).replace(/^export /gm,'');
const historyGraph=Function('jsonDigest',slice+'\nreturn historyGraph;')(jsonDigest);
let srcBasis=read('experiments/region/history/index.mjs').toString();
const ba=srcBasis.indexOf('export function basisFor'),bb=srcBasis.indexOf('export async function fresh');
assert(ba>=0&&bb>ba);
const basisFor=Function(srcBasis.slice(ba,bb).replace(/^export /gm,'')+'\nreturn basisFor;')();
function smallHistory(req){
 const version=plan.versions.find(v=>v.revision===req.input.revision);
 assert(version);
 const m=historyMachine(version.ir);
 const states=m.states.filter(s=>s.n<=6);
 assert.equal(states.length,21);
 const actions=req.input.moves.flatMap(move=>req.input.environments.map(environment=>({move,environment,name:move+'.'+environment})));
 // n≤6 is an explicit new restricted closed component for only
 // undo/redo. No old source scope silently expanded to whole app.
 assert(actions.every(a=>['undo','redo'].includes(a.move)));
 const scope={kind:'ARCHIVED_ADMITTED_HISTORY_IR_RESTRICTED_COMPONENTS',irSha256:jsonDigest(version.ir),planSeal:plan.seal,
   source_revision:version.revision,physical_n_range:[1,6],actions:actions.map(a=>a.name),restriction:'all cursors for n≤6, undo/redo conserve n; no edit/push or user data/real runtime'};
 const graph=historyGraph({actions,source:scope,machine:{...m,states}});
 const observed=monitor(graph,req.requirement);
 const basis=basisFor(graph).filter(a=>observed.states.every(s=>s.edges.some(e=>e.action===a&&e.kind==='pass')));
 const final=augment(observed,req.query.observe,basis,req.query.horizon);
 return {scope,graph,observed,final,basis};
}
function compressedCert(graph,query,map,kind){
 const m=graphInput(graph),q=queryInput(m,query);
 const dense=kind==='distance-closed'?liftClosedBounds(m,map,supportsDistance):liftExact(m,map,kind,supportsDistance);
 const distances=describeDistances(m,q.horizon,dense);
 return regionCertificate(m,q,distances,projectDistances(m,q,distances));
}
function evaluate(graph,query,seed,tag){
 const model=graphInput(graph),fine=solve(graph,query);
 assert(check(graph,query,fine));
 const lows=directional(model,seed),gaps=[];
 const counts={safe:0,bad:0,unknown:0,UNRESOLVED_ABSTRACTION:0};
 for(let i=0;i<model.rows.length;i++){
  for(const t of terminals){
   const c=seed[i],L=lows.may[t][c],D=fine.distances[i][t],UC=lows.mustCover[t][c],UA=lows.mustAdaptive[t][c],UU=lows.mustUniform[t][c];
   const num=x=>x??Infinity;
   assert(num(L)<=num(D)&&num(D)<=num(UC)&&num(UC)<=num(UA)&&num(UA)<=num(UU));
   if(num(L)<num(D)||num(D)<num(UC))gaps.push({id:model.rows[i].id,terminal:t,lower:L,exact:D,upperCover:UC,upperAdaptive:UA,upperUniform:UU});
  }
  const v=intervalVerdict(lows,seed[i],query.horizon);counts[v]++;
  if(v!=='UNRESOLVED_ABSTRACTION')assert.equal(v,fine.distances[i].verdict);
 }
 let summaries={};
 for(const kind of ['labeled','unlabeled']){
  const r=refine(model,seed,kind),c=compressedCert(graph,query,r.map,kind);
  assert.deepEqual(c,fine);
  assert(check(graph,query,c));
  let words=0;
  for(const row of fine.distances)for(const t of terminals){assert.deepEqual(replay(graph,c,row.id,t),replay(graph,fine,row.id,t));if(row[t]!==null)words++}
  summaries[kind]={levels:r.levels,map:r.map,firstSplit:r.first,certificate_sha256:jsonDigest(c),finite_witnesses_replayed:words};
 }
 const dc=closeDistances(model,seed),lifted=compressedCert(graph,query,dc.map,'distance-closed');
 assert.deepEqual(lifted,fine);assert(check(graph,query,lifted));
 const mm=minimizeClosedDistances(model,seed,dc.map),minimal=compressedCert(graph,query,mm,'distance-closed');
 assert.deepEqual(minimal,fine);assert(check(graph,query,minimal));
 const minBound=new Set(fine.distances.map((d,i)=>JSON.stringify([seed[i],d.bad,d.unknown]))).size;
 assert.equal(new Set(mm).size,minBound);
 const mb=directional(model,mm);
 const adaptiveGaps=terminals.reduce((n,t)=>n+mb.may[t].filter((x,i)=>x!==mb.mustAdaptive[t][i]).length,0);
 const directed={levels:dc.levels,map:dc.map,splits:dc.splits,labeledExact:exact(model,dc.map,'labeled'),unlabeledExact:exact(model,dc.map,'unlabeled'),certificate_sha256:jsonDigest(lifted),
   minimalDistancePartition:{map:mm,classes:minBound,adaptiveGaps,labeledExact:exact(model,mm,'labeled'),unlabeledExact:exact(model,mm,'unlabeled'),certificate_sha256:jsonDigest(minimal)}};
 return {tag,states:model.rows.length,actions:model.actions,distanceDirected:directed,seedClasses:new Set(seed).size,seedLabeledExact:exact(model,seed,'labeled'),seedUnlabeledExact:exact(model,seed,'unlabeled'),
   certificate_sha256:jsonDigest(fine),fine_counts:fine.counts,directional:{resolved:counts,gaps:gaps.length,firstGaps:gaps.slice(0,5)},
   refined:summaries,certificate_equal:true};
}
const actual=[];
for(const [name,req] of reqs){
 const z=smallHistory(req);const m=graphInput(z.final);
 const seed=initialPartition(m,r=>req.query.observe.map(f=>r.values[m.fieldIndex.get(f)]));
 const small=evaluate(z.final,req.query,seed,name+'-observed');
 // Compare a more aggressive distance-only partition, intentionally
 // ignores fine observations; they remain in lifted certificate.
 const zero=initialPartition(m),all=evaluate(z.final,req.query,zero,name+'-distance-only');
 // Exact same raw transition structure, different monitor => terminal
 // labels may differ. A raw all-pass quotient cannot be reused blindly.
 const plain=monitor(z.graph,{id:'all_pass',ensure:['lit',true]});
 const rawModel=graphInput(plain),rawMap=refine(rawModel,initialPartition(rawModel),'labeled').map;
 const goalRequal={rawClasses:new Set(rawMap).size,monitoredLabeledExact:exact(graphInput(z.observed),rawMap,'labeled')};
 if(name!=='opaque')assert(!goalRequal.monitoredLabeledExact);
 // Fine probe receipts must remain bound to original graph and fine IDs.
 const c=solve(z.final,req.query),r=refine(m,zero,'unlabeled'),l=compressedCert(z.final,req.query,r.map,'unlabeled');
 const closed=closeDistances(m,zero),minMap=minimizeClosedDistances(m,zero,closed.map),minCert=compressedCert(z.final,req.query,minMap,'distance-closed');
 assert.deepEqual(planProbes(z.final,c,4,req.query),planProbes(z.final,l,4,req.query));
 assert.deepEqual(planProbes(z.final,c,4,req.query),planProbes(z.final,minCert,4,req.query));
 actual.push({name,scope:z.scope,basis:z.basis,graphSha:jsonDigest(z.final),observedPartition:small,distanceOnly:all,goalRequal,probePlanSha:jsonDigest(planProbes(z.final,c,4,req.query))});
}
// Existing region semantics fixture extracted as an exact source slice.
const testSource=read('test/region-solve.test.mjs').toString();
const pa=testSource.indexOf('const pass ='),pb=testSource.indexOf('function twoReads');
assert(pa>=0&&pb>pa);
const origPaths=Function(testSource.slice(pa,pb)+'\nreturn paths;')();
const existingGraph=origPaths(),existing=evaluate(existingGraph,{horizon:2,observe:[]},initialPartition(graphInput(existingGraph)),'existing-region-paths');
// Two swapped labeled environments: exact for unlabeled current query,
// not equivalent label words or after restricting to normal environment.
const pass=(action,to)=>({action,kind:'pass',to}),bad=action=>({action,kind:'bad'});
const envGraph={identity:'synthetic-swapped-environment',actions:['normal','fault'],states:[
 {id:'x',fields:{kind:'x'},edges:[bad('normal'),pass('fault','x')]},
 {id:'y',fields:{kind:'y'},edges:[pass('normal','y'),bad('fault')]}
]};
const em=graphInput(envGraph),em0=initialPartition(em);
assert(exact(em,em0,'unlabeled')&&!exact(em,em0,'labeled'));
const ev=evaluate(envGraph,{horizon:1,observe:[]},em0,'swapped-environment');
const ecert=compressedCert(envGraph,{horizon:1,observe:[]},em0,'unlabeled');
assert.deepEqual(ecert.distances.map(r=>r.badFirst),['normal','fault']);
const restricted={...envGraph,identity:'synthetic-only-normal',actions:['normal'],states:envGraph.states.map(r=>({...r,edges:r.edges.filter(e=>e.action==='normal')}))};
assert(!exact(graphInput(restricted),em0,'unlabeled'));
const restrictedEv=evaluate(restricted,{horizon:1,observe:[]},em0,'restricted-environment');
assert.deepEqual(solve(restricted,{horizon:1,observe:[]}).distances.map(r=>r.verdict),['bad','safe']);
// Removing an edge without removing its globally admitted action does NOT
// restrict environment; graphInput synthesizes unknown that can affect verdict.
const omitted={...envGraph,identity:'missing-not-disabled',states:envGraph.states.map(r=>({...r,edges:r.edges.filter(e=>e.action==='normal')}))};
assert.deepEqual(solve(omitted,{horizon:1,observe:[]}).distances.map(r=>r.verdict),['bad','unknown']);
// May spurious path switches representatives in block Y.
const hazard={identity:'synthetic-fiber-switch',actions:['go'],states:[
 {id:'a0',fields:{block:'X'},edges:[pass('go','b0')]},
 {id:'a1',fields:{block:'X'},edges:[pass('go','b1')]},
 {id:'b0',fields:{block:'Y'},edges:[pass('go','b0')]},
 {id:'b1',fields:{block:'Y'},edges:[bad('go')]}
]};
const hm=graphInput(hazard),hmap=initialPartition(hm,r=>r.values[0]);
const hv=evaluate(hazard,{horizon:2,observe:['block']},hmap,'fiber-switch');
const hd=directional(hm,hmap);
assert.equal(hd.may.bad[hmap[0]],2);assert.equal(hd.mustAdaptive.bad[hmap[0]],null);
assert.equal(solve(hazard,{horizon:2,observe:['block']}).distances[0].bad,null);
// Equal distance but different provenance: missing vs explicit unknown.
const provenance={identity:'synthetic-unknown-provenance',actions:['x'],states:[
 {id:'m',fields:{kind:'left'},edges:[]},
 {id:'u',fields:{kind:'right'},edges:[{action:'x',kind:'unknown',reason:'external'}]}
]};
const pm=graphInput(provenance),pmap=initialPartition(pm);
assert(exact(pm,pmap,'labeled'));
const pv=evaluate(provenance,{horizon:1,observe:['kind']},pmap,'unknown-provenance');
const pc=compressedCert(provenance,{horizon:1,observe:['kind']},pmap,'labeled');
assert.equal(pc.counts.missing,1);assert.equal(pm.rows[0].edges[0].missing,true);assert.equal(pm.rows[1].edges[0].reason,'external');
// Cover upper improves on same-target adaptive upper: x/y have the same
// distance pair, but their shortest unknown paths use different classes.
const coverGraph={identity:'synthetic-cover-not-common-target',actions:['a','b'],states:[
 {id:'b',fields:{label:'b'},edges:[bad('a'),pass('b','b')]},
 {id:'u1',fields:{label:'u1'},edges:[bad('a'),{action:'b',kind:'unknown'}]},
 {id:'u2',fields:{label:'u2'},edges:[pass('a','u2'),{action:'b',kind:'unknown'}]},
 {id:'x',fields:{label:'x'},edges:[pass('a','b'),pass('b','u1')]},
 {id:'y',fields:{label:'y'},edges:[pass('a','b'),pass('b','u2')]}
]};
const cm=graphInput(coverGraph),cv=evaluate(coverGraph,{horizon:2,observe:['label']},initialPartition(cm),'cover-vs-common-target');
const cg=cv.distanceDirected.minimalDistancePartition.map,cb=directional(cm,cg);
assert.equal(cg[3],cg[4]);assert.equal(new Set(cg).size,4);
assert.equal(cb.may.unknown[cg[3]],2);assert.equal(cb.mustCover.unknown[cg[3]],2);assert.equal(cb.mustAdaptive.unknown[cg[3]],null);
const result={status:'EXACT_LIFT_AND_DIRECTIONAL_BOUND_VALIDATED',authority:'PINNED_ARCHIVED_IR_SMALL_CLOSED_COMPONENTS_AND_DECLARED_SYNTHETIC_CONTROLS; NO_APP_OR_NATIVE_OR_TIMING',actual,existing,
 controls:{swappedEnvironment:ev,restrictedEnvironment:restrictedEv,omittedActionVerdicts:solve(omitted,{horizon:1,observe:[]}).distances.map(r=>r.verdict),
 fiberSwitch:hv,coverVsCommonTarget:cv,unknownProvenance:pv,unknownReasons:[pm.rows[0].edges[0].reason,pm.rows[1].edges[0].reason]}};
console.log(JSON.stringify(result,null,2));

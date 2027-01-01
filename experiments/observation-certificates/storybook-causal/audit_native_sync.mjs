/* Restricted, in-memory execution of frozen nativeSync.ts and history.ts
   with explicit mocks. NOT an app build, native transaction, or full merge test. */
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const out=path.dirname(new URL(import.meta.url).pathname);
const repo=path.join(process.env.HOME,'lab/storybook-co-editor');
const sbs=path.join(process.env.HOME,'lab/code-formalization');
const rev='9e3353d39418f1577248dfe74d986099ebd4e16f';
const tsPath=path.join(repo,'app/node_modules/typescript/lib/typescript.js');
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(readFileSync(tsPath)),'569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39');
const ts=createRequire(import.meta.url)(tsPath);assert.equal(ts.version,'6.0.3');
const gitEnv={...process.env,GIT_NO_REPLACE_OBJECTS:'1',GIT_NO_LAZY_FETCH:'1',GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0'};
const git=(...args)=>execFileSync('git',['--no-replace-objects','-C',repo,...args],{env:gitEnv,maxBuffer:4*1024*1024});
const files=['app/src/project/nativeSync.ts','app/src/project/history.ts','app/src/ProjectContext.tsx',
  'app/src/project/nativeSync.test.ts','app/src/project/migrate.ts','app/src/project/reconcile.ts',
  'app/src-tauri/src/project_operations.rs','app/src-tauri/src/project_manager.rs',
  'app/src-tauri/src/project_storage.rs','app/src-tauri/src/project_composition.rs','app/src-tauri/src/project_model.rs'];
const source={};const binding={};
for(const f of files){
  const raw=git('show',rev+':'+f);source[f]=raw.toString('utf8');assert.ok(Buffer.from(source[f]).equals(raw));
  binding[f]={sha256:sha(raw),blob:git('rev-parse',rev+':'+f).toString().trim(),liveSha256:sha(readFileSync(path.join(repo,f))),liveEqual:sha(readFileSync(path.join(repo,f)))===sha(raw)};
}
const plan=JSON.parse(readFileSync(path.join(sbs,'experiments/retry/storybook/plan.json')));
for(const p of plan.extraction.sources){if(binding[p.file])assert.equal(binding[p.file].sha256,p.sha256)}
const nativeSrc=source['app/src/project/nativeSync.ts'];
const rust=source['app/src-tauri/src/project_operations.rs'];
const storage=source['app/src-tauri/src/project_storage.rs'];
const ctx=source['app/src/ProjectContext.tsx'];
const anchors=[
  [nativeSrc,'if (!deferred || !isEarlierRevision(update.state.last_modified, deferred.state.last_modified))'],
  [nativeSrc,'if (incoming.last_modified === project.nativeState.last_modified'],
  [nativeSrc,'const state = project.state;\n        const expected = project.nativeState;'],
  [nativeSrc,'if (project.nativeState === expected)'],
  [nativeSrc,'if (project.state === state) project.versionKind = undefined;'],
  [nativeSrc,'if (deferred && isActive()) receiveNativeUpdate(deferred);'],
  [nativeSrc,'if (project.nativeState === state) return state;'],
  [nativeSrc,'project.nativeState !== previous'],
  [rust,'if expected_last_modified.is_some_and(|expected| expected != current.state.last_modified)'],
  [rust,'.is_some_and(|(incoming, stored)| incoming < stored)'],
  [rust,'snapshot.state.last_modified = next_revision(expected_last_modified);'],
  [rust,'emit_external_project_update(app, &snapshot, expected_last_modified, source)?;'],
  [storage,'std::fs::write(&temporary, content).and_then(|()| std::fs::rename(&temporary, state_file))'],
  [ctx,'state.last_modified = sameProjectContent(current, state) ? current.last_modified : nextProjectRevision(current.last_modified);'],
  [ctx,'project.state = { ...project.state, project_name: projectName };'],
  [ctx,'const task = syncTail.current.then(async () => {']
];
for(const [src,a] of anchors) assert.ok(src.includes(a),a);
function compile(file){
 const r=ts.transpileModule(source[file],{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
 return new Function('require','module','exports',r.outputText);
}
const histWrap=compile('app/src/project/history.ts'), history={exports:{}};
histWrap(s=>{throw Error('unexpected runtime import '+s)},history,history.exports);
const wrap=compile('app/src/project/nativeSync.ts');
const clock=t=>new Date(Date.UTC(2026,11,15)+t).toISOString();
const base={last_modified:clock(0),project_name:'Book',canvas_width:640};
const submitted={...base,canvas_width:700,last_modified:clock(2)};
const update=(t,id='evt'+t,workspace='W')=>({workspace_id:workspace,state:{...base,last_modified:typeof t==='number'?clock(t):t,canvas_width:900},source:id,token:id});
function fixture(transport,opts={}){
 let merges=0;
 const m={exports:{}};
 const deps={
 '@tauri-apps/api/core':{invoke:transport},
 './migrate':{migrateProjectState:raw=>({...raw})},
 './history':history.exports,
 './reconcile':{
   nextProjectRevision:prev=>new Date(Date.parse(prev)+1).toISOString(),
   reconcileExternalProject:(_prior,_local,incoming)=>{merges++;return {state:incoming,conflict:false}}
 }};
 wrap(s=>{assert.ok(s in deps,'unexpected import '+s);return deps[s]},m,m.exports);
 const p={workspaceId:'W',path:null,state:opts.state||submitted,nativeState:base,needsMigration:false,versionKind:'raw'};
 return {p,api:m.exports,merges:()=>merges};
}
// The real deferral path does not call migration/reconcile. Check complete
// representative identity, not just independent revision/count marginals.
function fold(events){
 const {p,api,merges}=fixture(()=>{throw Error('unexpected call')});
 p.publishing=submitted;
 for(const x of events){assert.equal(api.reconcileNativeSnapshot(p,x),null);assert.equal(p.state,submitted);assert.equal(p.nativeState,base)}
 assert.equal(merges(),0);
 return p.deferredNativeUpdate;
}
function maxRight(events){
 let winner;
 for(const e of events){
  if(e.workspace_id!=='W')continue;
  if(!winner||Date.parse(e.state.last_modified)>=Date.parse(winner.state.last_modified))winner=e;
 }
 return winner;
}
let seed=20270101;
const rng=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
let traces=0, events=0;
for(let i=0;i<128;i++){
 const xs=Array.from({length:rng(20)},(_,j)=>update(rng(9)-3,'seq'+i+':'+j,rng(5)===0?'other':'W'));
 const expected=maxRight(xs);assert.equal(fold(xs),expected);
 const k=rng(xs.length+1),left=fold(xs.slice(0,k)),right=fold(xs.slice(k));
 assert.equal(fold([left,right].filter(Boolean)),expected);
 traces++;events+=xs.length;
}
// Independent all-stream winner theorem, checked against actual source fold
// on small product fixtures (not production schedules).
const rank=e=>!e||e.workspace_id!=='W'?-Infinity:Date.parse(e.state.last_modified);
function allWinnerCandidates(options){
 const mins=options.map(g=>Math.min(...g.map(rank)));
 const pre=[],suf=[];
 let m=-Infinity;
 for(let j=0;j<mins.length;j++){pre[j]=m;m=Math.max(m,mins[j])}
 m=-Infinity;
 for(let j=mins.length-1;j>=0;j--){suf[j]=m;m=Math.max(m,mins[j])}
 const poss=new Set();
 if(mins.every(t=>t===-Infinity))poss.add('NO_EVENT');
 for(let j=0;j<options.length;j++)for(const e of options[j]){
  const t=rank(e);
  if(t!==-Infinity&&pre[j]<=t&&suf[j]<t)poss.add(e.token);
 }
 return poss;
}
let productChecks=0,productStreams=0,candidateOccurrences=0;
for(let k=0;k<48;k++){
 const groups=Array.from({length:1+rng(4)},(_,i)=>Array.from({length:1+rng(3)},(_,j)=>rng(5)===0?undefined:update(rng(6),'product'+k+':'+i+':'+j,rng(7)===0?'other':'W')));
 const estimated=allWinnerCandidates(groups),observed=new Set();
 function visit(i,seq){
  if(i===groups.length){observed.add(fold(seq.filter(Boolean))?.token??'NO_EVENT');productStreams++;return}
  for(const x of groups[i])visit(i+1,[...seq,x]);
 }
 visit(0,[]);
 assert.deepEqual([...estimated].sort(),[...observed].sort());
 candidateOccurrences+=groups.reduce((n,g)=>n+g.length,0);
 productChecks++;
}
const first=update(4,'first'),second=update(4,'second');
assert.equal(fold([first,second]),second);
const invalid=update('invalid-revision','invalid'),high=update(2,'high'),low=update(1,'low');
assert.ok(Number.isNaN(Date.parse(invalid.state.last_modified)));
const leftAssoc=fold([fold([high,invalid]),low]);
const rightAssoc=fold([high,fold([invalid,low])]);
assert.equal(leftAssoc,low);assert.equal(rightAssoc,high); // source behavior with invalid timestamp

// Execute actual first synchronize attempt with controlled transport. Stop at
// first subsequent external call to avoid pretending this stub proves merge/read
// and full eventual synchronization. Both possible outcomes are intentionally
// allowed in the upper fixture; genuine native causality narrows the pairs.
async function attempt(outcome,deferred,opts={}){
 const calls=[],received=[];
 let resume;
 let stillActive=true;
 const f=fixture((cmd,args)=>{
  calls.push({cmd,expectedLastModified:args.expectedLastModified});
  if(calls.length===1){assert.equal(cmd,'update_project_state');assert.equal(args.state,submitted);assert.equal(args.expectedLastModified,base.last_modified);
      return new Promise((resolve,reject)=>resume=()=>outcome==='success'?resolve(undefined):reject('STALE_PROJECT_STATE'))}
  return Promise.reject(new Error('STOP_AFTER_FIRST_ATTEMPT'));
 });
 const {p,api}=f;
 const op=api.synchronizeProject(p,()=>stillActive,e=>{const r=api.reconcileNativeSnapshot(p,e);received.push({token:e.token,accepted:!!r});});
 assert.ok(resume);assert.equal(p.publishing,submitted);
 if(deferred)assert.equal(api.reconcileNativeSnapshot(p,deferred),null);
 if(opts.rebindEqual) p.state={...submitted};
 if(opts.switchAway)stillActive=false;
 resume();
 let exit;
 try{const result=await op;assert.equal(result,submitted);exit='return_submitted'}catch(e){exit=e.message}
 assert.equal(p.publishing,undefined);assert.equal(p.deferredNativeUpdate,undefined);
 return {outcome,deferred:deferred?.token??null,received,calls,exit,versionKind:p.versionKind??null,baseIsSubmitted:p.nativeState===submitted};
}
const items=[];
for(const outcome of ['success','conflict']){
 for(const [band,e] of [['absent',undefined],['older',update(-1,'older')],['at_e',update(0,'at_e')],['mid',update(1,'mid')],['at_s',update(2,'at_s')],['above',update(3,'above')]]){
  const a=await attempt(outcome,e);
  const threshold=outcome==='success'?2:0;
  const expected=!!e&&Date.parse(e.state.last_modified)>Date.parse(clock(threshold));
  assert.equal(a.received.some(x=>x.accepted),expected);
  assert.equal(a.received.length,e?1:0);
  assert.equal(a.exit,outcome==='success'&&!expected?'return_submitted':'STOP_AFTER_FIRST_ATTEMPT');
  if(outcome==='success')assert.equal(a.baseIsSubmitted,!expected);
  items.push({band,...a,passesNecessaryNativeMonotonicity:outcome!=='success'||!e||Date.parse(e.state.last_modified)<=Date.parse(clock(0))||Date.parse(e.state.last_modified)>Date.parse(clock(2))});
 }
}
const same=await attempt('success',undefined),equalCopy=await attempt('success',undefined,{rebindEqual:true});
assert.equal(same.versionKind,null);assert.equal(equalCopy.versionKind,'raw');
const switched=await attempt('success',update(3,'late'),{switchAway:true});
assert.equal(switched.exit,'PROJECT_WORKSPACE_CHANGED');assert.equal(switched.received.length,0);
// Same numeric time with noncanonical string vs canonical current: code accepts.
// Not claimed genuine native events use noncanonical strings.
const isoAlias=update('2026-12-15T00:00:00.000+00:00','alias');
assert.equal(Date.parse(isoAlias.state.last_modified),Date.parse(base.last_modified));
const alias=fixture(()=>{throw Error('unexpected invoke')});
assert.ok(alias.api.reconcileNativeSnapshot(alias.p,isoAlias));
// Native metadata equal revision conditional counterexample is a guard model,
// not executed Rust. Frozen Rust source checks expected string and < (not <=),
// save_revision renames payload, no version bump in this path.
const oldState={rev:base.last_modified,name:'Book'};
const aState={...oldState,name:'Book A'},bState={...oldState,name:'Book B'};
function guard(expected,incoming,stored){return expected===stored.rev && !(Date.parse(incoming.rev)<Date.parse(stored.rev))}
assert.ok(guard(oldState.rev,aState,oldState));
assert.ok(guard(oldState.rev,bState,aState));
// Under monotonic genuine native event creation, success at e permits events
// at most e (created before), or strictly greater s (after). Algebraic finite check.
let relations=0;
for(let e=0;e<5;e++)for(let s=e+1;s<6;s++)for(let d=-1;d<8;d++){
 const successAllowed=d<=e||d>s;
 if(successAllowed){assert.equal(d>s,d>e);relations++}
}
const evidence={revision:rev,bindings:binding,typescript_sha256:sha(readFileSync(tsPath)),anchor_count:anchors.length,
  actual_typescript_slices:['nativeSync.ts','history.ts'],declared_mock_dependencies:['@tauri-apps/api/core invoke','migrate shallow copy','reconcileExternalProject returns incoming, no conflict','nextProjectRevision controlled +1'],
  actual_deferral_fold_traces:traces,actual_deferral_fold_events:events,independent_product_checks:productChecks,independent_product_streams:productStreams,independent_candidate_occurrences:candidateOccurrences,
  equal_timestamp_last_payload:true,invalid_date_nonassociative:{left:leftAssoc.token,right:rightAssoc.token},
  actual_first_attempt_cases:items,local_same_reference:same,local_equal_copy:equalCopy,switched_after_mock_transport_resolve:switched,
  alias_same_numeric_time_accepted:true,conditional_native_equal_timestamp_guards:{first:true,second:true,states:[oldState,aState,bState],actual_rust_executed:false},
  monotone_success_allowed_small_cases:relations,
  limits:'In-memory TypeScript transpile of frozen files, not app build. Controlled dependencies; no production merge, React, Rust, filesystem, transport timing, or full concurrency reachability proof. Upper fixture includes impossible pairs under genuine native monotonic causal model. Source inspection and conditional theorem separately.'};
writeFileSync(path.join(out,'evidence.json'),JSON.stringify(evidence,null,2)+'\n');
console.log(JSON.stringify({actual_deferral_fold_traces:traces,events,independent_product_checks:productChecks,independent_product_streams:productStreams,independent_candidate_occurrences:candidateOccurrences,first_attempt_cases:items.map(x=>[x.outcome,x.band,x.received.some(y=>y.accepted),x.exit,x.passesNecessaryNativeMonotonicity]),invalid_date_nonassociative:evidence.invalid_date_nonassociative,local_identity_versionKind:[same.versionKind,equalCopy.versionKind],switched_exit:switched.exit,same_numeric_noncanonical_alias_accepted:true,conditional_equal_timestamp_write_guard:[true,true],monotone_success_allowed_small_cases:relations,liveEqual:Object.fromEntries(Object.entries(binding).map(([k,v])=>[k,v.liveEqual]))},null,2));

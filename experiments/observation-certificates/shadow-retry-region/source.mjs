import fs from 'node:fs'; import {execFileSync} from 'node:child_process'; import assert from 'node:assert/strict'; import {createHash} from 'node:crypto'; import {homedir} from 'node:os';
export const repo=homedir()+'/lab/code-formalization', shadow=homedir()+'/lab/shadow', rev='43fb80ab6fee852a620f2265a7e2b7852f30d2cf';
export const canonicalJSON=(await import(repo+'/src/transfer/challenge.mjs')).canonicalJSON;
export const digest=(await import(repo+'/src/transfer/challenge.mjs')).jsonDigest;
export const same=(a,b,label)=>assert.equal(canonicalJSON(a),canonicalJSON(b),label);
export const sha=b=>createHash('sha256').update(b).digest('hex');
const git=(r,args)=>execFileSync('git',['-C',r,...args],{maxBuffer:8*1024*1024});
export const plan=JSON.parse(fs.readFileSync(repo+'/experiments/retry/shadow/plan.json'));
export const evidence=JSON.parse(fs.readFileSync(repo+'/experiments/retry/shadow/evidence.json'));
const verifySeal=(p,expected)=>{const {seal,...payload}=p;assert.equal(seal,expected);assert.equal(digest(payload),seal)};
const pinPlan='ad5d7e3a28c3409a22c7f66a76e192a1ef7908e34c839ee3bafe9875b6d2ebd6',pinEvidence='7d6459f66d4184e404574b631bba443e60f626aceff471fd58da58bd265cd74a';
verifySeal(plan,pinPlan);verifySeal(evidence,pinEvidence);assert.equal(evidence.plan,plan.seal);
const extra=['src/region/input.mjs','src/region/solve.mjs','src/region/check.mjs','experiments/retry/shadow/plan.json','experiments/retry/shadow/evidence.json'];
const pinned={};
for(const path of [...Object.keys(plan.program),...extra]){
 const fp=fs.readFileSync(repo+'/'+path), frozen=git(repo,['show',rev+':'+path]); assert.deepEqual(fp,frozen,path);
 const h=sha(fp); if(plan.program[path])assert.equal(h,plan.program[path],path);pinned[path]=h;
}
for(const p of plan.static.sources){
 const b=git(shadow,['show',plan.static.revision+':'+p.file]); assert.equal(sha(b),p.sha256,p.file);
 assert.equal(git(shadow,['rev-parse',plan.static.revision+':'+p.file]).toString().trim(),p.blob,p.file);
}
assert.equal(plan.static.revision,'cbc18af56eeef1a584e92fabc4081fe6d8af2423');
for(const [name,x] of Object.entries(plan.static.boundaries.slices)){const bytes=git(shadow,['show',plan.static.revision+':'+x.file]);assert(x.start>=0&&x.end<=bytes.length&&x.start<x.end);assert.equal(sha(bytes.subarray(x.start,x.end).toString('utf8')+x.suffix),x.sha256,name);}
const {buildModels}=await import(repo+'/experiments/retry/shadow/model.mjs');
const {controllerCases,predictController}=await import(repo+'/experiments/retry/shadow/fixtures.mjs');
const built=buildModels(plan.static);same(built.controller,plan.models.controller,'fixed AST lower');
same(controllerCases(),plan.controller,'original 142 cases');same(predictController(built.controller,plan.controller),evidence.controller,'142 native evidence');
same(plan.predicted.controller,evidence.controller);
const {prepareProgram,executeStep}=await import(repo+'/src/retry/ir.mjs');
export const model=built.controller,program=prepareProgram(model),sourceFiles=new Set(plan.static.sources.map(x=>x.file));
export const authority={repoRevision:rev,shadowRevision:plan.static.revision,planSeal:plan.seal,evidenceSeal:evidence.seal,sourceFiles:plan.static.sources,sourceSpans:plan.static.boundaries.slices,repoFiles:pinned,controllerIR:digest(model),nativeControllerRows:evidence.controller.length,sourceCapsule:['edit_persistence_coordinator.cpp:483–488','edit_persistence_coordinator.cpp:570–678','edit_persistence_coordinator.cpp:880–919','controller-probe.cpp:32–147']};
export const actions=['retry','start','schedule','finish-current-error','finish-stale-error'];
export const names=['active','dirty','running','reserved','requested','paintPresent','strokeActive','deferred','snapshotEqual','debounce'];
export const project=s=>Object.fromEntries(names.map(k=>[k,k==='snapshotEqual'?s.context.snapshotRevision===s.context.workingRevision:k==='debounce'?s.debounce:s.context[k]]));
export const initial=(fixture)=>({context:structuredClone(fixture.context),pendingVersions:fixture.injected.clearedVersions,debounce:true,stickyFailure:false});
export const key=canonicalJSON;
const effect=(s,e)=>{switch(e){case 'this.persistence_state_.captureAutosaveSnapshot':s.context.snapshotRevision=s.context.workingRevision;break;case 'this.persistence_state_.clearPendingVersionActions':s.pendingVersions=false;break;case 'this.persistence_state_.cancelApplicationClose':s.context.closeAfter=false;break;case 'this.persistence_state_.stopAutosaveDebounce':s.debounce=false;break;case 'this.persistence_state_.scheduleAutosave':s.debounce=true;break;case 'this.setAutosaveFailure':s.stickyFailure=true;break;case 'this.clearAutosaveFailure':s.stickyFailure=false;break;}};
export const makeInput=(s,action)=>{const op=({retry:'retryAutosave',start:'startAutosave',schedule:'scheduleAutosave'})[action]??'finishAutosaveError';const input=op==='finishAutosaveError'?{resultKind:'Autosave',resultGeneration:action==='finish-stale-error'?s.context.generation-1:s.context.generation,resultError:action!=='finish-current-success',clearedVersions:s.pendingVersions}:{};return {op,input,calls:Object.fromEntries([...program.operations.get(op).calls].map(n=>[n,Array(4).fill('ok')]))}};
export const actual=(s,a)=>{const step=makeInput(s,a), frame=executeStep(model,s.context,[],step,{sourceFiles});const after={...structuredClone(s),context:frame.state??structuredClone(s.context)};const effects=frame.journal?.flatMap(e=>e.op==='call'&&e.outcome==='ok'?[e.name]:e.op==='emit'&&!e.event.startsWith('dispatch.')?[e.event]:[])??[];
 for(const e of effects)effect(after,e);
 const tag=effects.includes('this.setAutosaveFailure')?'bad':frame.exit.kind==='return'?'pass':'unknown';
 return {tag,after,effects,exit:frame.exit.kind,reason:frame.exit.reason??null};
};
export const observed=s=>({requested:s.context.requested,dirty:s.context.dirty,pendingVersions:s.pendingVersions,closeAfter:s.context.closeAfter,debounce:s.debounce,snapshotRevision:s.context.snapshotRevision,stickyFailure:s.stickyFailure});

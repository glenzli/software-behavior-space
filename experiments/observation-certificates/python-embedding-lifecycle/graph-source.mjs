import fs from 'node:fs';import assert from 'node:assert/strict';import {homedir} from 'node:os';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';
export const repo=homedir()+'/lab/code-formalization',other=homedir()+'/lab/infer-runtime',dir=fileURLToPath(new URL('.',import.meta.url));
export const {canonicalJSON:key,jsonDigest:digest}=await import(repo+'/src/transfer/challenge.mjs');
export const same=(a,b,msg)=>assert.equal(key(a),key(b),msg);
export const sha=b=>createHash('sha256').update(b).digest('hex');
const git=(r,...arg)=>execFileSync('git',['-C',r,...arg],{maxBuffer:8*1024*1024});
export const python=JSON.parse(fs.readFileSync(dir+'python.json'));
const rev='3eaf67c5d98d8f9789ee86cf90e200fe5d1a2911',srev='43fb80ab6fee852a620f2265a7e2b7852f30d2cf',path='workers/embeddinggemma2_worker.py',frontend='experiments/observation-certificates/python-lifecycle/frontend.py';
const original=git(other,'show',rev+':'+path);assert.deepEqual(original,fs.readFileSync(other+'/'+path));
const repaired=original.toString().replace('        MODEL = load_embedding_model(Path(path))','        loaded_model = load_embedding_model(Path(path))').replace('        PROCESSOR = AutoProcessor.from_pretrained(path, local_files_only=True, trust_remote_code=False)','        loaded_processor = AutoProcessor.from_pretrained(path, local_files_only=True, trust_remote_code=False)').replace('    MODEL_PATH = path\n    return MODEL, PROCESSOR','    MODEL = loaded_model\n    PROCESSOR = loaded_processor\n    MODEL_PATH = path\n    return MODEL, PROCESSOR');
assert.equal(fs.readFileSync(dir+'mutated-source.py.txt','utf8'),repaired);
const legacy=git(repo,'show',srev+':'+frontend);assert.deepEqual(legacy,fs.readFileSync(dir+'lifecycle-frontend.py'));assert.deepEqual(legacy,fs.readFileSync(repo+'/'+frontend));
same(python.authority,{repoRevision:rev,sourceFile:path,sourceBlob:git(other,'rev-parse',rev+':'+path).toString().trim(),sourceSHA:sha(original),SBSRevision:srev,legacyFrontend:frontend,legacyFrontendSHA:sha(legacy),privateMutationSHA:sha(repaired)});
const regionPins=Object.fromEntries(['src/region/input.mjs','src/region/solve.mjs','src/region/check.mjs','src/transfer/challenge.mjs','src/compile/ir.mjs'].map(p=>{const b=git(repo,'show',srev+':'+p);assert.deepEqual(b,fs.readFileSync(repo+'/'+p));return[p,sha(b)]}));
export const pins={...python.authority,regionPins,pythonArtifact:digest(python),driverQuotientSHA:sha(fs.readFileSync(dir+'quotient.mjs'))};
const paths=Array.from({length:12},(_,i)=>'canon-'+String(i).padStart(2,'0'));
const scripts=['ok','resolve-fail','validate-fail','entry-fail','model-fail','processor-fail'];
const actions=[...paths.flatMap(p=>scripts.map(s=>({id:p+'/'+s,raw:'raw-'+p.slice(6),path:p,script:s}))),...paths.map(p=>({id:p+'/alias-ok',raw:'alias-'+p.slice(6),path:p,script:'ok'}))];
const ext=paths.map(p=>({id:p+'/processor-unqualified',raw:'raw-'+p.slice(6),path:p,script:'processor-unqualified'}));
const empty={MODEL:null,PROCESSOR:null,MODEL_PATH:null};
export const monitor={format:'sbs.python-embed-cache-monitor/1',source:'embeddinggemma2_worker.py:68-84 (load_model), 173–177 load handle, 241–253 caught request loop',event:'same-canonical-identity rejected by source identity guard with partially published MODEL and null PROCESSOR/MODEL_PATH',notBad:'wrong alternate path in fully initialized cache, known exception at external boundary (main catches)',scope:'closed isolated exact request loop, 12 synthetic paths with alias, trusted external scripts, no model/file/network/native production run, no reentrant global mutation, no process restart',horizons:[0,1,2,4,100]};
same(python.scope,{canonicalPaths:paths,aliases:'synthetic raw and alias resolve to same known canonical path; no real Path',monitor:'same canonical path rejected with media_model_identity_changed after prior MODEL published but PROCESSOR/MODEL_PATH None; wrong alternate path normal guard not bad',effects:'qualified fake external outcomes and no reentry; fake context manager always normal exit unless unqualified processor stops trace; model/processor opaque tagged reference tokens; no real data/files/network/model; actual source load branch and main Exception loop continue only',unknown:'external processor outcome unqualified, stop at call if reached; no native execution of unknown selected call'});
// Separately transcribed finite source equations, not Python interpreter or
// source AST compiler. All effect scripts and publication ordering explicit.
export function step(state,a,fixed){
 const s=structuredClone(state),effects=['resolve'];const result=(outcome)=>({after:s,outcome,effects});const fail=stage=>result({kind:'throw',stage});const ret=()=>result({kind:'return',value:[s.MODEL,s.PROCESSOR]});
 if(a.script==='resolve-fail')return fail('resolve');
 if(s.MODEL!==null)return s.MODEL_PATH!==a.path?result({kind:'reject',reason:'media_model_identity_changed'}):ret();
 effects.push('validate');if(a.script==='validate-fail')return fail('validate');
 effects.push('import:torch','import:loader','import:processor-module','threads','enter');if(a.script==='entry-fail')return fail('enter');
 effects.push('model');if(a.script==='model-fail'){effects.push('exit');return fail('model')}
 const model=['model',a.path];if(!fixed)s.MODEL=model;
 effects.push('processor');if(a.script==='processor-unqualified')return result({kind:'unknown',reason:'processor-outcome-unqualified'});
 if(a.script==='processor-fail'){effects.push('exit');return fail('processor')}
 const process=['processor',a.path];s.MODEL=model;s.PROCESSOR=process;effects.push('exit');s.MODEL_PATH=a.path;return ret();
}
export const kind=(s,a,r)=>r.outcome.kind==='unknown'?'unknown':key(s.MODEL)===key(['model',a.path])&&s.PROCESSOR===null&&s.MODEL_PATH===null&&r.outcome.kind==='reject'?'bad':'pass';
export const fields=s=>({hasModel:s.MODEL!==null,hasProcessor:s.PROCESSOR!==null,hasBound:s.MODEL_PATH!==null,modelID:s.MODEL?.[1]??'-',processorID:s.PROCESSOR?.[1]??'-',boundID:s.MODEL_PATH??'-'});
export function sourceGraph(c){
 const fixed=c.name==='repaired',open=c.name==='open';assert(fixed||open||c.name==='original');const act=open?[...actions,...ext]:actions;
 same(c.actions,act);assert.equal(c.ir.format,'sbs.python-global-cache-ir/1');assert.equal(c.ir.authority.sourceSHA,fixed?pins.privateMutationSHA:pins.sourceSHA);assert.equal(c.ir.frontendSHA,pins.legacyFrontendSHA);
 const states=[empty],records=[],ids=new Map([[key(empty),0]]);let nc=0,uc=0;
 for(let i=0;i<states.length;i++){
  assert(states.length<128);same(states[i],c.states[i],'state canonical ID');const row=[];
  for(const [j,a] of act.entries()){
   const r=step(states[i],a,fixed),tag=kind(states[i],a,r);
   if(tag==='unknown')uc++;else nc++;
   let to=null;if(tag==='pass'){const k=key(r.after);if(!ids.has(k)){ids.set(k,states.length);states.push(r.after)}to=ids.get(k)}
   const e={action:a.id,tag,to,...r};same(e,c.records[i][j],'independent equation transition');row.push(e);
  }records.push(row);
 }same(states,c.states);same(records,c.records);assert.equal(c.nativeChecks,nc);assert.equal(c.unqualifiedChecks,uc);
 const identity=digest({pins,monitor,case:c.name,sourceIR:c.ir,actions:act,states,records});
 return {identity,actions:act.map(a=>a.id),states:states.map((s,i)=>({id:'py_'+i,fields:fields(s),edges:records[i].map(e=>({action:e.action,kind:e.tag,...(e.tag==='pass'?{to:'py_'+e.to}:{reason:e.tag==='bad'?'same-identity guard rejection from partial state':e.outcome.reason})}))}))};
}
export function attrition(base,controls=null){
 const graph=structuredClone(base);const st=graph.states.find(x=>x.fields.modelID==='canon-00'&&!x.fields.hasProcessor);assert(st);
 const bad=st.edges.filter(e=>e.kind==='bad');assert.equal(bad.length,6);
 const authoritative=bad.map((e,i)=>({id:st.id,action:e.action,original:e,kind:i===0?'ambiguous':'missing',...(i===0?{competing:['pass','bad']}: {})}));
 if(controls!==null)same(controls,authoritative);
 for(const c of authoritative){const q=graph.states.find(x=>x.id===c.id);same(q.edges.find(e=>e.action===c.action),c.original);if(c.kind==='missing')q.edges=q.edges.filter(e=>e.action!==c.action);else q.edges=q.edges.map(e=>e.action===c.action?{action:e.action,kind:'unknown',reason:'CONTROLLED_CONFLICTING_EVIDENCE'}:e)}
 graph.identity=digest({origin:base.identity,controls:authoritative,states:graph.states});return {graph,controls:authoritative};
}
export function checkLoop(){
 const seq=python.nativeLoop.sequence.map(id=>actions.find(x=>x.id===id));assert(seq.every(Boolean));same(python.nativeLoop.sequence,['canon-00/processor-fail','canon-00/ok','canon-01/ok','canon-00/ok']);
 for(const [fixed,name] of [[false,'original'],[true,'privateRepaired']]){let s=empty;const responses=[],effects=[];for(const [i,a] of seq.entries()){const r=step(s,a,fixed);s=r.after;effects.push(...r.effects);responses.push(r.outcome.kind==='return'?{ok:true,request_id:String(i),result:{loaded:true}}:{error:'media_execution_failed',invalid_input:false,ok:false,request_id:String(i)})}
 same({after:s,responses,effects},python.nativeLoop[name]);}
}

import fs from 'node:fs';import {homedir} from 'node:os';import {fileURLToPath} from 'node:url';import {execFileSync} from 'node:child_process';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
export const dir=fileURLToPath(new URL('.',import.meta.url)),repo=homedir()+'/lab/code-formalization';
export const {canonicalJSON:key,jsonDigest:digest}=await import(repo+'/src/transfer/challenge.mjs');export const same=(a,b,msg)=>assert.equal(key(a),key(b),msg);
const sha=b=>createHash('sha256').update(b).digest('hex'),hash='43fb80ab6fee852a620f2265a7e2b7852f30d2cf';
export const adapter=JSON.parse(fs.readFileSync(dir+'adapter-results.json')),check=JSON.parse(fs.readFileSync(dir+'check-result.json'));assert.equal(check.artifactDigest,digest(adapter));
export const regionPins=Object.fromEntries(['src/region/input.mjs','src/region/solve.mjs','src/region/check.mjs','src/compile/ir.mjs','src/transfer/challenge.mjs'].map(p=>{const b=execFileSync('git',['-C',repo,'show',hash+':'+p]);assert.deepEqual(b,fs.readFileSync(repo+'/'+p));return[p,sha(b)]}));
export const properties={
 emb:{format:'sbs.monitor/1',id:'same-identity-partial-cache-retry-rejected',meaning:'source throws media_model_identity_changed on same canonical model identity from partial global state',boundary:'explicit synthetic cache and external choices only; no production fault rate'},
 ocr:{format:'sbs.monitor/1',id:'wrong-engine-identity-returned',meaning:'source return engine reference token does not match detection and recognition identity in exact synthetic inputs',boundary:'constructor stubs use exact identity; no real OCR or native engine result'}
};
function bad(c,s,a,r){if(c.kind==='emb'){
 const q=a.choices.resolve?.[0];return q?.kind==='ok'&&key(s.MODEL?.id??null)===key([q.value])&&s.PROCESSOR===null&&s.MODEL_PATH===null&&r.outcome.kind==='source-throw'&&r.outcome.reason==='RuntimeError:media_model_identity_changed';
 }return r.outcome.kind==='return'&&key(r.outcome.value?.id??null)!==key([a.params.detection_model,a.params.recognition_model]);
}
function fields(c,s){
 const model=c.kind==='emb'?s.MODEL:s.OCR_ENGINE,identity=c.kind==='emb'?s.MODEL_PATH:s.OCR_MODEL_IDENTITY;
 const want=identity===null?null:c.kind==='emb'?[identity]:identity.tuple;
 return {hasOwner:model!==null,hasIdentity:identity!==null,identityConsistent:model===null?identity===null:key(model.id)===key(want),ownerID:model?.id.join('|')??'-',logicalID:want?.join('|')??'-'};
}
export function graph(c){
 const sr=c.sourceReceipt,rel=c.relation;assert.equal(rel.kind,'STEP_RELATION');assert.equal(rel.sourceReceiptDigest,digest(sr));assert.equal(sr.language,'python');assert.equal(sr.format,'sbs.source-receipt/1');assert.equal(c.ir.sourceReceipt.sourceSHA,sr.effectiveSourceSHA);assert.equal(sr.irDigest,digest(c.ir));
 const states=sr.stateDomain,act=sr.actions;assert.equal(rel.rows.length,states.length*act.length);const seen=new Set();const rows=states.map((s,i)=>{assert.equal(s.id,'state_'+i);return {id:s.id,fields:fields(c,s.values),edges:act.map((a,j)=>{const r=rel.rows[i*act.length+j];assert.equal(r.stateId,s.id);assert.equal(r.actionId,a.id);assert.equal(r.environmentId,digest(a.choices));const id=s.id+'|'+a.id;assert(!seen.has(id));seen.add(id);
 if(r.sourceOutcome==='unknown'){assert.equal(r.afterStateId,null);assert.equal(r.qualification,'external-prefix-only');return {action:a.id,kind:'unknown',reason:r.outcome.reason}}
 // Known stop is not part of this region input schema; cannot conflate with missing.
 assert(['normal-live','caught-exception-live'].includes(r.sourceOutcome));assert.equal(r.qualification,'exact-isolated-native-match');const target=states.find(x=>x.id===r.afterStateId);assert(target);same(target.values,r.afterPrefix);
 return bad(c,s.values,a,r)?{action:a.id,kind:'bad',reason:properties[c.kind].id}:{action:a.id,kind:'pass',to:r.afterStateId};
 })}});
 const monitor=properties[c.kind],identity=digest({sourceReceiptDigest:digest(sr),relationDigest:digest(rel),monitorDigest:digest(monitor),rows});
 return {identity,actions:act.map(a=>a.id),states:rows};
}

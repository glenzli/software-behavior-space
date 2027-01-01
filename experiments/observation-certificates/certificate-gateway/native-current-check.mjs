import assert from 'node:assert/strict';import fs from 'node:fs';import crypto from 'node:crypto';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=fileURLToPath(new URL('.',import.meta.url)),repo=process.env.SBS_REPO_ROOT??process.env.HOME+'/lab/code-formalization';
const read=p=>JSON.parse(fs.readFileSync(path.join(here,p))); const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const p=read('native-program.json'); for(const [f,d] of Object.entries(p))assert.equal(sha(fs.readFileSync(path.join(repo,f))),d,'program drift '+f);
const {inputs,validate,program,bindInputs}=await import(pathToFileURL(path.join(repo,'experiments/recognition/pipeline.mjs')).href);
const {jsonDigest:H}=await import(pathToFileURL(path.join(repo,'src/transfer/challenge.mjs')).href);
const b=read('native-issued.json');assert.deepEqual(program(),p);assert.equal(H(p),b.inputs.rules);
const ts=read('native-current-ts.json'),qt=read('native-current-qt.json'),contract=read('native-current-contract.json');
const {seal,...data}=ts;assert.equal(sha(JSON.stringify(data)),seal);assert.equal(fs.readFileSync(path.join(here,'native-current-ts-anchor.txt'),'utf8').trim(),seal);
const {seal:qtSeal,...qtData}=qt;assert.equal(H(qtData),qtSeal);
const records=bindInputs(ts,qt);assert(validate(records,contract,b));
const paths=[['experiments/recognition/ts/evidence.json','native-current-ts.json'],['experiments/recognition/ts/evidence-seal.txt','native-current-ts-anchor.txt'],['experiments/recognition/shadow/evidence.json','native-current-qt.json'],['experiments/recognition/contract.json','native-current-contract.json']];
const pins=Object.fromEntries(paths.map(([p,q])=>[q,sha(fs.readFileSync(path.join(here,q)))]));
const check=()=>Object.fromEntries(paths.map(([p,q])=>{const a=sha(fs.readFileSync(path.join(repo,p)));assert.equal(a,pins[q],'live archive changed: new qualification required');return [q,a]}));
// Optional admission-time original archived frontend recheck. Offline mode
// validates pinned snapshots + rules; cannot re-establish archive authority.
const [op,...rest]=process.argv.slice(2);assert(!rest.length&&['--admit-current','--offline'].includes(op));
if(op==='--admit-current'){
 const before=check(),v=await inputs();assert.deepEqual(v.ts,ts);assert.deepEqual(v.qt,qt);assert.deepEqual(v.records,records);
 assert.deepEqual(before,check());assert.deepEqual(program(),p);
}
console.log(JSON.stringify({format:'sbs.native-requalified-archive/1',pins,program:H(p),records:records.map(H),bundleSeal:b.seal,
 authority:op==='--admit-current'?'original archived frontend verification + native rule validation, exact archive bytes before/after':'pinned snapshot seals + native rule validation; historical admission separate',
 revision:null},null,2));

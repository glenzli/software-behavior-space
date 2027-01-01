// Archive bytes are trusted only through these external pins, not a candidate proof.
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

export const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
export const BASE='experiments/state-erasure/archive';
export const PINS={
  "ast.raw.jsonseq.gz": "cf0af57d8b156d762ed4894fb6360d2e09b0d7f362e384cfe1e928b3b6c24dcc",
  "capture-manifest.sha256": "9b58b4ebd8018ad1b870aa7716825b1b256d7a42485e1ab70336ae514910283f",
  "capture-only.py": "740844f0e6532bbad6a6e7826970b087b41487eff13cf220055f4ef831eee6b0",
  "capture-plan.json": "406af7cb3af60f836f7fe1dc49192d2335cb2015dc07be188fb22963593cd64e",
  "compile.log": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "echo/audio/playback_stream.hpp": "eda5c16e2b139ff51c73a51c463b7e19d8c6cd64fbb1e40f6fb65f4a5bfc8d9c",
  "graph.json.gz": "d10309fcca12ebecf65db30bd345d13697392f73d879095e7155129cb57bd78b",
  "initial-aborted-gate.json": "d5da029ac9d53f709f8ecf7e77d2cd1569aabbf5ed8a2e3aaef7ea06b277bf95",
  "input.txt": "21d462cd50eb0a27da5f8c0f9aa73ce536aac8f70703f4264b1cd955745ebd8b",
  "native.json.gz": "79037b79ba6cc808a23305b3ef086106990d38ee638ca38ee7f418a7a68f36e5",
  "original.hpp": "639210ea0fb3bff98c36f75cf378796ca79344388be4780fa89bae55968c83ec",
  "probe-original.cpp": "ffa16ada5b4bef32096de8091a14af284e62154228ff1e3e739a707abf2bd5c0",
  "probe.cpp": "0a496cfec95a17a701b31f5b78d5428501d6925e953f8264856bd5f20078ad53",
  "probe.log.gz": "9d626227e9b6425c7806c31462f5b9f1973d0fbe316c9b66a7b9e51ae7f1187c",
  "resource.json": "ed898055b8df76fddd376cd3eba719de342125b9dbc5faaddc0b1690f111131e",
  "source-ir.json": "ac4d782dd7e0252c7e679693f4fe07228044c951cda08ca5bb453b09bda63768",
  "static-manifest.sha256": "9d01c859df7058d1256dc4eea51163dc956e1e443a5dfa65e09067e5af2af014",
  "verification.json": "25c1b2df156355bdc350b9ff6f238df9506d8ea206e335b5b360ce7e34594489",
  "verify.py": "5bf2442c290f05fefc8c9ecb356dd63324eca504aed6db22b40935698f130f46",
  "witnesses-native.json": "fd28a681c9cab3714aea2454d62a30b7c653d2f14985ae57f2c3e9609d342c8b"
};
export const RAW={
  "ast.raw.jsonseq.gz": "5f6657f4081ba374297f7a6d70680708a0269aff079e7b8b3427bcfb1d56be9c",
  "graph.json.gz": "7c217a215d10f9b860e270418425ea49ca454f802193d7809f4dcc3672b4202b",
  "native.json.gz": "cd951e20e3f3d7f72f1ababfe690a4970195d5b57251f7801eceeb634fd71ec6",
  "probe.log.gz": "141a3c57d1b23cac81bec72b10d0f678c97c049c459a585ec00d3763dd94a315"
};
export const KERNEL={
  'src/behavior/clang.mjs':'26e1435561826182f87e775df3a12d7f891b2bf4ec9d0ab2707ec5763bdd1f86',
  'src/behavior/ir.mjs':'4b967c8c81815d60caa431374947b6d599751931e00b19a8d741852858a55910',
  'src/contracts/quotient.mjs':'55da0d196962042230d6ff6a8f7e14103334f4cd10c36c7786f95e9611c2d4da',
  'src/behavior/difference.mjs':'2f216bb83665cb1c221b86f724fdcacb232a2c015561adad7862b4f474f1796c',
};
export const SOURCE='apps/desktop/src/playback_session_handoff.hpp';
export const SHA=PINS['original.hpp'];
const LIMIT=8388608;
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export const digest=value=>sha(JSON.stringify(value));
export function need(ok,reason){if(!ok)throw Error(reason);}
export function readPinned(file,expected){
  const st=statSync(file);need(st.isFile()&&st.size<=LIMIT,'ERASURE_INPUT_LIMIT');
  const bytes=readFileSync(file);need(sha(bytes)===expected,'ERASURE_STALE_INPUT');return bytes;
}
export function archive(name,root=ROOT){
  need(Object.hasOwn(PINS,name),'ERASURE_UNKNOWN_ARCHIVE');
  const bytes=readPinned(join(root,BASE,name),PINS[name]);
  if (!Object.hasOwn(RAW,name))return bytes;
  const raw=gunzipSync(bytes,{maxOutputLength:LIMIT});
  need(sha(raw)===RAW[name],'ERASURE_STALE_RAW_ARCHIVE');
  return raw;
}
export const sourceMatches=bytes=>{need(Buffer.isBuffer(bytes)&&sha(bytes)===SHA,'ERASURE_SOURCE_DRIFT');return {sourceSHA:SHA,liveRuntime:'UNKNOWN',mayPromoteLive:false};};

function manifest(bytes){
  const entries=bytes.toString().trim().split('\n').map(line=>line.split('  '));
  need(entries.every(x=>x.length===2&&/^[0-9a-f]{64}$/.test(x[0]))&&new Set(entries.map(x=>x[1])).size===entries.length,'ERASURE_PRIOR_MANIFEST');
  return Object.fromEntries(entries.map(([h,p])=>[p,h]));
}
export function resource(doc,aborted){
  need(aborted.status==='BEFORE_INVOCATION_ABORT'&&aborted.samples.length===0&&aborted.gate.load-aborted.before.load>.5,'ERASURE_OLD_GATE');
  need(doc.format==='private.sbs.tiny-compile-gate/1'&&doc.status==='COMPLETE'&&doc.compileInvocations===1&&doc.probeInvocations===1&&doc.compileExit===0&&doc.probeExit===0,'ERASURE_CAPTURE_STATUS');
  const good=(r,b)=>JSON.stringify(r.paging)===JSON.stringify(b.paging)&&r.diskKiB===b.diskKiB&&r.diskKiB>=37*1024*1024&&r.freePercent>=40&&r.load<15&&r.load-b.load<=.5;
  need(good(doc.gate,doc.before)&&good(doc.before,doc.before)&&doc.samples.length>2&&
       doc.samples.every(r=>good(r,doc.gate))&&good(doc.after,doc.gate)&&
       doc.samples.some(r=>r.phase==='compile-end')&&doc.samples.some(r=>r.phase==='probe-end'),'ERASURE_RESOURCE_DRIFT');
  return {compileInvocations:1,probeInvocations:1,samples:doc.samples.length,resourceSHA:PINS['resource.json']};
}
export function load(root=ROOT){
  for(const [name,h] of Object.entries(KERNEL))readPinned(join(root,name),h);
  // Verify all selected historical attachments, including ones not otherwise read.
  const raw=Object.fromEntries(Object.keys(PINS).map(name=>[name,archive(name,root)]));
  const parse=name=>JSON.parse(raw[name].toString());
  const previous=manifest(raw['static-manifest.sha256']),capture=manifest(raw['capture-manifest.sha256']);
  const staticSelected={'probe.cpp':'probe-original.cpp','graph.json':'graph.json.gz','source-ir.json':'source-ir.json',
                       'verify.py':'verify.py','resource.json':'initial-aborted-gate.json'};
  const captureSelected={'capture-only.py':'capture-only.py','capture-plan.json':'capture-plan.json','compile.log':'compile.log',
    'original.hpp':'original.hpp','echo/audio/playback_stream.hpp':'echo/audio/playback_stream.hpp','probe.cpp':'probe.cpp',
    'input.txt':'input.txt','graph.json':'graph.json.gz','source-ir.json':'source-ir.json','verify.py':'verify.py',
    'native.json':'native.json.gz','verification.json':'verification.json','resource.json':'resource.json',
    'witnesses-native.json':'witnesses-native.json','probe.log':'probe.log.gz'};
  for(const [prior,archiveName] of Object.entries(staticSelected))need(previous[prior]===sha(raw[archiveName]),'ERASURE_STATIC_LINEAGE');
  for(const [prior,archiveName] of Object.entries(captureSelected))need(capture[prior]===sha(raw[archiveName]),'ERASURE_CAPTURE_LINEAGE');
  const plan=parse('capture-plan.json'), remove='#include "echo/audio/playback_stream.hpp"\n';
  const old=raw['probe-original.cpp'].toString(), now=raw['probe.cpp'];
  need(old.split(remove).length===2&&Buffer.from(old.replace(remove,'')).equals(now)&&
       plan.originalProbeSHA===sha(raw['probe-original.cpp'])&&plan.nativeProbeSHA===sha(now)&&
       plan.testScaffoldChange==='only redundant direct guardless stub include removed','ERASURE_SCAFFOLD_LINEAGE');
  for(const [file,h] of Object.entries(plan.files)){
    const actual=Object.hasOwn(raw,file)?raw[file]:raw[file+'.gz'];
    need(actual&&sha(actual)===h,'ERASURE_CAPTURE_PLAN');
  }
  sourceMatches(raw['original.hpp']);
  need(plan.actualSourceSHA===SHA&&plan.stubSHA===PINS['echo/audio/playback_stream.hpp']&&
       plan.inputSHA===PINS['input.txt']&&plan.graphSHA===RAW['graph.json.gz'],'ERASURE_CAPTURE_PLAN');
  need(raw['compile.log'].length===0,'ERASURE_COMPILE_LOG');
  const status=resource(parse('resource.json'),parse('initial-aborted-gate.json'));
  return {source:raw['original.hpp'],ast:raw['ast.raw.jsonseq.gz'].toString(),ir:parse('source-ir.json'),
          graph:parse('graph.json.gz'),native:parse('native.json.gz'),rawNative:raw['probe.log.gz'].toString(),
          input:raw['input.txt'].toString(),verification:parse('verification.json'),witnesses:parse('witnesses-native.json'),
          resource:status};
}

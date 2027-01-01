import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkQuotient,quotient} from '../src/contracts/quotient.mjs';
import {prepare,observations,analyzeObserver,analyzeFamily} from '../src/observation_family/relation.mjs';
import {load,python,digest,checkWaveSource,ROOT,canonical} from '../src/observation_family/admission.mjs';
import {issue,check} from '../src/observation_family/certificate.mjs';

const request=JSON.parse(readFileSync(join(ROOT,'experiments/observation-family/request.json')));
const proof=JSON.parse(readFileSync(join(ROOT,'experiments/observation-family/receipts/proof.json')));
const get=(caseName,basis)=>proof.result.find(c=>c.case===caseName&&c.basis===basis);
const observer=(c,name)=>c.observers.find(o=>o.id===name);
const family=(c,name)=>c.families.find(o=>o.id===name);
const counts=x=>[x.states,x.edges];
function evaluateParts(p,os){
 const parts=os.map(observer=>({observer,entries:observations(p,observer)}));
 const labels=python('labels.py',parts.map(x=>({observer:x.observer,environments:x.entries.map(e=>e.env)})));
 for(let i=0;i<parts.length;i++)parts[i].labels=labels[i];
 return parts;
}
// A fresh native quotient over the explicit full tuple is a reference only.
// No new solver and no source/native replay.
function reference(p,parts){
 const s=structuredClone(p.machine);
 for(const [i,r] of s.rows.entries()){
  r.value=[r.value];for(const e of Object.values(r.edges))e.out=[e.out];
  for(const part of parts){
   if(part.observer.kind==='state'){
    const j=part.entries.findIndex(e=>e.i===i&&e.action===null);assert(j>=0);
    r.value.push(part.labels[j]);
   }else for(const [a,e] of Object.entries(r.edges)){
    const j=part.entries.findIndex(e=>e.i===i&&e.action===a);
    e.out.push(j===-1?{status:'NOT_APPLICABLE'}:part.labels[j]);
   }
  }
 }
 return {machine:s,quotient:quotient(s)};
}
function samePartition(a,b){
 assert.equal(a.length,b.length);
 const pairs=new Set(a.map((x,i)=>JSON.stringify([x,b[i]])));
 assert.equal(pairs.size,new Set(a).size);assert.equal(pairs.size,new Set(b).size);
}

test('frozen receipt: exact original Wave map, known returns, missing destructor, and propagation',()=>{
 const c=get('wave','complete'),h=get('wave','return-hidden');
 assert.deepEqual(c.counts,{fineStates:252,fineEdges:1402,baseStates:164,baseEdges:1002});
 assert.equal(c.sourceRef,h.sourceRef);assert.equal(c.scopeRef,h.scopeRef);assert.equal(c.carrierRef,h.carrierRef);assert.notEqual(c.basisRef,h.basisRef);
 assert.deepEqual(counts(family(c,'existing-readouts')),[164,1002]);
 assert.deepEqual(counts(family(c,'retirement-A')),[202,1180]);
 assert.deepEqual(counts(family(c,'all-known')),[252,1402]);
 assert.deepEqual(observer(c,'retired-identity-order').witness.suffix,[]);
 const removed=observer(c,'collect-A-removed');
 assert.deepEqual(removed.witness.suffix,['collect']);assert.equal(removed.seedClasses,168);assert.equal(removed.states,202);
 assert.deepEqual(removed.witness.endpoints.map(e=>e.value),[true,false]);
 assert.equal(observer(c,'destructor-log').unknown,252);assert.equal(family(c,'with-destructor').refinement,null);
 const returns=observer(h,'complete-return');assert.deepEqual(counts(returns),[164,1002]);samePartition(returns.map,c.baseMap);
 assert.equal(returns.seedClasses,88);assert.deepEqual(returns.witness.suffix,['publish:A']);assert.deepEqual(returns.witness.endpoints.map(e=>e.value),[true,false]);
 assert.equal(observer(c,'complete-return').lookup.some(x=>x[2]===null),true); // null is not missing
});
test('Storybook birth tokens and Vox declared frame identity are not manufactured runtime facts',()=>{
 const s=get('storybook','holders'),v=get('vox','local-return');
 assert.equal(s.authority,'CONDITIONAL_CONTROLLED_CUT');
 assert.deepEqual(counts(family(s,'coarse-source-and-event')),[4,24]);
 const b=observer(s,'event-birth-identities');
 assert.deepEqual(counts(b),[8,48]);assert.deepEqual(b.witness.suffix,['abort-A']);
 assert.notEqual(b.witness.endpoints[0].value[0],b.witness.endpoints[1].value[0]);
 assert.equal(observer(s,'first-A-birth-event').states,6);
 assert.equal(v.authority,'DECLARED_CONTROLS_ONLY');assert.equal(v.coverage.declaredFrames,16);
 assert.deepEqual(counts(family(v,'wire-identity')),[10,24]);
 const g=observer(v,'matched-generation');
 assert.equal(g.status,'UNKNOWN');assert.equal(g.known,12);assert.equal(g.unknown,4);assert.equal(g.refinement,null);
 assert.deepEqual(g.knownConflict.suffix,['receive']);assert.deepEqual(g.knownConflict.endpoints.map(e=>e.value),[true,false]);
 assert.equal(family(v,'same-generation').refinement,null);assert.equal(observer(v,'native-delivery').unknown,16);
});

test('generic four-state independent toggles: two minimum quotients meet to four without family solve',()=>{
 const states=Array.from({length:4},(_,i)=>({id:'s'+i,values:{a:!!(i&1),b:!!(i&2)},evidence:'synthetic:'+i}));
 const rows=states.map((_,i)=>({value:null,edges:{toggleA:{to:i^1,out:null,facts:{},evidence:'a'+i},
  toggleB:{to:i^2,out:null,facts:{},evidence:'b'+i}}}));
 const raw={authority:'SYNTHETIC_REFERENCE_ONLY',sourceIdentity:{sha:'example'},source:{receipt:'scope-free'},
  scope:{clock:'action'},states,rows,initial:0,bases:{old:{returns:true}},oldProof:'synthetic'};
 const p=prepare(raw,'old'),q=prepare({...raw,scope:{clock:'arrival'}},'old');
 assert.equal(p.binding.sourceRef,q.binding.sourceRef);assert.equal(p.binding.carrierRef,q.binding.carrierRef);
 assert.notEqual(p.binding.scopeRef,q.binding.scopeRef);assert.notEqual(p.binding.basisRef,q.binding.basisRef);
 assert.equal(p.counts.baseStates,1);
 const defs=['a','b'].map(id=>({id,kind:'state',type:'value',actions:[],expr:['read','before',id]}));
 const parts=evaluateParts(p,defs),results=parts.map(x=>analyzeObserver(p,x));
 assert.deepEqual(results.map(x=>x.states),[2,2]);
 const f=analyzeFamily(p,parts,results,{id:'both',observers:['a','b']});assert.equal(f.states,4);
 const r=reference(p,parts);assert(checkQuotient(r.machine,r.quotient));samePartition(f.map,r.quotient.map);
 const modified=structuredClone(raw);modified.states[0].values.a=true;
 const changed=prepare(modified,'old');assert.equal(changed.binding.sourceRef,p.binding.sourceRef);
 assert.notEqual(changed.binding.carrierRef,p.binding.carrierRef);assert.notEqual(changed.binding.basisRef,p.binding.basisRef);
});
test('fresh native joint reference for three selected archived multi-observer families',()=>{
 const raw=load();
 for(const [caseName,basis,fname] of [['wave','complete','retirement-A'],['storybook','holders','birth-events'],['vox','local-return','wire-identity']]){
  const req=request.cases.find(r=>r.case===caseName&&r.basis===basis),p=prepare(raw[caseName],basis);
  const f=req.families.find(f=>f.id===fname),parts=evaluateParts(p,f.observers.map(n=>req.observers.find(o=>o.id===n)));
  const r=reference(p,parts);assert(checkQuotient(r.machine,r.quotient));
  samePartition(family(get(caseName,basis),fname).map,r.quotient.map);
  assert.equal(family(get(caseName,basis),fname).states,r.quotient.rows.length);
 }
});
test('existing monitor evaluates exact null, missing value, and short-circuit without false promotion',()=>{
 const env={before:{x:null},outcome:{}};
 const defs=[
  {id:'null',kind:'state',type:'value',actions:[],expr:['read','before','x']},
  {id:'missing',kind:'edge',type:'predicate',actions:['a'],expr:['eq',['read','outcome','x'],['lit',null]]},
  {id:'short',kind:'edge',type:'predicate',actions:['a'],expr:['and',['lit',false],['eq',['read','outcome','x'],['lit',null]]]},
 ];
 const result=python('labels.py',defs.map(observer=>({observer,environments:[env]})));
 assert.deepEqual(result[0],[{status:'KNOWN',value:null}]);assert.equal(result[1][0].status,'UNKNOWN');
 assert.deepEqual(result[2],[{status:'KNOWN',value:false}]);
 assert.throws(()=>python('labels.py',[{observer:{...defs[0],expr:['read','outcome','x']},environments:[env]}]),/FAMILY_STATE_READ_SCOPE/);
 assert.throws(()=>python('labels.py',[{observer:{...defs[1],expr:['unrecognized']},environments:[env]}]),/unsupported monitor operation/);
});
test('source, scope, and basis identity changes are rejected separately',()=>{
 for(const [field,error] of [['sourceRef','FAMILY_SOURCE_DRIFT'],['scopeRef','FAMILY_SCOPE_DRIFT'],['basisRef','FAMILY_BASIS_DRIFT']]){
  const q=structuredClone(request);q.cases[0][field]='f'.repeat(64);assert.throws(()=>issue(q),new RegExp(error));
 }
 const dir=mkdtempSync(join(tmpdir(),'sbs-family-source-test.'));
 try{
  const old=readFileSync(join(ROOT,'experiments/state-erasure/archive/original.hpp'));
  const file=join(dir,'source.hpp');writeFileSync(file,old);assert.equal(checkWaveSource(file).liveRuntime,'UNKNOWN');
  writeFileSync(file,Buffer.concat([old,Buffer.from('\n')]));assert.throws(()=>checkWaveSource(file),/ERASURE_SOURCE_DRIFT/);
 }finally{rmSync(dir,{recursive:true});}
});
test('changed request, forged result with reseal, and claimed runtime promotion are rejected',()=>{
 const q=structuredClone(request);q.cases[0].observers[0].expr=['read','before','retired'];
 assert.throws(()=>check(q,proof),/FAMILY_REQUEST_DRIFT/);
 const bad=structuredClone(proof);bad.result[0].families[0].map[0]=999;
 const {seal,...payload}=bad;bad.seal=digest(payload);assert.throws(()=>check(request,bad),/FAMILY_CERT_RESULT/);
 const promotion=structuredClone(proof);promotion.mayPromoteLive=true;
 assert.throws(()=>check(request,promotion),/FAMILY_CERT_FORMAT/);
});

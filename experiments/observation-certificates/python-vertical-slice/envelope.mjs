import fs from 'node:fs';import assert from 'node:assert/strict';
import {dir,H,same,pins,driver,buildEnvelope,requests,derive,probes,theory} from './bridge-core.mjs';
const expected=buildEnvelope();assert(driver.validate(expected));driver.compareToAdmission(expected,buildEnvelope());
const get=(g,name,k,schema=null)=>g.nodes.find(n=>g.groups.find(i=>i.name===name).nodes.includes(n.id)&&n.kind===k&&(!schema||n.schema===schema));
const reused=['SOURCE','SEMANTIC'].map(k=>{const schema=k==='SEMANTIC'?'sbs.semantic-receipt/1':null;const a=get(expected,'embed-h1',k,schema),b=get(expected,'embed-h2',k,schema);assert.equal(a.id,b.id);return {kind:k,id:a.id}});
const ol=get(expected,'embed-h1','OBLIGATION'),or=get(expected,'embed-h2','OBLIGATION');assert.notEqual(ol.id,or.id);
const proofH1=get(expected,'embed-h1','PROOF'),proofH2=get(expected,'embed-h2','PROOF');assert.notEqual(proofH1.id,proofH2.id);assert.equal(proofH1.status,'PROVED_CONDITIONAL');assert.equal(proofH2.status,'REFUTED_WITNESS');
const invalidation=[];
for(const [old,changed] of [['embed-h2','embed-private-repair-h2'],['ocr-h3','ocr-private-mutation-h3']]){
 const oldS=get(expected,old,'SOURCE'),newS=get(expected,changed,'SOURCE'),oldF=get(expected,old,'PROOF'),newF=get(expected,changed,'PROOF');assert.notEqual(oldS.id,newS.id);assert.notEqual(oldF.id,newF.id);assert.notEqual(oldS.scopeRef,newS.scopeRef);
 const oldReq=requests.find(r=>r.id===old),newReq=requests.find(r=>r.id===changed);assert.equal(H(derive(oldReq).p),H(derive(newReq).p));assert.equal(oldReq.H,newReq.H);
 const revoked=driver.invalidated(expected,[oldS.id]);assert(revoked.some(x=>x.id===oldF.id)&&!revoked.some(x=>x.id===newF.id)&&!revoked.some(x=>x.kind==='OBLIGATION'));
 invalidation.push({old,changed,propertyReused:H(derive(oldReq).p),oldSource:oldS.id,newSource:newS.id,oldProof:oldF.id,newProof:newF.id,oldStatus:oldF.status,newStatus:newF.status,revoked,independentDeclaration:'property body unchanged; old exact-scope obligation stays old-scope, new source requires rebind'});
}
const horizonInvalidation=driver.invalidated(expected,[ol.id]);assert(!horizonInvalidation.some(x=>x.kind==='SOURCE')&&!horizonInvalidation.some(x=>x.schema==='sbs.semantic-receipt/1')&&horizonInvalidation.some(x=>x.id===proofH1.id)&&!horizonInvalidation.some(x=>x.id===proofH2.id));
const rejected=[];function reject(name,f){assert.throws(f);rejected.push(name)}
function edit(n,k){const g=structuredClone(expected),i=g.nodes.findIndex(x=>x.id===n.id),{id,...b}=g.nodes[i];Object.assign(b,k);g.nodes[i]={id:H(b),...b};return g;}
const bad=get(expected,'embed-h2','PROOF'),unknown=get(expected,'ocr-open-h3','PROOF'),p=get(expected,'embed-h2','PROBE');
reject('probe cannot substitute for semantic proof',()=>driver.validate(edit(bad,{requires:[p.id,get(expected,'embed-h2','OBLIGATION').id]})));
reject('scope mismatch',()=>driver.validate(edit(bad,{scopeRef:get(expected,'ocr-h3','SOURCE').scopeRef})));
reject('unqualified unknown falsely promoted',()=>driver.compareToAdmission(edit(unknown,{status:'PROVED_CONDITIONAL'}),expected));
reject('fake artifact pointer',()=>driver.validate(edit(bad,{payloadRefs:[{...bad.payloadRefs[0],pointer:'/nonexistent'}]})));
reject('wrong checker binding',()=>driver.validate(edit(bad,{checkerRef:{...bad.checkerRef,sha256:'0'.repeat(64)}})));
reject('old proof reused for new source',()=>{const src=get(expected,'embed-private-repair-h2','PROOF');driver.compareToAdmission(edit(src,{payloadRefs:bad.payloadRefs,status:bad.status}),expected)});
reject('counterfeit coherent scope self-seal',()=>{const x=structuredClone(expected),s=x.scopes.find(x=>x.id===bad.scopeRef),old=s.id;s.payload.environment={episode:'production all scopes'};s.id=H(s.payload);const remap=new Map;for(let i=0;i<x.nodes.length;i++){const n=x.nodes[i];if(n.scopeRef!==old)continue;const {id,...b}=n;b.scopeRef=s.id;b.requires=b.requires.map(d=>remap.get(d)??d);const next=H(b);remap.set(id,next);x.nodes[i]={id:next,...b}}for(const v of x.groups)if(v.scopeRef===old){v.scopeRef=s.id;v.nodes=v.nodes.map(id=>remap.get(id)??id)}driver.validate(x);driver.compareToAdmission(x,expected)});
const summary={format:'sbs.vertical-envelope-summary/1',graphDigest:H(expected),nodeCount:expected.nodes.length,scopeCount:expected.scopes.length,reused,horizonInvalidation,invalidation,rejected,requests:expected.groups.map(g=>({id:g.name,proof:get(expected,g.name,'PROOF').status,probe:get(expected,g.name,'PROBE').status,word:probes.find(x=>x.requestId===g.name).word,nativeRows:probes.find(x=>x.requestId===g.name).nativeRows}))};
if(process.argv.includes('--check')){
 const candidate=JSON.parse(fs.readFileSync(dir+'envelope.json'));driver.compareToAdmission(candidate,expected);same(JSON.parse(fs.readFileSync(dir+'envelope-summary.json')),summary);same(JSON.parse(fs.readFileSync(dir+'catalog.json')),pins);
}else{fs.writeFileSync(dir+'envelope.json',JSON.stringify(expected,null,2)+'\n');fs.writeFileSync(dir+'envelope-summary.json',JSON.stringify(summary,null,2)+'\n');fs.writeFileSync(dir+'catalog.json',JSON.stringify(pins,null,2)+'\n');}
console.log(JSON.stringify(summary,null,2));

// Bind independently declared future observation families to one qualified finite carrier.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,PINS,sha,digest,canonical,need,load,python} from './admission.mjs';
import {prepare,observations,analyzeObserver,analyzeFamily} from './relation.mjs';

export const FORMAT='sbs.observation-family/1';
const REQUEST='sbs.observation-family-request/1';
const exact=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...ks].sort().join(',');
const id=s=>typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(s);
function tools(){
 const names=['admission.mjs','relation.mjs','certificate.mjs','archive.py','labels.py'].map(f=>'src/observation_family/'+f).concat('scripts/observation_family.mjs');
 return Object.fromEntries(names.map(f=>[f,sha(readFileSync(join(ROOT,f)))]));
}

export function catalog(){
 const all=load(),items=[];
 for(const [name,raw] of Object.entries(all))for(const basis of Object.keys(raw.bases)){
  const p=prepare(raw,basis);
  items.push({case:name,basis,...p.binding,authority:raw.authority,oldProof:raw.oldProof,actions:p.actions,sourceIdentity:raw.sourceIdentity,source:raw.source,
    scope:raw.scope,coverage:raw.coverage,counts:p.counts,baseMethod:p.method});
 }
 return {format:'sbs.observation-family-catalog/1',cases:items,liveRuntime:'UNKNOWN',mayPromoteLive:false};
}
function requestCases(request,all){
 need(exact(request,['format','cases'])&&request.format===REQUEST&&Array.isArray(request.cases)&&
  request.cases.length>0&&request.cases.length<=8,'FAMILY_REQUEST_FORMAT');
 const seen=new Set(),cases=[];
 let totalObservers=0,totalPoints=0;
 for(const row of request.cases){
  need(exact(row,['case','basis','sourceRef','scopeRef','basisRef','observers','families'])&&id(row.case)&&id(row.basis)&&
   Object.hasOwn(all,row.case),'FAMILY_REQUEST_SCOPE');
  const pair=row.case+':'+row.basis;need(!seen.has(pair),'FAMILY_DUPLICATE_CASE');seen.add(pair);
  const p=prepare(all[row.case],row.basis);
  need(row.sourceRef===p.binding.sourceRef,'FAMILY_SOURCE_DRIFT');
  need(row.scopeRef===p.binding.scopeRef,'FAMILY_SCOPE_DRIFT');
  need(row.basisRef===p.binding.basisRef,'FAMILY_BASIS_DRIFT');
  need(Array.isArray(row.observers)&&row.observers.length>0&&row.observers.length<=16&&
    new Set(row.observers.map(o=>o.id)).size===row.observers.length,'FAMILY_OBSERVERS');
  const parts=row.observers.map(observer=>({observer,entries:observations(p,observer)}));
  need(Array.isArray(row.families)&&row.families.length>0&&row.families.length<=8&&
    new Set(row.families.map(f=>f.id)).size===row.families.length,'FAMILY_REQUEST_FAMILIES');
  for(const family of row.families)need(exact(family,['id','observers'])&&id(family.id)&&
   Array.isArray(family.observers)&&family.observers.length>0&&new Set(family.observers).size===family.observers.length&&
   family.observers.every(n=>row.observers.some(o=>o.id===n)),'FAMILY_REQUEST_FAMILY');
  totalObservers+=parts.length;totalPoints+=parts.reduce((n,p)=>n+p.entries.length,0);
  need(totalObservers<=64&&totalPoints<=20000,'FAMILY_BATCH_WORK_LIMIT');
  cases.push({row,p,parts});
 }
 return cases;
}

export function issue(request){
 const pins=tools(),prepared=requestCases(request,load());
 const batch=prepared.flatMap(c=>c.parts.map(part=>({observer:part.observer,environments:part.entries.map(e=>e.env)})));
 need(JSON.stringify(batch).length<=16*1024*1024,'FAMILY_BATCH_BYTES');
 const labels=python('labels.py',batch);need(labels.length===batch.length,'FAMILY_BATCH_COUNT');
 let at=0;
 const result=prepared.map(({row,p,parts})=>{
  for(const part of parts)part.labels=labels[at++];
  const observers=parts.map(part=>analyzeObserver(p,part));
  const families=row.families.map(f=>analyzeFamily(p,parts,observers,f));
  return {case:row.case,basis:row.basis,...p.binding,authority:p.raw.authority,oldProof:p.raw.oldProof,
   coverage:p.raw.coverage,counts:p.counts,baseMethod:p.method,baseMap:p.q.map,
   work:{pointLabels:parts.reduce((n,p)=>n+p.entries.length,0),
         newIndividualQuotientSearches:observers.filter(o=>o.method==='NATIVE_MINIMAL_REFINEMENT').length,
         newFamilyQuotientSearches:0,baseSearches:p.method==='NATIVE_MINIMAL'?1:0},
   observers,families};
 });
 need(at===labels.length&&canonical(tools())===canonical(pins),'FAMILY_TOOL_DRIFT');
 const payload={format:FORMAT,requestRef:digest(request),inputs:PINS,tools:pins,result,liveRuntime:'UNKNOWN',mayPromoteLive:false};
 return {...payload,seal:digest(payload)};
}
export function check(request,candidate){
 need(exact(candidate,['format','requestRef','inputs','tools','result','liveRuntime','mayPromoteLive','seal'])&&
      candidate.format===FORMAT&&candidate.liveRuntime==='UNKNOWN'&&candidate.mayPromoteLive===false,'FAMILY_CERT_FORMAT');
 need(candidate.requestRef===digest(request),'FAMILY_REQUEST_DRIFT');
 need(canonical(candidate.inputs)===canonical(PINS)&&canonical(candidate.tools)===canonical(tools()),'FAMILY_CERT_INPUT_DRIFT');
 const {seal,...payload}=candidate;need(seal===digest(payload),'FAMILY_SEAL');
 const actual=issue(request);need(canonical(candidate)===canonical(actual),'FAMILY_CERT_RESULT');
 return summary(actual);
}
export function summary(receipt){
 return {checked:true,seal:receipt.seal,requestRef:receipt.requestRef,liveRuntime:'UNKNOWN',mayPromoteLive:false,
 result:receipt.result.map(c=>({case:c.case,basis:c.basis,authority:c.authority,sourceRef:c.sourceRef,sourceQualificationRef:c.sourceQualificationRef,scopeRef:c.scopeRef,carrierRef:c.carrierRef,basisRef:c.basisRef,
  counts:c.counts,coverage:c.coverage,baseMethod:c.baseMethod,work:c.work,
  observers:c.observers.map(({lookup,map,...o})=>o),families:c.families.map(({lookups,map,...f})=>f)}))};
}

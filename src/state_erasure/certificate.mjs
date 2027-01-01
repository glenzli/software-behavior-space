// Reissue a finite archived observation receipt without Clang/app execution.
import { readFileSync,statSync } from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import { ROOT,PINS,RAW,KERNEL,SOURCE,SHA,sha,digest,need,load,sourceMatches } from './admission.mjs';
import { qualify } from './source.mjs';
import { ACTIONS,verifyFinite } from './finite.mjs';
import { verifyProjections } from './projections.mjs';

export const FORMAT='sbs.source-bound-erasure/1';
export function tools(){
 const owner=['admission','source','finite','projections','certificate'].map(x=>'src/state_erasure/'+x+'.mjs').concat('scripts/state_erasure.mjs');
 return {owner:Object.fromEntries(owner.map(name=>[name,sha(readFileSync(join(ROOT,name)))])),native:KERNEL};
}
function scope(){
 return {authority:'ISOLATED_NATIVE_FIXTURE',source:SOURCE,sourceSHA:SHA,graphSHA:RAW['graph.json.gz'],
         nativeSHA:RAW['native.json.gz'],sourceIRSHA:PINS['source-ir.json'],
         clock:'one complete serial method boundary per admitted fixture action; no microsteps',
         ownerCount:1,readerSlots:2,publicationFuel:3,
         identities:{A:'one externally retained stable distinct PlaybackStream stub object',B:'another such object',N:'null borrowed/current pointer',X:'reader slot absent (not null pointer)'},
         retainedExternalOwners:true,allocationAssumption:'success in bounded observed fixture; no last-owner destruction',
         actions:ACTIONS,observation:'null state observation, action enabledness and complete return values',
         guarantees:'closed finite fixture relation; projection of mathematical model only; no application storage removal',
         excludes:['arbitrary concurrent interleaving','mid-publish state','real audio device or callback thread','last-owner destruction',
                   'allocation failure','complete standard-library/remote effects','precise resource identity/destructor observation','unbounded publish fuel'],
         mayPromoteLive:false,liveRuntime:'UNKNOWN'};
}
function derive(){
 const a=load(),qualified=qualify(a),finite=verifyFinite(a),result=verifyProjections(a,finite);
 const v=a.verification;
 need(v.format==='sbs.raii-independent-check/1'&&v.source===SHA&&v.native==='ISOLATED_NATIVE_MATCH'&&v.nativeRows===finite.counts.actualRows&&
      v.graphSHA===RAW['graph.json.gz']&&v.sourceIRSHA===PINS['source-ir.json']&&v.states===finite.counts.states&&
      v.rows===finite.counts.edges&&v.liveRuntime==='UNKNOWN'&&v.exactWholeActionBooleanFormula,'ERASURE_PRIOR_INDEPENDENT_CHECK');
 assert.deepEqual(v.projectionChecks,Object.fromEntries(Object.entries(result.projections).map(([k,r])=>[k,r.valid])),'ERASURE_PRIOR_PROJECTION_CHECK');
 return {qualified,finite:finite.counts,resource:a.resource,...result};
}
export function issue(){
 const pins=tools(),payload={format:FORMAT,inputs:PINS,raw:RAW,tools:pins,scope:scope(),result:derive(),liveRuntime:'UNKNOWN'};
 assert.deepEqual(tools(),pins,'ERASURE_TOOL_DRIFT');
 return {...payload,seal:digest(payload)};
}
export function check(candidate){
 const pins=tools();
 need(candidate&&Object.keys(candidate).sort().join(',')==='format,inputs,liveRuntime,raw,result,scope,seal,tools'&&
      candidate.format===FORMAT&&candidate.liveRuntime==='UNKNOWN','ERASURE_CERT_FORMAT');
 assert.deepEqual(candidate.scope,scope(),'ERASURE_SCOPE_DRIFT');
 assert.deepEqual([candidate.inputs,candidate.raw,candidate.tools],[PINS,RAW,pins],'ERASURE_TOOL_OR_INPUT_DRIFT');
 const {seal,...payload}=candidate;need(seal===digest(payload),'ERASURE_SEAL');
 const result=derive();
 assert.deepEqual(candidate.result,result,'ERASURE_CERT_RESULT');
 assert.deepEqual(tools(),pins,'ERASURE_TOOL_DRIFT');
 return {checked:true,seal,scopeRef:digest(candidate.scope),liveRuntime:'UNKNOWN',mayPromoteLive:false,
         source:result.qualified,finite:result.finite,resource:result.resource,minimal:result.minimal,
         projections:Object.fromEntries(Object.entries(result.projections).map(([k,v])=>[k,{valid:v.valid,states:v.states,edges:v.edges??v.representativeEdges,...(v.witness?{suffix:v.witness.suffix,nativeOutputs:v.witness.nativeOutputs}:{})}]))};
}
export function checkSource(path){
 const s=statSync(path);need(s.isFile()&&s.size<=65536,"ERASURE_SOURCE_LIMIT");return sourceMatches(readFileSync(path));
}

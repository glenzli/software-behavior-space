import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,PINS,sha,digest,canonical,need,eq,inputs} from './admission.mjs';
import {paired,targets,summary} from './pairs.mjs';
import {issueRank,verifyRank,reference} from './rank.mjs';
import {controls,suppliedLagMemory} from './controls.mjs';
import {verifyMemory} from './memory.mjs';
export const FORMAT='sbs.incoming-window/1';
const files=['admission.mjs','storybook.py','pairs.mjs','rank.mjs','memory.mjs','controls.mjs','certificate.mjs'].map(x=>'src/incoming_window/'+x).concat('scripts/incoming_window.mjs');
const tools=()=>Object.fromEntries(files.map(p=>[p,sha(readFileSync(join(ROOT,p)))]));
function all(){return {...inputs(),...controls()};}

function reset(g,t,action,value){
 const rows=[];
 for(const [i,row] of g.relation.rows.entries()){
  const e=row[action];if(e&&eq(e.visible,value))rows.push({i,to:e.to,value:t.val(e.to),evidence:e.evidence});
 }
 need(rows.length>0,'WINDOW_CONDITIONAL_EMPTY');const distinct=new Set(rows.map(r=>canonical(r.value)));
 return {action,visible:value,rows:rows.length,unique:distinct.size===1,value:distinct.size===1?rows[0].value:null,
   receiptRef:digest(rows),notUniformAcrossOtherEvents:true,liveAuthority:'UNKNOWN'};
}

function compute(cases,prior=null,withReference=false){
 const result={},proofs={};
 for(const [name,entry] of Object.entries(cases)){
  const g=paired(entry.relation);const p=prior?.[name];let proof={graphRef:g.ref,targets:{}},out={scope:g.relation.scope,graphRef:g.ref,
   qualification:entry.qualification??'DECLARED_SYNTHETIC_ONLY',targets:{}};
  if(prior)need(p&&p.graphRef===g.ref,'WINDOW_GRAPH_OR_SCOPE_DRIFT');
  for(const request of entry.targets){
   const t=targets(g,request),queryRef=digest(request);
   if(prior)need(p.targets[request.id]?.queryRef===queryRef,'WINDOW_TARGET_DRIFT');
   if(t.status==='UNKNOWN'){
    const receipt={queryRef,status:'UNKNOWN',rank:null};if(prior)need(eq(receipt,p.targets[request.id]),'WINDOW_UNKNOWN_PROMOTION');
    proof.targets[request.id]=receipt;out.targets[request.id]={...t,queryRef};continue;
   }
   const rank=prior?p.targets[request.id].rank:issueRank(g,t);
   const value=verifyRank(g,t,rank);
   proof.targets[request.id]={queryRef,status:'KNOWN',rank};
   if(prior)need(eq(proof.targets[request.id],p.targets[request.id]),'WINDOW_TARGET_CERT');
   out.targets[request.id]={status:'KNOWN',queryRef,readoutKind:request.kind,applicable:t.applicable,
      ...summary(g,t),...value};
   if(withReference){
    const ref=reference(g,t);need(ref.minimumUniformWindow===value.minimumUniformWindow,'WINDOW_REFERENCE_MISMATCH');
    out.targets[request.id].reference=ref;
   }
   if(name==='wave'&&request.id==='retired')out.conditionalCollect=reset(g,t,'collect',true);
   if(name==='idleLag'&&request.id==='erased'){
    const memory=prior?p.memory:suppliedLagMemory(entry);
    proof.memory=memory;out.initializedMemory=verifyMemory(g,t,memory);
   }
  }
  if(prior)need(eq(p,proof),'WINDOW_CASE_CERT_EXTRA');
  result[name]=out;proofs[name]=proof;
 }
 if(prior)need(eq(prior,proofs),'WINDOW_CASE_SET');
 return {result,proofs};
}
export function issue(){
 const pins=tools(),{result,proofs}=compute(all()),payload={format:FORMAT,archivePins:PINS,tools:pins,proofs,result,
  liveRuntime:'UNKNOWN',mayPromoteLive:false,relationMode:'DETERMINISTIC_CLOSED_ADMITTED_SUBRELATION_ONLY'};
 need(eq(pins,tools()),'WINDOW_TOOL_DRIFT');return {...payload,seal:digest(payload)};
}
export function check(c){
 need(c?.format===FORMAT&&c.liveRuntime==='UNKNOWN'&&c.mayPromoteLive===false&&c.relationMode==='DETERMINISTIC_CLOSED_ADMITTED_SUBRELATION_ONLY'&&
  eq(c.archivePins,PINS)&&eq(c.tools,tools())&&Object.keys(c).length===9,'WINDOW_PROOF_FORMAT_OR_INPUT_DRIFT');
 const {seal,...body}=c;need(seal===digest(body),'WINDOW_PROOF_SEAL');
 const {result}=compute(all(),c.proofs);need(eq(c.result,result)&&eq(c.tools,tools()),'WINDOW_RESULT_DRIFT');
 return concise(c);
}
export function concise(c){
 const brief=Object.fromEntries(Object.entries(c.result).map(([key,r])=>[key,{...r,
  targets:Object.fromEntries(Object.entries(r.targets).map(([id,t])=>{
   if(t.status==='UNKNOWN')return [id,t];
   const {incoming,certificate,...rest}=t;
   return [id,{...rest,incoming:incoming?{groups:incoming.groups,mixedGroups:incoming.mixedGroups,oneStepIncoming:incoming.oneStepIncoming}:null,
    certificate:certificate.kind==='FINITE'?{kind:certificate.kind,rankNodes:certificate.rankNodes,edgeChecks:certificate.edgeChecks,longestBadLength:certificate.longestBadLength??null}
    :{kind:certificate.kind,cycle:certificate.cycle.rows.map(r=>r.map(e=>({state:e.state,action:e.action,target:e.target}))),
      tail:certificate.tail.rows.map(r=>r.map(e=>({state:e.state,action:e.action,target:e.target}))),badValues:certificate.bad.values}}];
  }))}]));
 return {checked:true,seal:c.seal,liveRuntime:'UNKNOWN',mayPromoteLive:false,result:brief};
}
export function referenceAll(){
 const {result}=compute(all(),null,true);
 return Object.fromEntries(Object.entries(result).map(([name,x])=>[name,Object.fromEntries(Object.entries(x.targets).map(([id,t])=>[id,t.reference??{status:'UNKNOWN'}]))]));
}

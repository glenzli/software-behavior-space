import {PINS,ARCHIVE,sha,digest,same,need,bytes,load,sourceBytes} from './admission.mjs';
import {compileSource,attachHistory,validate} from './compile.mjs';
const FORMAT='sbs.cpp-qualification/1',SINGLE='sbs.cpp-archived-call-qualification/1';
const tools=()=>Object.fromEntries(['admission.mjs','frontend.mjs','compile.mjs','certificate.mjs']
 .map(f=>'src/cpp_qualification/'+f).concat('scripts/cpp_qualification.mjs').map(p=>[p,sha(bytes(p,262144))]));
function requests(){
 const r=JSON.parse(bytes('experiments/cpp-qualification/request.json',262144));
 need(r.format==='sbs.cpp-qualification-suite/1'&&Array.isArray(r.cases)&&same(r.cases.map(c=>c.id),
  ['wave-collect-six-cells','wave-collect-mixed-carrier','wave-publish-unsupported']),'CPPQUAL_SUITE');return r;
}
export function single(request,source){
 validate(request);
 const t=tools(),D=load(source),relation=compileSource(request,D),
  body={format:SINGLE,requestRef:digest(request),tools:t,pins:PINS,archivePins:ARCHIVE,relation,liveRuntime:'UNKNOWN',mayPromoteLive:false};
 need(same(t,tools()),'CPPQUAL_TOOL_DRIFT');return {...body,seal:digest(body)};
}
function checkEnvelope(c,format,requestRef){
 need(c?.format===format&&c.liveRuntime==='UNKNOWN'&&c.mayPromoteLive===false&&c.requestRef===requestRef&&
  same(c.pins,PINS)&&same(c.archivePins,ARCHIVE)&&same(c.tools,tools()),'CPPQUAL_RECEIPT_SCOPE');
 const {seal,...body}=c;need(seal===digest(body),'CPPQUAL_RECEIPT_SEAL');
}
export function checkSingle(request,source,c){
 checkEnvelope(c,SINGLE,digest(request));need(same(c,single(request,source)),'CPPQUAL_RECEIPT_RESULT');
 return {checked:true,seal:c.seal,sourceRef:c.relation.sourceRef,status:c.relation.status,counts:c.relation.counts,actualRuntime:'UNKNOWN',mayPromoteLive:false};
}
export function issue(){
 const t=tools(),r=requests(),D=load(sourceBytes()),relations=r.cases.map(c=>({id:c.id,relation:compileSource(c.request,D)})),
  historical=attachHistory(relations,D),body={format:FORMAT,requestRef:digest(r),tools:t,pins:PINS,archivePins:ARCHIVE,relations,historical,
   liveRuntime:'UNKNOWN',mayPromoteLive:false};
 need(same(t,tools()),'CPPQUAL_TOOL_DRIFT');return {...body,seal:digest(body)};
}
export function check(c){
 checkEnvelope(c,FORMAT,digest(requests()));need(same(c,issue()),'CPPQUAL_RECEIPT_RESULT');return concise(c);
}
export function concise(c){
 return {checked:true,seal:c.seal,liveRuntime:'UNKNOWN',mayPromoteLive:false,
  cases:c.relations.map(({id,relation:r})=>({id,status:r.status,reason:r.reason,sourceRef:r.sourceRef,scopeRef:r.scopeRef,
   semanticRef:r.semanticRef,qualificationRef:r.qualificationRef,counts:r.counts,anchors:Object.keys(r.anchors).length,
   branches:r.controlCoverage.branches?.map(b=>({id:b.id,points:b.pointRefs.length}))??null,
   rows:r.rows.map(x=>({before:x.before,params:x.params,status:x.status,after:x.after,outcome:x.outcome,outer:x.Rplus.kind}))})),historical:c.historical};
}

import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,PINS,ARCHIVE_PINS,sha,digest,eq,need,pinned,bytes} from './admission.mjs';
import {compileSource} from './compile.mjs';
import {loadHistory,attachHistory} from './archive.mjs';
const FORMAT='sbs.python-qualification/1',SINGLE='sbs.python-raw-qualification/1';
const tools=()=>Object.fromEntries(['admission.mjs','frontend.py','compile.mjs','archive.mjs','certificate.mjs'].map(f=>'src/python_qualification/'+f)
 .concat('scripts/python_qualification.mjs').map(p=>[p,sha(readFileSync(join(ROOT,p)))]));
const reqFile='experiments/python-qualification/request.json';
function requests(){
 const r=JSON.parse(bytes(reqFile,262144));need(r.format==='sbs.python-qualification-suite/1'&&
  Array.isArray(r.cases)&&r.cases.length===2&&eq(r.cases.map(c=>c.id),['shadow-orientation','shadow-matrix-unsupported']),
  'PYQUAL_SUITE');return r;
}
export function single(request,source){
 const t=tools(),relation=compileSource(request,source),body={format:SINGLE,requestRef:digest(request),tools:t,sourcePins:PINS,
  relation,liveRuntime:'UNKNOWN',mayPromoteLive:false};
 need(eq(t,tools()),'PYQUAL_TOOL_DRIFT');return {...body,seal:digest(body)};
}
export function checkSingle(request,source,c){
 need(c?.format===SINGLE&&c.liveRuntime==='UNKNOWN'&&c.mayPromoteLive===false&&c.requestRef===digest(request)&&
  eq(c.sourcePins,PINS)&&eq(c.tools,tools()),'PYQUAL_RAW_RECEIPT_SCOPE');
 const {seal,...body}=c;need(seal===digest(body),'PYQUAL_RAW_RECEIPT_SEAL');
 need(eq(c,single(request,source)),'PYQUAL_RAW_RECEIPT_RESULT');
 return {checked:true,seal:c.seal,status:c.relation.status,sourceRef:c.relation.sourceRef,
  counts:c.relation.counts,actualRuntime:'UNKNOWN',mayPromoteLive:false};
}
export function issue(){
 const t=tools(),r=requests(),H=loadHistory(),relations=r.cases.map(c=>({id:c.id,relation:compileSource(c.request,H.source)})),
  historical=attachHistory(relations,H),
  body={format:FORMAT,requestRef:digest(r),tools:t,sourcePins:PINS,archivePins:ARCHIVE_PINS,relations,historical,
   liveRuntime:'UNKNOWN',mayPromoteLive:false};
 need(eq(t,tools()),'PYQUAL_TOOL_DRIFT');return {...body,seal:digest(body)};
}
export function check(c){
 need(c?.format===FORMAT&&c.liveRuntime==='UNKNOWN'&&c.mayPromoteLive===false&&
  c.requestRef===digest(requests())&&eq(c.sourcePins,PINS)&&eq(c.archivePins,ARCHIVE_PINS)&&eq(c.tools,tools()),'PYQUAL_ARCHIVE_RECEIPT_SCOPE');
 const {seal,...body}=c;need(seal===digest(body),'PYQUAL_ARCHIVE_RECEIPT_SEAL');
 need(eq(c,issue()),'PYQUAL_ARCHIVE_RECEIPT_RESULT');return concise(c);
}
export function concise(c){
 return {checked:true,seal:c.seal,liveRuntime:'UNKNOWN',mayPromoteLive:false,
  cases:c.relations.map(({id,relation:r})=>({id,status:r.status,reason:r.reason,sourceRef:r.sourceRef,scopeRef:r.scopeRef,
   semanticRef:r.semanticRef,qualificationRef:r.qualificationRef,counts:r.counts,anchors:Object.keys(r.anchors).length,
   rows:r.rows.map(x=>({params:x.params,status:x.status,outcome:x.outcome,outer:x.Rplus.kind}))})),
  historical:c.historical};
}

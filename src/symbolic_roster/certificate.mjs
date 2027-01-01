import {PINS,sha,digest,same,need,bytes,load} from './admission.mjs';
import {buildRelation} from './roster.mjs';
import {monitor} from './monitor.mjs';
const FORMAT='sbs.finite-symbolic-branch-roster/1';
const reqPath='experiments/symbolic-roster/monitor-request.json';
export const tools=()=>Object.fromEntries(['admission.mjs','tape.mjs','roster.mjs','monitor.mjs','monitor_runner.py','certificate.mjs']
 .map(p=>'src/symbolic_roster/'+p).concat('scripts/symbolic_roster.mjs').map(p=>[p,sha(bytes(p,262144))]));
function request(){
 const r=JSON.parse(bytes(reqPath,262144));
 need(r.format==='sbs.symbolic-roster-monitor-suite/1'&&Array.isArray(r.monitors)&&r.monitors.length===7&&
  new Set(r.monitors.map(m=>m.id)).size===r.monitors.length,'SYMROSTER_REQUEST');return r;
}
export function issue(){
 const t=tools(),r=request(),source=load(),all=[];
 for(const p of source)for(const c of p.receipt.relations)all.push(buildRelation(p,c.id,c.relation));
 need(same(all.map(x=>x.serial.id),['shadow-orientation','shadow-matrix-unsupported','paint-selection','paint-mixed-carrier','paint-dom-unsupported']),
  'SYMROSTER_SOURCE_CASES');
 const by=new Map(all.map(x=>[x.serial.id,x]));
 const monitors=r.monitors.map(m=>{const s=by.get(m.sourceCase);need(s,'SYMROSTER_MONITOR_SOURCE_CASE');return monitor(m,s);});
 const body={format:FORMAT,requestRef:digest(r),sourcePins:PINS,tools:t,relations:all.map(x=>x.serial),monitors,
  authority:'EXACT_FINITE_SOURCE_CONDITIONAL_EXPANSION_AND_LITERAL_MONITOR_REFINEMENT_NOT_NEW_SOURCE_QUALIFICATION',
  liveRuntime:'UNKNOWN',mayPromoteLive:false};
 need(same(t,tools()),'SYMROSTER_TOOL_DRIFT');return {...body,seal:digest(body)};
}
function checkAgainst(c,expected){
 need(c?.format===FORMAT&&c.liveRuntime==='UNKNOWN'&&c.mayPromoteLive===false&&c.requestRef===expected.requestRef&&
  same(c.sourcePins,PINS)&&same(c.tools,tools()),'SYMROSTER_RECEIPT_SCOPE');
 const {seal,...body}=c;need(seal===digest(body),'SYMROSTER_RECEIPT_SEAL');
 need(same(c,expected),'SYMROSTER_RECEIPT_RESULT');return concise(c);
}
export function check(c){return checkAgainst(c,issue());}
function concise(c){
 return {checked:true,seal:c.seal,liveRuntime:'UNKNOWN',mayPromoteLive:false,
  relations:c.relations.map(r=>({id:r.id,sourceStatus:r.sourceStatus,semanticRosterClosed:r.semanticRosterClosed,counts:r.counts,bil:r.bil,
   sourceRelationDigest:r.identity.sourceRelationDigest,branches:r.branchCoverage.map(b=>({id:b.id,points:b.pointRefs.length})),
   historical:r.historical.length})),
  monitors:c.monitors.map(m=>({id:m.id,sourceCells:m.sourceCells,refinedCells:m.refinedCells.length,counts:m.counts,
   conditionalStatus:m.conditionalStatus,qualifiedBadWitnesses:m.qualifiedBadWitnesses,work:m.work}))};
}

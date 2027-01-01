// Optional historical calibration ONLY. Reuse Stage38 independently verified
// archive checker; no new native probe, no new observed two-command executions.
import {sha,digest,same,need,bytes} from './admission.mjs';
import {check,PROOF} from './certificate.mjs';
import {load as oldLoad} from '../state_erasure/admission.mjs';
import {verifyFinite} from '../state_erasure/finite.mjs';
export const FILE='experiments/raii-release/receipts/historical-calibration.json';
const FORMAT='sbs.raii-release-historical-calibration/1';
function tools(){return {'src/raii_release/history.mjs':sha(bytes('src/raii_release/history.mjs',262144))};}
export function issueHistory(){
 const t=tools(),raw=bytes(PROOF,8388608),p=JSON.parse(raw),verified=check(p),r=p.relation,old=oldLoad(),finite=verifyFinite(old),
  stateBy=new Map(r.carrier.map(s=>[s.stateRef,s])),byCollect=new Set(),rows=[];
 need(verified.checked&&p.historicalCalibration==='SEPARATE_OPTIONAL_ARCHIVE_CHECK_NOT_USED_TO_DERIVE_SOURCE_RELATION'&&
  finite.counts.actualRows===1402&&r.known.length===352,'RAII_RELEASE_HISTORY_SCOPE');
 for(const w of r.known){const {release,collect}=w,i=release.oldStateIndex,a='release:'+release.params.slot,
   before=stateBy.get(release.stateRef),mid=stateBy.get(release.afterStateRef),after=stateBy.get(collect.afterStateRef),
   n=finite.captured.get(i+':'+a),m=mid&&finite.captured.get(mid.oldStateIndex+':collect');
  need(before&&mid&&after&&n&&m&&same(n,{before:before.state,after:mid.state,out:null})&&
   same(m,{before:mid.state,after:after.state,out:collect.outcome.value})&&release.afterStateRef===collect.stateRef,
   'RAII_RELEASE_HISTORY_BOUNDARY_MISMATCH');
  byCollect.add(mid.oldStateIndex);rows.push({releasePointRef:release.pointRef,releaseRelationRef:release.relationRef,
   oldReleaseRecord:{state:i,action:a,recordSHA:digest(n)},collectRelationRef:collect.relationRef,
   oldIndependentCollectRecord:{state:mid.oldStateIndex,action:'collect',recordSHA:digest(m)},
   jointRelationRef:w.jointRelationRef,meaning:'separate prior isolated boundary records; no new actual joint history/identity'});
 }
 need(rows.length===352&&new Set(rows.map(x=>x.oldReleaseRecord.state+':'+x.oldReleaseRecord.action)).size===352,'RAII_RELEASE_HISTORY_COVERAGE');
 const body={format:FORMAT,tools:t,sourceProofSHA:sha(raw),sourceProofSeal:p.seal,scopeRef:r.scopeRef,
  historicalStage38Seal:'a928438a3ed96f0c1b0a12c14f71bdfaaa66e159b92dda7cf19ea8b27a197ca5',
  historicalArchiveRowsChecked:finite.counts.actualRows,releaseRecords:352,distinctIndependentCollectRecords:byCollect.size,
  rows,separateOldBoundaryRecords:true,newActualJointExecutions:0,newActualSourceRows:0,actualRuntime:'UNKNOWN',mayPromoteLive:false};
 need(same(t,tools())&&bytes(PROOF,8388608).equals(raw),'RAII_RELEASE_HISTORY_TOOL_DRIFT');return {...body,seal:digest(body)};
}
export function checkHistory(c){
 need(c?.format===FORMAT&&c.actualRuntime==='UNKNOWN'&&c.mayPromoteLive===false&&same(c.tools,tools()),'RAII_RELEASE_HISTORY_RECEIPT_SCOPE');
 const {seal,...body}=c;need(seal===digest(body),'RAII_RELEASE_HISTORY_SEAL');need(same(c,issueHistory()),'RAII_RELEASE_HISTORY_REPLAY');return historySummary(c);
}
export function historySummary(c){return {checked:true,seal:c.seal,sourceProofSeal:c.sourceProofSeal,historicalArchiveRowsChecked:c.historicalArchiveRowsChecked,
 releaseRecords:c.releaseRecords,distinctIndependentCollectRecords:c.distinctIndependentCollectRecords,newActualJointExecutions:0,newActualSourceRows:0,actualRuntime:'UNKNOWN'};}

// Fixed current-header byte-match qualification. Source relation derives from
// independently checked typed skeleton and caller contract, not native rows.
import {PINS,ARCHIVE_PINS,sha,digest,same,need,bytes,header,testBytes,load} from './admission.mjs';
import {inspectRelease,fixtureCaller,testFrontier} from './frontend.mjs';
import {derive,requestShape} from './relation.mjs';
export const FORMAT='sbs.raii-release-source-qualification/1',REQ='experiments/raii-release/request.json',PROOF='experiments/raii-release/receipts/proof.json';
const tools=()=>Object.fromEntries(['admission','frontend','relation','certificate'].map(x=>'src/raii_release/'+x+'.mjs').concat('scripts/raii_release.mjs').map(p=>[p,sha(bytes(p,262144))]));
export function issue(raw=header(),test=testBytes()){
 const t=tools(),rq=bytes(REQ,262144),request=JSON.parse(rq);need(same(request,requestShape()),'RAII_RELEASE_REQUEST_SCOPE');
 const D=load(raw,test),front=inspectRelease(D),caller=fixtureCaller(D),frontier=testFrontier(D),relation=derive(D,request,front,caller);
 const body={format:FORMAT,requestRef:digest(request),requestSHA:sha(rq),tools:t,pins:PINS,archivePins:ARCHIVE_PINS,
  sourceIntake:D.parser,frontend:front,caller,relation,testCallerFrontier:frontier,
  productionCallerFrontier:{status:'UNKNOWN',reason:'no production caller AST, actual owner epoch/control/callback interleavings/lifetime and opaque methods not qualified',
   Rminus:[],Rplus:{kind:'OPEN',carrierClosed:false},after:null,outcome:null,exit:null,journal:null,completedClock:null},
  historicalCalibration:'SEPARATE_OPTIONAL_ARCHIVE_CHECK_NOT_USED_TO_DERIVE_SOURCE_RELATION',oldSourceQualificationsReplayed:false,
  actualRuntime:'UNKNOWN',mayPromoteLive:false,newActualSourceRows:0};
 need(same(t,tools())&&bytes(REQ,262144).equals(rq),'RAII_RELEASE_TOOL_OR_REQUEST_DRIFT');return {...body,seal:digest(body)};
}
export function check(c,raw=header(),test=testBytes()){
 need(c?.format===FORMAT&&c.actualRuntime==='UNKNOWN'&&c.mayPromoteLive===false&&same(c.tools,tools())&&same(c.pins,PINS)&&same(c.archivePins,ARCHIVE_PINS),'RAII_RELEASE_RECEIPT_SCOPE');
 const {seal,...body}=c;need(seal===digest(body),'RAII_RELEASE_RECEIPT_SEAL');const v=issue(raw,test);need(same(v,c),'RAII_RELEASE_RECEIPT_REPLAY');return summary(v);
}
export function summary(c){const r=c.relation;return {checked:true,seal:c.seal,sourceRef:r.sourceRef,scopeRef:r.scopeRef,qualificationRef:r.qualificationRef,
 sourceIntake:c.sourceIntake.mode,typedHeaderAnchors:Object.keys(c.frontend.anchors).length,fixtureCallerTextAnchors:Object.keys(c.caller.anchors).length,testCallerSyntaxAnchors:Object.keys(c.testCallerFrontier.anchors).length,
 counts:r.counts,carrier:r.carrier.length,qualifiedRelease:r.known.length,openFixture:r.open.length,clock:r.theorem.clock,theorem:r.theorem,
 testCaller:c.testCallerFrontier.status,productionCaller:c.productionCallerFrontier.status,priorCollectComposition:r.priorCollectComposition,
 composition:r.composition,historicalCalibration:c.historicalCalibration,oldSourceQualificationsReplayed:c.oldSourceQualificationsReplayed,
 actualRuntime:'UNKNOWN',mayPromoteLive:false,newActualSourceRows:0};}

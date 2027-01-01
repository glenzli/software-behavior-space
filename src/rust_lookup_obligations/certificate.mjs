// A syntax/obligation intake receipt, deliberately NOT a source qualification provider.
import {readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,RUST,PINS as CUT_PINS,sha,digest,same,span,need} from '../qualified_cut/admission.mjs';
import {syntaxIssue,STAGE42,stagePin} from './syntax.mjs';

const FORMAT='sbs.rust-lookup-obligation-intake/1';
const STAGE48='experiments/weak-cut/receipts/proof.json';
const DOCKET='experiments/rust-lookup-obligations/archive/docket.json';
const RESEARCH='experiments/rust-lookup-obligations/archive/conditional-research.json';
const admission='src/qualified_cut/admission.mjs',canonical='src/transfer/challenge.mjs';
export const PINS={
 [admission]:'c6047cfbe870872c1b6d304313508a853f24bab76eefcd940e6b23611748bb8c',
 [canonical]:CUT_PINS[canonical],
 [RUST+'/MANIFEST.json']:CUT_PINS[RUST+'/MANIFEST.json'],
 [RUST+'/registry.rs']:CUT_PINS[RUST+'/registry.rs'],
 [RUST+'/claim-ast.json']:CUT_PINS[RUST+'/claim-ast.json'],
 [RUST+'/cancel-ast.json']:CUT_PINS[RUST+'/cancel-ast.json'],
 [RUST+'/lookup-ast.json']:'5e1c0b873c104ea0866b06751d0158a1ca60af492013c7c306e61a6698a9e524',
 [STAGE42]:stagePin,[STAGE48]:'9d501e61a8f9ed7e475d9fc3346e570190ae70fc7f985d8d649952ee6e3a30f6',
 [DOCKET]:'891db00245903959aadc1ad71f82c589759169193f738251df7b0c5d046dc47c',
 [RESEARCH]:'6bf9d788e11d8334471156639ab12599373bf66fa1e29a392019fd62d7bdde52',
};
function file(path,limit=8388608){
 const f=join(ROOT,path),st=statSync(f);need(st.isFile()&&st.size<=limit,'RUSTLOOKUP_FILE_LIMIT');return readFileSync(f);
}
function load(){
 const dict={};for(const [path,hash] of Object.entries(PINS)){
  const b=file(path);need(sha(b)===hash,'RUSTLOOKUP_SOURCE_OR_EVIDENCE_DRIFT');dict[path]=b;
 }return dict;
}
const tools=()=>Object.fromEntries(['src/rust_lookup_obligations/syntax.mjs','src/rust_lookup_obligations/certificate.mjs','scripts/rust_lookup_obligations.mjs'].map(path=>[path,sha(file(path))]));
function sealed(obj,key,reason){const {[key]:ref,...body}=obj;need(ref===digest(body),reason);}
const pair=r=>[r.id,r.rosterKind];
const noSemantics=t=>t.typedOperandRef===null&&t.resolvedCalleeId===null&&t.actualReturnType===null&&t.semanticTargetProof===null;
function bindDocket(D,R,S,raw,old,weak){
 // This consumes only reviewed archived docket bytes. It checks their source binding,
 // not proposed rules' semantics, arbitrary new providers, or language completeness.
 sealed(D,'seal','RUSTLOOKUP_DOCKET_SEAL');
 need(D.scopeRef===digest(D.scope)&&D.semanticRef===digest(D.semanticRule),'RUSTLOOKUP_DOCKET_IDENTITY');
 need(D.roots.stage42ReceiptSHA===PINS[STAGE42]&&D.roots.sealedManifestSHA===PINS[RUST+'/MANIFEST.json']&&
   D.roots.archiveRawSourceSHA===S.sourceSHA&&D.roots.archiveLookupAstSHA===PINS[RUST+'/lookup-ast.json']&&
   D.roots.priorConditionalCertificateSHA===PINS[RESEARCH]&&R.sourceRef===S.sourceSHA&&R.stage42Ref===PINS[STAGE42]&&
   R.proofStatus.completeLookup==='OPEN'&&R.proofStatus.newActualLowerRows===0&&R.runtime==='UNKNOWN'&&
   D.sourceRef===S.sourceRef&&D.existingQualificationRef===S.oldQualificationRef,'RUSTLOOKUP_DOCKET_ROOTS');
 need(D.scope.clockKind==='UNQUALIFIED'&&D.scope.actualTraceAdequacy==='UNKNOWN'&&D.scope.mayPromoteLive===false&&
   D.adapterBoundary.newActualRows===0&&D.adapterBoundary.lowerCount===0&&D.adapterBoundary.status==='UNKNOWN'&&
   D.adapterBoundary.actualSourceAdequacy==='UNKNOWN'&&D.adapterBoundary.unresolvedContinuationCoverage==='OPEN'&&
   same(D.adapterBoundary.Rminus,[])&&same(D.adapterBoundary.Rplus,{kind:'OPEN',carrierClosed:false})&&
   ['after','exit','journal'].every(k=>D.adapterBoundary[k]===null)&&D.adapterBoundary.mayPromoteLive===false,'RUSTLOOKUP_DOCKET_OPEN');
 // Every archived docket source span is independently rebound to the admitted bytes.
 const anchors=new Set();for(const a of Object.values(D.anchors)){
  need(same(a,span(raw,a.file,a.start,a.end,a))&&a.file===Object.values(S.anchors)[0].file,'RUSTLOOKUP_DOCKET_ANCHOR');
  anchors.add(a.ref);
 }
 const wider={'zeroExit':'token0 exit','poisonMap':'lock-result try','mapClosure':'map selected entry closure'};
 const narrower={'fieldDecl0':'entry.state.decl','fieldDecl1':'entry.native.decl','fieldDecl2':'entry.foundation.decl','cancelLookup':'caller.cancel.lookup'};
 const covers=(outer,inner)=>outer.file===inner.file&&outer.sourceSHA===inner.sourceSHA&&outer.start<=inner.start&&inner.end<=outer.end;
 const byRef=new Map(Object.entries(D.anchors).map(([name,a])=>[a.ref,name]));
 const anchorLinks=Object.entries(S.anchors).map(([name,a])=>{
  const target=byRef.get(a.ref)??wider[name]??narrower[name],other=D.anchors[target],kind=byRef.has(a.ref)?'EXACT':wider[name]?'DOCKET_CONTAINS_SYNTAX':'SYNTAX_CONTAINS_DOCKET';
  need(other&&(kind==='EXACT'?a.ref===other.ref:kind==='DOCKET_CONTAINS_SYNTAX'?covers(other,a):covers(a,other)),'RUSTLOOKUP_ANCHOR_CROSS_BIND');
  return {syntaxName:name,syntaxAnchor:a.ref,docketName:target,docketAnchor:other.ref,kind};
 });
 need(Object.keys(D.anchors).length===29&&anchorLinks.length===22&&anchorLinks.filter(x=>x.kind==='EXACT').length===15,'RUSTLOOKUP_ANCHOR_LINK_COUNT');
 const refs=xs=>xs.every(a=>anchors.has(a));
 need(D.tupleSurface.length===3&&S.tupleSurface.every((a,i)=>{
  const b=D.tupleSurface[i];return a.index===b.index&&a.surfaceAnchor===b.surfaceAnchor&&anchorLinks.some(x=>x.syntaxAnchor===a.fieldDeclarationAnchor&&x.docketAnchor===b.fieldDeclarationAnchor&&x.kind==='SYNTAX_CONTAINS_DOCKET')&&
    a.lexicalClosureBinder===b.lexicalClosureBinder&&a.surfaceCallee===b.surfaceCallee&&
    a.declaredFieldType.replaceAll(' ','')===b.declaredFieldType.replaceAll(' ','')&&
    a.expectedReturnTypeFromTupleSignature.replaceAll(' ','')===b.expectedReturnTypeFromTupleSignature.replaceAll(' ','')&&
    noSemantics(a)&&noSemantics(b);
 }), 'RUSTLOOKUP_TUPLE_BINDING');
 need(D.tupleJoin.samePredecessorRequiredForAllOperands===true&&D.tupleJoin.independentFieldProductAllowed===false&&
   D.tupleJoin.semanticHandleTargetsAreSeparate===true,'RUSTLOOKUP_TUPLE_CORRELATION_OBLIGATION');
 need(D.branchRoster.languageComplete===false&&S.roster.languageComplete===false&&
   same(D.branchRoster.rows.map(pair),S.roster.rows.map(pair))&&D.branchRoster.rows.length===22,'RUSTLOOKUP_STRUCTURAL_ROSTER');
 const portsBy=new Map(D.ports.map(p=>[p.id,p]));
 need(portsBy.size===26&&D.ports.length===26,'RUSTLOOKUP_DOCKET_PORT_COUNT');
 const idBinding={sourceRef:D.sourceRef,semanticRef:D.semanticRef,scopeRef:D.scopeRef};
 const demands=(ds,allowed)=>ds.every(d=>allowed.includes(d.port)&&portsBy.has(d.port)&&
  (Array.isArray(d.projection)?d.projection:[d.projection]).every(q=>q==='declaredStatement'||portsBy.get(d.port).projectionNames.includes(q)));
 const depends=ids=>ids.every(id=>portsBy.has(id))&&new Set(ids).size===ids.length;

 for(const p of D.ports){
  const identity=Object.fromEntries(['id','portKind','claim','dependsOn','sourceAnchors','dependencyDemands','projectionDependencyDemands'].map(k=>[k,p[k]]));
  need(p.portRef===digest({...identity,...idBinding}),'RUSTLOOKUP_PORT_REF');
  need(refs(p.sourceAnchors)&&depends(p.dependsOn)&&demands(p.dependencyDemands,p.dependsOn)&&
    Object.entries(p.projectionDependencyDemands).every(([k,v])=>p.projectionNames.includes(k)&&demands(v,p.dependsOn)),'RUSTLOOKUP_PORT_REFERENCE');
  if(p.status==='OPEN')need(p.evidence===null&&p.providerRequest!==null&&p.providerRequest.requiredPayloadKeys.length>0,'RUSTLOOKUP_EVIDENCE_SELF_ISSUED');
  else if(p.status==='KNOWN_SYNTAX_ONLY')need(p.evidence!==null&&p.providerRequest===null,'RUSTLOOKUP_PORT_STATUS');
  else need(p.status==='CONDITIONAL_RULE_ONLY'&&p.providerRequest===null&&p.evidence.premisesDischarged===false&&
    p.evidence.runtimeEvidence===false&&p.evidence.privateRuleProofSHA===PINS[RESEARCH],'RUSTLOOKUP_PORT_STATUS');
 }
 const visited=new Set();while(visited.size<portsBy.size){
  const ready=D.ports.filter(p=>!visited.has(p.id)&&p.dependsOn.every(id=>visited.has(id)));
  need(ready.length>0,'RUSTLOOKUP_PORT_DEPENDENCY_CYCLE');ready.forEach(p=>visited.add(p.id));
 }
 for(const b of D.branchRoster.rows){
  const {branchRef,...body}=b;need(branchRef===digest({...body,...idBinding}),'RUSTLOOKUP_BRANCH_REF');
  need(refs(b.anchors)&&depends(b.dependsOn)&&demands(b.dependencyDemands,b.dependsOn)&&
    b.currentDisposition==='OPEN'&&b.actualTrace===null&&b.exclusionProof===null,'RUSTLOOKUP_BRANCH_PROMOTION');
 }
 for(const a of D.assumptionIntervals){
  const {assumptionRef,...body}=a;need(assumptionRef===digest({...body,...idBinding}),'RUSTLOOKUP_ASSUMPTION_REF');
  need(depends(a.requires),'RUSTLOOKUP_ASSUMPTION_DEPENDENCY');
 }
 const statuses=Object.fromEntries(['KNOWN_SYNTAX_ONLY','CONDITIONAL_RULE_ONLY','OPEN'].map(k=>[k,D.ports.filter(p=>p.status===k).length]));
 need(same(statuses,{KNOWN_SYNTAX_ONLY:4,CONDITIONAL_RULE_ONLY:1,OPEN:21})&&D.assumptionIntervals.length===6,'RUSTLOOKUP_DOCKET_COUNTS');
 // Bind old receipts as historical lineage only; do not re-issue or extend their premises.
 sealed(old,'seal','RUSTLOOKUP_STAGE42_SEAL');sealed(weak,'seal','RUSTLOOKUP_STAGE48_SEAL');
 need(old.liveRuntime==='UNKNOWN'&&old.mayPromoteLive===false&&weak.liveRuntime==='UNKNOWN'&&weak.mayPromoteLive===false&&
   weak.inputs[STAGE42]===PINS[STAGE42]&&weak.scope.cutSeal===old.seal&&weak.scope.sourceRef===S.sourceRef&&
   weak.scope.actualMethodCompletion==='UNKNOWN'&&weak.result.qualifiedMicroRows===8&&
   old.results.filter(r=>['claim1','claim2','cancel-gate'].includes(r.action.id)).reduce((n,r)=>n+r.lowerCount,0)===8,'RUSTLOOKUP_OLD_LINEAGE');
 const cells=new Map(old.results.map(r=>[r.action.id,r]));
 for(const [id,ref] of Object.entries(D.nativeReferences)){
  const cell=cells.get(id);need(cell&&Object.keys(ref).every(k=>same(ref[k],cell[k])),'RUSTLOOKUP_OLD_ACTION_BIND');
  if(id==='lookup'||id==='cancel-tail'){
   const g=weak.result.openGaps[id];need(cell.lowerCount===0&&cell.status==='UNKNOWN'&&cell.outerKind==='OPEN'&&
     cell.gap.Rplus.carrierClosed===false&&g.cutRef===cell.cutRef&&g.clockKind==='UNQUALIFIED'&&
     g.Rplus.kind==='OPEN'&&g.Rplus.carrierClosed===false&&same(g.completedMethodWitnessLower,[])&&g.actualMethodCompletion==='UNKNOWN',
     'RUSTLOOKUP_OLD_HOLE');
  }
 }
 return {file:DOCKET,sha256:PINS[DOCKET],seal:D.seal,status:'ARCHIVED_REQUEST_DOCKET_NO_PROVIDER_DISCHARGE',statuses,
   sourceRef:D.sourceRef,scopeRef:D.scopeRef,semanticRuleRef:D.semanticRef,priorResearch:{file:RESEARCH,sha256:PINS[RESEARCH],status:'CONDITIONAL_RESEARCH_PROVENANCE_ONLY'},
   ports:D.ports.map(p=>({id:p.id,portRef:p.portRef,status:p.status,projectionNames:p.projectionNames})),
   branches:D.branchRoster.rows.map((b,i)=>({id:b.id,branchRef:b.branchRef,syntaxRef:digest(S.roster.rows[i]),currentDisposition:'OPEN'})),
   assumptionRefs:D.assumptionIntervals.map(a=>({id:a.id,assumptionRef:a.assumptionRef})),anchorLinks,
   crossBinding:{docketAnchors:29,syntaxAnchors:Object.keys(S.anchors).length,tupleOperands:3,structuralSlots:22,
     completeLanguageRoster:false,actualResponseCoverage:'OPEN',providersDischarged:0}};
}
export function issue(){
 const t=tools(),a=load(),s=syntaxIssue(),old=JSON.parse(a[STAGE42]),weak=JSON.parse(a[STAGE48]),
  D=JSON.parse(a[DOCKET]),research=JSON.parse(a[RESEARCH]),docket=bindDocket(D,research,s,a[RUST+'/registry.rs'],old,weak);
 const relationBoundary={status:'UNKNOWN',sourceRef:s.sourceRef,newQualificationRef:null,pointRef:null,actualSourceAdequacy:'UNKNOWN',
  unresolvedContinuationCoverage:'OPEN',clockKind:'UNQUALIFIED',newActualRows:0,Rminus:[],Rplus:{kind:'OPEN',carrierClosed:false},
  after:null,exit:null,journal:null,liveRuntime:'UNKNOWN',mayPromoteLive:false};
 const body={format:FORMAT,inputs:PINS,tools:t,syntax:s,docket,oldLineage:{stage42Seal:old.seal,stage48Seal:weak.seal,
   references:D.nativeReferences,oldQualifiedCASRows:8,oldClockKind:'ATOMIC_MICROSTEP',oldClockTransport:'NOT_QUALIFIED',
   actualLookup:'OPEN',actualCancelTail:'OPEN'},relationBoundary,liveRuntime:'UNKNOWN',mayPromoteLive:false};
 need(same(t,tools()),'RUSTLOOKUP_TOOL_DRIFT');return {...body,seal:digest(body)};
}
export function check(candidate){
 need(candidate?.format===FORMAT&&candidate.liveRuntime==='UNKNOWN'&&candidate.mayPromoteLive===false&&
  same(candidate.inputs,PINS)&&same(candidate.tools,tools()),'RUSTLOOKUP_RECEIPT_SCOPE');
 sealed(candidate,'seal','RUSTLOOKUP_RECEIPT_SEAL');
 need(same(candidate,issue()),'RUSTLOOKUP_INTAKE_REPLAY_MISMATCH');return concise(candidate);
}
export function concise(c){return {checked:true,seal:c.seal,syntaxRef:c.syntax.syntaxRef,docketSHA:c.docket.sha256,
  sourceRef:c.syntax.sourceRef,syntaxAnchors:Object.keys(c.syntax.anchors).length,docketAnchors:c.docket.crossBinding.docketAnchors,
  structuralSlots:c.syntax.roster.rows.length,languageComplete:false,obligationCounts:c.docket.statuses,providersDischarged:0,
  actualResponseCoverage:'OPEN',newActualRows:0,actualLookup:'OPEN',clockKind:'UNQUALIFIED',liveRuntime:'UNKNOWN',mayPromoteLive:false};}

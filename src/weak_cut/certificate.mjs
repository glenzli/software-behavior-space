import {load,PINS as ADMITTED,file} from './admission.mjs';
import {materialize} from './model.mjs';
import {issue as issueLift,verify as verifyLift} from './lift.mjs';
import {controls,languageReference} from './controls.mjs';
import {sha,digest,same,need} from '../qualified_cut/admission.mjs';

const ARCHIVE='experiments/weak-cut/archive/astra-clock.json';
const ARCHIVE_SHA='63f4a5f483149d2ceb3fee3a7a93a2ee457ef55ebef83e2d3da34691aecb8455';
export const PINS={...ADMITTED,[ARCHIVE]:ARCHIVE_SHA};
function tools(){
 const names=['admission','model','lift','controls','certificate'].map(x=>'src/weak_cut/'+x+'.mjs').concat([
  'scripts/weak_cut.mjs','src/qualified_cut/admission.mjs','src/qualified_cut/frontends.mjs','src/qualified_cut/compile.mjs',
  'src/qualified_cut/certificate.mjs','scripts/qualified_cut.mjs']);
 return Object.fromEntries(names.map(k=>[k,sha(file(k))]));
}
function comparative(d,checked,ref,c){
 const raw=file(ARCHIVE);need(sha(raw)===ARCHIVE_SHA,'WEAK_INDEPENDENT_PIN');
 const a=JSON.parse(raw),q=a.visibleQuotient;
 need(a.rustAnchors===d.anchors&&a.qualifiedRows===Object.keys(d.rows).length&&a.oldMicrograph.states===checked.fineStates&&
      a.oldMicrograph.edges===checked.fineEdges&&q.states===checked.macroStates&&q.edges===checked.macroEdges&&
      q.hidden_step_checks===checked.hiddenStutterChecks&&q.upper_visible_checks===checked.visibleUpperChecks&&
      q.lower_lift_checks===checked.finiteWitnessLifts&&q.all_reachable_state_prefix_word_equalities===ref.checkedFibers&&
      q.initial_distinct_prefix_words===ref.initialDistinctVisiblePrefixes&&q.max_own_microsteps_in_fixed_synthetic_graph===ref.maxDeclaredOwnCASSteps&&
      same(a.negativeObserverWord,c.negativeObserver.sameVisibleWord.map(x=>x.slice(0,3)))&&
      a.identityMismatch.value_only_join===c.identityMismatch.scalarMatches&&a.identityMismatch.full_identity_join===c.identityMismatch.fullMatches,
      'WEAK_INDEPENDENT_COMPARISON');
 return {archiveSHA:ARCHIVE_SHA,sameGraphCountsAndLiftChecks:true,sameVisibleDistinguishingWord:true,localExitKindPreserved:true,
     noAdditionalAuthority:true};
}
function build(candidate=null){
 const t=tools(),d=load(),{fine,macro,mapping}=materialize(d);
 if(candidate!==null){
  need(candidate?.format==='sbs.weak-visible-cut-certificate/1'&&same(candidate.inputs,PINS)&&same(candidate.tools,t)&&
       same(candidate.scope,d.scope)&&same(candidate.fine,fine)&&same(candidate.macro,macro)&&candidate.liveRuntime==='UNKNOWN'&&
       candidate.mayPromoteLive===false,'WEAK_CERT_BINDING');
  const {seal,...body}=candidate;need(seal===digest(body),'WEAK_CERT_SEAL');
 }
 const proof=candidate===null?issueLift(d.scope,fine,macro,mapping):candidate.lift;
 const checked=verifyLift(d.scope,fine,macro,mapping,proof),reference=languageReference(fine,macro,mapping),
       c=controls(d,fine,macro,mapping,proof),comparison=comparative(d,checked,reference,c);
 need(checked.hiddenStutterChecks===12&&checked.visibleUpperChecks===54&&checked.finiteWitnessLifts===66,'WEAK_COUNT_SCOPE');
 const result={checked,reference,controls:c,comparison,sourceAnchors:d.anchors,qualifiedMicroRows:Object.keys(d.rows).length,
    openGaps:d.gaps,sourceAssumptionBoundary:d.assumptionBoundary,
    noArbitraryInterferenceOrNewInvocations:true,actualMethodCompletion:'UNKNOWN',actualTiming:'UNKNOWN'};
 const body={format:'sbs.weak-visible-cut-certificate/1',inputs:PINS,tools:t,scope:d.scope,fine,macro,lift:proof,result,
      liveRuntime:'UNKNOWN',mayPromoteLive:false};
 need(same(tools(),t),'WEAK_TOOL_DRIFT');
 const expected={...body,seal:digest(body)};
 if(candidate!==null){
  need(same(candidate,expected),'WEAK_CERT_REPLAY');return {checked:true,seal:candidate.seal,liveRuntime:'UNKNOWN',mayPromoteLive:false,
      result,scopeRef:digest(d.scope)};
 }
 return expected;
}
export const issue=()=>build();
export const check=c=>build(c);

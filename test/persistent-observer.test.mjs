import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ROOT,digest,admitted} from '../src/persistent_observer/admission.mjs';
import {prepare,sourceModel} from '../src/persistent_observer/model.mjs';
import {verifyCover,verifyClique} from '../src/persistent_observer/cover.mjs';
import {fullHistory} from '../src/persistent_observer/determinacy.mjs';
import {powers,gapModel,allStartQualification} from '../src/persistent_observer/gaps.mjs';
import {check} from '../src/persistent_observer/certificate.mjs';
const copy=structuredClone;
const scope={clock:'one declared completed command',observed:'ANALYSIS_ONLY',carrierClosed:true,
 outputQualification:'ALL_REQUESTED_LABELS_KNOWN_ON_ADMITTED_DOMAIN',mayPromoteLive:false};
function synthetic(){
 const S={initial:['u','v'],scope,states:[
  {id:'u',q:0,current:0,evidence:'declared-u'},{id:'v',q:0,current:0,evidence:'declared-v'},
  {id:'x',q:1,current:1,evidence:'declared-x'},{id:'y',q:1,current:1,evidence:'declared-y'}],
  rows:[{from:'u',to:'x',word:['a'],event:null,evidence:'ux'},{from:'u',to:'y',word:['a'],event:null,evidence:'uy'},
        {from:'v',to:'y',word:['b'],event:null,evidence:'vy'}]};
 const cover={registerStates:2,
  sets:[{q:0,m:0,concrete:['u','v'],readout:0},{q:1,m:0,concrete:['x','y'],readout:1},{q:1,m:1,concrete:['y'],readout:1}],
  updates:[{q:0,m:0,visible:[null,null,1],nextM:0,event:null}],
  initialization:[{q:0,m:0,support:['u','v']}],directConcreteClosureChecks:3};
 return {S,cover};
}
test('overlapping cover and nondeterminism with same output; no illegal trace recognition obligation',()=>{
 const {S,cover}=synthetic(),g=prepare(sourceModel(S,{current:true,edge:false}));
 const c=verifyCover(g,cover);assert.equal(c.overlappingStates,1);assert.equal(c.concreteClosureChecks,3);
 assert.equal(fullHistory(g).status,'EXACT_FULL_HISTORY_DETERMINATE');
 // u admits only a and v only b, but missing enabledness alone cannot be a lower witness.
 assert.throws(()=>verifyClique(g,{members:['u','v'],witnesses:[{pair:['u','v'],kind:'CURRENT',left:[],right:[]}]}),/PERSISTENT_CLIQUE_NO_OUTPUT_DIFFERENCE/);
});
test('initial support, homogeneous output, nondeterministic update and complete closure are required',()=>{
 const {S,cover}=synthetic(),g=prepare(sourceModel(S,{current:true,edge:false}));
 for(const [mutate,reason] of [
  [x=>x.initialization[0].support.pop(),/PERSISTENT_INIT_SUPPORT_NOT_COVERED/],
  [x=>x.sets[0].readout=9,/PERSISTENT_INHOMOGENEOUS_COVER/],
  [x=>x.updates.push({...x.updates[0],nextM:1}),/PERSISTENT_NONDETERMINISTIC_UPDATE/],
  [x=>x.updates[0].nextM=1,/PERSISTENT_COVER_NOT_CLOSED/],
  [x=>x.updates.pop(),/PERSISTENT_MISSING_OR_MIXED_EDGE_READOUT/],
  [x=>x.directConcreteClosureChecks--,/PERSISTENT_CLOSURE_COUNT_OR_UNUSED_UPDATE/],
 ]){
  const c=copy(cover);mutate(c);assert.throws(()=>verifyCover(g,c),reason);
 }
});
test('nondeterministic visible-equivalent branches disagree after identical complete history',()=>{
 const {S}=synthetic();S.initial=['u'];S.states.find(s=>s.id==='y').current=2;
 const g=prepare(sourceModel(S,{current:true,edge:false})),bad=fullHistory(g);
 assert.equal(bad.status,'IMPOSSIBLE_ON_ADMITTED_HISTORY');assert.equal(bad.kind,'CURRENT');
 assert.equal(bad.commonHistory.length,1);assert.deepEqual(bad.startPair,['u','u']);
 assert.notEqual(bad.values[0],bad.values[1]);
});
test('scope cannot promote live, omit q delivery, assume unknown labels, or leak queried values into symbols',()=>{
 const {S}=synthetic(),original=sourceModel(S,{current:true,edge:false});
 for(const mutate of [
  m=>m.scope.carrierClosed=false,m=>m.scope.mayPromoteLive=true,m=>m.scope.observed='LIVE',
  m=>m.scope.delivery='WITH_MISSING_BOUNDARIES',m=>m.scope.outputQualification='UNKNOWN',m=>m.scope.sideQ='CURRENT_ONLY',
 ]){
  const m=copy(original);mutate(m);assert.throws(()=>prepare(m),/PERSISTENT_OPEN_OR_UNQUALIFIED_SCOPE/);
 }
 const m=copy(original);m.rows[0].visible[1]=42;assert.throws(()=>prepare(m),/PERSISTENT_VISIBLE_SYMBOL_OR_HIDDEN_LEAK/);
});
test('interval relation powers cannot be forged, drifted, or used to answer unseen edge events',()=>{
 const {S}=synthetic(),levels=powers(S,2),m=gapModel(S,levels,[1],false);
 assert.throws(()=>gapModel(S,copy(levels),[1],false),/PERSISTENT_UNQUALIFIED_INTERVAL_POWERS/);
 const changed=copy(S);changed.scope.clock='different clock';
 assert.throws(()=>gapModel(changed,levels,[1],false),/PERSISTENT_UNQUALIFIED_INTERVAL_POWERS/);
 m.query.edge=true;assert.throws(()=>prepare(m),/PERSISTENT_GAP_EVENT_UNSUPPORTED/);
 levels[0].pop();assert.throws(()=>gapModel(S,levels,[1],true),/PERSISTENT_UNQUALIFIED_INTERVAL_POWERS/);
 // Even interval existence alone is insufficient for the all-start rule if q+output do not identify the exact start.
 const fresh=powers(S,1);assert.throws(()=>allStartQualification(S,fresh,[1],true),/PERSISTENT_GAP_EXACT_START_NOT_QUALIFIED/);
});
test('real Storybook latest-edge lower proof requires both reached histories and a common emitted symbol',()=>{
 const {source,covers}=admitted(),S=source.storybook,g=prepare(sourceModel(S,{current:false,edge:true})),
 c=covers['storybook/qOnly/edge'];
 const good={members:['state_6','state_7'],witnesses:[{pair:['state_6','state_7'],kind:'LATEST_EDGE',left:[['abort-B']],right:[['finish-B']]}]};
 assert.equal(verifyClique(g,good).registerLower,2);assert.equal(verifyCover(g,c).concreteClosureChecks,30);
 // These two actual commands differ, but q-only sees the same post-q; output mismatch still proves a lower bound.
 assert.throws(()=>verifyClique(g,{...good,witnesses:[]}),/PERSISTENT_CLIQUE_NOT_COMPLETE/);
 const bad=copy(good);bad.witnesses[0].right=[['start-A']];assert.throws(()=>verifyClique(g,bad),/PERSISTENT_LOWER_NOT_CONCRETE_EDGE/);
 const badEvent=copy(c);badEvent.updates.find(d=>d.event.length).event=[];assert.throws(()=>verifyCover(g,badEvent),/PERSISTENT_MISSING_OR_MIXED_EDGE_READOUT/);
});
test('source qualified Wave hidden boundary counterexample, Storybook first3 and cross-length count-hidden closure',()=>{
 const {source,covers}=admitted(),W=source.wave,S=source.storybook,lw=powers(W,2),ls=powers(S,3);
 const w=allStartQualification(W,lw,[2],true);assert.deepEqual(w.witness.values,[['A'],['B']]);assert.equal(w.witness.priorExactState,1);
 assert.equal(allStartQualification(S,ls,[1],true).status,'ENDPOINT_EXACT_ALL_REACHED_STARTS');
 assert.equal(allStartQualification(S,ls,[2],true).status,'ENDPOINT_EXACT_ALL_REACHED_STARTS');
 assert.equal(allStartQualification(S,ls,[3],true).status,'IMPOSSIBLE_EVEN_ONE_INTERVAL_FROM_REACHED_START');
 const h=prepare(gapModel(S,ls,[1,2],false));assert.equal(verifyCover(h,covers['storybook/variableGap1or2/countHidden']).updates,35);
});
test('re-sealed file/source/model/output or runtime authority promotions fail',()=>{
 const p=JSON.parse(readFileSync(ROOT+'/experiments/persistent-observer/receipts/proof.json','utf8'));
 const reseal=x=>{const {seal,...body}=x;return {...body,seal:digest(body)};};
 const altered=copy(p);altered.archivePins['experiments/persistent-observer/archive/astra-covers.json.gz']='0'.repeat(64);
 assert.throws(()=>check(reseal(altered)),/PERSISTENT_PROOF_SCOPE_OR_TOOL_DRIFT/);
 const result=copy(p);result.result.accepted['wave/qOnly/fullRetiredVector'].minimumAuxiliaryRegisterStates=3;
 assert.throws(()=>check(reseal(result)),/PERSISTENT_PROOF_RESULT/);
 const runtime=copy(p);runtime.mayPromoteLive=true;assert.throws(()=>check(reseal(runtime)),/PERSISTENT_PROOF_SCOPE_OR_TOOL_DRIFT/);
});

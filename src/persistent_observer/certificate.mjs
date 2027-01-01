import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,PINS,sha,digest,canonical,need,eq,admitted} from './admission.mjs';
import {prepare,sourceModel} from './model.mjs';
import {verifyCover,verifyClique} from './cover.mjs';
import {fullHistory} from './determinacy.mjs';
import {powers,gapModel,allStartQualification} from './gaps.mjs';
export const FORMAT='sbs.persistent-observer/1';
const files=['admission','model','cover','determinacy','gaps','certificate'].map(f=>'src/persistent_observer/'+f+'.mjs').concat('scripts/persistent_observer.mjs');
const tools=()=>Object.fromEntries(files.map(p=>[p,sha(readFileSync(join(ROOT,p)))]));
const query={current:{current:true,edge:false},edge:{current:false,edge:true},both:{current:true,edge:true}};
function clique(name,kind){
 const members=name==='wave'?[166,188,171,186]:['state_6','state_7'],witnesses=[];
 for(let i=0;i<members.length;i++)for(let j=i+1;j<members.length;j++){
  const latest=kind==='edge';
  witnesses.push({pair:[members[i],members[j]],kind:latest?'LATEST_EDGE':'CURRENT',
   left:latest?[['abort-B']]:[],right:latest?[['abort-B']]:[]});
 }
 return {members,witnesses};
}
function compute(){
 const {source,covers,astraArchiveRawSHA}=admitted(),S=source.storybook,W=source.wave,levelsS=powers(S,3),levelsW=powers(W,2);
 const models={
  'storybook/qOnly/current':sourceModel(S,query.current),
  'storybook/qOnly/edge':sourceModel(S,query.edge),
  'storybook/qOnly/both':sourceModel(S,query.both),
  'storybook/variableGap1or2/countVisible':gapModel(S,levelsS,[1,2],true),
  'storybook/variableGap1or2/countHidden':gapModel(S,levelsS,[1,2],false),
  'wave/qOnly/fullRetiredVector':sourceModel(W,query.current),
 };
 need(eq(Object.keys(covers).sort(),Object.keys(models).sort()),'PERSISTENT_ARCHIVE_COVER_COUNT');
 const accepted={};
 for(const [name,model] of Object.entries(models)){
  const g=prepare(model),isWave=name.startsWith('wave/'),isEdge=name==='storybook/qOnly/edge',
   upper=verifyCover(g,covers[name]),lower=verifyClique(g,clique(isWave?'wave':'storybook',isEdge?'edge':'current')),
   determinacy=fullHistory(g);
  need(determinacy.status==='EXACT_FULL_HISTORY_DETERMINATE'&&determinacy.closedPairs===determinacy.diagonalPairs&&
   determinacy.closedPairs===g.reached.length,'PERSISTENT_KNOWN_INIT_SINGLETON_BELIEFS');
  need(upper.registerUpper===lower.registerLower,'PERSISTENT_EXACT_BOUND_MISMATCH');
  accepted[name]={modelRef:g.ref,scope:model.scope,query:model.query,coverRef:digest(covers[name]),
   upper,lower,minimumAuxiliaryRegisterStates:upper.registerUpper,minimumAuxiliaryRegisterBits:upper.registerBitsUpper,
   determinacy,externalQExcludedFromRegister:true};
 }
 const gaps={storybook:[1,2,3].map(j=>allStartQualification(S,levelsS,[j],true)),
  storybookHidden1or2:allStartQualification(S,levelsS,[1,2],false),
  wave:[1,2].map(j=>allStartQualification(W,levelsW,[j],true))};
 need(gaps.storybook.slice(0,2).every(x=>x.status==='ENDPOINT_EXACT_ALL_REACHED_STARTS')&&
  gaps.storybook[2].status==='IMPOSSIBLE_EVEN_ONE_INTERVAL_FROM_REACHED_START'&&
  gaps.storybookHidden1or2.status==='ENDPOINT_EXACT_ALL_REACHED_STARTS'&&gaps.wave[0].status==='ENDPOINT_EXACT_ALL_REACHED_STARTS'&&
  gaps.wave[1].status==='IMPOSSIBLE_EVEN_ONE_INTERVAL_FROM_REACHED_START','PERSISTENT_EXPECTED_INTERVAL_RESULT');
 const lateAttach={
  storybookCurrent:fullHistory(prepare(sourceModel(S,query.current,true))),
  storybookEdge:fullHistory(prepare(sourceModel(S,query.edge,true))),
  waveCurrent:fullHistory(prepare(sourceModel(W,query.current,true))),
 };
 need(Object.values(lateAttach).every(x=>x.status==='IMPOSSIBLE_ON_ADMITTED_HISTORY'),'PERSISTENT_EXPECTED_LATE_ATTACH');
 return {astraArchiveRawSHA,accepted,gaps,lateAttach,solver:'NONE_SUPPLIED_COVERS_AND_CLIQUES_CHECKED',
  relationAuthority:'FINITE_ADMITTED_ARCHIVES_ONLY',unknownDelivery:'NO_GUARANTEE_UNDER_MISSING_OR_UNQUALIFIED_OBSERVATIONS'};
}
export function issue(){
 const pin=tools(),result=compute(),body={format:FORMAT,archivePins:PINS,tools:pin,result,liveRuntime:'UNKNOWN',mayPromoteLive:false};
 need(eq(pin,tools()),'PERSISTENT_TOOL_DRIFT');return {...body,seal:digest(body)};
}
export function check(c){
 need(c&&Object.keys(c).length===7&&c.format===FORMAT&&c.liveRuntime==='UNKNOWN'&&c.mayPromoteLive===false&&
  eq(c.archivePins,PINS)&&eq(c.tools,tools()),'PERSISTENT_PROOF_SCOPE_OR_TOOL_DRIFT');
 const {seal,...body}=c;need(seal===digest(body),'PERSISTENT_PROOF_SEAL');
 const result=compute();need(eq(result,c.result)&&eq(c.tools,tools()),'PERSISTENT_PROOF_RESULT');
 return concise(c);
}
export function concise(c){
 const r=c.result,accepted=Object.fromEntries(Object.entries(r.accepted).map(([k,x])=>[k,{...x,
  lower:{registerLower:x.lower.registerLower,q:x.lower.q,members:x.lower.prefixes.map(p=>p.state),commonOutputPairWitnesses:x.lower.evidence.length}}]));
 const brief=x=>({...x,witness:x.witness?{before:x.witness.priorExactState,words:[x.witness.left.word,x.witness.right.word],
  targets:[x.witness.left.to,x.witness.right.to],intervalVisible:x.witness.intervalVisible,values:x.witness.values}:null});
 return {checked:true,seal:c.seal,liveRuntime:'UNKNOWN',mayPromoteLive:false,accepted,
  gaps:{storybook:r.gaps.storybook.map(brief),wave:r.gaps.wave.map(brief),storybookHidden1or2:brief(r.gaps.storybookHidden1or2)},
  lateAttach:Object.fromEntries(Object.entries(r.lateAttach).map(([k,x])=>[k,{kind:x.kind,badPair:x.badPair,values:x.values,history:x.commonHistory.length}])),
  solver:r.solver,unknownDelivery:r.unknownDelivery};
}

// Exact finite endpoint relation for positive integer command gaps. No event output.
import {canonical,digest,need,eq} from './admission.mjs';
import {sourceModel,prepare,of,pathTo} from './model.mjs';
const key=canonical,qualifiedPowers=new WeakMap();
function index(source){
 const by=new Map(source.states.map(s=>[key(s.id),s])),out=new Map(source.states.map(s=>[key(s.id),[]]));
 need(source.rows.every(e=>by.has(key(e.from))&&by.has(key(e.to))&&e.word.length===1),'PERSISTENT_GAP_SOURCE');
 for(const e of source.rows)out.get(key(e.from)).push(e);
 return {by,out};
}
export function powers(source,max){
 need(Number.isInteger(max)&&max>=1&&max<=8,'PERSISTENT_GAP_BOUND');
 const {out}=index(source),levels=Array.from({length:max},()=>[]);
 for(const s of source.states){
  let reach=new Map([[key(s.id),{id:s.id,word:[],steps:[]}]]);
  for(let j=1;j<=max;j++){
   const next=new Map();
   for(const v of reach.values())for(const e of out.get(key(v.id))){
    const k=key(e.to);if(!next.has(k))next.set(k,{id:e.to,word:[...v.word,...e.word],steps:[...v.steps,e]});
   }
   reach=next;
   for(const v of reach.values()){
    need(levels[j-1].length<65536,'PERSISTENT_GAP_RELATION_LIMIT');
    levels[j-1].push({from:s.id,to:v.id,word:v.word,event:null,evidence:{edgeChain:v.steps.map(e=>e.evidence),chainRef:digest(v.steps)}});
   }
  }
 }
 qualifiedPowers.set(levels,{sourceRef:digest(source),levelsRef:digest(levels)});return levels;
}
export function gapModel(source,levels,lengths,countVisible){
 need(Array.isArray(lengths)&&lengths.length>0&&new Set(lengths).size===lengths.length&&
  lengths.every(j=>Number.isInteger(j)&&j>0&&j<=levels.length),'PERSISTENT_GAP_LENGTHS');
 const proof=qualifiedPowers.get(levels);need(proof&&proof.sourceRef===digest(source)&&proof.levelsRef===digest(levels),'PERSISTENT_UNQUALIFIED_INTERVAL_POWERS');
 const {by}=index(source),m=sourceModel(source,{current:true,edge:false});
 return {...m,rows:lengths.flatMap(j=>levels[j-1].map(e=>({...e,visible:[countVisible?j:'sample',null,by.get(key(e.to)).q]}))),
  scope:{...m.scope,symbol:countVisible?'GAP_COUNT_VISIBLE':'GAP_COUNT_HIDDEN',gaps:lengths}};
}
export function allStartQualification(source,levels,lengths,countVisible){
 const ordinary=prepare(sourceModel(source,{current:true,edge:false})),g=prepare(gapModel(source,levels,lengths,countVisible));
 need(new Set(source.states.map(s=>key([s.q,s.current]))).size===source.states.length&&
  ordinary.reached.length===source.states.length,'PERSISTENT_GAP_EXACT_START_NOT_QUALIFIED');
 const seen=new Map();let witness=null;
 for(const e of g.model.rows){
  const k=key([e.from,e.visible]),previous=seen.get(k);
  if(!previous)seen.set(k,e);
  else if(!eq(of(g,previous.to).current,of(g,e.to).current)&&!witness){
   witness={priorExactState:e.from,admittedContinuousPrefix:pathTo(ordinary,e.from),
    intervalVisible:e.visible,left:previous,right:e,values:[of(g,previous.to).current,of(g,e.to).current]};
  }
 }
 return {gaps:lengths,countVisible,relationRows:g.model.rows.length,groups:seen.size,
  status:witness?'IMPOSSIBLE_EVEN_ONE_INTERVAL_FROM_REACHED_START':'ENDPOINT_EXACT_ALL_REACHED_STARTS',
  witness,allStartBasis:'previous complete observation initialized, q+requested current jointly injective; gap may begin at any previously reached boundary',
  intermediateEventReadout:'NOT_ESTABLISHED',liveAuthority:'UNKNOWN'};
}

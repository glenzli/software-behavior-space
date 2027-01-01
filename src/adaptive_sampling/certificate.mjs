import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,PINS,sha,digest,canonical,need,eq,admitted} from './admission.mjs';
import {compile} from './model.mjs';
import {verify} from './bellman.mjs';
import {fixedSchedules} from './fixed.mjs';
import {verifyTradeoff} from './mode_tradeoff.mjs';
export const FORMAT='sbs.adaptive-sampling/1';
const files=['admission','model','bellman','fixed','mode_tradeoff','certificate'].map(f=>'src/adaptive_sampling/'+f+'.mjs').concat('scripts/adaptive_sampling.mjs');
const tools=()=>Object.fromEntries(files.map(p=>[p,sha(readFileSync(join(ROOT,p)))]));
function fuelZero(W){
 const S=new Map(W.states.map(s=>[s.id,s])),Z=W.states.filter(s=>s.q[0]===0),edges=W.rows.filter(e=>S.get(e.from).q[0]===0);
 for(const e of edges){const a=S.get(e.from),b=S.get(e.to);need(b.q[0]===0&&(eq(a.current,b.current)||eq(b.current,[]))&&
  b.q[3]===(b.current.length>0),'SAMPLING_FUELZERO_INVARIANT');}
 need(Z.length===154&&edges.length===682,'SAMPLING_FUELZERO_COVERAGE');
 return {states:Z.length,edges:edges.length,conclusion:'known initial vector retained unchanged or becomes empty absorbing: arbitrary admitted future endpoint recoverable with at most one terminal nonempty-bit read if initially nonempty; zero if initially empty',
  premise:'prior exact vector and fuel=0 known; finite frozen serial scope, no further publication',bitReadAuthority:'UNKNOWN',intermediateEvents:'NOT_ESTABLISHED',proofRef:digest(edges)};
}
function endpointLoss(S){
 const trace=word=>{
  let state=S.initial[0];const events=[],path=[];
  for(const a of word){const e=S.rows.find(e=>e.from===state&&e.word[0]===a);
   need(e,'SAMPLING_PATH_CONTRAST_EDGE');events.push(...e.event);path.push(e);state=e.to;}
  return {word,endpoint:state,events,path};
 };
 const a=trace(['finish-A','finish-A']),b=trace(['start-A','finish-A']);
 need(a.endpoint===b.endpoint&&a.endpoint===S.initial[0]&&a.events.length===0&&
  eq(b.events.map(e=>e[0]),['create','fulfil']),'SAMPLING_PATH_CONTRAST');
 return {sameEndpoint:a.endpoint,contrastingHistories:[a,b],query:'cumulative create/fulfil distinct despite same current endpoint'};
}
function compute(){
 const {tables,models,source,rawArchiveSHA}=admitted(),result={};
 const expected=['Storybook/current','Storybook/current-and-latest-event','Wave/retired-vector'].flatMap(n=>['terminal','checkpoint','online'].map(m=>n+'/'+m))
  .concat(['Storybook/counts','Storybook/create>=1','Storybook/create>=2','Storybook/create>=3'].map(x=>x+'/terminal'));
 need(eq(Object.keys(tables).sort(),expected.sort()),'SAMPLING_ASTRA_TABLE_SET');
 for(const [id,c] of Object.entries(tables)){
  const [a,b,mode]=id.split('/'),name=a+'/'+b,m=models[name],path=b==='counts'||b.startsWith('create>=');
  need(m&&c.mode===mode&&c.H===8,'SAMPLING_CASE_SCOPE');
  const g=compile(m,c.stateOrder,c.H),wantsHistogram=mode==='terminal'&&(path||b==='current'||b==='retired-vector'),
   checked=verify(g,c,{histogram:wantsHistogram}),fixed=fixedSchedules(g,mode);
  need(fixed.minimumWorstReads===null||checked.minimumWorstReads<=fixed.minimumWorstReads,'SAMPLING_FIXED_BEATS_LOWER');
  const early=path?fixedSchedules(g,mode,{earlyStop:true}):null;
  if(path)need(early.minimumWorstReads>=checked.minimumWorstReads,'SAMPLING_FIXED_EARLYSTOP_BEATS_LOWER');
  result[id]={scope:m.scope,mode,horizon:c.H,states:g.S.length,edges:m.rows.length,qClasses:g.qGroups,
   modelRef:g.ref,tableRef:digest(c),...checked,fixed,earlyStop:early,work:g.work()};
 }
 const v=id=>result[id].minimumWorstReads;
 need(eq(['terminal','checkpoint','online'].map(m=>v('Storybook/current/'+m)),[2,4,8])&&
  eq(['terminal','checkpoint','online'].map(m=>v('Storybook/current-and-latest-event/'+m)),[3,8,8])&&
  eq(['terminal','checkpoint','online'].map(m=>v('Wave/retired-vector/'+m)),[7,7,7]),'SAMPLING_PRECISION_RESULT');
 need(eq(['counts','create>=1','create>=2','create>=3'].map(n=>v('Storybook/'+n+'/terminal')),[8,8,7,6])&&
  ['counts','create>=1','create>=2','create>=3'].every(n=>result['Storybook/'+n+'/terminal'].fixed.minimumWorstReads===8&&
   result['Storybook/'+n+'/terminal'].earlyStop.minimumWorstReads===8),'SAMPLING_ADAPTIVE_PATH_RESULT');
 return {rawArchiveSHA,result,endpointLoss:endpointLoss(source.storybook),fuelZero:fuelZero(source.wave),synthetic:[3,4,5,6].map(verifyTradeoff),
  authority:'FIXED_ADMITTED_SOURCE_RELATION_AND_DECLARED_TICK_PRICE_ONLY',optimizer:'NONE_SUPPLIED_BELLMAN_AND_POLICY_CHECKED_FIXED_SUBSETS_ONLY',
  actualTickAndReadAuthority:'UNKNOWN'};
}
export function issue(){
 const pin=tools(),result=compute(),body={format:FORMAT,archivePins:PINS,tools:pin,result,liveRuntime:'UNKNOWN',mayPromoteLive:false};
 need(eq(pin,tools()),'SAMPLING_TOOL_DRIFT');return {...body,seal:digest(body)};
}
export function check(c){
 need(c&&Object.keys(c).length===7&&c.format===FORMAT&&c.liveRuntime==='UNKNOWN'&&c.mayPromoteLive===false&&
  eq(c.archivePins,PINS)&&eq(c.tools,tools()),'SAMPLING_PROOF_SCOPE_OR_PIN');
 const {seal,...body}=c;need(seal===digest(body),'SAMPLING_PROOF_SEAL');
 const out=compute();need(eq(out,c.result)&&eq(c.tools,tools()),'SAMPLING_PROOF_RESULT');return concise(c);
}
export function concise(c){
 const r=c.result;return {checked:true,seal:c.seal,liveRuntime:'UNKNOWN',mayPromoteLive:false,
  cases:Object.fromEntries(Object.entries(r.result).map(([id,x])=>[id,{...x,attainingWorstHistory:x.attainingWorstHistory.map(y=>({tick:y.tick,action:y.action,read:y.read,price:y.price}))}])),
  endpointLoss:r.endpointLoss,fuelZero:r.fuelZero,synthetic:r.synthetic,optimizer:r.optimizer,actualTickAndReadAuthority:r.actualTickAndReadAuthority};
}

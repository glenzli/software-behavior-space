// Reuse the existing archive qualification, source binding and typed observations.
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {load,sha,digest,canonical,need,python} from '../observation_family/admission.mjs';
import {prepare,observations} from '../observation_family/relation.mjs';
export {sha,digest,canonical,need};
export const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
export const PINS={
 'src/observation_family/admission.mjs':'1bf76e8ca92d738fa620a5a94308c18f9623c78287a49498e57ab8246609c239',
 'src/observation_family/archive.py':'372270a5914fcf006428bc07743645c9b1b84f719f2f214c93f31aa29c505064',
 'src/observation_family/labels.py':'a38e58df2be15ee1cd167c4576f26d7ff360d49f3530f7349cc5fd4910b5b483',
 'src/observation_family/relation.mjs':'4201c2c50ecc924f77069b0dba273d7fea9b684c8dd0e66e530d7c429f76bf8a',
 'src/monitor_histogram/storybook.py':'8c6454039a831ac10495b38c56194fef623403def3137496b8ab2e65dbf456ba',
 'src/monitor_histogram/certificate.py':'f6b6b087b24c3f505f5a95681fb7c4e8f7f1f08e01fae47e0f3cdc9de5f1c657',
 'experiments/monitor-histogram/receipts/proof.json':'c418efbb0932dcc6528a1b6c62620ec3d870112dc531a1643fa979f8c937019c',
 'experiments/environment/receipts/storybook-service.json':'5c9f7f693331216ea1528faa1b98b9a7d995c3eab88e2263a6a91b1bb1e05be2',
 'experiments/state-erasure/receipts/proof.json':'45338b934e291928c8f98309046ba1b3ea0bf4512a7861613fb32a5ea321a82b',
 'experiments/state-erasure/archive/graph.json.gz':'d10309fcca12ebecf65db30bd345d13697392f73d879095e7155129cb57bd78b',
 'experiments/state-erasure/archive/native.json.gz':'79037b79ba6cc808a23305b3ef086106990d38ee638ca38ee7f418a7a68f36e5',
};
export const eq=(a,b)=>canonical(a)===canonical(b);
function checkedPins(){for(const [p,h] of Object.entries(PINS))need(sha(readFileSync(join(ROOT,p)))===h,'WINDOW_SOURCE_OR_TOOL_DRIFT: '+p);}
function storybook(){
 const p=spawnSync('python3',['-I','-S','-B',join(ROOT,'src/incoming_window/storybook.py')],{encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024});
 need(!p.error&&p.status===0,'WINDOW_STORYBOOK_ADMISSION: '+String(p.stderr||p.error||p.status).slice(-1600));
 return JSON.parse(p.stdout);
}
export function cases(){
 checkedPins();
 const wave=prepare(load().wave,'complete'), story=prepare(storybook(),'holder-age');
 need(wave.counts.fineStates===252&&wave.counts.fineEdges===1402&&wave.counts.baseStates===164&&eq(story.counts,{fineStates:9,fineEdges:30,baseStates:7,baseEdges:26}),'WINDOW_ADMISSION_COUNTS');
 return {wave,storybook:story};
}
const read=(id,kind,actions,root,key)=>({id,kind,type:'value',actions,expr:['read',root,key]});
const target=(p,s)=>s==='wave-overerase'?[{id:'retired-nonempty',kind:'state',type:'predicate',actions:[],expr:['ne',['read','before','retired'],['lit',[]]]}]:s==='storybook'?[read('endpoint-births','state',[],'before','births'),read('latest-edge-births','edge',p.actions,'outcome','birthEvents'),
 read('unqualified-service','edge',p.actions,'outcome','externalServiceStatus')]:[
 read('retired','state',[],'before','retired'),read('readers','state',[],'before','readers'),
 read('callback','state',[],'before','callback'),read('unqualified-destructor','state',[],'before','destructorLog')];
export function inputs(){
 const prepared=cases(),parts=[];prepared['wave-overerase']=prepared.wave;
 for(const [name,p] of Object.entries(prepared))for(const observer of target(p,name))parts.push({name,p,observer,entries:observations(p,observer)});
 const labels=python('labels.py',parts.map(x=>({observer:x.observer,environments:x.entries.map(e=>e.env)})));
 need(labels.length===parts.length,'WINDOW_LABEL_BATCH');
 const result=Object.fromEntries(Object.keys(prepared).map(name=>{
  const p=prepared[name],raw=p.raw,visibleReturn=name!=='storybook',rough=name==='wave-overerase';
  const q=raw.states.map((s,i)=>rough?[s.values.fuel,s.values.current,s.values.slots]:p.q.map[i]);
  const viewQualification=rough?'DECLARED_COARSER_NONCONGRUENT_VIEW_ONLY':'ADMITTED_EXACT_QUOTIENT_AS_ANALYSIS_READOUT';
  const relation={initial:raw.initial,states:raw.states.map((s,i)=>({id:s.id,q:q[i],evidence:s.evidence})),
   rows:raw.rows.map(r=>Object.fromEntries(Object.entries(r.edges).map(([a,e])=>[a,{to:e.to,visible:visibleReturn?e.out:null,evidence:e.evidence}]))),
   scope:{...p.binding,analysisViewRef:digest({basis:p.binding.basisRef,q,viewQualification}),viewQualification,clock:raw.scope.admittedClock??raw.scope.capture?.clock??raw.scope.clock,authority:raw.authority,
    observed:'ANALYSIS_ONLY',boundary:'retained q at every completed boundary, action label on completed action',
    visibleReturn,carrierClosed:true,historyStart:'ANY_INDIVIDUALLY_REACHABLE_STATE',mayPromoteLive:false}};
  // Class identifiers are analysis aliases for the retained q, never runtime observer permission.
  const targets=parts.flatMap((x,i)=>x.name===name?[{id:x.observer.id,kind:x.observer.kind,observer:x.observer,
    labels:x.entries.map((e,j)=>({state:e.i,action:e.action,label:labels[i][j]}))}]:[]);
  return [name,{relation,targets,qualification:{...p.binding,counts:p.counts,oldProof:raw.oldProof,coverage:raw.coverage}}];
 }));
 return result;
}

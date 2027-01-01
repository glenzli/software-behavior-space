// Archived qualified carrier and prior typed label evaluator; no optimizer or native probe.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {cases as oldCases,sha,digest,canonical,need,eq} from '../incoming_window/admission.mjs';
import {observations} from '../observation_family/relation.mjs';
import {python} from '../observation_family/admission.mjs';
export {sha,digest,canonical,need,eq};
export const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
export const ARCHIVE='experiments/persistent-observer/archive/astra-covers.json.gz';
const rawArchive='c91cf0b4242767412e053db9b1562457a1908ef4404c2041fa0d30c7145d7e6d';
const previous='experiments/incoming-window/receipts/proof.json';
export const PINS={
 [ARCHIVE]:'15e5ececcb2b11c078f314e258aa4faca3408cb21cd69128687d37db49c51d80',
 [previous]:'640f6b52a39977827e9635d8f57bd655f78d60aa8322a37182bdb4223413c636',
 'src/incoming_window/admission.mjs':'9eedbca9b3e5e18348f901238c75f7236e94f48564480376014c4aa8476409ac',
 'src/incoming_window/storybook.py':'b20a9e668331956382f37b58345390078750f406c9f0e7a9a0012f3e6efc0409',
 'src/observation_family/relation.mjs':'4201c2c50ecc924f77069b0dba273d7fea9b684c8dd0e66e530d7c429f76bf8a',
 'src/observation_family/labels.py':'a38e58df2be15ee1cd167c4576f26d7ff360d49f3530f7349cc5fd4910b5b483',
};
const read=(id,kind,actions,root,key)=>({id,kind,type:'value',actions,expr:['read',root,key]});
function bijection(a,b){
 const l=new Map(),r=new Map();
 for(let i=0;i<a.length;i++){
  const u=canonical(a[i]),v=canonical(b[i]);
  if(l.has(u)&&l.get(u)!==v||r.has(v)&&r.get(v)!==u)return false;
  l.set(u,v);r.set(v,u);
 }return true;
}
function bytes(p){const b=readFileSync(join(ROOT,p));need(sha(b)===PINS[p],'PERSISTENT_INPUT_DRIFT: '+p);return b;}
export function admitted(){
 for(const p of Object.keys(PINS))bytes(p);
 const previousProof=JSON.parse(bytes(previous)),{seal,...body}=previousProof;
 need(seal===digest(body)&&previousProof.liveRuntime==='UNKNOWN'&&previousProof.mayPromoteLive===false&&
  previousProof.result.wave.targets.retired.minimumUniformWindow==='NO_FINITE_WINDOW'&&
  previousProof.result.storybook.targets['endpoint-births'].minimumUniformWindow===1&&
  previousProof.result.storybook.targets['latest-edge-births'].minimumUniformWindow===2,'PERSISTENT_SUFFIX_RECEIPT');
 const raw=gunzipSync(bytes(ARCHIVE),{maxOutputLength:1048576});need(sha(raw)===rawArchive,'PERSISTENT_ASTRA_CANDIDATE_DRIFT');
 const covers=JSON.parse(raw),cases=oldCases(),parts=[];
 for(const [name,p] of Object.entries(cases)){
  const os=name==='wave'?[read('retired','state',[],'before','retired')]:[
    read('births','state',[],'before','births'),read('events','edge',p.actions,'outcome','birthEvents')];
  for(const observer of os)parts.push({name,observer,entries:observations(p,observer)});
 }
 const answer=python('labels.py',parts.map(p=>({observer:p.observer,environments:p.entries.map(e=>e.env)})));
 need(answer.length===parts.length,'PERSISTENT_LABEL_BATCH');
 const labels=new Map();
 for(const [i,p] of parts.entries()){
  need(answer[i].length===p.entries.length&&answer[i].every(x=>x.status==='KNOWN'),'PERSISTENT_UNQUALIFIED_OUTPUT');
  labels.set(p.name+':'+p.observer.id,new Map(p.entries.map((e,j)=>[canonical([e.i,e.action]),answer[i][j].value])));
 }
 const source={};
 for(const [name,p] of Object.entries(cases)){
  const r=p.raw,story=name==='storybook',q=r.states.map(s=>story?s.values.holderAge:
    [s.values.fuel,s.values.current,s.values.slots,s.values.retired.length>0]);
  need(bijection(q,p.q.map),'PERSISTENT_VIEW_NOT_OLD_BASIS');
  const val=labels.get(name+':'+(story?'births':'retired')),event=labels.get(name+':events');
  const ids=r.states.map(s=>story?s.id:Number(s.id));
  const states=r.states.map((s,i)=>({id:ids[i],q:q[i],current:val.get(canonical([i,null])),evidence:s.evidence}));
  const rows=r.rows.flatMap((row,i)=>Object.entries(row.edges).map(([a,e])=>({
    from:ids[i],to:ids[e.to],word:[a],event:story?event.get(canonical([i,a])):null,evidence:e.evidence})));
  need(Object.entries(p.binding).every(([k,v])=>previousProof.result[name].qualification[k]===v),
       'PERSISTENT_PRIOR_SCOPE_DRIFT');
  const counts={states:states.length,edges:rows.length,classes:new Set(q.map(canonical)).size};
  source[name]={states,rows,initial:[ids[r.initial]],scope:{...p.binding,viewRef:digest(q),basisCongruence:'CHECKED_OLD_PARTITION',
    authority:r.authority,clock:r.scope.capture?.clock??r.scope.clock,
    admittedSubset:story?'fixed old retained normal-live driver edges including accepted no-ops':'complete frozen serial fixture allowed methods',
    priorSuffixSeal:seal,observed:'ANALYSIS_ONLY',outputQualification:'ALL_REQUESTED_LABELS_KNOWN_ON_ADMITTED_DOMAIN',carrierClosed:true,counts,mayPromoteLive:false}};
 }
 return {source,covers,astraArchiveRawSHA:rawArchive};
}

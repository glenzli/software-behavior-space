// Generic finite observation-family qualification; no project names or program policy here.
import {checkQuotient,quotient} from '../contracts/quotient.mjs';
import {distinguish} from '../behavior/difference.mjs';
import {canonical,digest,need} from './admission.mjs';

const eq=(a,b)=>canonical(a)===canonical(b);
const sorted=xs=>[...xs].sort();
const exact=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&eq(sorted(Object.keys(x)),sorted(ks));
const id=s=>typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(s);
const edgeCount=m=>m.rows.reduce((n,r)=>n+Object.keys(r.edges).length,0);
const normalize=xs=>{const d=new Map();return xs.map(x=>{if(!d.has(x))d.set(x,d.size);return d.get(x);});};
function samePartition(a,b){return eq(normalize(a),normalize(b));}
function refineOf(fine,coarse){
 const seen=new Map();
 return fine.length===coarse.length&&fine.every((x,i)=>{
  if(seen.has(x))return seen.get(x)===coarse[i];seen.set(x,coarse[i]);return true;
 });
}
function machineWithMap(machine,map){
 need(Array.isArray(map)&&map.length===machine.rows.length&&map.every(x=>Number.isInteger(x)&&x>=0&&x<map.length),'FAMILY_MAP');
 const normalized=normalize(map),rows=[];
 for(let i=0;i<normalized.length;i++)if(!rows[normalized[i]]){
  const old=machine.rows[i];
  rows[normalized[i]]={value:old.value,edges:Object.fromEntries(Object.entries(old.edges).map(([a,e])=>[a,{to:normalized[e.to],out:e.out}]))};
 }
 return {initial:normalized[machine.initial],rows,map:normalized};
}
function prefixPaths(machine){
 const paths=Array(machine.rows.length).fill(null),todo=[machine.initial];paths[machine.initial]=[];
 for(const i of todo)for(const [a,e] of Object.entries(machine.rows[i].edges))if(paths[e.to]===null){paths[e.to]=[...paths[i],a];todo.push(e.to);}
 need(todo.length===machine.rows.length,'FAMILY_UNREACHABLE_CARRIER');
 return paths;
}

export function prepare(raw,basisName){
 need(raw&&Array.isArray(raw.states)&&raw.states.length>0&&raw.states.length<=4096&&raw.states.length===raw.rows.length&&
   Number.isInteger(raw.initial)&&raw.initial>=0&&raw.initial<raw.states.length,'FAMILY_CARRIER');
 need(new Set(raw.states.map(s=>s.id)).size===raw.states.length&&raw.states.every(s=>id(s.id)&&s.values&&Object.hasOwn(s,'evidence')),'FAMILY_STATE_DOMAIN');
 need(Object.hasOwn(raw.bases,basisName),'FAMILY_UNKNOWN_BASIS');
 const basis=raw.bases[basisName],actions=new Set();
 const machine={initial:raw.initial,rows:raw.rows.map(r=>{
  need(r&&Object.hasOwn(r,'value')&&r.edges&&typeof r.edges==='object','FAMILY_ROW');
  const entries=Object.keys(r.edges).sort().map(a=>{
   const e=r.edges[a];need(id(a)&&Number.isInteger(e.to)&&e.to>=0&&e.to<raw.states.length&&Object.hasOwn(e,'out')&&e.facts&&!Object.hasOwn(e.facts,'return')&&Object.hasOwn(e,'evidence'),'FAMILY_EDGE');
   actions.add(a);return [a,{to:e.to,out:basis.returns?e.out:null}];
  });return {value:r.value,edges:Object.fromEntries(entries)};
 })};
 need(actions.size>0&&actions.size<=128&&edgeCount(machine)<=32768,'FAMILY_WORK_LIMIT');
 const paths=prefixPaths(machine);
 let q,method;
 if(basis.expectedMap){
  q=machineWithMap(machine,basis.expectedMap);
  need(checkQuotient(machine,q),'FAMILY_ARCHIVED_BASE_NOT_EXACT');
  // Old Wave minimality already independently checked by its admission;
  // for holders each projected class has distinct current observation.
  need(basis.checkedMinimal===true||new Set(q.rows.map(r=>canonical(r.value))).size===q.rows.length,'FAMILY_BASE_MINIMALITY');
  method='ARCHIVED_MINIMAL';
 }else{q=quotient(machine);method='NATIVE_MINIMAL';}
 need(checkQuotient(machine,q),'FAMILY_BASE_CHECK');
 need(raw.sourceIdentity&&raw.source&&raw.scope&&typeof raw.authority==='string','FAMILY_SOURCE_IDENTITY');
 const sourceRef=digest(raw.sourceIdentity),sourceQualificationRef=digest(raw.source),scopeRef=digest({scope:raw.scope,authority:raw.authority}),
       carrierRef=digest({states:raw.states,rows:raw.rows,initial:raw.initial});
 const binding={sourceRef,sourceQualificationRef,scopeRef,carrierRef,
  basisRef:digest({sourceRef,sourceQualificationRef,scopeRef,carrierRef,basis:basisName,returns:basis.returns,machine,map:q.map,oldProof:raw.oldProof})};
 return {raw,basisName,machine,actions:sorted(actions),paths,q,binding,method,counts:{fineStates:machine.rows.length,fineEdges:edgeCount(machine),
    baseStates:q.rows.length,baseEdges:edgeCount(q)}};
}

export function validateObserver(observer,prepared){
 need(exact(observer,['id','kind','type','actions','expr'])&&id(observer.id)&&['state','edge'].includes(observer.kind)&&
  ['value','predicate'].includes(observer.type)&&Array.isArray(observer.actions)&&Array.isArray(observer.expr)&&
  JSON.stringify(observer.expr).length<=2048,'FAMILY_OBSERVER');
 if(observer.kind==='state')need(observer.actions.length===0,'FAMILY_STATE_ACTIONS');
 else need(observer.actions.length>0&&new Set(observer.actions).size===observer.actions.length&&
           observer.actions.every(a=>prepared.actions.includes(a)),'FAMILY_ACTION_SCOPE');
}
export function observations(prepared,observer){
 validateObserver(observer,prepared);
 const {raw,paths}=prepared,entries=[];
 if(observer.kind==='state'){
  for(const [i,s] of raw.states.entries())entries.push({i,action:null,prefix:paths[i],evidence:s.evidence,env:{before:s.values}});
 }else{
  for(const [i,r] of raw.rows.entries())for(const a of observer.actions){
   const e=r.edges[a];if(!e)continue;
   entries.push({i,action:a,prefix:paths[i],evidence:e.evidence,env:{before:raw.states[i].values,
      afterPrefix:raw.states[e.to].values,params:{action:a},choices:{},outcome:{return:e.out,...e.facts}}});
  }
 }
 return entries;
}
function scan(prepared,entries,labels,map){
 need(Array.isArray(labels)&&labels.length===entries.length,'FAMILY_LABEL_COUNT');
 const seen=new Map(),knownEntries=[];let witness=null,gap=null,unknown=0;
 for(let n=0;n<entries.length;n++){
  const e=entries[n],label=labels[n];
  if(label?.status==='UNKNOWN'){
   need(exact(label,['status','reason'])&&typeof label.reason==='string'&&label.reason.length>0,'FAMILY_UNKNOWN_LABEL');
   unknown++;gap??={state:prepared.raw.states[e.i].id,action:e.action,prefix:e.prefix,evidence:e.evidence,reason:label.reason};continue;
  }
  need(exact(label,['status','value'])&&label.status==='KNOWN','FAMILY_KNOWN_LABEL');
  canonical(label.value);knownEntries.push(n);
  const k=JSON.stringify([map[e.i],e.action]),first=seen.get(k);
  if(first===undefined)seen.set(k,n);
  else if(!eq(labels[first].value,label.value)&&!witness){
   const endpoints=[first,n].map(j=>({state:prepared.raw.states[entries[j].i].id,index:entries[j].i,prefix:entries[j].prefix,evidence:entries[j].evidence,value:labels[j].value}));
   witness={class:map[e.i],action:e.action,suffix:e.action===null?[]:[e.action],endpoints};
  }
 }
 // A zero-sized applicable domain is an explicit gap, not a proof of observation availability.
 if(!entries.length)gap={reason:'NO_APPLICABLE_ADMITTED_POINT'};
 return {known:knownEntries.length,unknown,gap,witness,table:[...seen].map(([key,n])=>[...JSON.parse(key),labels[n].value])};
}
function augmented(prepared,parts){
 const labels=parts.map(p=>new Map(p.entries.map((e,i)=>[JSON.stringify([e.i,e.action]),p.labels[i]])));
 return {initial:prepared.machine.initial,rows:prepared.machine.rows.map((row,i)=>{
  const value=[row.value,...parts.flatMap((p,j)=>p.observer.kind==='state'?[labels[j].get(JSON.stringify([i,null]))]:[])];
  const edges=Object.fromEntries(Object.entries(row.edges).map(([a,e])=>[a,{to:e.to,out:[e.out,...parts.flatMap((p,j)=>
    p.observer.kind==='edge'?[labels[j].get(JSON.stringify([i,a]))??{status:'NOT_APPLICABLE'}]:[])]}]));
  return {value,edges};
 })};
}
function seedClasses(machine,baseMap){
 return new Set(machine.rows.map((r,i)=>canonical([baseMap[i],r.value,Object.entries(r.edges).map(([a,e])=>[a,e.out])]))).size;
}
export function analyzeObserver(prepared,part){
 const {observer,entries,labels}=part,base=scan(prepared,entries,labels,prepared.q.map),
       summary={id:observer.id,kind:observer.kind,type:observer.type,applicable:entries.length,
          known:base.known,unknown:base.unknown};
 if(base.gap)return {...summary,status:'UNKNOWN',gap:base.gap,knownConflict:base.witness,refinement:null};
 const target=augmented(prepared,[part]),initialPartition=seedClasses(target,prepared.q.map);
 const existing=machineWithMap(target,prepared.q.map),factors=checkQuotient(target,existing);
 need(factors===!base.witness,'FAMILY_FACTORIZATION_DISAGREES');
 let q,method;
 if(factors){q=existing;method='REUSE_FIBER_CHECK_ONLY';}
 else{
  q=quotient(target);method='NATIVE_MINIMAL_REFINEMENT';
  need(refineOf(q.map,prepared.q.map)&&q.rows.length>prepared.q.rows.length,'FAMILY_NOT_STRICT_REFINEMENT');
  const [i,j]=base.witness.endpoints.map(e=>e.index);
  const cut=distinguish(target,target,i,j);
  need(cut&&cut.length===base.witness.suffix.length,'FAMILY_NOT_SHORTEST_WITNESS');
 }
 need(checkQuotient(target,q),'FAMILY_REFINEMENT_CHECK');
 const fine=scan(prepared,entries,labels,q.map);need(!fine.gap&&!fine.witness,'FAMILY_LABEL_NOT_FACTORED');
 return {...summary,status:factors?'AVAILABLE':'REFINEMENT_REQUIRED',method,seedClasses:initialPartition,
   states:q.rows.length,edges:edgeCount(q),map:q.map,partitionRounds:q.sizes??null,witness:base.witness,lookup:fine.table};
}
export function analyzeFamily(prepared,parts,results,family){
 const available=family.observers.map(name=>results.find(r=>r.id===name));
 need(available.every(Boolean),'FAMILY_UNKNOWN_OBSERVER');
 const unknown=available.filter(r=>r.status==='UNKNOWN');
 if(unknown.length)return {id:family.id,status:'UNKNOWN',unknown:unknown.map(r=>r.id),
    knownIndependent:available.filter(r=>r.status!=='UNKNOWN').map(r=>r.id),refinement:null};
 const chosen=family.observers.map(name=>parts.find(p=>p.observer.id===name));
 // Meet of equivalences: each independently established minimum contains
 // every equivalence preserving its own observation and old basis.
 // Their intersection is the unique coarsest common congruence.
 const signatures=prepared.q.map.map((id,i)=>JSON.stringify([id,...available.map(r=>r.map[i])]));
 const meet=normalize(signatures);
 const target=augmented(prepared,chosen),q=machineWithMap(target,meet);
 need(checkQuotient(target,q)&&refineOf(q.map,prepared.q.map)&&available.every(r=>refineOf(q.map,r.map)),'FAMILY_MEET_NOT_EXACT');
 const lookups=chosen.map(p=>{
  const r=scan(prepared,p.entries,p.labels,q.map);need(!r.gap&&!r.witness,'FAMILY_MEET_LABEL');
  return {id:p.observer.id,table:r.table};
 });
 return {id:family.id,status:samePartition(q.map,prepared.q.map)?'AVAILABLE':'REFINEMENT_REQUIRED',
   method:'INTERSECTION_CHECK_ONLY',states:q.rows.length,edges:edgeCount(q),map:q.map,lookups};
}

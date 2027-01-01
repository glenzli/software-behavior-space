// Restrict to a closed, finite original edge relation and explicitly declared q-only symbol.
import {canonical,digest,need,eq} from './admission.mjs';
const key=canonical,own=(x,k)=>Object.hasOwn(x,k),id=s=>typeof s==='string'||Number.isSafeInteger(s);
export function prepare(model){
 const {states,rows,initial,scope,query}=model;
 need(scope?.carrierClosed===true&&scope.observed==='ANALYSIS_ONLY'&&scope.mayPromoteLive===false&&
  scope.outputQualification==='ALL_REQUESTED_LABELS_KNOWN_ON_ADMITTED_DOMAIN'&&scope.sideQ==='PRE_AND_POST_EXTERNAL_Q_AT_DECLARED_SAMPLE_BOUNDARIES'&&scope.delivery==='COMPLETE_ORDERED_DECLARED_SAMPLES'&&
  typeof scope.clock==='string'&&scope.clock.length>0,'PERSISTENT_OPEN_OR_UNQUALIFIED_SCOPE');
 need(query&&typeof query.current==='boolean'&&typeof query.edge==='boolean'&&(query.current||query.edge),'PERSISTENT_QUERY');
 need(Array.isArray(states)&&states.length>0&&states.length<=512&&Array.isArray(rows)&&rows.length<=65536&&
  Array.isArray(initial)&&initial.length>0,'PERSISTENT_DOMAIN_LIMIT');
 need(scope.symbol==='Q_ONLY_BOUNDARY'||scope.symbol==='GAP_COUNT_VISIBLE'||scope.symbol==='GAP_COUNT_HIDDEN','PERSISTENT_SYMBOL');
 if(scope.symbol==='Q_ONLY_BOUNDARY')need(scope.gaps===null,'PERSISTENT_BOUNDARY_GAP');
 else need(!query.edge&&Array.isArray(scope.gaps)&&scope.gaps.length>0&&scope.gaps.length<=8&&
  new Set(scope.gaps).size===scope.gaps.length&&scope.gaps.every(x=>Number.isInteger(x)&&x>=1&&x<=8),'PERSISTENT_GAP_EVENT_UNSUPPORTED');
 const byId=new Map(),byFrom=new Map(),byVisible=new Map(),ids=[];
 for(const s of states){
  need(id(s.id)&&!byId.has(key(s.id))&&own(s,'q')&&own(s,'current')&&own(s,'evidence')&&
   (query.current||s.current===null),'PERSISTENT_STATE');
  // Evidence and readouts are complete declared JSON values, not opaque UNKNOWN.
  canonical(s);byId.set(key(s.id),s);byFrom.set(key(s.id),[]);byVisible.set(key(s.id),new Map());ids.push(s.id);
 }
 need(new Set(initial.map(key)).size===initial.length&&initial.every(s=>byId.has(key(s))),'PERSISTENT_INITIAL');
 const seen=new Set();
 for(const e of rows){
  need(byId.has(key(e.from))&&byId.has(key(e.to))&&Array.isArray(e.word)&&e.word.length>0&&
   e.word.every(a=>typeof a==='string'&&a.length>0)&&own(e,'event')&&own(e,'evidence')&&
   (query.edge||e.event===null),'PERSISTENT_EDGE');
  const n=e.word.length,q=byId.get(key(e.to)).q;
  const symbol=scope.symbol;
  need(symbol==='Q_ONLY_BOUNDARY'?n===1:scope.gaps.includes(n),'PERSISTENT_GAP_EDGE_LENGTH');
  const expected=[symbol==='Q_ONLY_BOUNDARY'?null:symbol==='GAP_COUNT_VISIBLE'?n:'sample',null,q];
  need(eq(e.visible,expected),'PERSISTENT_VISIBLE_SYMBOL_OR_HIDDEN_LEAK');
  const k=key([e.from,e.to,e.word]);need(!seen.has(k),'PERSISTENT_DUPLICATE_EDGE');
  seen.add(k);canonical(e);
  byFrom.get(key(e.from)).push(e);
  const group=byVisible.get(key(e.from)),x=key(e.visible);
  if(!group.has(x))group.set(x,[]);group.get(x).push(e);
 }
 // Concrete reachability in this very sampling relation; not merely old source reachability.
 const paths=new Map(initial.map(s=>[key(s),[]])),todo=[...initial];
 for(const s of todo)for(const e of byFrom.get(key(s)))if(!paths.has(key(e.to))){
  paths.set(key(e.to),[...paths.get(key(s)),e]);todo.push(e.to);
 }
 return {model,byId,byFrom,byVisible,paths,ids,reached:todo,ref:digest(model)};
}
export const of=(g,s)=>g.byId.get(key(s));
export const from=(g,s)=>g.byFrom.get(key(s));
export const view=(g,s)=>g.byVisible.get(key(s));
export function pathTo(g,s){need(g.paths.has(key(s)),'PERSISTENT_UNREACHABLE_HISTORY');return g.paths.get(key(s));}
export function sourceModel(source,query,lateAttach=false){
 const q=new Map(source.states.map(s=>[key(s.id),s.q]));
 return {states:source.states.map(s=>({...s,current:query.current?s.current:null})),
  rows:source.rows.map(e=>({...e,event:query.edge?e.event:null,visible:[null,null,q.get(key(e.to))]})),
  initial:lateAttach?source.states.map(s=>s.id):source.initial,query,
  scope:{...source.scope,symbol:'Q_ONLY_BOUNDARY',gaps:null,sideQ:'PRE_AND_POST_EXTERNAL_Q_AT_DECLARED_SAMPLE_BOUNDARIES',
   delivery:'COMPLETE_ORDERED_DECLARED_SAMPLES',initMode:lateAttach?'LATE_ATTACH_ALL_QUALIFIED_STATES':'KNOWN_ARCHIVED_INITIAL'}};
}

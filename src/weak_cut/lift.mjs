// Verify a supplied exact visible-prefix quotient, not quotient optimization.
// Caller independently qualifies the complete fine relation, fixed actor scope,
// chosen monitor alphabet and supplied macro relation. No policy synthesis.
import {digest,same,need} from '../qualified_cut/admission.mjs';

const OWNER='DECLARED_MODEL_ENVIRONMENT_SELECTED_PHASE';
const keys=x=>Object.keys(x).sort();
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const eqKeys=(x,ks)=>record(x)&&same(keys(x),[...ks].sort());
const identity=n=>Array.from({length:n},(_,i)=>i);
const compose=(a,b)=>a.map(x=>b[x]); // b after a

function prep(g,scope,clock){
 need(eqKeys(g,['format','scopeRef','clockKind','owner','initial','states','edges','monitorDomain'])&&g.format==='sbs.finite-weak-cut/1'&&
      g.scopeRef===digest(scope)&&g.clockKind===clock&&g.owner===OWNER,'WEAK_GRAPH_SCOPE');
 const R=g.monitorDomain;
 need(Array.isArray(R)&&R.length>0&&R.length<=16&&new Set(R.map(digest)).size===R.length,'WEAK_RESIDUAL_DOMAIN');
 need(Array.isArray(g.states)&&g.states.length>0&&g.states.length<=64&&Array.isArray(g.edges)&&g.edges.length<=256,'WEAK_GRAPH_BUDGET');
 const states=new Map(),edges=new Map(),out=new Map();
 for(const s of g.states){
  need(eqKeys(s,['id','view','localEnd','data'])&&typeof s.id==='string'&&!states.has(s.id)&&record(s.view)&&
       typeof s.localEnd==='boolean'&&R.some(q=>same(q,s.view.monitor)),'WEAK_STATE_SHAPE');
  states.set(s.id,s);out.set(s.id,[]);
 }
 need(states.has(g.initial),'WEAK_INITIAL_NONEMPTY');
 for(const e of g.edges){
  need(eqKeys(e,['id','from','to','label','transfer','owner','actor','event'])&&typeof e.id==='string'&&!edges.has(e.id)&&
       states.has(e.from)&&states.has(e.to)&&e.owner===OWNER&&typeof e.actor==='string'&&e.actor.length>0&&
       (e.label===null||Array.isArray(e.label)&&e.label.length===4&&e.label[0]===e.actor)&&
       Array.isArray(e.transfer)&&e.transfer.length===R.length&&e.transfer.every(x=>Number.isInteger(x)&&x>=0&&x<R.length),
       'WEAK_EDGE_SHAPE_OR_OWNERSHIP');
  const i=R.findIndex(q=>same(q,states.get(e.from).view.monitor));
  need(same(R[e.transfer[i]],states.get(e.to).view.monitor),'WEAK_RESIDUAL_TRANSITION');
  edges.set(e.id,e);out.get(e.from).push(e);
 }
 for(const [id,s] of states)need(s.localEnd?out.get(id).length===0:out.get(id).length>0,'WEAK_PENDING_NONEMPTY');
 const seen=new Set([g.initial]),queue=[g.initial];
 for(const s of queue)for(const e of out.get(s))if(!seen.has(e.to)){seen.add(e.to);queue.push(e.to);}
 need(seen.size===states.size,'WEAK_REACHABLE_COVERAGE');
 return {states,edges,out,R};
}
function equivalent(e,m,map){
 return e.label!==null&&same(e.label,m.label)&&e.actor===m.actor&&e.owner===m.owner&&map[e.from]===m.from&&map[e.to]===m.to&&same(e.transfer,m.transfer);
}
function prepared(scope,fine,macro,map){
 // Only existential trace inclusion/equality is covered. An environment
 // choosing this finite lift does not grant a strategy to a controller.
 need(scope.requestKind==='VISIBLE_PREFIX_LANGUAGE_EXISTENTIAL'&&scope.scheduler===OWNER&&scope.liveRuntime==='UNKNOWN'&&
      scope.mayPromoteLive===false,'WEAK_STRATEGY_OR_AUTHORITY_NOT_PROVED');
 const f=prep(fine,scope,'ATOMIC_MICROSTEP'),m=prep(macro,scope,'LOCAL_SELECTED_RESULT');
 need(same(f.R,m.R)&&record(map)&&same(keys(map),[...f.states.keys()].sort())&&map[fine.initial]===macro.initial,'WEAK_MAPPING_DOMAIN');
 for(const [id,s] of f.states){
  const t=m.states.get(map[id]);need(t&&same(s.view,t.view)&&s.localEnd===t.localEnd,'WEAK_OBSERVATION_OR_END');
 }
 need(new Set(Object.values(map)).size===m.states.size,'WEAK_FIBER_COVERAGE');
 for(const e of m.edges.values())need(e.label!==null,'WEAK_MACRO_HIDDEN_EDGE');
 return {f,m};
}
function refs(scope,fine,macro){
 return {scopeRef:digest(scope),fineRef:digest(fine),macroRef:digest(macro),clock:'LOCAL_SELECTED_RESULT',requestKind:'VISIBLE_PREFIX_LANGUAGE_EXISTENTIAL'};
}
export function issue(scope,fine,macro,map){
 const {f,m}=prepared(scope,fine,macro,map);const lifts=[];
 for(const id of f.states.keys()){
  const paths=new Map([[id,[]]]),queue=[id];
  // Search only finite hidden paths in the already qualified small graph;
  // no search over quotients, controllers or extra observations.
  for(const u of queue)for(const e of f.out.get(u))if(e.label===null&&!paths.has(e.to)){
   paths.set(e.to,[...paths.get(u),e.id]);queue.push(e.to);
  }
  for(const x of m.out.get(map[id])){
   let witness=null;
   for(const u of queue){const e=f.out.get(u).find(e=>equivalent(e,x,map));if(e){witness=[...paths.get(u),e.id];break;}}
   need(witness!==null,'WEAK_NO_FIBERWISE_LIFT');lifts.push({fineStart:id,macroEdge:x.id,path:witness});
  }
 }
 const result={format:'sbs.visible-weak-lift/1',...refs(scope,fine,macro),mapping:map,lifts};
 verify(scope,fine,macro,map,result);return result;
}
export function verify(scope,fine,macro,map,p){
 const {f,m}=prepared(scope,fine,macro,map),r=refs(scope,fine,macro),I=identity(f.R.length);
 need(eqKeys(p,['format',...keys(r),'mapping','lifts'])&&p.format==='sbs.visible-weak-lift/1'&&
      keys(r).every(k=>p[k]===r[k])&&same(p.mapping,map)&&Array.isArray(p.lifts),'WEAK_PROOF_BINDING');
 let hidden=0,visible=0,transferChecks=0;
 for(const e of f.edges.values()){
  if(e.label===null){
   need(map[e.from]===map[e.to],'WEAK_HIDDEN_NOT_STUTTER');
   need(same(e.transfer,I),'WEAK_HIDDEN_MONITOR_NOT_NEUTRAL');hidden++;
  }else{
   need(m.out.get(map[e.from]).some(x=>equivalent(e,x,map)),'WEAK_VISIBLE_UPPER');visible++;
  }
  transferChecks+=I.length;
 }
 const expected=new Set();
 for(const s of f.states.keys())for(const e of m.out.get(map[s]))expected.add(s+':'+e.id);
 const used=new Set();let pathEdges=0;
 for(const row of p.lifts){
  need(eqKeys(row,['fineStart','macroEdge','path'])&&f.states.has(row.fineStart)&&m.edges.has(row.macroEdge)&&
       Array.isArray(row.path)&&row.path.length>0&&row.path.length<=f.states.size,'WEAK_LIFT_SHAPE');
  const key=row.fineStart+':'+row.macroEdge,x=m.edges.get(row.macroEdge);
  need(expected.has(key)&&!used.has(key),'WEAK_LIFT_COVERAGE');used.add(key);
  let at=row.fineStart,T=I;
  for(const [i,ref] of row.path.entries()){
   const e=f.edges.get(ref);need(e&&e.from===at,'WEAK_LIFT_PATH_CONTINUITY');
   if(i+1===row.path.length)need(equivalent(e,x,map),'WEAK_LIFT_FINAL');
   else need(e.label===null&&map[e.from]===map[e.to]&&same(e.transfer,I),'WEAK_LIFT_HIDDEN_PREFIX');
   at=e.to;T=compose(T,e.transfer);pathEdges++;transferChecks+=I.length;
  }
  need(map[at]===x.to&&same(T,x.transfer),'WEAK_LIFT_MONITOR_TRANSFER');
 }
 need(used.size===expected.size&&same([...used].sort(),[...expected].sort()),'WEAK_LIFT_COVERAGE');
 return {checked:true,exactVisibleFinitePrefixLanguage:true,finiteWitnessLifts:used.size,
   fineStates:f.states.size,fineEdges:f.edges.size,macroStates:m.states.size,macroEdges:m.edges.size,
   hiddenStutterChecks:hidden,visibleUpperChecks:visible,qualifiedLiftPathEdges:pathEdges,
   residuals:f.R.length,monitorTransferElementChecks:transferChecks,localNonemptyChecked:true,
   actualStrategyLift:false,actualMethodCompletion:'UNKNOWN',actualTiming:'UNKNOWN',liveRuntime:'UNKNOWN',mayPromoteLive:false};
}

// Exhaust only fixed small schedules, never adaptive strategy search.
import {need} from './admission.mjs';
import {node,demand,choices} from './model.mjs';
export function fixedSchedules(g,mode,{earlyStop=false}={}){
 need(g.H<=8&&['terminal','checkpoint','online'].includes(mode)&&(!earlyStop||mode==='terminal'),'SAMPLING_FIXED_SCOPE');
 const memoReach=new Map();
 function terminalReach(B,h){
  const k=node(h,B);if(!memoReach.has(k))memoReach.set(k,h===0?B:terminalReach(g.post(B),h-1));return memoReach.get(k);
 }
 let best=Infinity,bestPlan=null,checks=0,stops=0,feasible=0;
 for(let plan=0;plan<2**g.H;plan++){
  const readTicks=Array.from({length:g.H},(_,i)=>i+1).filter(t=>plan&(1<<(t-1))),memo=new Map();
  function worst(h,B){
   const k=node(h,B);if(memo.has(k))return memo.get(k);checks++;
   let v;
   if(earlyStop&&g.ok(terminalReach(B,h))){stops++;v=0;}
   else if(h===0)v=g.ok(B)?0:Infinity;
   else{
    const read=Boolean(plan&(1<<(g.H-h))),P=choices(g,B,read);
    if(demand(mode,h,read)&&P.some(C=>!g.ok(C)))v=Infinity;
    else v=Number(read)+Math.max(...P.map(C=>worst(h-1,C)));
   }
   memo.set(k,v);return v;
  }
  const cost=worst(g.H,g.start);
  if(Number.isFinite(cost)){
   feasible++;if(!earlyStop)need(cost===readTicks.length,'SAMPLING_FIXED_PRICE');
   if(cost<best||cost===best&&readTicks.length<bestPlan.length){best=cost;bestPlan=readTicks;}
  }
 }
 return {minimumWorstReads:Number.isFinite(best)?best:null,plannedTicks:bestPlan,plansChecked:2**g.H,feasiblePlans:feasible,beliefChecks:checks,earlyStop,determinateStopChecks:stops};
}

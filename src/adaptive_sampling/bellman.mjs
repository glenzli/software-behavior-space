// Verify supplied exact values and supplied nonanticipating policy; no optimizing search.
import {canonical,need,eq} from './admission.mjs';
import {members,demand,choices,node,supportNames} from './model.mjs';
const key=canonical,exact=(o,keys)=>o&&Object.getPrototypeOf(o)===Object.prototype&&eq(Object.keys(o).sort(),[...keys].sort());
const finite=(v,h)=>v===null||Number.isInteger(v)&&v>=0&&v<=h;
const num=v=>v===null?Infinity:v,nullable=v=>Number.isFinite(v)?v:null;
export function lower(g,c){
 need(Array.isArray(c.lowerTable)&&c.lowerTable.length>0&&c.lowerTable.length<=65536&&
  ['terminal','checkpoint','online'].includes(c.mode)&&c.H===g.H&&finite(c.rootValue,g.H),'SAMPLING_LOWER_FORMAT');
 const table=new Map();
 for(const r of c.lowerTable){
  need(exact(r,['remaining','supportMask','skip','read'])&&Number.isInteger(r.remaining)&&r.remaining>=1&&r.remaining<=g.H&&
   finite(r.skip,r.remaining)&&finite(r.read,r.remaining),'SAMPLING_LOWER_ROW');
  const B=g.parse(r.supportMask),k=node(r.remaining,B);g.validAt(B,r.remaining);
  need(!table.has(k),'SAMPLING_DUPLICATE_LOWER');table.set(k,{h:r.remaining,B,values:[r.skip,r.read]});
 }
 let outcomes=0,invalidDemand=0,dependencies=0;
 for(const {h,B,values} of table.values())for(const read of [false,true]){
  const cells=choices(g,B,read);outcomes+=cells.length;
  for(const C of cells)g.validAt(C,h-1);
  let expected;
  if(demand(c.mode,h,read)&&cells.some(C=>!g.ok(C))){invalidDemand++;expected=Infinity;}
  else{
   let w=0;
   if(h>1)for(const C of cells){
    const child=table.get(node(h-1,C));need(child,'SAMPLING_MISSING_LOWER_CHILD');dependencies++;
    w=Math.max(w,Math.min(...child.values.map(num)));
   }
   expected=w+Number(read);
  }
  need(values[Number(read)]===nullable(expected),'SAMPLING_BELLMAN_VALUE');
 }
 const root=table.get(node(g.H,g.start));
 need(root&&nullable(Math.min(...root.values.map(num)))===c.rootValue,'SAMPLING_ROOT_LOWER');
 return {lower:c.rootValue,lowerNodes:table.size,optionChecks:table.size*2,outcomeChecks:outcomes,demandViolatingOptions:invalidDemand,childDependencies:dependencies};
}

function sameSetMasks(a,b){return a.length===b.length&&new Set(a.map(String)).size===a.length&&a.every(x=>b.includes(x));}
function plus(map,k,n){map.set(k,(map.get(k)??0n)+n);}
export function upper(g,c,{histogram=false}={}){
 need(Array.isArray(c.upperTable)&&c.upperTable.length>0&&c.upperTable.length<=65536&&
  Number.isInteger(c.rootValue)&&Number.isInteger(c.upperClosureChecks),'SAMPLING_UPPER_FORMAT');
 if(histogram)need([...members(g.start)].length===1&&g.edges.every(es=>new Set(es.map(e=>e.action)).size===es.length),'SAMPLING_WORD_NOT_DETERMINISTIC');
 const policy=new Map();
 for(const r of c.upperTable){
  need(exact(r,['remaining','support','read','nextSupports'])&&Number.isInteger(r.remaining)&&r.remaining>=1&&r.remaining<=g.H&&
    typeof r.read==='boolean'&&Array.isArray(r.nextSupports)&&r.nextSupports.length>0,'SAMPLING_UPPER_ROW');
  const B=g.mask(r.support),k=node(r.remaining,B);g.validAt(B,r.remaining);need(!policy.has(k),'SAMPLING_DUPLICATE_UPPER');
  const next=r.nextSupports.map(P=>g.mask(P)),actual=choices(g,B,r.read);
  need(sameSetMasks(next,actual),'SAMPLING_WRONG_OUTCOME_PARTITION');
  for(const C of actual){g.validAt(C,r.remaining-1);if(demand(c.mode,r.remaining,r.read))need(g.ok(C),'SAMPLING_UPPER_DEADLINE');}
  policy.set(k,{read:r.read,actual});
 }
 // Max-prefix-price rank on concrete state x belief. Prior incompatible expensive
 // histories cannot be combined with arbitrary hidden states at the next tick.
 const productKey=(B,s)=>B.toString(16)+':'+s;
 let U=new Map([...members(g.start)].map(s=>[productKey(g.start,s),{B:g.start,s,cost:0,path:[],hist:histogram?new Map([[0,1n]]):null}]));
 const used=new Set(),layers=[];let edgeChecks=0,direct=histogram?new Map([[[...members(g.start)][0],1n]]):null;
 for(let h=g.H;h>0;h--){
  const V=new Map();
  for(const {B,s,cost,path,hist} of U.values()){
   const k=node(h,B),p=policy.get(k);
   need(p&&(B&g.bit(s))!==0n,'SAMPLING_MISSING_REACHED_POLICY');used.add(k);
   for(const e of g.edges[s]){
    edgeChecks++;const t=e.to,parts=p.actual.filter(C=>(C&g.bit(t))!==0n);
    need(parts.length===1,'SAMPLING_ACTUAL_SUCCESSOR_LOST');const C=parts[0],d=cost+Number(p.read),z=productKey(C,t);
    if(demand(c.mode,h,p.read))need(g.ok(C),'SAMPLING_ACTUAL_DEADLINE');
    let rec=V.get(z);
    if(!rec){
     rec={B:C,s:t,cost:-1,path:null,hist:histogram?new Map():null};V.set(z,rec);
    }
    if(d>rec.cost){
     rec.cost=d;rec.path=[...path,{tick:g.H-h+1,before:g.S[s].id,action:e.action,after:g.S[t].id,
      read:p.read,visibleQ:p.read?g.S[t].q:null,posterior:supportNames(g,C),price:d,evidence:e.evidence}];
    }
    if(histogram)for(const [price,n] of hist)plus(rec.hist,price+Number(p.read),n);
   }
  }
  need(V.size>0&&V.size<=262144,'SAMPLING_PRODUCT_LIMIT');U=V;layers.push({tick:g.H-h+1,productStates:U.size,beliefs:new Set([...U.values()].map(r=>String(r.B))).size});
  if(histogram){
   const next=new Map();for(const [s,n] of direct)for(const e of g.edges[s])plus(next,e.to,n);direct=next;
   let a=0n,b=0n;for(const x of U.values())for(const n of x.hist.values())a+=n;for(const n of next.values())b+=n;
   need(a===b,'SAMPLING_WORD_ACCOUNTING');
  }
 }
 need(used.size===policy.size&&edgeChecks===c.upperClosureChecks,'SAMPLING_POLICY_CLOSURE_COUNT');
 let best=null;for(const r of U.values())if(!best||r.cost>best.cost)best=r;
 need(best&&best.cost===c.rootValue,'SAMPLING_UPPER_NOT_ATTAINED');
 const output={upper:best.cost,policyRows:policy.size,actualProductClosureChecks:edgeChecks,layers,attainingWorstHistory:best.path};
 if(histogram){
  const hist=new Map();for(const r of U.values())for(const [cost,n] of r.hist)plus(hist,cost,n);
  const data=[...hist].sort((a,b)=>a[0]-b[0]).map(([k,v])=>[k,v.toString()]);
  need(Math.max(...hist.keys())===best.cost,'SAMPLING_HISTOGRAM_COST');
  output.wordHistogram=data;output.qualifiedWordCount=[...hist.values()].reduce((a,b)=>a+b,0n).toString();
 }
 return output;
}
export function verify(g,c,opts={}){
 need(exact(c,['H','mode','stateOrder','lowerTable','upperTable','rootValue','upperClosureChecks'])&&
  c.H===g.H&&eq(c.stateOrder,g.S.map(s=>s.id)),'SAMPLING_CERT_SHAPE_OR_CLOCK');
 const a=lower(g,c),b=upper(g,c,opts);need(a.lower===b.upper,'SAMPLING_UNMATCHED_BOUNDS');
 return {...a,...b,minimumWorstReads:a.lower};
}

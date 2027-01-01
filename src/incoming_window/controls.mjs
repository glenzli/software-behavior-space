import {digest,canonical} from './admission.mjs';
const scope={authority:'DECLARED_SYNTHETIC_ONLY',observed:'ANALYSIS_ONLY',clock:'one declared command or idle',
 boundary:'current q on each boundary; action consumed before next boundary',visibleReturn:false,carrierClosed:true,
 historyStart:'ANY_INDIVIDUALLY_REACHABLE_STATE',mayPromoteLive:false};
function model(name,S,qs,bs,edges,initial=0){
 const states=S.map((s,i)=>({id:name+':'+i,q:qs[i],evidence:digest({s,declared:name})})),
   rows=edges.map((row,i)=>Object.fromEntries(Object.entries(row).map(([a,to])=>[a,{to,visible:null,evidence:digest({name,i,a,to})}]))),
   labels=bs.map((value,state)=>({state,action:null,label:{status:'KNOWN',value}}));
 return {relation:{states,rows,initial,scope:{...scope,sourceRef:digest({name,S,edges})}},
  targets:[{id:'erased',kind:'state',labels}]};
}
function shift(k,idle=false){
 const S=Array.from({length:2**(k+1)},(_,i)=>Array.from({length:k+1},(_,j)=>(i>>(k-j))&1));
 const edges=S.map((s,i)=>({'set0':(2*i)%(S.length),'set1':(2*i+1)%S.length,...(idle?{idle:i}:{})}));
 return model('lag'+k+(idle?'-idle':''),S,S.map(s=>s[k]),S.map(s=>s[0]),edges);
}
export function controls(){
 // Root gives separate individually-reachable prefixes to u and v. A common
 // suffix x/y after a has distinct postq, unlike the direct incoming criterion.
 const post=model('postq',['root','u','v','x','y'],[-1,0,0,1,2],[0,0,1,0,1],
  [{left:1,right:2},{a:3},{a:4},{a:3},{a:4}]);
 const tail=model('tail-cycle',['root','u','v','x','y'],[-1,0,0,1,1],[0,0,0,0,1],
  [{left:1,right:2},{idle:1,go:3},{idle:2,go:4},{},{}]);
 return {lag1:shift(1),lag2:shift(2),lag3:shift(3),idleLag:shift(1,true),postQ:post,tailCycle:tail};
}
export function suppliedLagMemory(control){
 const {states,rows}=control.relation,b=control.targets[0].labels.map(x=>x.label.value),out=new Map(),up=new Map();
 for(const [i,s] of states.entries()){
  const p=[b[i],s.q];out.set(canonical(p),[p,b[i]]);
  for(const [a,e] of Object.entries(rows[i])){
   const k=[b[i],s.q,a,e.visible,states[e.to].q];
   up.set(canonical(k),[k,a==='idle'?b[i]:s.q]);
  }
 }
 return {memory:[0,1],initial:0,delivery:'BEFORE_NEXT_BOUNDARY_QUERY_WITHOUT_GAPS',output:[...out.values()],update:[...up.values()]};
}

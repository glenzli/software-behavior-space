import fs from 'node:fs';
import crypto from 'node:crypto';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const here=new URL('./',import.meta.url),root='/Users/g4i/lab/code-formalization/';
const pin=JSON.parse(fs.readFileSync(new URL('pins.json',here),'utf8'));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function read(p,k){let s=fs.readFileSync(root+p,'utf8');assert.equal(sha(s),pin[k],k+' source drift');return s}
const load0=performance.now(),mode=process.argv[2]??'original';
const isPower=['original','instrumented','compact'].includes(mode);
const powPath='src/behavior/powers.mjs',solvePath='src/region/solve.mjs';
const pow=isPower?read(powPath,'powers'):null,solve=isPower?null:read(solvePath,'solve');
if(!isPower){read('src/region/input.mjs','input');read('src/region/check.mjs','check');read('src/compile/ir.mjs','compile_ir');read('src/transfer/challenge.mjs','transfer_challenge');}
const power=mode==='original'?(await import(pathToFileURL(root+powPath).href)).power:null;
function edit(s,a,b){assert.equal(s.split(a).length,2,'instrumentation anchor '+a);return s.replace(a,b)}
// Timestamp-only instrumentation plus internal bitrows export. Actual
// compose body, map/cache, exponent loop and public methods unchanged.
let instrumented=null,shortest=null,region=null,input=null;
if(isPower&&mode!=='original'){
let ip=edit(pow,'  const bits = machine.rows.map','  const _setup0=performance.now();\n  const bits = machine.rows.map');
ip=edit(ip,'  let base = machine.rows.map','  const _setup1=performance.now();\n  let base = machine.rows.map');
ip=edit(ip,'  let result = bits,','  const _base1=performance.now();\n  let result = bits,');
ip=edit(ip,'  while (n) {','  const _kernel0=performance.now();\n  while (n) {');
ip=edit(ip,'  function from(i) {','  const _kernel1=performance.now();\n  function from(i) {');
ip=edit(ip,'return { from, predecessors, products };','return { from, predecessors, products, rawRows:result, phases:{setup_ms:_setup1-_setup0,build_ms:_base1-_setup1,kernel_ms:_kernel1-_kernel0} };');
instrumented=(await import('data:text/javascript;base64,'+Buffer.from(ip).toString('base64'))).power;
}
if(!isPower){
// Source slice of shortest and supportsDistance. Region full profile uses
// original exports for normalization, projection, certificate and checking.
const sp0=solve.indexOf('export function supportsDistance('),sp1=solve.indexOf('export function incomingEdges(');
assert(sp0>=0&&sp1>sp0);
let sp=solve.slice(sp0,sp1);sp=edit(sp,'function shortest(','export function shortest(');
shortest=(await import('data:text/javascript;base64,'+Buffer.from(sp).toString('base64'))).shortest;
region=await import(pathToFileURL(root+solvePath).href);input=await import(pathToFileURL(root+'src/region/input.mjs').href);
}
const module_load_ms=performance.now()-load0;
class Reader {
 constructor(x){this.x=x;this.p=0}
 take(n){assert(this.p+n<=this.x.length,'truncated');let b=this.x.subarray(this.p,this.p+n);this.p+=n;return b}
 u32(){return this.take(4).readUInt32LE()}
 u64(){return this.take(8).readBigUInt64LE()}
 u8(){return this.take(1)[0]}
 end(){assert.equal(this.p,this.x.length,'trailing')}
}
function readPower(r){
 const n=r.u32(),e=r.u32();assert(n>0&&n<=2048&&e<=16);
 const limbs=Array.from({length:e},()=>r.u64());assert(!e||limbs.at(-1)!==0n);
 let length=0n;for(let i=e-1;i>=0;i--)length=(length<<64n)|limbs[i];
 let total=0;const adjacency=Array.from({length:n},()=>{let d=r.u32();total+=d;assert(total<=4_000_000);return Array.from({length:d},()=>{const j=r.u32();assert(j<n);return j})});
 let goal=Array.from({length:Math.ceil(n/64)},()=>r.u64());assert(n%64===0||(goal.at(-1)>>BigInt(n%64))===0n);r.end();
 return {n,length,adjacency,goal}
}
function makeMachine(p){return {rows:p.adjacency.map(row=>({edges:Object.fromEntries(row.map((to,i)=>['a'+i,{to}]))}))}}
function target(p,i){return !!(p.goal[i>>6]&(1n<<BigInt(i&63)))}
function outputFromPublic(power,p){
 const lists=Array.from({length:p.n},(_,i)=>power.from(i));
 const w=Math.ceil(p.n/64);const m=Array.from({length:p.n},()=>Array(w).fill(0n));
 for(let i=0;i<p.n;i++)for(const j of lists[i])m[i][j>>6]|=1n<<BigInt(j&63);
 return m;
}
function outputFromRaw(raw,p){const w=Math.ceil(p.n/64),mask=(1n<<64n)-1n;return raw.map(r=>{const a=[];for(let j=0;j<w;j++){a.push(r&mask);r>>=64n}return a})}
function outputPower(m,labels,products,p){
 const {n}=p,w=Math.ceil(n/64),b=Buffer.alloc(24+n*w*8+n);b.write('SBSRES01',0,'ascii');b.writeUInt32LE(n,8);b.writeUInt32LE(w,12);b.writeUInt32LE(products,16);
 let a=24;for(const row of m)for(const x of row){b.writeBigUInt64LE(x,a);a+=8}
 for(let i=0;i<n;i++)b[a+i]=labels[i];return b;
}
function labels(power,p){
 const rr=power.predecessors((_,i)=>target(p,i)),l=new Uint8Array(p.n);
 for(const i of rr.may)l[i]|=1;for(const i of rr.must)l[i]|=2;for(const i of rr.unreachable)l[i]|=4;return l
}
function readDist(r){
 const n=r.u32(),a=r.u32();assert(n>0&&n<=10000&&a>0&&a<=128&&n*a<=400000);
 const rows=Array.from({length:n},()=>({edges:Array.from({length:a},(_,action)=>{let kind=r.u8(),to=r.u32();assert(kind<=2&&(kind===0?to<n:to===4294967295));return {kind:['pass','bad','unknown'][kind],to:kind===0?to:null,action}})}));
 // Actual shortest returns action or null; numeric action 0 is valid in
 // this normalized harness even though full graph uses strings. Stable order.
 r.end();return {n,a,rows}
}
function encodeDist(p,b,u){let z=Buffer.alloc(12+16*p.n);z.write('SBSDRO01',0,'ascii');z.writeUInt32LE(p.n,8);let off=12;
 for(let i=0;i<p.n;i++)for(const v of [b.distance[i],b.first[i]??-1,u.distance[i],u.first[i]??-1]){z.writeInt32LE(v,off);off+=4}return z
}
function t(){return performance.now()}
if(mode==='region-profile'){
 const name=process.argv[3];assert(name,'raw graph JSON path');
 let z=t(),raw=fs.readFileSync(name,'utf8'),read_ms=t()-z;z=t();const {graph,query}=JSON.parse(raw),parse_ms=t()-z;
 z=t();let model=input.graphInput(graph),q=input.queryInput(model,query),normalize_ms=t()-z;
 z=t();let inc=region.incomingEdges(model),incoming_ms=t()-z;
 z=t();let b=shortest(model.rows,inc,'bad'),u=shortest(model.rows,inc,'unknown'),distance_ms=t()-z;
 z=t();let distances=region.describeDistances(model,q.horizon,{bad:b,unknown:u}),describe_ms=t()-z;
 z=t();let projection=region.projectDistances(model,q,distances),projection_ms=t()-z;
 z=t();let cert=region.regionCertificate(model,q,distances,projection),cert_ms=t()-z;
 z=t();let encoded=JSON.stringify(cert),serialize_ms=t()-z;
 z=t();assert.equal(region.check(graph,query,cert),true);let verify_ms=t()-z;
 // Independent original source full solver outside phase timing.
 z=t();assert.deepEqual(region.solve(graph,query),cert);let original_ms=t()-z;
 const ix=x=>({distance:x.distance,first:x.first.map(a=>a===null?-1:model.actionIndex.get(a))});const normalized_distance_sha256=sha(encodeDist({n:model.rows.length},ix(b),ix(u)));
 console.log(JSON.stringify({mode,normalized_distance_sha256,module_load_ms,read_ms,parse_ms,normalize_ms,incoming_ms,distance_ms,describe_ms,projection_ms,cert_ms,serialize_ms,verify_ms,original_ms,states:model.rows.length,actions:model.actions.length,masks:model.masks,certificate_bytes:Buffer.byteLength(encoded),certificate_sha256:sha(encoded)}));
}else{
 let z=t(),raw=fs.readFileSync(0),read_ms=t()-z;z=t();const rd=new Reader(raw),magic=rd.take(8).toString('ascii');
 const repeat=Number(process.argv[3]??1);assert(Number.isInteger(repeat)&&repeat>=1&&repeat<=20);
 if(magic==='SBSPOW01'){
  assert(isPower);const p=readPower(rd),parse_ms=t()-z;let out,products;const samples=[];
  for(let i=0;i<repeat;i++){
   z=t();const m=makeMachine(p),machine_ms=t()-z;
   z=t();const ans=mode==='original'?power(m,p.length):instrumented(m,p.length),power_ms=t()-z;
   z=t();const matrix=(mode==='compact')?outputFromRaw(ans.rawRows,p):outputFromPublic(ans,p),classif=labels(ans,p),materialize_ms=t()-z;
   z=t();out=outputPower(matrix,classif,ans.products,p);const serialize_ms=t()-z;products=ans.products;
   samples.push({machine_ms,power_ms,...(ans.phases??{}),materialize_ms,serialize_ms});
  }
  z=t();fs.writeFileSync(1,out);const write_ms=t()-z;
  console.error(JSON.stringify({mode:'power-'+mode,module_load_ms,read_ms,parse_ms,...samples.at(-1),samples,write_ms,products,input_bytes:raw.length,output_bytes:out.length}));
 }else if(magic==='SBSDST01'){
  assert(!isPower);const p=readDist(rd),parse_ms=t()-z;let out;const samples=[];
  for(let i=0;i<repeat;i++){
   z=t();const inc=region.incomingEdges(p),build_ms=t()-z;
   z=t();const b=shortest(p.rows,inc,'bad'),u=shortest(p.rows,inc,'unknown'),kernel_ms=t()-z;
   z=t();out=encodeDist(p,b,u);const serialize_ms=t()-z;samples.push({build_ms,kernel_ms,serialize_ms});
  }
  z=t();fs.writeFileSync(1,out);const write_ms=t()-z;
  console.error(JSON.stringify({mode:'distance',module_load_ms,read_ms,parse_ms,...samples.at(-1),samples,write_ms,input_bytes:raw.length,output_bytes:out.length}));
 }else throw Error('bad input magic');
}

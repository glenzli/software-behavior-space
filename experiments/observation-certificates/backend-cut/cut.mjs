import assert from 'node:assert/strict';

// Prototype for known pure data produced by the existing IR->graph
// compiler, not a drop-in reimplementation of arbitrary JS object/coercion
// semantics. Existing public power() remains the fallback and baseline.
// Backend protocol: exact relation only; no JS predicate crosses boundary.
export function normalize(machine,length){
  assert(Array.isArray(machine.rows)&&machine.rows.length>0,'rows');
  assert(typeof length==='bigint'||(typeof length==='string'&&/^\d+$/.test(length))||
    (typeof length==='number'&&Number.isSafeInteger(length)),'normalized length');
  const k=BigInt(length),n=machine.rows.length,w=Math.ceil(n/64);
  assert(k>=0n,'negative');assert(n<=2048,'backend n budget');
  assert(k.toString(2).length<=1024,'backend exponent budget');
  const adjacency=machine.rows.map(r=>{
    assert(r&&Object.getPrototypeOf(r)===Object.prototype&&
      Object.getPrototypeOf(r.edges)===Object.prototype,'pure internal row');
    return Object.values(r.edges).map(e=>{
      assert(e&&Object.getPrototypeOf(e)===Object.prototype&&Number.isInteger(e.to)&&e.to>=0&&e.to<n,'edge');
      return e.to;
    });
  });
  const count=adjacency.reduce((s,r)=>s+r.length,0);
  assert(count<=4_000_000,'edge budget');
  const words=[];for(let x=k;x;x>>=64n)words.push(x&((1n<<64n)-1n));
  const raw=Buffer.alloc(16+words.length*8+n*4+count*4+w*8);
  raw.write('SBSPOW01');raw.writeUInt32LE(n,8);raw.writeUInt32LE(words.length,12);
  let off=16;for(const x of words){raw.writeBigUInt64LE(x,off);off+=8}
  for(const r of adjacency){raw.writeUInt32LE(r.length,off);off+=4;for(const j of r){raw.writeUInt32LE(j,off);off+=4}}
  // Goal all zero. Predicate must stay in JS, may be supplied repeatedly
  // AFTER the relation computation. Candidate labels are redundant here.
  return {raw,n,w,k,adjacency};
}
const countProducts=k=>k===0n?0:k.toString(2).length-1+[...k.toString(2)].filter(x=>x==='1').length;
function bitset(ids){let b=0n;for(const i of ids)b|=1n<<BigInt(i);return b}
function ids(row,n){const out=[];for(let i=0;i<n;i++)if(row&(1n<<BigInt(i)))out.push(i);return out}
export function decode(req,raw,rows){
  assert(Buffer.isBuffer(raw)&&raw.length===24+req.n*req.w*8+req.n,'output length');
  assert.equal(raw.subarray(0,8).toString(),'SBSRES01');
  assert.equal(raw.readUInt32LE(8),req.n);assert.equal(raw.readUInt32LE(12),req.w);
  const products=raw.readUInt32LE(16);assert.equal(products,countProducts(req.k));assert.equal(raw.readUInt32LE(20),0);
  const bits=[];let off=24;
  for(let i=0;i<req.n;i++){
    let x=0n;for(let w=0;w<req.w;w++){x|=raw.readBigUInt64LE(off)<<BigInt(w*64);off+=8}
    assert.equal(x>>BigInt(req.n),0n,'padding');bits.push(x)
  }
  // Zero-goal fixture labels must be 4 exactly for empty and 0 otherwise.
  for(let i=0;i<req.n;i++)assert.equal(raw[off+i],bits[i]===0n?4:0,'zero-goal label');
  return {
    from(i){if(!Number.isInteger(i)||bits[i]===undefined)throw Error('start outside domain');return ids(bits[i],req.n)},
    predecessors(goal){
      // Same source-confined pure-row caller: goal occurs once in row order
      // on original JS values, not serialized into the backend.
      const target=rows.reduce((set,r,i)=>goal(r,i)?set|(1n<<BigInt(i)):set,0n);
      const may=[],must=[],unreachable=[];
      bits.forEach((x,i)=>{if(!x)unreachable.push(i);else{if(x&target)may.push(i);if(!(x&~target))must.push(i)}});
      return {may,must,unreachable};
    },
    products
  }
}
// Independent MSB, column/row exact implementation for tiny conformance
// driver. This is NOT the measured Rust binary; no native exec.
export function mockWire(raw){
  assert.equal(raw.subarray(0,8).toString(),'SBSPOW01');
  const n=raw.readUInt32LE(8),e=raw.readUInt32LE(12),w=Math.ceil(n/64);
  let p=16,k=0n;for(let i=0;i<e;i++){k|=raw.readBigUInt64LE(p)<<BigInt(i*64);p+=8}
  const base=[];
  for(let i=0;i<n;i++){let a=[];const m=raw.readUInt32LE(p);p+=4;for(let j=0;j<m;j++){a.push(raw.readUInt32LE(p));p+=4}base.push(bitset(a))}
  assert.equal(raw.length,p+w*8);for(let i=0;i<w;i++){assert.equal(raw.readBigUInt64LE(p),0n);p+=8}
  const mul=(a,b)=>{
    const cs=Array(n).fill(0n);
    for(let i=0;i<n;i++)for(const j of ids(b[i],n))cs[j]|=1n<<BigInt(i);
    return a.map(x=>bitset(cs.flatMap((c,j)=>x&c?[j]:[])));
  };
  let m=k?base.slice():Array.from({length:n},(_,i)=>1n<<BigInt(i));
  if(k)for(const b of k.toString(2).slice(1)){m=mul(m,m);if(b==='1')m=mul(m,base)}
  const out=Buffer.alloc(24+n*w*8+n);
  out.write('SBSRES01');out.writeUInt32LE(n,8);out.writeUInt32LE(w,12);
  out.writeUInt32LE(countProducts(k),16);p=24;
  for(let x of m)for(let j=0;j<w;j++){out.writeBigUInt64LE(x&((1n<<64n)-1n),p);p+=8;x>>=64n}
  for(let i=0;i<n;i++)out[p+i]=m[i]===0n?4:0;
  return out;
}
// Exact rollout/parity mode. Since baseline recomputes whole power, no
// performance benefit is claimed here. A malformed/mismatching candidate
// cannot become a mathematical answer; use exact fallback or no result.
export function checkedPower(machine,length,baseline,backend,events,allowFallback=true){
  let req;
  try{req=normalize(machine,length)}catch(e){
    events.push({status:'BACKEND_UNADMITTED',reason:e.message});
    // Preserve original rejection or exact computation; do not reclassify
    // input errors as source/behavior unknown. If no baseline, resource
    // failure is returned as distinct computation-unavailable, never safe.
    if(!allowFallback)return null;
    return baseline(machine,length);
  }
  let candidate;
  try{
    candidate=decode(req,backend(req.raw),machine.rows);
  }catch(e){
    events.push({status:'BACKEND_FAILURE',reason:e.message.split('\n')[0]});
    if(!allowFallback)return null;
    const result=baseline(machine,length);
    events.push({status:'JS_EXACT_FALLBACK'});return result;
  }
  let reference;
  try{reference=baseline(machine,length)}catch(e){
    // Verification is itself an obligation. Never retry a failed oracle or
    // promote an unverified candidate. Preserve original baseline failure.
    events.push({status:'REFERENCE_VERIFICATION_UNAVAILABLE',reason:e.message});
    if(!allowFallback)return null;
    throw e;
  }
  try{
    assert.equal(candidate.products,reference.products);
    for(let i=0;i<req.n;i++)assert.deepEqual(candidate.from(i),reference.from(i),'exact relation mismatch');
    events.push({status:'BACKEND_OUTPUT_EXACTLY_CROSSCHECKED',n:req.n,products:candidate.products});
    return candidate;
  }catch(e){
    events.push({status:'BACKEND_FAILURE',reason:e.message.split('\n')[0]});
    if(!allowFallback)return null;
    events.push({status:'JS_EXACT_FALLBACK'});return reference;
  }
}

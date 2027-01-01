export function createDriverChecker({assert,H,pins,resolve}){
const kindStatuses={SOURCE:['QUALIFIED','UNKNOWN','PENDING'],SEMANTIC:['EXACT','APPLICABLE','UNKNOWN','BLOCKED','PENDING'],
 OBLIGATION:['DECLARED'],PROOF:['PROVED_CONDITIONAL','REFUTED_WITNESS','BOUNDED','UNKNOWN','PENDING'],PROBE:['OBSERVED_MATCH','OBSERVED_MISMATCH','UNKNOWN','PENDING']};
function validate(g){
 assert.equal(g.format,'sbs.compatibility-receipt-graph/1');
 const scopes=new Set(),known=new Map();
 for(const s of g.scopes){assert.equal(H(s.payload),s.id);assert(!scopes.has(s.id),'duplicate scope');scopes.add(s.id)}
 for(const n of g.nodes){
  const {id,...b}=n;assert.equal(H(b),id,'node identity');assert(!known.has(id),'duplicate node');
  assert.deepEqual(Object.keys(b).sort(),['format','kind','schema','scopeRef','status','payloadRefs','checkerRef','requires'].sort());
  assert.equal(n.format,'sbs.certificate-node/1');assert(kindStatuses[n.kind]?.includes(n.status));assert(scopes.has(n.scopeRef)&&n.schema.endsWith('/1'));
  assert(n.payloadRefs.length>0);for(const p of n.payloadRefs){assert.equal(p.sha256,pins[p.artifact].sha256);resolve(p.artifact,p.pointer)}
  assert.equal(new Set(n.requires).size,n.requires.length);
  const ds=n.requires.map(id=>{const d=known.get(id);assert(d&&d.scopeRef===n.scopeRef,'dependency missing, untrusted or scope mismatch');return d});
  if(n.kind==='OBLIGATION'){assert.equal(n.checkerRef,null);assert.equal(ds.length,0)}
  else{assert(n.checkerRef&&n.checkerRef.role===n.kind.toLowerCase()&&n.checkerRef.sha256===pins[n.checkerRef.artifact].sha256)}
  if(n.kind==='SOURCE'){assert.equal(ds.length,0)}
  if(n.kind==='SEMANTIC'){
   assert(ds.some(d=>d.kind==='SOURCE'));if(['EXACT','APPLICABLE'].includes(n.status))assert(ds.filter(d=>d.kind==='SOURCE').every(d=>d.status==='QUALIFIED'));
  }
  if(n.kind==='PROOF'){
   assert(ds.some(d=>d.kind==='OBLIGATION'&&d.status==='DECLARED'),'missing independent obligation');
   assert(ds.some(d=>d.kind==='SEMANTIC'),'missing semantic proof prerequisite (probe not sufficient)');
   if(n.status==='PROVED_CONDITIONAL')assert(ds.filter(d=>d.kind==='SEMANTIC').every(d=>['EXACT','APPLICABLE'].includes(d.status)),'unknown semantic evidence cannot prove');
  }
  if(n.kind==='PROBE'){assert(ds.some(d=>d.kind==='SOURCE'));assert(!ds.some(d=>d.kind==='PROOF'),'probe not inference from proof')}
  known.set(id,n);
 }
 return true;
}
// Adapters rebuilding exact graph from trusted pinned artifacts are the
// admission registry. Generic syntax validation alone is NOT authority.
function compareToAdmission(proposed,expected){validate(proposed);assert.deepEqual(proposed,expected,'receipt not derived from accepted pinned adapter inputs')}
function invalidated(g,ids){
 const bad=new Set(ids);
 for(const n of g.nodes)if(n.requires.some(x=>bad.has(x)))bad.add(n.id);
 return [...bad].map(id=>{const n=g.nodes.find(x=>x.id===id);return {id,kind:n.kind,schema:n.schema}})
}

return {validate,compareToAdmission,invalidated};
}

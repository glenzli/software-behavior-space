import fs from 'node:fs';import assert from 'node:assert/strict';
import {python,sourceGraph,attrition,checkLoop,pins,monitor,digest,same,key,repo,dir} from './graph-source.mjs';
const {graphInput,queryInput}=await import(repo+'/src/region/input.mjs');const {describeDistances,regionCertificate,projectDistances}=await import(repo+'/src/region/solve.mjs');const {check}=await import(repo+'/src/region/check.mjs');
const terms=['bad','unknown'],count=xs=>Object.fromEntries([...new Set(xs)].sort().map(k=>[k,xs.filter(v=>v===k).length]));
const classify=xs=>{const m=new Map;return xs.map(x=>{let k=key(x);if(!m.has(k))m.set(k,m.size);return m.get(k)})};
const a=JSON.parse(fs.readFileSync(dir+'artifact.json'));assert.equal(a.format,'sbs.python-embed-cache-distance/1');same(a.pins,pins);same(a.monitor,monitor);checkLoop();
const originals=python.cases.map(sourceGraph);const control=attrition(originals[0]);
same(a.cases.map(c=>c.name),['original','open','repaired','attrition']);
function verifyGraph(c){const i=['original','open','repaired','attrition'].indexOf(c.name);assert(i>=0);if(i===3){const g=attrition(originals[0],c.controls);same(c.graph,g.graph);}else{same(c.graph,originals[i]);same(c.controls,[])}
 assert.equal(c.graphDigest,digest(c.graph));const m=graphInput(c.graph);same(c.original,{states:m.rows.length,actions:m.actions.length,explicit:m.explicit,missing:m.missing});return m;
}
function verify(m,raw,p,proj=true){
 assert(p.seedFields.every(f=>m.fieldIndex.has(f)));const seed=classify(m.rows.map(r=>p.seedFields.map(f=>r.values[m.fieldIndex.get(f)])));same(seed,p.seed);const n=1+Math.max(...p.minMap);assert.equal(p.minMap.length,m.rows.length);assert(p.minMap.every(x=>Number.isInteger(x)&&x>=0&&x<n));assert.equal(new Set(p.minMap).size,n);
 const groups=Array.from({length:n},()=>[]);p.minMap.forEach((b,i)=>groups[b].push(i));for(const g of groups)assert(g.every(i=>seed[i]===seed[g[0]]));
 // Independent proof transcript: concrete availability separation and strict
 // split; then exact lower/descending integer potential, no BFS.
 let current=seed.slice();assert.equal(p.levels.length,p.splits.length+1);assert.equal(p.levels[0],new Set(current).size);
 const tokens=i=>new Set(m.rows[i].edges.map(e=>e.kind==='pass'?'p:'+current[e.to]:e.kind));
 for(const [j,r] of p.splits.entries()){
  assert(terms.includes(r.requestedTerminal)&&Number.isInteger(r.lower)&&r.lower>0&&(r.upper===null||r.upper>r.lower));const has=i=>tokens(i).has(r.token),yes=m.stateIndex.get(r.yesState),no=m.stateIndex.get(r.noState);
  assert(yes!==undefined&&no!==undefined&&current[yes]===r.splitBlock&&current[no]===r.splitBlock&&has(yes)&&!has(no));
  assert(r.mayPathPrefix.length>=1&&r.mayPathPrefix.length<=r.lower);assert.equal(r.mayPathPrefix[0].block,r.gapStartBlock);
  for(const [k,e] of r.mayPathPrefix.entries()){const xs=current.flatMap((b,i)=>b===e.block?[i]:[]);assert(xs.length&&xs.some(i=>tokens(i).has(e.token)));if(k+1<r.mayPathPrefix.length){assert(xs.every(i=>tokens(i).has(e.token)));assert.equal(e.token,'p:'+r.mayPathPrefix[k+1].block)}else same(e,{block:r.splitBlock,token:r.token});}
  const next=classify(current.map((c,i)=>[c,c===r.splitBlock?has(i):null]));assert.equal(new Set(next).size,new Set(current).size+1);assert.equal(p.levels[j+1],new Set(next).size);current=next;
 }
 same(current,p.closedMap);for(let i=0;i<current.length;i++)assert.equal(p.minMap[i],p.minMap[current.indexOf(current[i])]);
 const dense={};let lower=0,descent=0,canonical=0;
 for(const t of terms){const d=p.D[t];assert.equal(d.length,n);assert(d.every(x=>x===null||Number.isInteger(x)&&x>0&&x<=m.rows.length));const v=p.minMap.map(i=>d[i]??Infinity);assert.equal(p.first[t].length,m.rows.length);
  for(const [i,row] of m.rows.entries()){let first=null;for(const e of row.edges){const cost=e.kind===t?1:e.kind==='pass'?v[e.to]+1:Infinity;assert(v[i]<=cost,'rank lower inequality');lower++;if(cost!==Infinity&&cost===v[i]&&first===null)first=e.action;}if(Number.isFinite(v[i])){assert(first!==null,'strict descent not found');descent++;}assert.equal(p.first[t][i],first,'original action order');canonical++;}
  dense[t]={distance:Int32Array.from(v.map(x=>Number.isFinite(x)?x:0)),first:p.first[t]};
 }
 const least=classify(p.minMap.map((b,i)=>[seed[i],p.D.bad[b],p.D.unknown[b]]));assert.equal(new Set(least).size,n,'nonminimal distance partition');
 if(proj)for(const h of monitor.horizons){const rq={horizon:h,observe:['hasModel','hasProcessor','hasBound']},q=queryInput(m,rq),dist=describeDistances(m,h,dense),cert=regionCertificate(m,q,dist,projectDistances(m,q,dist));assert(check(raw,rq,cert));assert.equal(p.checks[h].certificate,digest(cert));same(p.checks[h].counts,count(dist.map(x=>x.verdict)));}
 return {lower,descent,canonical,classes:n,splits:p.splits.length};
}
const result={format:'sbs.python-embed-cache-independent-rank-check/1',artifactDigest:digest(a),nativeControlledRows:python.cases.reduce((x,c)=>x+c.nativeChecks,0),sourceEquationTransitions:python.cases.reduce((x,c)=>x+c.nativeChecks+c.unqualifiedChecks,0),unknownOutsideSource:python.cases.reduce((x,c)=>x+c.unqualifiedChecks,0),cases:a.cases.map(c=>{const m=verifyGraph(c);same(c.parts.map(p=>p.seedFields),[[],['hasModel'],['modelID']]);return {name:c.name,graphDigest:c.graphDigest,checks:c.parts.map(p=>verify(m,c.graph,p))}})};
const reject=(name,fn)=>{assert.throws(fn);return name};const c=a.cases[0],m=verifyGraph(c),p=c.parts[0];result.tamperRejected=[
 reject('false infinite initial distance',()=>{const q=structuredClone(p);q.D.bad[q.minMap[0]]=null;verify(m,c.graph,q,false)}),
 reject('canonical first changed',()=>{const q=structuredClone(p);q.first.bad[0]='canon-00/ok';verify(m,c.graph,q,false)}),
 reject('discard unknown processor',()=>{const q=structuredClone(a.cases[1]);const e=q.graph.states[0].edges.find(e=>e.kind==='unknown');e.kind='pass';e.to='py_0';verifyGraph(q)}),
 reject('wrong identity cache graph state',()=>{const q=structuredClone(c);q.graph.states[2].fields.modelID='canon-99';verifyGraph(q)}),
 reject('forged missing origin',()=>{const q=structuredClone(a.cases[3]);q.controls[0].original.kind='pass';verifyGraph(q)}),
 reject('forged source poststate',()=>{const q=structuredClone(python.cases[0]);q.records[0].find(r=>r.action==='canon-00/processor-fail').after.MODEL=null;sourceGraph(q)}),
 reject('unsupported scope as production',()=>{const q=structuredClone(a.monitor);q.scope='production all requests';same(q,monitor)}),
 reject('private variant without exact source proof',()=>{const q=structuredClone(python.cases[2]);q.ir.authority.sourceSHA=pins.sourceSHA;sourceGraph(q)})];
fs.writeFileSync(dir+'check-result.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));

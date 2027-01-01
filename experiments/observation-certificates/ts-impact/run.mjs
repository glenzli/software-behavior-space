/** Native narrow TS source prefixes + static graph incremental impact.
 * Run only after parent authorizes tiny local source replay. */
import fs from 'node:fs';
import {performance} from 'node:perf_hooks';
import {snapshot,parseAll,graph,overlay,qualify,serialGraph,semanticKeys,sha,digest,check,stable,ts} from './frontend.mjs';
import {fixture,nativeGuard,nativeLocal,nativeCombo,keyWH,keyPNG,combine} from './evaluate.mjs';
const source=process.argv.includes('--static-only')?null:snapshot();
check(source,'native run explicit permission expected');
const pins=JSON.parse(fs.readFileSync(new URL('./pins.json',import.meta.url)));
function checkPins(s){check(stable(Object.fromEntries([...s].map(([f,t])=>[f,sha(t)])))===stable(pins),'actual source snapshot changed; requalification required')}
checkPins(source);
const rows=fixture();
function parseStage(texts,prev=null){
 const t=performance.now();const p=parseAll(texts,prev),g=graph(p),q=qualify(g),keys=semanticKeys(g,q);
 const duration=performance.now()-t;return {p,g,q,keys,ms:duration}
}
const baseline=parseStage(source);
const guard0=nativeGuard(baseline.q,rows.wh),local0=nativeLocal(baseline.q,rows.png),combo0=nativeCombo(baseline.q,rows.png);
function boundary(q,keys,g){
 return {sourceRaw:{rootFile:sha(g.map.get('editor/image-size.ts').text),pngFile:sha(g.map.get('editor/png16.ts').text),guardSpan:q.guard.source,localSpan:q.png.source},
  semantic:keys,guardScope:q.guard.scope,pngScope:q.png.after,parser:'TS '+ts.version,unknown:['runtime Qt/Tauri/DOM/compression/IO/earlier calls','numeric actual argument evaluation; no getter/proxy monkeypatch, no memory allocations or actual images','direct constant consumer downstream arithmetic/control not qualified','outside scanned TS/TSX source modules']};
}
function pure(table){return {rows:table.rows,generatedTsSha256:table.generatedTsSha256,generatedJsSha256:table.generatedJsSha256,streamSha256:table.streamSha256}};
const bboundary=boundary(baseline.q,baseline.keys,baseline.g);
function composed(wh,local){
 return Object.fromEntries(rows.png.map(r=>[keyPNG(r),combine(wh[keyWH(r)],local[keyPNG(r)])]))
}
check(digest(composed(guard0.table,local0.table))===digest(combo0.table),'baseline source composition');
const deps=(q,g,l,keys)=>Object.fromEntries(rows.png.map(r=>{
 const wkey=keyWH(r),k=keyPNG(r),a=g[wkey],b=l[k];
 // Local predicate ignored on the throwing shared prefix. Semantic source
 // keys are retained in stage receipts; selected proof dependency on actual
 // qualified result is separately renewed under current source identity.
 return [k,{gate:a,local_if_reached:a[0]==='RETURN'?b:null,combined: a[0]==='RETURN'?[a,b]:[a]}]
}));
const bdeps=deps(baseline.q,guard0.table,local0.table,baseline.keys);
function impact(prev,now){
 const coords={};for(const k of Object.keys(now))for(const c of Object.keys(now[k])){
  const x=coords[c]??={recompute:0,reuse:0,keys:[]};
  if(stable(prev[k][c])===stable(now[k][c]))x.reuse++;else{x.recompute++;x.keys.push(k)}
 }return coords;
}
function comparePortKeys(before,after){
 check(stable(Object.keys(before.portKeys).sort())===stable(Object.keys(after.portKeys).sort()),'identified source call ports changed');
 return Object.keys(before.portKeys).filter(k=>before.portKeys[k]!==after.portKeys[k]).sort();
}
const modes={},timings={};
for(const facet of ['limit','png_multiplier','comment']){
 const o=overlay(source,baseline.g,facet);const order=facet==='png_multiplier'?['incremental','full']:['full','incremental'];
 const r={};
 for(const mode of order){
  const start=performance.now();
  checkPins(snapshot()); // include current live source pin reads/validation in both
  const x=parseStage(o.texts,mode==='incremental'?baseline.p.map:null);
  const t=performance.now();
  const sameGuard=x.keys.guardKey===baseline.keys.guardKey,sameLocal=x.keys.localKey===baseline.keys.localKey;
  const guard=mode==='incremental'&&sameGuard?guard0:nativeGuard(x.q,rows.wh);
  const local=mode==='incremental'&&sameLocal?local0:nativeLocal(x.q,rows.png);
  const prefix=mode==='full'?nativeCombo(x.q,rows.png):null;
  const nextDeps=deps(x.q,guard.table,local.table,x.keys),imp=impact(bdeps,nextDeps);
  // Reuse baseline observation only where the complete selected semantic result
  // depends on the same qualified guard/local values; rebind source provenance.
  let combined={};for(const r of rows.png){
   const k=keyPNG(r);
   combined[k]=mode==='incremental'&&stable(bdeps[k].combined)===stable(nextDeps[k].combined)?combo0.table[k]:combine(guard.table[keyWH(r)],local.table[k])
  }
  if(prefix)check(digest(prefix.table)===digest(combined),'full composition differs');
  // This independent cheap oracle checks every resulting row even for reused
  // observer, so counts are dependency/evidence reuse not claimed avoided work.
  check(digest(composed(guard.table,local.table))===digest(combined),'incremental composition differs exact values');
  const changed=comparePortKeys(baseline.keys,x.keys);
  const raw=boundary(x.q,x.keys,x.g);const affected={guardCalls:changed.filter(id=>x.g.ports.find(p=>p.id===id)?.symbol==='checkImageSize'),constantReads:changed.filter(id=>x.g.ports.find(p=>p.id===id)?.kind==='constant-read'),
   localPrefixChanged:!sameLocal};
  r[mode]={boundary:raw,graph:serialGraph(x.g),impact:imp,affected,sourceParse:{parsedFiles:x.p.parsed,reusedFiles:x.p.reused},sameSemanticGuard:sameGuard,sameSemanticLocal:sameLocal,
   qualifiedNativeRows:{guard:mode==='incremental'&&sameGuard?0:guard.rows,local:mode==='incremental'&&sameLocal?0:local.rows,combined:prefix?.rows||0},
   guardEvidence:pure(guard),localEvidence:pure(local),combinedNative:prefix?pure(prefix):null,guardTable:guard.table,localTable:local.table,combinedTable:combined,combinedDigest:digest(combined)};
  timings[facet+'_'+mode]={totalMs:performance.now()-start,parseGraphAndLowerMs:x.ms,nativeAndComposeMs:performance.now()-t,parsed:x.p.parsed,reused:x.p.reused};
 }
 check(r.full.combinedDigest===r.incremental.combinedDigest&&digest(r.full.guardTable)===digest(r.incremental.guardTable)&&digest(r.full.localTable)===digest(r.incremental.localTable),'full/incremental mismatch');
 modes[facet]={privateSourceChange:o.change,full:r.full,incremental:r.incremental};
}
const controls={};
for(const f of ['unknown_alias','unknown_control']){
 const o=overlay(source,baseline.g,f),p=parseAll(o.texts,baseline.p.map),g=graph(p);
 try{qualify(g);throw Error('unexpected accepted source')}
 catch(e){check(e.message!=='unexpected accepted source','unsupported source falsely accepted');controls[f]={reason:e.message,unknownDependencies:g.unknown,ports:serialGraph(g).ports}}
}
const semantic={schema:'SBS.TSIncrementalImpact.1',sourcePins:pins,fixture:rows,baseline:{boundary:bboundary,graph:serialGraph(baseline.g),nativeEvidence:{guard:pure(guard0),local:pure(local0),combined:pure(combo0)},guardTable:guard0.table,localTable:local0.table,combinedTable:combo0.table},
 cases:modes,controls,scope:'actual source whole-image-size guard and PNG entrance guard only; local data length observation not allocated typed array; actual full async rejection and later app allocation/IO/compression unresolved; other discovered calls only post-argument-evaluation guarded cut, constant read downstream unknown',
 timingScope:'per edited scope on same process; both re-read/verify source snapshot pins and source AST graph (incremental parse cache unchanged file text), full reexecutes both native stages and actual combined prefix, incremental only semantic source boundary changed, combines exact cached relation values; baseline qualification and independent Python generic evidence acceptance outside timings'};
const i=process.argv.indexOf('--timings');if(i>=0)fs.writeFileSync(process.argv[i+1],JSON.stringify(timings,null,2));
console.log(JSON.stringify(semantic,null,2));

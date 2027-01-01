/* Fixed Paint source; narrow AST/effect summary and independent tree relation oracle.
   No native/React app build, no network, no repository writes. */
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const repo=path.join(process.env.HOME,'lab/paint'),rev='6f740969ae0c6188e6845a9d62995f7890981669';
const tsPath=path.join(repo,'node_modules/typescript/lib/typescript.js');
const sha=v=>createHash('sha256').update(v).digest('hex');
assert.equal(sha(readFileSync(tsPath)),'569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39');
const ts=createRequire(import.meta.url)(tsPath);assert.equal(ts.version,'6.0.3');
const K=ts.SyntaxKind;
const pins={
 'src/editor/layer-reorder.ts':'1038f2d4eee06287fe65708f7d67c9e45d643083c2ca7b7d97a3219d0d9193c4',
 'src/editor/layers.ts':'fac7fc6aef92dbdbac8e8f57c5ec7524f636bb5a18d91423afe42529483f57e8',
 'src/editor/store.ts':'00e96c599dcd84ba3ba0f34f85a516306db498e28513557b60ba09aaa1581622',
 'src/ui/useLayerDrag.ts':'a299cf9b38fdeb2094c0e3d49dd8a04dd257b53bffb6b2fc22978d8141e4ed4b',
 'src/editor/document.ts':'318638ae763424c9700b0b75c45a12dfb4b8572ab6707c312da2ccbb763c3b98'
};
const sources={},bindings={};
for(const [file,pin] of Object.entries(pins)){
 const b=execFileSync('git',['--no-replace-objects','-C',repo,'show',rev+':'+file],
 {env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0'}});
 assert.equal(sha(b),pin);sources[file]=b.toString('utf8');
 bindings[file]={sha256:pin,liveSame:sha(readFileSync(path.join(repo,file)))===pin};
}
function parse(s,file='f.ts'){
 const f=ts.createSourceFile(file,s,ts.ScriptTarget.ES2022,true);
 assert.equal(f.parseDiagnostics.length,0);return f;
}
const lr=parse(sources['src/editor/layer-reorder.ts']),ls=parse(sources['src/editor/layers.ts']),
 store=parse(sources['src/editor/store.ts']),drag=parse(sources['src/ui/useLayerDrag.ts']);
function children(n){const a=[];ts.forEachChild(n,c=>{a.push(c);});return a;}
function nodes(n,p){const a=[];const v=x=>{if(p(x))a.push(x);ts.forEachChild(x,v);};v(n);return a;}
function named(root,name,kind){const a=nodes(root,x=>kind(x)&&x.name&&x.name.getText()===name);assert.equal(a.length,1,name);return a[0];}
function sig(n){
 const leaf=ts.isIdentifier(n)||ts.isStringLiteral(n)||ts.isNumericLiteral(n)?n.text:null;
 return [n.kind,leaf,children(n).map(sig)];
}
function equalStmt(n,code){const f=parse(code);assert.equal(f.statements.length,1);assert.deepEqual(sig(n),sig(f.statements[0]),code);}
function equalExpr(n,code){const f=parse('const marker = '+code+';');assert.deepEqual(sig(n),sig(f.statements[0].declarationList.declarations[0].initializer),code);}
function line(n){const f=n.getSourceFile();return [f.getLineAndCharacterOfPosition(n.getStart(f)).line+1,f.getLineAndCharacterOfPosition(n.end).line+1]}
function stamp(n){return {lines:line(n),sha256:sha(n.getText())}}
function mutationSites(n){
 // Direct assignment/update tokens and recognized mutating method calls. The standard
 // array semantics/fresh-receiver proof is a separate explicit contract.
 const assignments=nodes(n,x=>ts.isBinaryExpression(x)&&x.operatorToken.kind>=K.FirstAssignment&&x.operatorToken.kind<=K.LastAssignment)
  .map(x=>x.left.getText());
 const updates=nodes(n,x=>(ts.isPrefixUnaryExpression(x)||ts.isPostfixUnaryExpression(x))&&[K.PlusPlusToken,K.MinusMinusToken].includes(x.operator))
  .map(x=>x.operand.getText());
 const methods=nodes(n,x=>ts.isCallExpression(x)&&ts.isPropertyAccessExpression(x.expression)&&['push','splice','sort','pop','shift','unshift','reverse','set','delete','clear','fill','copyWithin'].includes(x.expression.name.text))
  .map(x=>x.expression.getText());
 return {assignments,updates,methods};
}
const dep=named(lr,'depthOf',ts.isFunctionDeclaration),prep=named(lr,'prepareLayerDrag',ts.isFunctionDeclaration),
 dest=named(lr,'layerDropDestination',ts.isFunctionDeclaration),reord=named(lr,'reorderLayers',ts.isFunctionDeclaration),
 sel=named(ls,'selectedRoots',ts.isFunctionDeclaration),find=named(ls,'findLayer',ts.isFunctionDeclaration),valid=named(ls,'checkLayerTree',ts.isFunctionDeclaration);
equalStmt(dep.body.statements[0],"return layer.kind === 'group' ? 1 + Math.max(0, ...layer.children.map(depthOf)) : 0;");
const p=prep.body.statements;assert.equal(p.length,5);
equalStmt(p[0],'const items = selectedRoots(layers, ids);');
equalExpr(p[1].expression,'!items.length || items.some(item => item.layer.locked || item.parents.some(parent => parent.locked))');
assert.ok(ts.isThrowStatement(p[1].thenStatement.statements[0]));
equalStmt(p[2],'const first = items[0];');
equalExpr(p[3].expression,'items.some(item => item.clipped !== first.clipped || (item.clipped && item.stack !== first.stack))');
assert.ok(ts.isThrowStatement(p[3].thenStatement.statements[0]));
equalExpr(p[4].expression,'({ layers, items, ids: new Set(items.map(item => item.layer.id)), clipped: first.clipped, depth: Math.max(...items.map(item => depthOf(item.layer))) })'.slice(1,-1));
const ss=sel.body.statements;assert.equal(ss.length,5);
equalStmt(ss[0],'const selected = new Set(ids);');
const sv=named(sel,'visit',ts.isFunctionDeclaration);
const sf=sv.body.statements[0];assert.ok(ts.isForOfStatement(sf));
equalExpr(sf.expression,'stack.entries()');
const sb=sf.statement.statements[0];
equalExpr(sb.expression,'selected.has(layer.id)');
equalStmt(sb.thenStatement.statements[0],'result.push({ layer, stack, index, parents, clipped });');
equalExpr(sb.elseStatement.expression,"layer.kind !== 'adjustment'");
equalStmt(sb.elseStatement.thenStatement.statements[0],'const trail = [...parents, layer];');
equalStmt(sb.elseStatement.thenStatement.statements[1],'if (layer.clipped) visit(layer.clipped, trail, true);');
equalStmt(sb.elseStatement.thenStatement.statements[2],"if (layer.kind === 'group') visit(layer.children, trail);");
equalStmt(ss[3],'visit(layers, []);');equalStmt(ss[4],'return result;');
const fs=find.body.statements;assert.equal(fs.length,5);
equalStmt(fs[0],'if (!id) return null;');
equalStmt(fs[1],'const index = stack.findIndex(layer => layer.id === id);');
equalStmt(fs[2],'if (index >= 0) return { layer: stack[index], stack, index, parents, clipped: false };');
const fb=fs[3].statement.statements;
equalStmt(fb[0],"if (layer.kind === 'adjustment') continue;");
equalStmt(fb[1],'const clip = layer.clipped?.findIndex(item => item.id === id) ?? -1;');
equalStmt(fb[2],'if (clip >= 0) return { layer: layer.clipped![clip], stack: layer.clipped!, index: clip, parents: [...parents, layer], clipped: true };');
equalStmt(fb[3],"if (layer.kind === 'group') { const found = findLayer(layer.children, id, [...parents, layer]); if (found) return found; }");
equalStmt(fs[4],'return null;');
const d=dest.body.statements;assert.equal(d.length,6);
equalStmt(d[0],"if (!drop.targetId) return drag.clipped ? null : { ownerId: null, stack: drag.layers, index: drop.position === 'below' ? 0 : drag.layers.length };");
equalStmt(d[1],'const target = findLayer(drag.layers, drop.targetId);');
equalStmt(d[2],'if (!target || drag.ids.has(target.layer.id) || target.parents.some(parent => drag.ids.has(parent.id) || parent.locked)) return null;');
equalExpr(d[3].expression,"drop.position === 'inside'");
equalStmt(d[3].thenStatement.statements[0],"if (target.layer.kind !== 'group' || drag.clipped || target.layer.locked || target.parents.length + 1 + drag.depth > MAX_LAYER_DEPTH) return null;");
equalStmt(d[3].thenStatement.statements[1],'return { ownerId: target.layer.id, stack: target.layer.children, index: target.layer.children.length };');
equalStmt(d[4],'if (drag.clipped !== target.clipped || (drag.clipped && target.stack !== drag.items[0].stack) || (!drag.clipped && target.parents.length + drag.depth > MAX_LAYER_DEPTH)) return null;');
equalStmt(d[5],"return { ownerId: target.parents.at(-1)?.id ?? null, stack: target.stack, index: target.index + (drop.position === 'above' ? 1 : 0) };");
const r=reord.body.statements;assert.equal(r.length,7);
equalStmt(r[0],'const destination = layerDropDestination(drag, drop);');
equalStmt(r[1],'if (!destination) return drag.layers;');
equalStmt(r[2],'const owner = destination.ownerId;');
equalStmt(r[3],'const insertAt = destination.stack.slice(0, destination.index).filter(layer => !drag.ids.has(layer.id)).length;');
equalStmt(r[4],'const incoming = drag.items.map(item => item.layer);');
const rw=r[5],rs=rw.body.statements;assert.equal(rs.length,4);
equalStmt(rs[0],'const unchanged = stack.length;');
equalStmt(rs[1],`const next = stack.filter(layer => !drag.ids.has(layer.id)).map(layer => {
 if (layer.kind === 'adjustment') return layer;
 const clips = layer.clipped && rewrite(layer.clipped, layer.id, true) as AdjustmentLayer[];
 if (layer.kind === 'group') {
  const children = rewrite(layer.children, layer.id);
  if (children !== layer.children || clips !== layer.clipped) return { ...layer, children, clipped: clips };
 } else if (clips !== layer.clipped) return { ...layer, clipped: clips };
 return layer;
});`);
equalStmt(rs[2],'if (ownerId === owner && clipped === drag.clipped) next.splice(insertAt, 0, ...incoming);');
equalStmt(rs[3],'return next.length === unchanged && next.every((layer, index) => layer === stack[index]) ? stack : next;');
equalStmt(r[6],'return rewrite(drag.layers, null);');
assert.deepEqual(mutationSites(reord),{assignments:[],updates:[],methods:['next.splice']});
assert.deepEqual(mutationSites(sel),{assignments:[],updates:[],methods:['result.push']});
assert.deepEqual(mutationSites(prep),{assignments:[],updates:[],methods:[]});
const vv=valid.body.statements;assert.equal(vv.length,4);
equalExpr(vv[0].expression,'depth > MAX_LAYER_DEPTH');assert.ok(ts.isThrowStatement(vv[0].thenStatement));
equalStmt(vv[1],"const count = stack.reduce((total, layer) => total + 1 + (layer.kind === 'adjustment' ? 0 : layer.clipped?.length ?? 0) + (layer.kind === 'group' ? checkLayerTree(layer.children, depth + 1) : 0), 0);");
equalExpr(vv[2].expression,'count > MAX_LAYERS');assert.ok(ts.isThrowStatement(vv[2].thenStatement));
equalStmt(vv[3],'return count;');
const finish=named(drag,'finish',ts.isFunctionDeclaration),f=finish.body.statements;
const sameRoot=f.findIndex(x=>x.getText()==='if (before.doc.layers !== pointer.drag.layers) return;');
assert.ok(sameRoot>=0);
equalStmt(f[sameRoot],'if (before.doc.layers !== pointer.drag.layers) return;');
equalStmt(f[sameRoot+1],'const layers = reorderLayers(pointer.drag, pointer.drop);');
equalStmt(f[sameRoot+2],'if (layers === before.doc.layers) return;');
equalStmt(f[sameRoot+3].tryBlock.statements[0],"editor.edit('移动图层顺序', doc => ({ ...doc, layers }));");
const edit=named(store,'edit',ts.isMethodDeclaration),cp=named(store,'commitPreview',ts.isMethodDeclaration),
 commit=named(store,'commit',ts.isMethodDeclaration),publish=named(store,'publish',ts.isMethodDeclaration);
const ex=edit.body.statements;equalStmt(ex[0],'this.commitPreview();');
equalStmt(ex[1],'const next = update(this.state.doc);');
equalStmt(ex[2],'if (next.layers !== this.state.doc.layers) checkLayerTree(next.layers);');
equalStmt(ex[3],'if (next.plans !== this.state.doc.plans && next.plans) checkPlans(next.layers, next.plans);');
equalStmt(ex.at(-1),'this.commit(next, label, primary, undefined, valid.length || !primary ? valid : [primary]);');
const pc=cp.body.statements;assert.equal(pc.length,4);
equalStmt(pc[0],'if (!this.preview) return;');equalStmt(pc[1],'const { doc, label } = this.preview;');
equalStmt(pc[2],'this.preview = null;');equalStmt(pc[3],'this.commit(doc, label, this.state.selectedId);');
const co=commit.body.statements;equalStmt(co[0],'if (doc === this.state.doc && !change) return;');
equalStmt(co[6],'this.state = next;');equalStmt(co.at(-1),'this.publish();');
equalStmt(publish.body.statements.at(-1),'this.listeners.forEach(listener => listener());');
const ast={sourceFunctions:Object.fromEntries([dep,prep,dest,reord,sel,find,valid,finish,edit,cp,commit,publish].map(n=>[n.name.getText(),stamp(n)])),
 ownership:{prepare:{directMutations:mutationSites(prep),reads:['selectedRoots','locked','parent locks','clip stack identity','group height'],writesInput:[],returns:['same root ref','selected antichain refs','exact root IDs','clip kind','max group height']},
 selectedRoots:{directMutations:mutationSites(sel),fresh:'result=[]',noRecursionUnderSelected:true},
 rewrite:{directMutations:mutationSites(reord),fresh:'next=standard filter.map result',writesInput:[],sharedRefs:['incoming selected roots','unmodified layers']},
 destination:{required:'same snapshot + authentic preparation; surviving owner, target guard, stack kind, depth residual',ordinaryDepthBound:'h+H_M<=MAX_LAYER_DEPTH',clipped:'same stack'},
 downstream:{freshnessCheck:'root array reference only',validation:'depth and count only; no ID uniqueness/lock validation',prefix:'commitPreview before update/validation'}},
 domainContracts:['finite acyclic typed layer tree with unique nonempty IDs, proper ordinary/group-child and adjustment-only clip stacks',
 'plain dense arrays and data records; built-in array/Set semantics, no accessor/proxy/monkey patch/reentry/throws in these primitive operations',
 'same immutable logical capture and unmodified LayerDrag fields; only opaque nonstructural payload retained by reference',
 'caller validates original depth/count; selected roots/ancestor locks as source policy, no inferred stronger descendant lock semantics',
 'store fixture uses explicit standard data/pure updater/no reentry; no native rendering or durable storage']};

// Execute actual frozen TS under local explicit mocks.
function moduleOf(file,deps){
 const z=ts.transpileModule(sources[file],{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(z.diagnostics.filter(x=>x.category===ts.DiagnosticCategory.Error).length,0);
 const m={exports:{}};new Function('require','module','exports',z.outputText)(s=>{assert.ok(s in deps,'unknown import '+s);return deps[s]},m,m.exports);return m.exports;
}
let nextId=0;
const docMock={newId:()=>('fixture-id-'+(++nextId)),blankDocument:()=>({id:'fixture-doc',projectId:'fixture-project',name:'fixture',frame:{x:0,y:0,width:2,height:2},layers:[]})};
const la=moduleOf('src/editor/layers.ts',{'./document':docMock});
const re=moduleOf('src/editor/layer-reorder.ts',{'./layers':la});
const st=moduleOf('src/editor/store.ts',{'./document':docMock,'./layers':la,'./mask':{clipMask(){throw Error('uncovered mask')}},
 './plans':{checkPlans(){throw Error('uncovered plans')}}});
assert.equal(la.MAX_LAYER_DEPTH,12);assert.equal(la.MAX_LAYERS,256);
const L=la.MAX_LAYER_DEPTH;
const base=(id,locked=false)=>({id,name:id,visible:true,locked,opacity:1});
const leaf=(id,locked=false)=>({...base(id,locked),kind:'adjustment',effect:{},mask:null,feather:0});
const group=(id,children=[],clipped=[],locked=false)=>({...base(id,locked),kind:'group',isolation:'isolate',children,clipped});
const text=(id,clipped=[],locked=false)=>({...base(id,locked),kind:'text',origin:{x:0,y:0},turn:0,style:{content:'fixture'},clipped});
const key=(owner,clip)=>JSON.stringify([owner,clip]);
function describe(root){
 const loc=new Map(),stacks=new Map(),order=[];
 function visit(arr,owner,parents,clip=false){
  const k=key(owner,clip);assert.ok(!stacks.has(k),'duplicate owner/stack');
  stacks.set(k,arr.map(x=>x.id));arr.forEach((layer,index)=>{
   assert.ok(!loc.has(layer.id),'duplicate fixture id');loc.set(layer.id,{layer,index,k,parents,clip,owner,arr});order.push(layer.id);
   if(layer.kind!=='adjustment'){
    if(layer.clipped)visit(layer.clipped,layer.id,[...parents,layer.id],true);
    if(layer.kind==='group')visit(layer.children,layer.id,[...parents,layer.id]);
   }
  });
 }visit(root,null,[]);return {loc,stacks,order};
}
function H(layer){return layer.kind==='group'?1+Math.max(0,...layer.children.map(H)):0;}
function HH(root,removed=new Set()){return Math.max(0,...root.filter(x=>!removed.has(x.id)).map(x=>x.kind==='group'?1+HH(x.children,removed):0));}
function selectedOracle(info,ids){
 const chosen=new Set(ids);
 // Traverse order and choose nodes with no selected proper ancestor; not a copy of rewrite traversal.
 return info.order.filter(id=>chosen.has(id)&&!info.loc.get(id).parents.some(a=>chosen.has(a))).map(id=>info.loc.get(id));
}
function model(info,selection,drop){
 const m=selectedOracle(info,selection);
 if(!m.length||m.some(x=>x.layer.locked||x.parents.some(a=>info.loc.get(a).layer.locked)))return {prepared:false};
 const clip=m[0].clip;
 if(m.some(x=>x.clip!==clip||clip&&x.k!==m[0].k))return {prepared:false};
 const ids=new Set(m.map(x=>x.layer.id)),height=Math.max(...m.map(x=>H(x.layer)));
 const t=info.loc.get(drop.targetId);let k,i,h;
 if(drop.targetId==null){if(clip)return {prepared:true,allowed:false};k=key(null,false);i=drop.position==='below'?0:info.stacks.get(k).length;h=0;}
 else {
  if(!t||ids.has(drop.targetId)||t.parents.some(a=>ids.has(a)||info.loc.get(a).layer.locked))return {prepared:true,allowed:false};
  if(drop.position==='inside'){
   if(t.layer.kind!=='group'||clip||t.layer.locked)return {prepared:true,allowed:false};
   k=key(t.layer.id,false);i=info.stacks.get(k).length;h=t.parents.length+1;
  }else{
   if(clip!==t.clip||clip&&m[0].k!==t.k)return {prepared:true,allowed:false};
   k=t.k;i=t.index+(drop.position==='above'?1:0);h=t.parents.length;
  }
 }
 if(!clip&&h+height>L)return {prepared:true,allowed:false};
 // Independent owner-stack word transformation; no recursive source clone algorithm.
 const expected=new Map([...info.stacks].map(([q,a])=>[q,a.filter(id=>!ids.has(id))]));
 const at=info.stacks.get(k).slice(0,i).filter(id=>!ids.has(id)).length;
 expected.get(k).splice(at,0,...m.map(x=>x.layer.id));
 return {prepared:true,allowed:true,m,ids,height,clip,h,expected,k,at};
}
const sortedMap=m=>[...m].sort(([a],[b])=>a.localeCompare(b));
let tests=0,prepared=0,allowed=0,rejectedPrepare=0,rejectedDrop=0,ordinary=0,clipCases=0,noChange=0;
function test(root,ids,drop){
 const original=JSON.stringify(root),info=describe(root),res=model(info,ids,drop);
 let actual;try{actual=re.prepareLayerDrag(root,ids);}catch(e){assert.ok(!res.prepared,e.message);tests++;rejectedPrepare++;return;}
 assert.ok(res.prepared);prepared++;const dd=re.layerDropDestination(actual,drop);
 assert.equal(!!dd,res.allowed);assert.equal(actual.layers,root);
 if(!dd){assert.equal(re.reorderLayers(actual,drop),root);rejectedDrop++;tests++;return;}
 allowed++;res.clip?clipCases++:ordinary++;
 assert.deepEqual(actual.items.map(x=>x.layer.id),res.m.map(x=>x.layer.id));
 assert.deepEqual([...actual.ids],[...res.ids]);assert.equal(actual.depth,res.height);
 assert.equal(dd.stack,res.k===key(null,false)?root:info.loc.get(JSON.parse(res.k)[0]).layer[res.clip?'clipped':'children']);
 const out=re.reorderLayers(actual,drop),desc=describe(out);
 assert.deepEqual(sortedMap(desc.stacks),sortedMap(res.expected));
 assert.deepEqual([...desc.loc.keys()].sort(),[...info.loc.keys()].sort());
 assert.equal(la.checkLayerTree(out),info.loc.size);
 assert.equal(HH(out),res.clip?HH(root):Math.max(HH(root,res.ids),res.h+res.height),'exact depth residual');
 for(const x of res.m)assert.equal(desc.loc.get(x.layer.id).layer,x.layer,'moved root ref preserved');
 assert.equal(JSON.stringify(root),original,'input mutated');
 if(out===root)noChange++;
 tests++;
}
const fixtures=[
 [leaf('a'),leaf('b'),leaf('c')],
 [group('g',[leaf('a'),group('h',[leaf('b')])],[leaf('c1'),leaf('c2')]),leaf('d')],
 [group('g',[leaf('a'),leaf('b',true)],[],true),group('h',[leaf('c')]),leaf('d')],
 [text('t',[leaf('c1'),leaf('c2')]),text('u',[leaf('c3'),leaf('c4')]),leaf('a')],
 [group('g',[leaf('a'),group('h',[leaf('b')]),leaf('c')],[leaf('x'),leaf('y')]),group('z',[]),leaf('d')]
];
for(const root of fixtures){
 const ids=describe(root).order, selections=ids.map(x=>[x]);
 for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++)selections.push([ids[i],ids[j]]);
 selections.push([],['missing'],ids,[ids[0],ids[0]],['missing',ids[0]]);
 for(const s of selections)for(const targetId of [...ids,null,'missing'])for(const position of ['above','below','inside'])test(root,s,{targetId,position});
}
function chain(prefix,n){let out=group(prefix+(n-1),[]);for(let j=n-2;j>=0;j--)out=group(prefix+j,[out]);return out;}
const boundRoot=[group('move',[]),chain('target',12)];
assert.equal(HH(boundRoot),12);assert.equal(la.checkLayerTree(boundRoot),13);
for(const t of ['target9','target10','target11',null])for(const pos of ['above','below','inside'])test(boundRoot,['move'],{targetId:t,position:pos});
const maxRoot=Array.from({length:256},(_,i)=>leaf('N'+i));test(maxRoot,['N0','N255'],{targetId:'N127',position:'above'});
// Uniform context lower bound: every pair of height classes is distinguishable
// by a concrete valid destination-depth context under the real source guard.
let heightPairContexts=0;
for(let lo=0;lo<L;lo++)for(let hi=lo+1;hi<=L;hi++){
 const h=L-lo,targetId='T'+(h-1);
 function guardAt(Hm){
  const source=Hm===0?leaf('M0'):chain('M',Hm), root=[source,chain('T',h)];
  assert.ok(HH(root)<=L);la.checkLayerTree(root);
  const drag=re.prepareLayerDrag(root,['M0']);assert.equal(drag.depth,Hm);
  return !!re.layerDropDestination(drag,{targetId,position:'inside'});
 }
 assert.equal(guardAt(lo),true);assert.equal(guardAt(hi),false);heightPairContexts++;
}
assert.equal(heightPairContexts,78);
let staleGuardCertificateRejected=false;
const virtualSource=sources['src/editor/layer-reorder.ts'].replace('target.parents.length + 1 + drag.depth > MAX_LAYER_DEPTH','target.parents.length + 1 > MAX_LAYER_DEPTH');
assert.notEqual(virtualSource,sources['src/editor/layer-reorder.ts']);
try{
 const virtualDest=named(parse(virtualSource),'layerDropDestination',ts.isFunctionDeclaration);
 equalStmt(virtualDest.body.statements[3].thenStatement.statements[0],"if (target.layer.kind !== 'group' || drag.clipped || target.layer.locked || target.parents.length + 1 + drag.depth > MAX_LAYER_DEPTH) return null;");
}catch{staleGuardCertificateRejected=true;}
assert.ok(staleGuardCertificateRejected);
// Three explicit countermodels to tempting unauthenticated/under-specified interfaces.
const authentic=re.prepareLayerDrag(boundRoot,['move']),deepDrop={targetId:'target11',position:'inside'};
assert.equal(authentic.depth,1);assert.equal(re.layerDropDestination(authentic,deepDrop),null);
const forged={...authentic,depth:0},badDepth=re.reorderLayers(forged,deepDrop);
assert.equal(HH(badDepth),13);assert.throws(()=>la.checkLayerTree(badDepth),/嵌套过深/);
const stale=[leaf('a'),leaf('b')],staleDrag=re.prepareLayerDrag(stale,['a']);stale[0].locked=true;
assert.equal(staleDrag.layers,stale);assert.throws(()=>re.prepareLayerDrag(stale,['a']),/解锁/);
const staleResult=re.reorderLayers(staleDrag,{targetId:'b',position:'above'});
assert.deepEqual(staleResult.map(x=>x.id),['b','a']);assert.equal(la.checkLayerTree(staleResult),2);
const dup=[leaf('a'),group('g'),group('g')],dupDrag=re.prepareLayerDrag(dup,['a']);
assert.equal(la.checkLayerTree(dup),3);const dupOut=re.reorderLayers(dupDrag,{targetId:'g',position:'inside'});
assert.equal(la.checkLayerTree(dupOut),4);assert.equal(dupOut[0].children[0],dupOut[1].children[0]);
// Actual EditorStore prefix test. Only constructor newId/blankDocument stubs, no plans/mask/native calls.
function storeFixture(preview){
 const ed=new st.EditorStore();ed.replace({...docMock.blankDocument(),layers:[leaf('a'),leaf('b')]},true,'a');
 const events=[];ed.subscribe(()=>{const s=ed.getSnapshot();events.push({version:s.version,previewing:s.previewing,undoLabel:s.undoLabel??null,name:s.doc.layers[0]?.name});});
 if(preview)ed.previewLayer('a','preview-edit',l=>({...l,name:'previewed'}));
 const before=ed.getSnapshot();events.length=0;
 assert.throws(()=>ed.edit('invalid-depth',d=>({...d,layers:badDepth})),/嵌套过深/);
 const after=ed.getSnapshot();assert.equal(after.previewing,false);assert.equal(after.doc.layers.length,2);
 assert.equal(after.version,before.version+(preview?1:0));assert.equal(events.length,preview?1:0);
 assert.equal(after.doc.layers[0].name,preview?'previewed':'a');
 return {before:{version:before.version,previewing:before.previewing},after:{version:after.version,previewing:after.previewing,
  undoLabel:after.undoLabel??null,firstLayerName:after.doc.layers[0].name},publishedDuringFailedEdit:events};
}
const noPreview=storeFixture(false),withPreview=storeFixture(true);
// Successful real reorder + store publication in admitted no-preview data scope.
const ed=new st.EditorStore(),rr=[leaf('a'),group('g',[leaf('b')]),leaf('c')];
ed.replace({...docMock.blankDocument(),layers:rr},true,'a');const v0=ed.getSnapshot().version;
let published=0;ed.subscribe(()=>published++);
const dd=re.prepareLayerDrag(rr,['a']), moved=re.reorderLayers(dd,{targetId:'g',position:'inside'});
ed.edit('move',d=>({...d,layers:moved}));
assert.equal(ed.getSnapshot().doc.layers,moved);assert.equal(ed.getSnapshot().version,v0+1);assert.equal(published,1);
// Reentry counterexample: actual synchronous store listener may change the root
// after UI's root-reference check but before the captured reorder is applied.
const reentrant=new st.EditorStore();
reentrant.replace({...docMock.blankDocument(),layers:[leaf('a'),leaf('b')]},true,'a');
reentrant.previewLayer('b','preview-edit',l=>({...l,name:'previewed-b'}));
const capturedRoot=reentrant.getSnapshot().doc.layers, rd=re.prepareLayerDrag(capturedRoot,['a']);
assert.equal(reentrant.getSnapshot().doc.layers,rd.layers); // same precheck as finish
const capturedMove=re.reorderLayers(rd,{targetId:'b',position:'above'});
const sequence=[];let injected=false;
reentrant.subscribe(()=>{
 const s=reentrant.getSnapshot();sequence.push({version:s.version,ids:s.doc.layers.map(x=>x.id),previewing:s.previewing});
 if(!injected&&!s.previewing){injected=true;reentrant.edit('intervening-add',d=>({...d,layers:[...d.layers,leaf('c')]}));}
});
reentrant.edit('captured-move',d=>({...d,layers:capturedMove}));
assert.ok(injected);assert.deepEqual(sequence.map(x=>x.ids),[['a','b'],['a','b','c'],['b','a']]);
assert.equal(la.checkLayerTree(reentrant.getSnapshot().doc.layers),2);
const reentryWitness={preRootReferencePassed:true,subscribedCallbackReentered:true,publishedStates:sequence,interveningLayerCAbsentAfterCapturedMove:true};
// A postcommit listener failure also cannot be interpreted as a precommit validation failure.
const throwing=new st.EditorStore();throwing.replace({...docMock.blankDocument(),layers:[leaf('a'),leaf('b')]},true,'a');
const t0=throwing.getSnapshot().version,tm=re.reorderLayers(re.prepareLayerDrag(throwing.getSnapshot().doc.layers,['a']),{targetId:'b',position:'above'});
throwing.subscribe(()=>{throw Error('FIXTURE_LISTENER_FAILURE');});
assert.throws(()=>throwing.edit('move-throws-after-commit',d=>({...d,layers:tm})),/FIXTURE_LISTENER_FAILURE/);
assert.equal(throwing.getSnapshot().doc.layers,tm);assert.equal(throwing.getSnapshot().version,t0+1);
const listenerFailure={terminal:'FIXTURE_LISTENER_FAILURE',versionBefore:t0,versionAfter:throwing.getSnapshot().version,committedOrder:tm.map(x=>x.id)};
console.log(JSON.stringify({revision:rev,sourceBindings:bindings,tsSha:sha(readFileSync(tsPath)),ast,
 finiteOracle:{fixtures:fixtures.length,tests,prepared,allowed,rejectedPrepare,rejectedDrop,ordinary,clipCases,noChange,depthBoundaryCases:12,countBoundaryCase:1,heightPairContexts,staleGuardCertificateRejected},
 boundaryWitnesses:{forgedHeight:{originalHeight:12,preparedHeight:authentic.depth,forgedHeight:forged.depth,resultHeight:HH(badDepth),downstream:'checkLayerTree rejects'},
 staleCapability:{sameRoot:true,selectedNowLocked:true,freshPrepareRejects:true,resultOrder:staleResult.map(x=>x.id),checkLayerTree:'accepts'},
 duplicateOwner:{initialCount:3,outputCount:4,sameMovedRefInsertedTwice:true,treeValidator:'accepts both malformed input and output'},
 failedEditPrefix:{noPreview,withPreview},reentryAfterFreshnessCheck:reentryWitness,listenerThrowsAfterCommit:listenerFailure,successfulStoreCommit:{newVersion:v0+1,published,selectedId:ed.getSnapshot().selectedId}},
 scope:'conditional real source structural identities and local execution on explicit data fixtures; no production root immutability/unique ID global proof, React or native persistence claim'},null,2));

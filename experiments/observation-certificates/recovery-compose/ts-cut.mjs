import fs from 'node:fs';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const req=createRequire(import.meta.url),root='/Users/g4i/lab/rhythm';
const pins=JSON.parse(fs.readFileSync(new URL('./pins.json',import.meta.url),'utf8'));
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const need=(x,m)=>{if(!x)throw Error(m)};
function read(p,k){const s=fs.readFileSync(p,'utf8');need(sha(s)===pins[k],k+' drift');return s}
const tf=root+'/node_modules/typescript/lib/typescript.js';need(sha(fs.readFileSync(tf))===pins.typescript,'parser pin');
const ts=req(tf),raw=read(root+'/src/project/persistence.ts','persistence'),store=read(root+'/src/project/storage.ts','storage');
function parse(s,name){const f=ts.createSourceFile(name,s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);need(f.parseDiagnostics.length===0,'parse');return f}
function tok(s){const sc=ts.createScanner(ts.ScriptTarget.Latest,true,ts.LanguageVariant.Standard,s);let a=[];for(let k=sc.scan();k!==ts.SyntaxKind.EndOfFileToken;k=sc.scan())a.push([k,sc.getTokenText()]);return JSON.stringify(a)}
const eq=(a,b,m)=>need(tok(a)===tok(b),m);
function walk(n,f){f(n);ts.forEachChild(n,z=>walk(z,f))}
function anchor(sf,n){return {kind:ts.SyntaxKind[n.kind],line:sf.getLineAndCharacterOfPosition(n.getStart(sf)).line+1,start:n.getStart(sf),end:n.end,sha256:sha(n.getText(sf))}}
function variable(f,n){const a=f.statements.filter(s=>ts.isVariableStatement(s)&&s.declarationList.declarations.some(d=>d.name.getText(f)===n));need(a.length===1,n);return a[0]}
function fun(f,n){const a=f.statements.filter(s=>ts.isFunctionDeclaration(s)&&s.name?.text===n);need(a.length===1,n);return a[0]}
function source(s,facet){
 const f=parse(s,'persistence.ts'),c=f.statements.find(n=>ts.isClassDeclaration(n)&&n.name.text==='ProjectPersistence');need(c,'class');
 const method=n=>{let a=c.members.filter(z=>z.name?.getText(f)===n);need(a.length===1,n);return a[0]};
 const names=['publish','reset','suspend','update','schedule','needsRecovery','recover','persist','run','safe','flush','saveTo'];
 const m={};
 for(const k of names){const n=method(k);const effects=[];walk(n.body,x=>{
  let kind=null;
  if(ts.isAwaitExpression(x))kind='await';
  if(ts.isReturnStatement(x))kind='return';
  if(ts.isBinaryExpression(x)&&x.operatorToken.kind>=ts.SyntaxKind.FirstAssignment&&x.operatorToken.kind<=ts.SyntaxKind.LastAssignment&&x.left.getText(f).startsWith('this.'))kind='owner_write';
  if(ts.isPostfixUnaryExpression(x)&&x.operand.getText(f).startsWith('this.'))kind='owner_increment';
  if(ts.isIfStatement(x))kind='guard';
  if(kind)effects.push({kind,anchor:anchor(f,x),text:x.getText(f)});
 });m[k]={source_sha256:sha(n.getText(f)),semantic_key:sha(tok(n.body.getText(f))),effects}}
 eq(method('safe').body.getText(f),'{ return (this.file !== null && !this.dirty) || this.recoveryVersion === this.version; }','safe source');
 eq(method('needsRecovery').body.getText(f),'{ return this.recoveryVersion !== version || this.recoveryFile !== this.file || this.recoveryDirty !== dirty; }','recovery needs');
 eq(method('recover').body.getText(f),'{ const file = this.file; await this.io.recover({ project, file, dirty }); this.recoveryVersion = version; this.recoveryFile = file; this.recoveryDirty = dirty; }','recovery ack order');
 eq(method('flush').body.getText(f),'{ if (!this.project) return true; while (true) { this.cancelTimer(); if (this.running) await this.running; const version = this.version; if (this.needsRecovery() || (this.file && this.dirty)) await this.run(); if (this.version === version) return this.safe(); } }','flush shape');
 eq(method('run').body.getText(f),'{ if (this.running) return this.running; this.pendingSince = null; const version = this.version; this.running = this.persist(path).finally(() => { this.running = null; if (this.version !== version) this.schedule(); }); return this.running; }','run serialization');
 eq(method('saveTo').body.getText(f),'{ this.savingAs = true; this.cancelTimer(); try { if (this.running) await this.running; return await this.run(path); } finally { this.savingAs = false; if (this.dirty && this.file) this.schedule(); } }','explicit save shape');
 let p=method('persist').body.getText(f);
 const template="{ const project = this.project; if (!project) return false; const version = this.version; const dirty = this.fileVersion !== version; const target = path ?? this.file?.path; this.publish('saving'); let recoveryError: string | undefined; let fileError: string | undefined; let wroteFile = false; if (this.needsRecovery(version, dirty)) { try { await this.recover(project, version, dirty); } catch (error) { recoveryError = reason(error); } } if (target && (path !== undefined || dirty)) { try { const expected = this.file?.path === target ? this.file.revision : undefined; this.file = await this.io.write(target, project, expected); this.fileVersion = version; wroteFile = true; } catch (error) { fileError = reason(error); if (path === undefined && fileError.startsWith('原项目文件已在外部更改或移动')) this.file = null; } } const stillDirty = this.fileVersion !== version; if ("+(facet==='no_second'?'false':'this.needsRecovery(version, stillDirty)')+") { try { await this.recover(project, version, stillDirty); recoveryError = undefined; } catch (error) { recoveryError = reason(error); } } if (fileError || recoveryError) this.publish('error', fileError ?? recoveryError); else if (this.version !== version) this.publish('pending'); else this.publish(this.file && !this.dirty ? 'saved' : 'draft'); return path !== undefined ? wroteFile : this.safe(); }";
 eq(p,template,'persist full source effect shape');
 const code=f.statements.filter(n=>!ts.isImportDeclaration(n)).map(n=>n.getText(f)).join('\n');
 return {code,manifest:{facet,source_sha256:sha(s),methods:m}};
}
const second='if (this.needsRecovery(version, stillDirty))';
need(raw.split(second).length===2,'unique second guard');
const actual=source(raw,'actual'),mut=source(raw.replace(second,'if (false)'),'no_second');
const f=parse(store,'storage.ts'),enc=variable(f,'encoder'),med=variable(f,'encodedMaterials'),encode=fun(f,'encodeProject'),path=fun(f,'pathHeader'),write=fun(f,'writeDocument'),wp=fun(f,'writeProjectFile'),recovery=fun(f,'saveRecovery');
eq(write.body.getText(f),"{ const headers: Record<string, string> = { 'x-rhythm-path': pathHeader(path) }; if (expected !== undefined) headers['x-rhythm-revision'] = expected; return invoke<ProjectFile>('write_document', bytes, { headers }); }",'native forward shape');
eq(wp.body.getText(f),'{ return writeDocument(path, encodeProject(project), expected); }','writeProjectFile forwarding');
const recoveryPorts=[];walk(recovery.body,n=>{
 let text=n.getText(f);
 if(ts.isCallExpression(n)&&(text.startsWith('materialKeys.set(')||text.startsWith('store.getKey(')||text.startsWith('store.delete(')||text.startsWith('store.put(')||text.startsWith('db.transaction(')))recoveryPorts.push({text,anchor:anchor(f,n)});
 if(ts.isBinaryExpression(n)&&n.left.getText(f).startsWith('transaction.on'))recoveryPorts.push({text,anchor:anchor(f,n)});
});
for(const t of ['materialKeys.set(material, key)','store.getKey(key)','store.put(materials[index], key)','store.put(record, recoveryKey)'])need(recoveryPorts.some(x=>tok(x.text)===tok(t)),'recovery port '+t);
need(recoveryPorts.find(x=>x.text.startsWith('materialKeys.set')).anchor.start<recoveryPorts.find(x=>x.text.startsWith('db.transaction')).anchor.start,'cache before transaction');
const storageCode=[enc,med,encode,path,write,wp].map(n=>n.getText(f)).join('\n');
function trans(s){return ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText}
const CH='原项目文件已在外部更改或移动，请另存为项目文件';
const P='/synthetic/target',N='/synthetic/new';
const project=v=>({version:1,score:{tag:v},materials:[],conversation:[],codexSession:{id:'synthetic'},sourceReferences:[]});
const jcopy=x=>JSON.parse(JSON.stringify(x));
function plans(){
 let rr=[];
 for(const dirty of [false,true])for(const mode of ['flush','saveTo'])for(const r1 of ['ok','before','after'])for(const r2 of ['ok','before','after'])for(const w of ['ok','before','after','conflict','post_conflict'])
  rr.push({type:'grid',dirty,mode,rec:[r1,r2],write:[w],updates:[]});
 // Explicit cross-boundary probes and finite coalescing bursts. No real user data.
 rr.push({type:'retry-lost-ack',dirty:true,mode:'retry',rec:['ok','ok','ok'],write:['after','ok'],updates:[]});
 for(let u=0;u<=4;u++)rr.push({type:'coalescing-'+u,dirty:true,mode:'flush',rec:[],write:[],burst:u,updates:[]});
 rr.push({type:'metadata-stale',dirty:true,mode:'flush',rec:['ok','before'],write:['ok'],updates:[]});
 rr.push({type:'external-file-same-token',dirty:true,mode:'flush',rec:['ok','ok'],write:['ok'],updates:[],externalAfter:'file'});
 rr.push({type:'external-recovery',dirty:true,mode:'flush',rec:['ok','ok'],write:['ok'],updates:[],externalAfter:'recovery'});
 rr.push({type:'race-gap',dirty:true,mode:'flush',rec:['ok','ok'],write:['race'],updates:[]});
 rr.push({type:'race-control',dirty:true,mode:'flush',rec:['ok','ok'],write:['ok'],updates:[]});
 rr.push({type:'reset-overlap',dirty:true,mode:'flush',rec:['ok','ok'],write:['ok'],updates:[],reset:true});
 return rr
}
async function native(comp,p){
 let projectTag=0,revision=0,rec=null,saver=null,rc=0,wc=0,ioCount=0,timer=0,burst=p.burst||0;
 const files={[P]:{tag:p.dirty?'OLD':0,revision:'r0'}},events=[],statuses=[],hidden=[];
 function updateHook(kind){
  ioCount++;
  if(p.reset&&ioCount===1){projectTag=99;saver.reset({project:project(99),file:null,dirty:true});events.push(['reset',99]);return}
  // one edit at the write boundary of each running attempt, up to burst.
  if(kind==='write'&&burst>0){burst--;projectTag++;saver.update(project(projectTag));events.push(['update',projectTag])}
 }
 const recover=async w=>{
  let k=p.rec[rc++]||'ok';events.push(['recover',w.project.score.tag,w.file?.path??null,w.file?.revision??null,w.dirty,k]);
  updateHook('recover');
  if(k==='before')throw Error('recover failure');
  rec={tag:w.project.score.tag,file:w.file?jcopy(w.file):null,dirty:w.dirty};
  if(k==='after')throw Error('recover failure');
 };
 const invoke=async(cmd,bytes,opt)=>{
  need(cmd==='write_document','mock command');const h=opt.headers,where=Buffer.from(h['x-rhythm-path'],'base64').toString('utf8'),ex=h['x-rhythm-revision']??null,tag=JSON.parse(new TextDecoder().decode(bytes)).score.tag;
  const k=p.write[wc++]||'ok';events.push(['write',where,tag,ex,k]);updateHook('write');
  if(k==='conflict'){files[where]={tag:'EXTERNAL',revision:'external'};hidden.push('external-before-check')}
  if(ex!==null&&files[where]?.revision!==ex){hidden.push('expected-reject');throw Error(CH)}
  if(k==='before')throw Error('write failure');
  if(k==='race'){files[where]={tag:'EXTERNAL',revision:'intermediate'};hidden.push('external-between-check-and-persist')}
  const rev='r'+(++revision);files[where]={tag,revision:rev};hidden.push('publish');
  if(k==='post_conflict'){files[where]={tag:'EXTERNAL',revision:'external-after'};hidden.push('external-after-persist');throw Error(CH)}
  if(k==='after')throw Error('write failure');
  return {path:where,revision:rev};
 };
 const ctx={exports:{},Error,TextEncoder,TextDecoder,btoa,Uint8Array,saveRecovery:recover,invoke,setTimeout:()=>++timer,clearTimeout:()=>{},Date:{now:()=>0}};
 vm.runInNewContext(comp.compiled,ctx);
 saver=new ctx.exports.ProjectPersistence(s=>statuses.push({file:s.file?jcopy(s.file):null,dirty:s.dirty,recoverySaved:s.recoverySaved,phase:s.phase,detail:s.detail??null}),{recover,write:ctx.exports.writeProjectFile},650);
 saver.reset({project:project(0),file:{path:P,revision:'r0'},dirty:p.dirty});
 let returns=[];
 if(p.mode==='saveTo')returns.push(await saver.saveTo(N));
 else {returns.push(await saver.flush());if(p.mode==='retry')returns.push(await saver.flush())}
 if(p.externalAfter==='file'){
  const q=saver.location.path;files[q]={tag:'EXTERNAL',revision:files[q].revision};hidden.push('external-same-token-after-ack');
 }
 if(p.externalAfter==='recovery'){rec={tag:'EXTERNAL',file:rec.file,dirty:rec.dirty};hidden.push('external-recovery-overwrite')}
 const state={tag:saver.project?.score.tag??null,version:saver.version,file:saver.file?jcopy(saver.file):null,fileVersion:saver.fileVersion,
  recoveryVersion:saver.recoveryVersion,recoveryFile:saver.recoveryFile?jcopy(saver.recoveryFile):null,recoveryDirty:saver.recoveryDirty,recSameIdentity:saver.recoveryFile===saver.file,dirty:saver.dirty};
 return {plan:p,returns,state,statuses,events,files,rec,hidden};
}
for(const c of [actual,mut])c.compiled=trans(storageCode+'\n'+c.code);
const ps=plans(),rows={actual:[],no_second:[]};
for(const [k,c] of Object.entries({actual,no_second:mut}))for(const p of ps)rows[k].push(await native(c,p));
console.log(JSON.stringify({manifests:{actual:actual.manifest,no_second:mut.manifest,storage:{source:pins.storage,writeDocument:anchor(f,write),writeProjectFile:anchor(f,wp),encodeProject:anchor(f,encode),pathHeader:anchor(f,path),recoveryPorts}},rows},null,2));

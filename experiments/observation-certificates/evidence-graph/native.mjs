import fs from 'node:fs';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const req=createRequire(import.meta.url),base='/Users/g4i/lab/vox/apps/desktop-web/src/';
const pins=JSON.parse(fs.readFileSync(new URL('./pins.json',import.meta.url),'utf8'));
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),need=(x,m)=>{if(!x)throw Error(m)};
const tf='/Users/g4i/lab/paint/node_modules/typescript/lib/typescript.js';need(sha(fs.readFileSync(tf))===pins.typescript,'parser pin');const ts=req(tf);
const paths={scriptText:'studio/scriptText.ts',api:'studio/api.ts',types:'studio/types.ts',useProject:'studio/useProject.ts',workspace:'components/ScriptWorkspace.tsx',conversation:'components/ConversationPanel.tsx'};
const texts=Object.fromEntries(Object.entries(paths).map(([k,p])=>{const v=fs.readFileSync(base+p,'utf8');need(sha(v)===pins[k],k+' drift');return [k,v]}));
function replace(s,a,b){need(s.split(a).length===2,'unique private edit anchor '+a);return s.replace(a,b)}
const variants={
 actual:texts,
 offset_refactor:{...texts,scriptText:replace(texts.scriptText,'extra++;i++;','extra+=1;i++;')},
 offset_drop:{...texts,scriptText:replace(texts.scriptText,'extra++;i++;','i++;')},
 edit_fallback:{...texts,workspace:replace(texts.workspace,'rawSource.current=next+old.slice(cursor);','const candidate=next+old.slice(cursor); rawSource.current=logicalText(candidate)===update.state.doc.toString()?candidate:update.state.doc.toString();')},
 send_no_guard:{...texts,conversation:replace(texts.conversation,"      if(effectiveSelection&&saved.project.draft.text!==textAtSend)throw new Error('selection_changed');\n",'')},
 ui_no_version:{...texts,conversation:replace(texts.conversation,'proposal.baseVersion===snapshot.project.version &&','')}
};
function tok(s){const sc=ts.createScanner(ts.ScriptTarget.Latest,true,ts.LanguageVariant.Standard,s);let a=[];for(let k=sc.scan();k!==ts.SyntaxKind.EndOfFileToken;k=sc.scan())a.push([k,sc.getTokenText()]);return JSON.stringify(a)}
const eq=(a,b,m)=>need(tok(a)===tok(b),m);
function walk(n,f){f(n);ts.forEachChild(n,x=>walk(x,f))}
function anchor(sf,n){return {kind:ts.SyntaxKind[n.kind],line:sf.getLineAndCharacterOfPosition(n.getStart(sf)).line+1,source_sha256:sha(n.getText(sf)),semantic_key:sha(tok(n.getText(sf)))}}
function one(root,p,m){let z=[];walk(root,n=>{if(p(n))z.push(n)});need(z.length===1,m+' '+z.length);return z[0]}
function decl(f,n){return one(f,x=>ts.isFunctionDeclaration(x)&&x.name?.text===n,'fn '+n)}
function vari(f,n){return one(f,x=>ts.isVariableDeclaration(x)&&x.name.getText(f)===n,'var '+n)}
function exportedVar(f,n){let v=vari(f,n);return v.parent.parent}
const transpile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
function qualify(k,t){
 const S=Object.fromEntries(Object.entries(t).map(([n,s])=>{let f=ts.createSourceFile(paths[n],s,ts.ScriptTarget.Latest,true,n==='workspace'||n==='conversation'?ts.ScriptKind.TSX:ts.ScriptKind.TS);need(f.parseDiagnostics.length===0,'parse '+n);return[n,f]}));
 const st=S.scriptText,offset=decl(st,'sourceOffset'),normal=exportedVar(st,'logicalText'),end=decl(st,'insertionEnding');
 eq(normal.getText(st),"export const logicalText = (source:string) => source.replace(/\\r\\n?/g,'\\n');",'normalize');
 eq(end.body.getText(st),"{return source.match(/\\r\\n|\\r|\\n/)?.[0]??'\\n';}",'ending');
 eq(offset.body.getText(st),"{let extra=0;for(let i=0;i<logicalOffset+extra;i++){if(source[i]==='\\r'&&source[i+1]==='\\n'){"+(k==='offset_drop'?'i++;':k==='offset_refactor'?'extra+=1;i++;':'extra++;i++;')+"}}return logicalOffset+extra;}",'offset shape');
 const ws=S.workspace,listen=one(ws,n=>ts.isCallExpression(n)&&n.expression.getText(ws)==='EditorView.updateListener.of','listener').arguments[0];
 need(ts.isArrowFunction(listen)&&ts.isBlock(listen.body)&&listen.body.statements.length===2,'callback shape');
 const ed=listen.body.statements[0],capture=listen.body.statements[1];
 need(ts.isIfStatement(ed)&&ts.isIfStatement(capture),'callback conditions');
 const edExpected="{const old=rawSource.current; const ending=insertionEnding(old); let next='',cursor=0; update.changes.iterChanges((from,to,_newFrom,_newTo,inserted)=>{const start=sourceOffset(old,from),end=sourceOffset(old,to); next+=old.slice(cursor,start)+inserted.toString().replace(/\\n/g,ending);cursor=end;});"+(k==='edit_fallback'?'const candidate=next+old.slice(cursor); rawSource.current=logicalText(candidate)===update.state.doc.toString()?candidate:update.state.doc.toString();':'rawSource.current=next+old.slice(cursor);')+"callbacks.current.onChange(rawSource.current);}";
 eq(ed.expression.getText(ws),'update.docChanged&&!external.current','edit guard');eq(ed.thenStatement.getText(ws),edExpected,'edit branch complete');
 eq(capture.getText(ws),"if(update.selectionSet || update.docChanged){const range=update.state.selection.main;callbacks.current.onSelect(range.empty?null:{from:sourceOffset(rawSource.current,range.from),to:sourceOffset(rawSource.current,range.to)});}",'capture branch');
 const cp=S.conversation,sd=decl(cp,'send'),ui=decl(cp,'proposalIsCurrent'),ty=S.types,same=decl(ty,'sameDocument'),a=S.api,chat=exportedVar(a,'chat');
 const call=one(sd,n=>ts.isCallExpression(n)&&n.expression.getText(cp)==='api.chat','send chat call');
 eq(call.getText(cp),"api.chat(saved,{requestId:id,provider,executable,model,effort,message:user,scope:effectiveSelection?'selection':'script',selection:effectiveSelection,selectedAudio:controller.selectedAudio})",'send forwarding');
 const cap=one(sd,n=>ts.isVariableDeclaration(n)&&n.name.getText(cp)==='effectiveSelection','effective selection');
 const text=one(sd,n=>ts.isVariableDeclaration(n)&&n.name.getText(cp)==='textAtSend','captured text');
 eq(cap.initializer.getText(cp),"scope==='selection'?selection:null",'capture scope');
 eq(text.initializer.getText(cp),'controller.document!.text','capture raw text');
 const sf=one(sd,n=>ts.isVariableDeclaration(n)&&n.name.getText(cp)==='saved','flush result');
 eq(sf.initializer.getText(cp),'await controller.flush()','flush');
 const gates=[];walk(sd,n=>{if(ts.isIfStatement(n)&&n.expression.getText(cp).includes('saved.project.draft.text'))gates.push(n)});
 need(gates.length===(k==='send_no_guard'?0:1),'saved text gate');
 if(gates.length)eq(gates[0].getText(cp),"if(effectiveSelection&&saved.project.draft.text!==textAtSend)throw new Error('selection_changed');",'pin exact text');
 eq(ui.body.getText(cp),'{return proposal.projectId===snapshot.project.id && '+(k==='ui_no_version'?'':'proposal.baseVersion===snapshot.project.version && ')+'sameDocument(proposal.before,document) && sameDocument(proposal.before,snapshot.project.draft);}','UI gate');
 const cinit=vari(a,'chat').initializer;
 eq(cinit.body.getText(a),"invoke<Conversation>('assistant_chat', { request: {path: snapshot.path, projectId: snapshot.project.id, version: snapshot.project.version, ...options,} })",'wire chat');
 const fl=vari(S.useProject,'flush').initializer;
 const pinGuard=one(fl,n=>ts.isIfStatement(n)&&n.expression.getText(S.useProject).includes('latest.current.path!==state.current.path'),'flush project guard');
 const saveCall=one(fl,n=>ts.isCallExpression(n)&&n.expression.getText(S.useProject)==='api.request','flush save');
 const keys={normalize:anchor(st,normal),offset:anchor(st,offset),ending:anchor(st,end),edit_branch:anchor(ws,ed),capture_branch:anchor(ws,capture),send_capture:anchor(cp,cap),send_text:anchor(cp,text),send_flush:anchor(cp,sf),send_pin:gates.length?anchor(cp,gates[0]):{semantic_key:'ABSENT'},send_forward:anchor(cp,call),send_body:anchor(cp,sd),api_chat:anchor(a,chat),same_document:anchor(ty,same),ui_current:anchor(cp,ui),flush_guard:anchor(S.useProject,pinGuard),flush_save:anchor(S.useProject,saveCall)};
 return {keys,script:transpile([normal,offset,end].map(n=>n.getText(st)).join('\n')),
  edit:transpile('exports.listener='+listen.getText(ws)+';'),
  send:transpile(sd.getText(cp)+'\nexports.send=send;'),
  chat:transpile(chat.getText(a)),ui:transpile(same.getText(ty)+'\n'+ui.getText(cp)+'\nexports.current=proposalIsCurrent;')};
}
const cores=Object.fromEntries(Object.entries(variants).map(([k,t])=>[k,qualify(k,t)]));
function script(c){let x={exports:{}};vm.runInNewContext(c.script,x);return x.exports}
function rawWords(n){let r=[''];for(let i=0;i<n;i++){let next=[];for(let w of r.filter(x=>[...x].length===i))for(let a of ['A','\r','\n','😀'])next.push(w+a);r.push(...next)}return r}
const mapInputs=[...rawWords(3),"A\r\nB"];
function expectedDoc(old,changes,norm){let s=norm(old),out='',at=0;for(let [a,b,x] of changes){out+=s.slice(at,a)+x;at=b}return out+s.slice(at)}
const editInputs=[
 {id:'merge-delete',raw:'\rX\n',changes:[[1,2,'']],sel:[0,2]},
 {id:'merge-untouched-CRLF',raw:'A\r\nB\rX\nC',changes:[[4,5,'']],sel:[0,6]},
 {id:'crlf-only',raw:'A\r\nB',changes:[[2,3,'Z\nQ']],sel:[1,4]},
 {id:'lf-only',raw:'A\nB',changes:[[2,3,'Q']],sel:[1,3]},
 {id:'cr-only',raw:'A\rB',changes:[[2,3,'Q\n']],sel:[0,3]},
 {id:'emoji',raw:'A😀\r\nB',changes:[[1,3,'Z']],sel:[1,3]},
 {id:'multi',raw:'A\r\nB\r\nC',changes:[[0,1,'Q'],[4,5,'Z']],sel:[1,4]},
 {id:'insert-merge',raw:'A\r\nB\rX\nC',changes:[[4,5,'\n']],sel:[0,7]},
 {id:'empty',raw:'',changes:[[0,0,'A\n']],sel:[0,2]},
 {id:'select-only',raw:'A\r\nB',changes:[],sel:[2,3]}
];
const sendInputs=[
 {id:'same-selection',raw:'A\r\nB',saved:'A\r\nB',scope:'selection',selection:{from:3,to:4}},
 {id:'changed-selection',raw:'A\r\nB',saved:'A\r\nC',scope:'selection',selection:{from:3,to:4}},
 {id:'script-change',raw:'A',saved:'B',scope:'script',selection:{from:0,to:1}},
 {id:'no-selection',raw:'A',saved:'B',scope:'selection',selection:null}
];
const uiInputs=[
 {id:'same',before:{text:'A',options:{a:1,b:2}},local:{options:{b:2,a:1},text:'A'},saved:{text:'A',options:{a:1,b:2}},pv:1,sv:1,pid:'p',sid:'p'},
 {id:'version',before:{text:'A'},local:{text:'A'},saved:{text:'A'},pv:1,sv:2,pid:'p',sid:'p'},
 {id:'text',before:{text:'A'},local:{text:'B'},saved:{text:'A'},pv:1,sv:1,pid:'p',sid:'p'},
 {id:'id',before:{text:'A'},local:{text:'A'},saved:{text:'A'},pv:1,sv:1,pid:'p',sid:'q'}
];
function edit(c,p){
 const s=script(c),logical=expectedDoc(p.raw,p.changes,s.logicalText),rec={changes:[],selections:[]};
 need(p.sel[1]<=logical.length,'fixture selection '+p.id);
 const ctx={exports:{},...s,rawSource:{current:p.raw},external:{current:false},callbacks:{current:{onChange:x=>rec.changes.push(x),onSelect:x=>rec.selections.push(x)}}};
 vm.runInNewContext(c.edit,ctx);
 const update={docChanged:p.changes.length>0,selectionSet:true,changes:{iterChanges:f=>p.changes.forEach(([a,b,z])=>f(a,b,0,0,{toString:()=>z}))},state:{doc:{toString:()=>logical},selection:{main:{from:p.sel[0],to:p.sel[1],empty:p.sel[0]===p.sel[1]}}}};
 ctx.exports.listener(update);
 return {...rec,rawAfter:ctx.rawSource.current,editorLogical:logical,normalizedAfter:s.logicalText(ctx.rawSource.current)};
}
async function send(c,p){
 const rec={requests:[],errors:[]},ctx={exports:{},Error,canSend:true,pending:{current:null},crypto:{randomUUID:()=> 'synthetic-id'},message:'synthetic',scope:p.scope,selection:p.selection,provider:'synthetic-provider',executable:null,model:'synthetic-model',effort:'none',mounted:{current:true},controller:{document:{text:p.raw},selectedAudio:null,flush:async()=>({path:'/synthetic',project:{id:'p',version:7,draft:{text:p.saved}}})},
 setRequest:()=>{},setMessage:()=>{},setTools:()=>{},setPhase:()=>{},setChatError:e=>{if(e)rec.errors.push(e)},onActive:()=>{},setHistory:()=>{},invoke:async(cmd,args)=>{rec.requests.push({cmd,args});return {}},api:null};
 vm.runInNewContext(c.chat,ctx);ctx.api={chat:ctx.exports.chat,reason:e=>e.message};vm.runInNewContext(c.send,ctx);await ctx.exports.send();return rec;
}
function ui(c,p){const ctx={exports:{}};vm.runInNewContext(c.ui,ctx);return ctx.exports.current({before:p.before,baseVersion:p.pv,projectId:p.pid},{project:{id:p.sid,version:p.sv,draft:p.saved}},p.local)}
const rows={};
for(const [k,c] of Object.entries(cores)){
 const s=script(c);
 rows[k]={maps:mapInputs.map(raw=>({raw,logical:s.logicalText(raw),offsets:Array.from({length:s.logicalText(raw).length+1},(_,i)=>s.sourceOffset(raw,i))})),edits:editInputs.map(p=>({input:p,output:edit(c,p)})),sends:[],ui:uiInputs.map(p=>({input:p,output:ui(c,p)}))};
 for(const p of sendInputs)rows[k].sends.push({input:p,output:await send(c,p)});
}
console.log(JSON.stringify({sourceFragments:Object.fromEntries(Object.entries(cores).map(([k,v])=>[k,v.keys])),rows},null,2));

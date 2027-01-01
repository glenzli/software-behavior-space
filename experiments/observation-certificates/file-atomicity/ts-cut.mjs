import fs from 'node:fs';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const req=createRequire(import.meta.url),root='/Users/g4i/lab/paint';
const pin=JSON.parse(fs.readFileSync(new URL('./pins.json',import.meta.url),'utf8'));
const tsfile=root+'/node_modules/typescript/lib/typescript.js';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const need=(x,m)=>{if(!x)throw Error(m)};
need(sha(fs.readFileSync(tsfile))===pin.typescript,'TS parser drift');
const ts=req(tsfile),raw=fs.readFileSync(root+'/src/editor/file-stream.ts','utf8');
need(sha(raw)===pin.ts,'actual TS source drift');
const C=4*1024*1024;
function tokens(s){const q=ts.createScanner(ts.ScriptTarget.Latest,true,ts.LanguageVariant.Standard,s),r=[];for(let k=q.scan();k!==ts.SyntaxKind.EndOfFileToken;k=q.scan())r.push([k,q.getTokenText()]);return JSON.stringify(r)}
function eq(a,b,msg){need(tokens(a)===tokens(b),msg)}
function parse(s,facet){
 const sf=ts.createSourceFile('file-stream.ts',s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
 need(sf.parseDiagnostics.length===0,'TS parse diagnostics');
 const fn=n=>{let a=sf.statements.filter(z=>ts.isFunctionDeclaration(z)&&z.name?.text===n);need(a.length===1,'function '+n);return a[0]};
 const a=fn('appendFileChunks'),w=fn('writeFileStream'),p=fn('filePacket'),c=fn('cancelFileStream');
 const v=sf.statements.filter(z=>ts.isVariableStatement(z)&&z.declarationList.declarations[0]?.name?.getText(sf)==='fileChunkBytes');
 need(v.length===1,'chunk scalar');
 eq(v[0].getText(sf),'export const fileChunkBytes = 4 * 1024 * 1024;','chunk bound changed');
 const ab=a.body.statements,wb=w.body.statements;
 need(ab.length===2&&ts.isVariableStatement(ab[0])&&ts.isForStatement(ab[1]),'append cut shape');
 eq(ab[0].getText(sf),'const packet = filePacket(ticket);','packet setup');
 eq(ab[1].initializer.getText(sf),'let offset = 0','loop init');
 eq(ab[1].condition.getText(sf),'offset < blob.size','loop guard');
 eq(ab[1].incrementor.getText(sf),'offset += fileChunkBytes','loop step');
 need(ts.isBlock(ab[1].statement)&&ab[1].statement.statements.length===1,'append call body');
 const st=ab[1].statement.statements[0];need(ts.isExpressionStatement(st)&&ts.isAwaitExpression(st.expression),'append await');
 eq(st.getText(sf),'await invoke(command, await packet(blob.slice(offset, offset + fileChunkBytes)));','packet/transport order');
 need(wb.length===1&&ts.isTryStatement(wb[0])&&!wb[0].finallyBlock,'try catch shape');
 const tr=wb[0].tryBlock.statements,ca=wb[0].catchClause.block.statements;
 need(tr.length===2&&ca.length===(facet==='no_cancel'?1:2),'try catch arity');
 eq(tr[0].getText(sf),"await appendFileChunks(ticket, blob, 'append_file_stream');",'driver append');
 eq(tr[1].getText(sf),"await invoke('finish_file_stream', { id: ticket.id });",'driver finish');
 if(facet!=='no_cancel')eq(ca[0].getText(sf),'await cancelFileStream(ticket).catch(() => undefined);','cleanup/catch policy');
 eq(wb[0].catchClause.variableDeclaration.getText(sf),'error','error identity');
 eq(ca.at(-1).getText(sf),'throw error;','original error propagation');
 eq(c.body.getText(sf),"{ return invoke('cancel_file_stream', { id: ticket.id }); }",'cancel exact effect');
 eq(p.body.getText(sf),'{ const header = new DataView(new ArrayBuffer(4)); header.setUint32(0, ticket.id, true); return (chunk: BlobPart) => new Blob([header.buffer, chunk]).arrayBuffer(); }','packet exact effect');
 function anchor(n){return {kind:ts.SyntaxKind[n.kind],line:sf.getLineAndCharacterOfPosition(n.getStart(sf)).line+1,sha256:sha(n.getText(sf)),start:n.getStart(sf),end:n.end}}
 const code=[v[0],a,w,c].map(z=>z.getText(sf)).join('\n');
 const core=ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 const helper=ts.transpileModule(p.getText(sf)+'\nexports.packet=filePacket;',{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 return {core,helper,manifest:{facet,source:sha(s),chunkBytes:C,appendKey:sha(tokens(a.body.getText(sf))),driverKey:sha(tokens(w.body.getText(sf))),cancelKey:sha(tokens(c.body.getText(sf))),packetKey:sha(tokens(p.body.getText(sf))),
  reads:['ticket.id','blob.size','offset','blob.slice','fileChunkBytes'],writes:['local packet closure','local offset'],calls:['filePacket','Blob.slice','packet','invoke(append)','invoke(finish)','invoke(cancel if catch)'],exit:['normal only after finish resolves','on rejection throw same error after settled cleanup attempt'+(facet==='no_cancel'?' (no cleanup)':'')],anchors:[v[0],ab[0],ab[1],st,...tr,...ca,c,p].map(anchor),unknown:['real task scheduling','native transport resolution/loss','Blob allocation failure','sync throw by external cancel','never-settled Promise','actual filesystem effects']}};
}
const cleanup='    await cancelFileStream(ticket).catch(() => undefined);\n';
need(raw.split(cleanup).length===2,'unique cleanup source line');
const actual=parse(raw,'actual'),mut=parse(raw.replace(cleanup,''),'no_cancel');
let rejected=false;try{parse(raw.replace('offset += fileChunkBytes','offset += 1'),'actual')}catch{rejected=true}
need(rejected,'unexpected loop increment admitted');
const bufctx={exports:{},ArrayBuffer,DataView,Blob};
vm.runInNewContext(actual.helper,bufctx);
const b=await bufctx.exports.packet({id:0x01020304})(new Uint8Array([9,17]));
need(JSON.stringify(Array.from(new Uint8Array(b)))===JSON.stringify([4,3,2,1,9,17]),'actual small packet mismatch');
// Mock transport has independently specified settled Promise effect schedules.
// No real file, Tauri, Blob data beyond six-byte helper test or system IO.
function sizeOf(n){return n===0?0:(n-1)*C+7}
function requests(){
 const r=[];
 for(let n=0;n<=3;n++){
  for(const finish of ['ok','before','sync_err','publish_unknown_old','publish_unknown_new','after_publish']){
   for(const cancel of ['ok','before','after'])r.push({n,appendAt:-1,appendKind:'none',finish,cancel})
  }
  for(let j=0;j<n;j++)for(const appendKind of ['packet','before','partial','after'])for(const cancel of ['ok','before','after'])
   r.push({n,appendAt:j,appendKind,finish:'ok',cancel})
 }
 return r
}
async function native(c,plan){
 let pending=true,target='OLD',logical=0,physical=0,error=null,attempts=[],next=0;
 const marker=new Error('planned'),other=new Error('cancel');
 const filePacket=()=>async chunk=>{
  if(plan.appendAt===chunk.index&&plan.appendKind==='packet'){attempts.push('packet_err:'+chunk.index);throw marker}
  attempts.push('packet:'+chunk.index);return chunk;
 };
 const invoke=async(cmd,arg)=>{
  if(cmd==='append_file_stream'){
   const j=next++;attempts.push('append:'+j);
   const kind=plan.appendAt===j?plan.appendKind:'none';
   if(kind==='before')throw marker;
   if(kind==='partial'){physical+=1;throw marker}
   logical+=arg.size;physical+=arg.size;
   if(kind==='after')throw marker;
   return;
  }
  if(cmd==='finish_file_stream'){
   attempts.push('finish');const k=plan.finish;
   if(k==='before')throw marker;
   pending=false;
   if(!logical||k==='sync_err'||k==='publish_unknown_old')throw marker;
   target='NEW';
   if(k==='publish_unknown_new'||k==='after_publish')throw marker;
   return;
  }
  if(cmd==='cancel_file_stream'){
   attempts.push('cancel');
   if(plan.cancel==='before')throw other;
   pending=false;
   if(plan.cancel==='after')throw other;
   return;
  }
  throw Error('unqualified mock command');
 };
 const context={exports:{},filePacket,invoke};
 vm.runInNewContext(c.core,context);
 const sz=sizeOf(plan.n),blob={size:sz,slice(a,z){need(a%C===0&&z===a+C,'slice bounds');return {index:a/C,size:Math.min(z,sz)-a}}};
 try{await context.exports.writeFileStream({id:7},blob)}catch(e){need(e===marker,'wrong error propagation');error='original'}
 return {pending,target,logical,physical,error,attempts};
}
function oracle(plan,cleanup){
 const n=plan.n,j=plan.appendAt,sz=sizeOf(n),as=[],last=j<0?n:j+1;
 let logical=0,physical=0,pending=true,target='OLD',failed=false;
 for(let i=0;i<last;i++){
  const count=i===n-1?7:C;
  if(i===j&&plan.appendKind==='packet'){as.push('packet_err:'+i);failed=true;break}
  as.push('packet:'+i,'append:'+i);
  if(i===j&&plan.appendKind==='before'){failed=true;break}
  if(i===j&&plan.appendKind==='partial'){physical++;failed=true;break}
  logical+=count;physical+=count;
  if(i===j&&plan.appendKind==='after'){failed=true;break}
 }
 if(!failed){
  as.push('finish');
  if(plan.finish==='before')failed=true;
  else{
   pending=false;
   if(sz===0||['sync_err','publish_unknown_old'].includes(plan.finish))failed=true;
   else{target='NEW';failed=plan.finish!=='ok'}
  }
 }
 if(failed&&cleanup){as.push('cancel');if(plan.cancel!=='before')pending=false}
 return {pending,target,logical,physical,error:failed?'original':null,attempts:as};
}
const plans=requests(),rows={actual:[],no_cancel:[]};
for(const [k,c] of Object.entries({actual,no_cancel:mut}))for(const p of plans){
 const n=await native(c,p),o=oracle(p,k==='actual');
 need(JSON.stringify(n)===JSON.stringify(o),'source/mock vs independent oracle '+JSON.stringify({p,n,o}));
 rows[k].push({plan:p,...n});
}
const counts={};
for(const [k,rr] of Object.entries(rows)){counts[k]={rows:rr.length,failed:rr.filter(x=>x.error).length,
 failedPending:rr.filter(x=>x.error&&x.pending).length,failedTargetNew:rr.filter(x=>x.error&&x.target==='NEW').length,
 failedDirty:rr.filter(x=>x.error&&x.pending&&x.logical!==x.physical).length,
 originalError:rr.filter(x=>x.error==='original').length}}
console.log(JSON.stringify({manifests:{actual:actual.manifest,no_cancel:mut.manifest},smallActualPacket:Array.from(new Uint8Array(b)),unsupportedLoopChangeRejected:rejected,counts,rows},null,2));

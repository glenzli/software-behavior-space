/** Tiny scoped independent AST interpreter and original-source VM harness.
 * DO NOT run while exclusive local work is active without parent permission.
 * No app import, UI, IO, real typed arrays or image allocation. */
import vm from 'node:vm';
import {ts,check,digest,sha} from './frontend.mjs';
export const dims=[-1,0,0.5,1,2,100,1024,4095,4096,4097,7812,7999,8000,8001,8191,8192,8193];
export function fixture(){
 const wh=dims.flatMap(width=>dims.map(height=>({width,height})));
 const png=wh.flatMap(({width,height})=>[...new Set([0,1,Math.max(0,Math.floor(width*height*3)),Math.max(0,Math.floor(width*height*4)),Math.max(0,Math.floor(width*height*4))+1])].sort((a,b)=>a-b).map(length=>({width,height,length})));
 return {wh,png};
}
export function expr(ir,row){
 const [op,...args]=ir;
 const x=i=>expr(args[i],row);
 switch(op){
 case 'literal-number':return args[0];
 case 'read':check(Object.hasOwn(row,args[0])&&typeof row[args[0]]==='number','typed numeric observation');return row[args[0]];
 case 'not':return !x(0);case 'and':return x(0)&&x(1);case 'or':return x(0)||x(1);
 case 'Number.isInteger':return Number.isInteger(x(0));case 'mul':return x(0)*x(1);case 'add':return x(0)+x(1);case 'sub':return x(0)-x(1);
 case 'lt':return x(0)<x(1);case 'gt':return x(0)>x(1);case 'le':return x(0)<=x(1);case 'ge':return x(0)>=x(1);case 'eq':return x(0)===x(1);case 'neq':return x(0)!==x(1);
 default:throw Error('unqualified IR op '+op);
 }
}
export const evaluate=(rule,row)=>expr(rule.test,row)?rule.terminal:['RETURN'];
export const combine=(g,l)=>g[0]!=='RETURN'?['SHARED_GUARD',g[1]]:l[0]!=='RETURN'?['LOCAL_GUARD',l[1]]:['REACH_UNKNOWN_ALLOCATION_BOUNDARY'];
export const keyWH=r=>JSON.stringify([r.width,r.height]);
export const keyPNG=r=>JSON.stringify([r.width,r.height,r.length]);
const constValues=q=>Object.fromEntries(Object.entries(q.constants).map(([k,v])=>[k,v.value]));
export function guardModel(q,rows){return Object.fromEntries(rows.map(r=>[keyWH(r),evaluate(q.guard.rule,{...r,...constValues(q)})]))}
export function localModel(q,rows){return Object.fromEntries(rows.map(r=>[keyPNG(r),evaluate(q.png.localRule,r)]))}
function tsGuardSource(q){
 const decl=Object.entries(q.constants).map(([k,n])=>'const '+n.source.text+';').join('\n');
 return decl+'\n'+q.guard.source.text.replace(/^export\s+/, '');
}
function vmCompile(source){
 const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},reportDiagnostics:true});
 check(!compiled.diagnostics?.length,'isolated TS diagnostic '+compiled.diagnostics?.map(x=>ts.flattenDiagnosticMessageText(x.messageText,' ')).join(';'));
 const sandbox=Object.create(null);vm.createContext(sandbox);vm.runInContext(compiled.outputText,sandbox,{timeout:1000});
 return {sandbox,generatedTsSha256:sha(source),generatedJsSha256:sha(compiled.outputText)};
}
function observe(fn,args){try{fn(...args);return ['RETURN']}catch(e){check(e.name==='Error','unqualified native exception');return ['THROW',e.message]}}
function exact(a,b,label){check(digest(a)===digest(b),label)}
export function nativeGuard(q,rows){
 const s=vmCompile(tsGuardSource(q)+'\nglobalThis.run = checkImageSize;');let table={};
 for(const r of rows)table[keyWH(r)]=observe(s.sandbox.run,[r.width,r.height]);
 exact(table,guardModel(q,rows),'guard AST interpreter/native source disagreement');
 return {table,rows:rows.length,generatedTsSha256:s.generatedTsSha256,generatedJsSha256:s.generatedJsSha256,streamSha256:digest(table)};
}
export function nativeLocal(q,rows){
 const s=vmCompile('function local(width:number,height:number,rgba:{length:number}) {\n'+q.png.source.text+'\n}\nglobalThis.run=local;');let table={};
 for(const r of rows)table[keyPNG(r)]=observe(s.sandbox.run,[r.width,r.height,Object.freeze({length:r.length})]);
 exact(table,localModel(q,rows),'local AST interpreter/native source disagreement');
 return {table,rows:rows.length,generatedTsSha256:s.generatedTsSha256,generatedJsSha256:s.generatedJsSha256,streamSha256:digest(table)};
}
export function nativeCombo(q,rows){
 // Diagnostic phase tag records which actual source statement throws. No later
 // original allocation/compression/await is executed. In real async caller
 // such a throw rejects its Promise, not synchronous external caller throw.
 const s=vmCompile(tsGuardSource(q)+'\nfunction prefix(width:number,height:number,rgba:{length:number}) { let phase="SHARED_GUARD"; try {\n'+q.png.call.text+';\nphase="LOCAL_GUARD";\n'+q.png.source.text+'\nreturn ["REACH_UNKNOWN_ALLOCATION_BOUNDARY"]; } catch(e){ return [phase,e.message]; } }\nglobalThis.run=prefix;');
 let table={};for(const r of rows)table[keyPNG(r)]=Array.from(s.sandbox.run(r.width,r.height,Object.freeze({length:r.length})));
 const gm=guardModel(q,fixture().wh),lm=localModel(q,rows);
 exact(table,Object.fromEntries(rows.map(r=>[keyPNG(r),combine(gm[keyWH(r)],lm[keyPNG(r)])])),'actual combined source prefix vs neutral IR');
 return {table,rows:rows.length,generatedTsSha256:s.generatedTsSha256,generatedJsSha256:s.generatedJsSha256,streamSha256:digest(table)};
}

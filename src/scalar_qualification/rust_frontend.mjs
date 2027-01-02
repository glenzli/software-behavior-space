// Closed source grammar, not a general Rust parser or compiler AST extractor.
// Independent stable rustc acceptance is a second required condition. Never
// infer an original source expression or binding from MIR, never run the fn.
import {readFileSync,readSync,openSync,closeSync,lstatSync,realpathSync,readdirSync,mkdtempSync,rmdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join,basename} from 'node:path';
import {homedir} from 'node:os';
import {createHash} from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
const sysrootRelativeToHome='.rustup/toolchains/1.96.0-aarch64-apple-darwin';
const root=join(homedir(),sysrootRelativeToHome);
export const RUSTC_PATH=join(root,'bin/rustc');
const PIN_SHA='41353a1b6c0712ddb603846a342efeccfe80f060a5bfacffe0e4fcfbc4bd369e';
const pinURL=new URL('./rust_toolchain_pin.json',import.meta.url);
const target='aarch64-apple-darwin';
const argvTemplate=['--crate-name','sbs_scalar_probe','--crate-type','lib','--edition=2024','--target',target,'--sysroot','<resolved-toolchain-root>','-C','opt-level=0','-C','overflow-checks=yes','--error-format=json','--emit=mir=-','-'];
const argv=argvTemplate.map(x=>x==='<resolved-toolchain-root>'?root:x);
const env={PATH:'/usr/bin:/bin',LANG:'C',LC_ALL:'C',HOME:'/var/empty',MACOSX_DEPLOYMENT_TARGET:'14.0'};
class OpenSyntax extends Error{}
const admit=(ok,reason)=>{if(!ok)throw new OpenSyntax(reason);};
const forbidden=new Set(('as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while abstract become box do final gen macro override priv try typeof unsized virtual yield union i32 bool _ __proto__ prototype constructor').split(' '));
const name=s=>typeof s==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(s)&&!forbidden.has(s);
function inspectGrammar(raw,entry){
 admit(Buffer.isBuffer(raw)&&0<raw.length&&raw.length<=8192&&Buffer.from(raw.toString('ascii'),'ascii').equals(raw),'RUST_SCALAR_SOURCE_ENCODING');
 const source=raw.toString('ascii'),tokens=[];
 function anchor(start,end){admit(Number.isInteger(start)&&Number.isInteger(end)&&0<=start&&start<end&&end<=raw.length,'RUST_SCALAR_ANCHOR');return {start,end,sha256:hash(raw.subarray(start,end))};}
 // Consume the whole lexical source. No comments, directives/attributes,
 // strings, Unicode aliases, macros, casts, suffix ambiguity or raw identifiers.
 const lex=/[ \t\n]+|[A-Za-z_][A-Za-z0-9_]*|[0-9][A-Za-z0-9_]*|->|&&|\|\||==|!=|<=|>=|[+\-<>!=:;,(){}]/y;
 let cursor=0;
 while(cursor<source.length){lex.lastIndex=cursor;const m=lex.exec(source);admit(m&&m.index===cursor&&m[0].length>0,'RUST_SCALAR_SOURCE_TOKENS');cursor=lex.lastIndex;if(!/^[ \t\n]+$/.test(m[0])){admit(tokens.length<512,'RUST_SCALAR_TOKEN_BUDGET');tokens.push({text:m[0],anchor:anchor(m.index,cursor)});}}
 let pos=0,budget=512;
 const peek=()=>tokens[pos]?.text;
 function take(text=null,reason='RUST_SCALAR_GRAMMAR'){const t=tokens[pos++];admit(t&&(text===null||t.text===text),reason);return t;}
 function span(first,last){return anchor(first.anchor.start,last.anchor.end);}
 const binders=[],uses=[],groups=[],env=new Map();
 function identifier(){const t=take();admit(name(t.text),'RUST_SCALAR_IDENTIFIER');return t;}
 function hint(){const t=take();admit(t.text==='i32'||t.text==='bool','RUST_SCALAR_EXPLICIT_TYPE');return t.text==='i32'?'int':'bool';}
 function bind(t,kind,h){admit(!env.has(t.text),'RUST_SCALAR_FRESH_BINDER');const b={name:t.text,type:h,kind,anchor:t.anchor};env.set(t.text,b);binders.push(b);}
 const cover=x=>x.cover??x.anchor;
 function exprAnchor(left,right){return anchor(cover(left).start,cover(right).end);}
 const bin=new Map([['||',[1,'or']],['&&',[2,'and']],['==',[3,'eq']],['!=',[3,'ne']],['<',[3,'lt']],['<=',[3,'le']],['>',[3,'gt']],['>=',[3,'ge']],['+',[4,'add']],['-',[4,'sub']]]);
 function expr(min=1,depth=0){
  admit(depth<=48&&--budget>=0,'RUST_SCALAR_EXPRESSION_BUDGET');let left=primary(depth+1),comparison=false;
  while(bin.has(peek())&&bin.get(peek())[0]>=min){
   const op=take(),[prec,kind]=bin.get(op.text);
   admit(prec!==3||!comparison,'RUST_SCALAR_CHAINED_COMPARISON');if(prec===3)comparison=true;
   const right=expr(prec+1,depth+1);left={op:kind,args:[left,right],anchor:exprAnchor(left,right)};
  }
  return left;
 }
 function primary(depth){
  admit(depth<=48&&--budget>=0,'RUST_SCALAR_EXPRESSION_BUDGET');const t=take(),s=t.text;
  if(s==='('){const x=expr(1,depth+1),end=take(')'),group=span(t,end);groups.push(group);return {...x,cover:group};}
  if(s==='!'){const x=primary(depth+1);return {op:'not',args:[x],anchor:anchor(t.anchor.start,cover(x).end)};}
  if(s==='if'){
   const test=expr(1,depth+1);take('{');const yes=expr(1,depth+1);take('}');take('else');take('{');const no=expr(1,depth+1),last=take('}');return {op:'if',args:[test,yes,no],anchor:span(t,last)};
  }
  if(s==='true'||s==='false')return {op:'lit',value:s==='true',anchor:t.anchor};
  if(/^[0-9]/.test(s)){
   admit(/^(0|[1-9][0-9]*)i32$/.test(s),'RUST_SCALAR_EXPLICIT_I32_LITERAL');const value=Number(s.slice(0,-3));admit(Number.isInteger(value)&&value>=0&&value<=2147483647,'RUST_SCALAR_I32_LITERAL_DOMAIN');return {op:'lit',value,anchor:t.anchor};
  }
  const b=env.get(s);admit(name(s)&&b,'RUST_SCALAR_UNBOUND_NAME');uses.push({name:s,useAnchor:t.anchor,binderAnchor:b.anchor,binderKind:b.kind,type:b.type});return {op:'var',name:s,anchor:t.anchor};
 }
 const first=take('fn','RUST_SCALAR_SINGLE_FUNCTION'),f=identifier();admit(f.text===entry,'RUST_SCALAR_FUNCTION_NAME');take('(');
 const params=[];
 do{
  const t=identifier();take(':');const h=hint(),last=tokens[pos-1];admit(params.length<4,'RUST_SCALAR_PARAMETER_BUDGET');bind(t,'PARAMETER',h);params.push({name:t.text,hint:h,anchor:span(t,last)});
  if(peek()!==',')break;take(',');
 }while(true);
 take(')');take('->');const returnHint=hint();take('{');const bindings=[];
 while(peek()==='let'){
  const start=take('let'),t=identifier();admit(bindings.length<4&&!env.has(t.text),'RUST_SCALAR_FRESH_BINDER');take(':');const h=hint();take('=');const x=expr(),last=take(';');bind(t,'IMMUTABLE_LOCAL',h);bindings.push({name:t.text,hint:h,expr:x,anchor:span(start,last)});
 }
 function terminalBlock(depth){take('{');const result=terminal(depth);const last=take('}');return {result,last};}
 function terminal(depth=0){
  admit(depth<=16&&--budget>=0,'RUST_SCALAR_TERMINAL_REQUIRED');
  if(peek()==='return'){const t=take(),x=expr(),end=take(';');admit(peek()==='}','RUST_SCALAR_TERMINAL_REQUIRED');return {kind:'return',expr:x,anchor:span(t,end)};}
  const t=take('if','RUST_SCALAR_TERMINAL_REQUIRED'),test=expr(),yes=terminalBlock(depth+1);let no,last;
  if(peek()==='else'){take('else');const alt=terminalBlock(depth+1);no=alt.result;last=alt.last;admit(peek()==='}','RUST_SCALAR_TERMINAL_REQUIRED');}
  else{last=yes.last;no=terminal(depth+1);}
  return {kind:'branch',test,yes:yes.result,no,anchor:span(t,last)};
 }
 const tail=terminal(),last=take('}');admit(pos===tokens.length,'RUST_SCALAR_SINGLE_FUNCTION');
 return {tree:{entry:span(first,last),params,returnHint,bindings,terminal:tail},sourceGrammar:{kind:'COMPLETE_CLOSED_RUST_PRIMITIVE_SOURCE_GRAMMAR_V1',tokens,binders,uses,groupAnchors:groups,complete:true}};
}
function fileHash(path,expected){
 const s=lstatSync(path);if(!s.isFile()||s.size!==expected.size||realpathSync(path)!==path)return false;
 const fd=openSync(path,'r'),h=createHash('sha256'),buf=Buffer.alloc(1024*1024);let total=0;
 try{while(true){const n=readSync(fd,buf,0,buf.length,null);if(!n)break;total+=n;if(total>expected.size)return false;h.update(buf.subarray(0,n));}return total===expected.size&&h.digest('hex')===expected.sha256;}finally{closeSync(fd);}
}
function qualifiedPin(path){
 try{
  if(path!==RUSTC_PATH||realpathSync(root)!==root)return null;
  const pinStat=lstatSync(pinURL);if(!pinStat.isFile()||pinStat.size>65536)return null;const raw=readFileSync(pinURL);if(hash(raw)!==PIN_SHA)return null;const p=JSON.parse(raw);
  if(p.sysrootRelativeToHome!==sysrootRelativeToHome||p.target!==target||p.targetLibraryRoster.length!==59||Object.keys(p.files).length!==64)return null;
  const roster=readdirSync(join(root,p.targetLibraryDirectory)).sort();
  if(JSON.stringify(roster)!==JSON.stringify(p.targetLibraryRoster.map(f=>basename(f)).sort()))return null;
  for(const [f,expected] of Object.entries(p.files))if(!fileHash(join(root,f),expected))return null;
  return p;
 }catch{return null;}
}
function compilerAcceptance(path,raw){
 const cwd=mkdtempSync('/tmp/sbs-scalar-rust-mir-');let p,empty=false;
 try{p=spawnSync(path,argv,{input:raw,encoding:'utf8',env,cwd,timeout:7000,maxBuffer:1048576});}
 finally{empty=readdirSync(cwd).length===0;if(empty)rmdirSync(cwd);}
 // MIR is sent only to stdout. Never accept a hidden emitted artifact.
 admit(empty,'RUST_SCALAR_UNEXPECTED_COMPILER_OUTPUT_FILE');
 admit(!p.error&&Number.isInteger(p.status)&&p.signal===null,'RUST_SCALAR_COMPILER_UNAVAILABLE');
 const diagnosticSHA=hash(p.stderr??''),diagnostics=[];
 for(const line of (p.stderr??'').split('\n').filter(Boolean)){
  let d;try{d=JSON.parse(line);}catch{throw new OpenSyntax('RUST_SCALAR_COMPILER_DIAGNOSTIC');}
  admit(d.$message_type==='diagnostic'&&typeof d.level==='string'&&typeof d.message==='string','RUST_SCALAR_COMPILER_DIAGNOSTIC');diagnostics.push({code:d.code?.code??null,level:d.level,message:d.message});
 }
 // A real rejected input has no qualification, but its diagnostic code and
 // status are distinct from an unavailable compiler or malformed capture.
 if(p.status!==0)return {kind:'SAME_SOURCE_REAL_STABLE_RUSTC_REJECTED_NO_COMPLETION',exit:p.status,diagnosticSHA,diagnostics,compiledSourceSHA:hash(raw)};
 // Only ordinary unused-identifier lint notices may accompany acceptance.
 // No lint suppression, no nonzero compiler status accepted.
 admit(diagnostics.every(d=>d.level==='warning'&&(d.code==='dead_code'||d.code==='unused_variables'||(d.code===null&&/^\d+ warnings? emitted$/.test(d.message))))&&typeof p.stdout==='string'&&p.stdout.length>0,'RUST_SCALAR_COMPILER_DIAGNOSTIC');
 return {kind:'SAME_SOURCE_REAL_STABLE_RUSTC_ACCEPTANCE_ONLY_NOT_TYPED_SOURCE_AST',mirText:p.stdout,mirSHA:hash(p.stdout),mirBytes:Buffer.byteLength(p.stdout),diagnosticSHA,warnings:diagnostics,compiledSourceSHA:hash(raw),exit:0};
}
export function inspectRust(raw,entry,path){
 let parser=null;
 try{
  const syntax=inspectGrammar(raw,entry),p=qualifiedPin(path);admit(p,'RUST_SCALAR_COMPILER_UNQUALIFIED');
  const acceptance=compilerAcceptance(path,raw);
  admit(qualifiedPin(path),'RUST_SCALAR_COMPILER_DRIFT');
  parser={kind:'CLOSED_RUST_PRIMITIVE_GRAMMAR_WITH_REAL_COMPILER_ACCEPTANCE',toolchainPinSHA:PIN_SHA,sysrootRelativeToHome,sysrootBindingSHA:hash(root),target,versionFromInstalledManifest:p.versionFromInstalledManifest,argvTemplate,resolvedArgvSHA:hash(JSON.stringify(argv)),targetLibraryCount:p.targetLibraryRoster.length,integerWidth:32,overflowChecks:'yes',sourceGrammar:syntax.sourceGrammar,compilerAcceptance:acceptance};
  if(acceptance.exit!==0)return {ok:false,reason:'RUST_SCALAR_COMPILER_ACCEPTANCE',parser,tree:null};
  return {ok:true,reason:null,parser,tree:syntax.tree};
 }catch(e){if(e instanceof OpenSyntax)return {ok:false,reason:e.message,parser,tree:null};throw e;}
}

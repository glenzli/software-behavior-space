// Offline typed frontend for one ordinary, isolated scalar C++ function.
// Never accept a caller-provided AST as evidence, and never run the function.
import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
export const CLANG_PATH='/Library/Developer/CommandLineTools/usr/bin/clang';
const CLANG_SHA='1590ac950a3d627817d09ade5cb60b2115f17a72182a3141e010b4bcc482a0c9';
const CLANG_SIZE=124676976;
const target='x86_64-unknown-none';
const common=['-x','c++','-std=c++20','-target',target,'-nostdinc','-nostdinc++','-fno-builtin','-pedantic-errors'];
const macroArgs=[...common,'-dM','-E','-'];
const astArgs=[...common,'-fsyntax-only','-Xclang','-ast-dump=json','-'];
const env={PATH:'/usr/bin:/bin',LANG:'C',LC_ALL:'C',HOME:'/var/empty'};
const maxI32=2147483647;
class OpenSyntax extends Error{}
const admit=(ok,reason)=>{if(!ok)throw new OpenSyntax(reason);};
const name=x=>typeof x==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(x)&&!['__proto__','prototype','constructor'].includes(x);
const children=n=>Array.isArray(n?.inner)?n.inner:[];
function intOrBool(t,withConst=false){
 const q=t?.qualType;
 admit(typeof q==='string'&&(!t.desugaredQualType||t.desugaredQualType===q)&&!t.typeAliasDeclId,'CPP_SCALAR_CANONICAL_TYPE');
 if(q==='int'||q==='bool')return q;
 if(withConst&&(q==='const int'||q==='const bool'))return q.slice(6);
 throw new OpenSyntax('CPP_SCALAR_CANONICAL_TYPE');
}
function pinned(path){
 // Explicit host installation, not the /usr/bin/clang dispatcher or PATH.
 try{const s=lstatSync(path);return path===CLANG_PATH&&realpathSync(path)===path&&s.isFile()&&s.size===CLANG_SIZE&&hash(readFileSync(path))===CLANG_SHA;}catch{return false;}
}
function clang(path,args,input){
 const p=spawnSync(path,args,{input,encoding:'utf8',env,timeout:5000,maxBuffer:1048576});
 admit(!p.error&&p.status===0&&p.signal===null&&!p.stderr,'CPP_SCALAR_COMPILER_CAPTURE');return p.stdout;
}
function macros(text){
 const m=new Map();
 for(const line of text.split('\n')){const p=/^#define ([A-Za-z_][A-Za-z0-9_]*)(?:\s+(.*))?$/.exec(line);if(p){admit(!m.has(p[1]),'CPP_SCALAR_MACRO_ROSTER');m.set(p[1],p[2]??'');}}
 const required={__CHAR_BIT__:'8',__SIZEOF_INT__:'4',__INT_MAX__:'2147483647',__cplusplus:'202002L',__x86_64__:'1',__clang__:'1'};
 admit(Object.entries(required).every(([k,v])=>m.get(k)===v),'CPP_SCALAR_TARGET_INT32_UNQUALIFIED');
 const version=['__clang_major__','__clang_minor__','__clang_patchlevel__'].map(k=>m.get(k));
 admit(version.every(x=>typeof x==='string'&&/^\d+$/.test(x)),'CPP_SCALAR_COMPILER_VERSION');return {required,version:version.join('.'),macroSHA:hash(text)};
}
// This recognizer has no exported AST intake. Its input is solely the fresh
// typed output of the fixed real compiler above. Source IDs are span-based;
// transient Clang declaration IDs are used only to check lexical binding.
function recognize(ast,raw,entry){
 let budget=512;
 function count(n,depth=0){admit(n&&typeof n.kind==='string'&&depth<=64&&--budget>=0,'CPP_SCALAR_AST_BUDGET');for(const c of children(n))count(c,depth+1);}
 count(ast);
 function offset(l){
  admit(l&&Number.isInteger(l.offset)&&Number.isInteger(l.tokLen)&&l.tokLen>0&&!l.spellingLoc&&!l.expansionLoc&&!l.includedFrom&&!l.presumedFile&&(!l.file||l.file==='<stdin>'),'CPP_SCALAR_SOURCE_LOCATION');return l.offset;
 }
 function span(n){const b=n.range?.begin,e=n.range?.end,start=offset(b),end=offset(e)+e.tokLen;admit(0<=start&&start<end&&end<=raw.length,'CPP_SCALAR_SOURCE_SPAN');return {start,end,sha256:hash(raw.subarray(start,end))};}
 function spelling(n){const a=span(n);return raw.subarray(a.start,a.end).toString('ascii');}
 const top=children(ast).filter(n=>n.isImplicit!==true);
 admit(ast.kind==='TranslationUnitDecl'&&top.length===1&&top[0].kind==='FunctionDecl','CPP_SCALAR_SINGLE_DECLARATION');
 // Ignored declarations must be compiler-generated, with no source locations.
 admit(children(ast).filter(n=>n.isImplicit===true).every(n=>Object.keys(n.loc??{}).length===0&&Object.keys(n.range?.begin??{}).length===0&&Object.keys(n.range?.end??{}).length===0),'CPP_SCALAR_IMPLICIT_DECLARATION');
 const f=top[0],fc=children(f),body=fc.at(-1),pp=fc.slice(0,-1);
 admit(f.name===entry&&name(f.name)&&body?.kind==='CompoundStmt'&&!f.isImplicit&&!f.variadic&&!f.storageClass&&!f.inline&&!f.constexpr&&!f.isDeleted&&!f.isDefaulted&&!f.explicitlyDefaulted&&pp.every(n=>n.kind==='ParmVarDecl'),'CPP_SCALAR_FUNCTION');
 admit(raw.subarray(offset(f.loc),offset(f.loc)+f.loc.tokLen).toString('ascii')===entry,'CPP_SCALAR_FUNCTION');
 const bound=new Map(),names=new Set();
 function bind(n,kind,hint){
  admit(name(n.name)&&typeof n.id==='string'&&n.id.length>0&&!bound.has(n.id)&&!names.has(n.name),'CPP_SCALAR_BINDER');
  bound.set(n.id,{name:n.name,kind,hint,qualType:n.type.qualType});names.add(n.name);
 }
 const params=pp.map(n=>{
  const hint=intOrBool(n.type);admit(name(n.name)&&!n.init&&!n.isParameterPack&&children(n).length===0&&new RegExp('^'+hint+'\\s+'+n.name+'$').test(spelling(n)),'CPP_SCALAR_PARAMETER');
  bind(n,'ParmVarDecl',hint);return {name:n.name,hint,anchor:span(n)};
 });
 const sig=f.type?.qualType,parts=/^(int|bool) \((.*)\)$/.exec(sig??'');
 admit(parts&&(!f.type.desugaredQualType||f.type.desugaredQualType===sig)&&!f.type.typeAliasDeclId&&parts[2]===params.map(p=>p.hint).join(', '),'CPP_SCALAR_FUNCTION_TYPE');const returnHint=parts[1];
 const binary=new Map([['+','add'],['-','sub'],['<','lt'],['<=','le'],['>','gt'],['>=','ge'],['==','eq'],['!=','ne'],['&&','and'],['||','or']]);
 function expr(n,depth=0,allowLvalue=false){
  admit(n&&depth<=48,'CPP_SCALAR_EXPRESSION_BUDGET');const a=span(n),cs=children(n),hint=intOrBool(n.type,true),cat=n.valueCategory;
  if(n.kind==='ImplicitCastExpr'){
   admit(!allowLvalue&&n.castKind==='LValueToRValue'&&cat==='prvalue'&&cs.length===1&&cs[0].valueCategory==='lvalue'&&intOrBool(cs[0].type,true)===hint&&n.type.qualType===hint,'CPP_SCALAR_IMPLICIT_CONVERSION');
   return expr(cs[0],depth+1,true);
  }
  if(n.kind==='ParenExpr'){
   admit(cs.length===1&&cat===cs[0].valueCategory&&n.type.qualType===cs[0].type?.qualType,'CPP_SCALAR_PAREN');return expr(cs[0],depth+1,allowLvalue);
  }
  if(n.kind==='DeclRefExpr'){
   const d=n.referencedDecl,b=bound.get(d?.id);
   admit(allowLvalue&&cat==='lvalue'&&cs.length===0&&b&&d.kind===b.kind&&d.name===b.name&&d.type?.qualType===b.qualType&&n.type.qualType===b.qualType&&spelling(n)===b.name,'CPP_SCALAR_UNBOUND_OR_NONVALUE_READ');
   return {op:'var',name:b.name,anchor:a};
  }
  admit(!allowLvalue&&cat==='prvalue'&&n.type.qualType===hint,'CPP_SCALAR_VALUE_CATEGORY');
  if(n.kind==='IntegerLiteral'){
   const text=spelling(n),v=Number(text);admit(hint==='int'&&cs.length===0&&/^(0|[1-9][0-9]*)$/.test(text)&&n.value===text&&Number.isInteger(v)&&0<=v&&v<=maxI32,'CPP_SCALAR_INTEGER_LITERAL');return {op:'lit',value:v,anchor:a};
  }
  if(n.kind==='CXXBoolLiteralExpr'){
   admit(hint==='bool'&&cs.length===0&&typeof n.value==='boolean'&&spelling(n)===String(n.value),'CPP_SCALAR_BOOL_LITERAL');return {op:'lit',value:n.value,anchor:a};
  }
  let op,expected;
  const types=cs.map(c=>intOrBool(c.type,true));
  if(n.kind==='BinaryOperator'){
   op=binary.get(n.opcode);admit(op&&cs.length===2,'CPP_SCALAR_OPERATOR');
   if(op==='and'||op==='or'){admit(types.every(t=>t==='bool'),'CPP_SCALAR_TYPED_OPERANDS');expected='bool';}
   else if(op==='eq'||op==='ne'){admit(types[0]===types[1],'CPP_SCALAR_TYPED_OPERANDS');expected='bool';}
   else{admit(types.every(t=>t==='int'),'CPP_SCALAR_TYPED_OPERANDS');expected=(op==='add'||op==='sub')?'int':'bool';}
  }else if(n.kind==='UnaryOperator'){
   admit(n.opcode==='!'&&!n.isPostfix&&cs.length===1&&types[0]==='bool','CPP_SCALAR_OPERATOR');op='not';expected='bool';
  }else if(n.kind==='ConditionalOperator'){
   admit(cs.length===3&&types[0]==='bool'&&types[1]===types[2],'CPP_SCALAR_TYPED_OPERANDS');op='if';expected=types[1];
  }else throw new OpenSyntax('CPP_SCALAR_EXPRESSION_UNSUPPORTED');
  admit(hint===expected,'CPP_SCALAR_TYPED_RESULT');return {op,args:cs.map(c=>expr(c,depth+1)),anchor:a};
 }
 const stmts=[...children(body)],bindings=[];
 while(stmts[0]?.kind==='DeclStmt'){
  const d=stmts.shift(),items=children(d),v=items[0];
  admit(bindings.length<4&&items.length===1&&v.kind==='VarDecl'&&name(v.name)&&v.init==='c'&&!v.storageClass&&!v.constexpr&&children(v).length===1,'CPP_SCALAR_IMMUTABLE_BINDING');
  const hint=intOrBool(v.type,true);
  admit(v.type.qualType==='const '+hint&&new RegExp('^const\\s+'+hint+'\\s+'+v.name+'\\s*=').test(spelling(v)),'CPP_SCALAR_IMMUTABLE_BINDING');
  const init=children(v)[0],e=expr(init);admit(intOrBool(init.type,true)===hint,'CPP_SCALAR_BINDING_TYPE');bind(v,'VarDecl',hint);bindings.push({name:v.name,hint,expr:e,anchor:span(d)});
 }
 function list(n){return n.kind==='CompoundStmt'?children(n):[n];}
 function terminal(ss,depth=0){
  admit(ss.length>0&&depth<=16,'CPP_SCALAR_TERMINAL_REQUIRED');const n=ss[0],cs=children(n),anchor=span(n);
  if(n.kind==='ReturnStmt'){
   admit(ss.length===1&&cs.length===1&&intOrBool(cs[0].type,true)===returnHint,'CPP_SCALAR_TERMINAL_REQUIRED');return {kind:'return',expr:expr(cs[0]),anchor};
  }
  admit(n.kind==='IfStmt'&&!n.hasInit&&!n.hasVar&&!n.isConstexpr&&!n.isConsteval&&cs.length===(n.hasElse===true?3:2)&&intOrBool(cs[0].type,true)==='bool','CPP_SCALAR_TERMINAL_REQUIRED');
  if(n.hasElse===true)admit(ss.length===1,'CPP_SCALAR_TERMINAL_REQUIRED');
  return {kind:'branch',test:expr(cs[0]),yes:terminal(list(cs[1]),depth+1),no:terminal(n.hasElse===true?list(cs[2]):ss.slice(1),depth+1),anchor};
 }
 return {entry:span(f),params,returnHint,bindings,terminal:terminal(stmts)};
}
export function inspectCpp(raw,entry,compilerPath){
 let parser=null;
 try{
  // With only these ASCII tokens there is no preprocessing directive, include,
  // comment, string, digraph directive or line splice in the admitted source.
  admit(Buffer.isBuffer(raw)&&0<raw.length&&raw.length<=8192&&Buffer.from(raw.toString('ascii'),'ascii').equals(raw)&&/^[A-Za-z0-9_ \t\n()+\-<>=!&|?:;{},]*$/.test(raw.toString('ascii')),'CPP_SCALAR_SOURCE_TOKENS');
  admit(pinned(compilerPath),'CPP_SCALAR_COMPILER_UNQUALIFIED');
  const guarantees=macros(clang(compilerPath,macroArgs,Buffer.alloc(0)));
  parser={kind:'PINNED_CLANG_TYPED_JSON_AST',sha256:CLANG_SHA,byteSize:CLANG_SIZE,target,standard:'c++20',integerWidth:32,macroArgs,astArgs,guarantees};
  const text=clang(compilerPath,astArgs,raw);admit(pinned(compilerPath),'CPP_SCALAR_COMPILER_DRIFT');
  let ast;try{ast=JSON.parse(text);}catch{throw new OpenSyntax('CPP_SCALAR_AST_FORMAT');}
  const tree=recognize(ast,raw,entry);
  // No unstable Clang AST IDs in the normalized typed tree or proof identity.
  return {ok:true,reason:null,parser,tree};
 }catch(e){if(e instanceof OpenSyntax)return {ok:false,reason:e.message,parser,tree:null};throw e;}
}

import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const read=p=>readFileSync(p),json=p=>JSON.parse(read(p)),sha=b=>createHash('sha256').update(b).digest('hex');
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),requireTrue=(v,r)=>{if(!v)throw Error(r);};
const ch=n=>n?.inner??[],ty=n=>n?.type?.qualType??'',clone=structuredClone;
const field=n=>['field',n],param=n=>['param',n],en=(e,n)=>['enum',e,n],lit=x=>['lit',x],
  un=(op,a)=>[op,a],bin=(op,a,b)=>[op,a,b],helper=(n,x)=>['helper',n,x];
const or=(...a)=>a.reduce((x,y)=>bin('or',x,y));
const rootRevision='cbc18af56eeef1a584e92fabc4081fe6d8af2423';
const sourceRel='apps/desktop/src/edit_raw_foundation_state.cpp';
const headerRel='apps/desktop/src/edit_raw_foundation_state.hpp';
const P='EditRawFoundationPhase',A='EditRawFoundationJobAcceptance';
const requiredFields={context_generation_:'std::uint64_t',active_job_token_:'std::optional<std::uint64_t>',phase_:P,
  completed_basis_points_:'std::uint16_t',active_:'bool',runtime_known_:'bool',runtime_available_:'bool',recipe_enabled_:'bool',
  materialized_ready_:'bool',cancellation_requested_:'bool'};
const phases=['Off','Checking','Available','Queued','Planning','Running','Ready','Unavailable','Cancelled','Failed'];
const acceptance=['Stale','Active','Terminal'];
const job=['Queued','Planning','Running','Ready','Unavailable','Cancelled','Failed'];
const terminal=['Ready','Unavailable','Cancelled','Failed'];
const dump=read('clang-ast-normalized.jsonseq');
const roots=dump.toString().trim().split(/\n(?=\{)/).map(JSON.parse);
requireTrue(roots.length===4&&roots.every(n=>n.kind==='NamespaceDecl'&&n.name==='desktop'),'filtered AST root scopes');
function walk(n,fn){fn(n);for(const c of ch(n))walk(c,fn)}
function span(n,bytes,file){
  const a=n.range?.begin,z=n.range?.end;
  requireTrue(a&&z&&!a.expansionLoc&&!a.spellingLoc&&!z.expansionLoc&&!z.spellingLoc,'macro/invalid source range');
  const start=a.offset,end=z.offset+z.tokLen;
  requireTrue(Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&end>start&&end<=bytes.length,'source bounds');
  return {file,start,end,startLine:bytes.subarray(0,start).toString().split('\n').length,
    endLine:bytes.subarray(0,end-1).toString().split('\n').length,sha256:sha(bytes.subarray(start,end)),text:bytes.subarray(start,end).toString()};
}
function noMacros(n){walk(n,x=>{for(const l of [x.loc,x.range?.begin,x.range?.end])requireTrue(!l?.expansionLoc&&!l?.spellingLoc,'macro-expanded scoped AST node');});}
function makeUnit(variant){
  const header=variant+'/edit_raw_foundation_state.hpp',source=variant+'/edit_raw_foundation_state.cpp';
  const hb=read(header),sb=read(source);
  const hr=roots.find(r=>r.loc.file==='./'+header),sr=roots.find(r=>r.loc.file==='./'+source);
  requireTrue(hr&&sr,'missing exact file scope');
  const rec=ch(hr).filter(n=>n.kind==='CXXRecordDecl'&&n.completeDefinition&&n.name==='EditRawFoundationState');
  requireTrue(rec.length===1&&!rec[0].bases?.length,'owner missing/inherited');
  const owner=rec[0];
  requireTrue(ch(owner).some(n=>n.kind==='FinalAttr'),'not final concrete owner');
  const members=ch(owner).filter(n=>n.kind==='FieldDecl');
  requireTrue(eq(members.map(x=>x.name),Object.keys(requiredFields)),'unexpected field count/layout');
  const fieldsById=new Map();const fieldRecords={};
  for(const n of members){noMacros(n);requireTrue(ty(n)===requiredFields[n.name]&&!n.isBitfield,'field type mismatch');
    fieldsById.set(n.id,n);fieldRecords[n.name]={type:ty(n),desugared:n.type.desugaredQualType??ty(n),anchor:span(n,hb,header)};}
  const enumById=new Map(),enumRecords={};
  for(const [name,values] of [[P,phases],[A,acceptance]]){
    const e=ch(hr).find(n=>n.kind==='EnumDecl'&&n.name===name);
    requireTrue(e?.scopedEnumTag==='class'&&e.fixedUnderlyingType?.qualType==='std::uint8_t','enum type not fixed u8');
    const ns=ch(e).filter(x=>x.kind==='EnumConstantDecl');
    requireTrue(eq(ns.map(x=>x.name),values)&&ns.every(x=>ch(x).length===0),'enum numeric assignment not sequential');
    enumRecords[name]={underlying:'std::uint8_t',values:Object.fromEntries(ns.map((x,i)=>[x.name,i])),anchor:span(e,hb,header)};
    ns.forEach((x,i)=>enumById.set(x.id,{enum:name,name:x.name,value:i}));
  }
  const defs=[];walk(sr,n=>{if(['CXXMethodDecl','FunctionDecl'].includes(n.kind)&&ch(n).some(x=>x.kind==='CompoundStmt'))defs.push(n)});
  const helperDefs=defs.filter(n=>n.kind==='FunctionDecl'&&['is_terminal','is_job_phase'].includes(n.name));
  requireTrue(helperDefs.length===2,'local helpers absent');
  const helperById=new Map(helperDefs.map(x=>[x.id,x.name]));
  return {variant,header,source,hb,sb,owner,fieldsById,fieldRecords,enumById,enumRecords,helperById,defs};
}
const typIs=(t,arr)=>arr.includes(t);
function isDirectThis(n){return n?.kind==='CXXThisExpr'&&ty(n).endsWith('::EditRawFoundationState *');}
function single(n){requireTrue(ch(n).length===1,'expected one AST child');return ch(n)[0];}
function stripCasts(n,allowed=['NoOp','LValueToRValue']){
  while(n?.kind==='ImplicitCastExpr'){
    requireTrue(allowed.includes(n.castKind)&&ch(n).length===1,'unsupported implicit cast '+n.castKind);
    n=ch(n)[0];
  }return n;
}
function decodeField(u,n){
  requireTrue(n?.kind==='MemberExpr'&&n.isArrow===true&&ch(n).length===1&&isDirectThis(ch(n)[0]),'field owner not direct this');
  const f=u.fieldsById.get(n.referencedMemberDecl);
  requireTrue(f&&f.name===n.name&&ty(f)===ty(n),'field declaration ID/type mismatch');
  return f.name;
}
function lowerFunction(u,name){
  try{
    const found=u.defs.filter(x=>x.name===name);requireTrue(found.length===1,'definition not unique');
    const f=found[0],body=ch(f).find(n=>n.kind==='CompoundStmt');
    requireTrue(!f.isImplicit&&!f.virtual&&!f.isVariadic&&ty(f).endsWith(' noexcept'),'unsupported dispatch/decl');
    if(f.kind==='CXXMethodDecl'){
      requireTrue(f.parentDeclContextId===u.owner.id&&ch(u.owner).some(x=>x.id===f.previousDecl&&x.name===name&&ty(x).replace(/const /g,'')===ty(f).replace(/const /g,'')),'method declaration/body not bound');
    }else requireTrue(['is_terminal','is_job_phase'].includes(name)&&f.constexpr,'unknown free function');
    noMacros(f);
    requireTrue(ch(f).filter(n=>n.kind.endsWith('Attr')).every(x=>x.kind==='WarnUnusedResultAttr'),'unmodeled method attrs');
    const pmap=new Map(ch(f).filter(x=>x.kind==='ParmVarDecl').map(x=>[x.id,x]));
    const paramTypes=Object.fromEntries([...pmap.values()].map(x=>[x.name,ty(x)]));
    const reads=new Set(),writes=new Set(),calls=new Set(),primitiveAnchors=[];
    const mark=(n,kind,extra={})=>primitiveAnchors.push({kind,...extra,source:span(n,u.sb,u.source)});
    const ref=n=>{n=stripCasts(n,['FunctionToPointerDecay']);requireTrue(n?.kind==='DeclRefExpr','unresolved function ID');return n.referencedDecl;};
    function expr(n){
      requireTrue(n,'expression missing');
      const [a,b,c]=ch(n);
      switch(n.kind){
      case 'ImplicitCastExpr': {
        requireTrue(['LValueToRValue','NoOp','UserDefinedConversion'].includes(n.castKind)&&ch(n).length===1,'unsupported cast '+n.castKind);
        if(n.castKind==='UserDefinedConversion')requireTrue(ty(n)==='bool'&&a.kind==='CXXMemberCallExpr'&&ch(a)[0].name==='operator bool','unsupported user conversion');
        return expr(a);
      }
      case 'ParenExpr':return expr(single(n));
      case 'CXXBoolLiteralExpr':return lit(n.value);
      case 'DeclRefExpr':{
        const e=u.enumById.get(n.referencedDecl?.id);
        if(e){requireTrue(n.referencedDecl.name===e.name&&n.referencedDecl.kind==='EnumConstantDecl','enum ref mismatch');return en(e.enum,e.name);}
        const p=pmap.get(n.referencedDecl?.id);
        requireTrue(p&&p.name===n.referencedDecl.name&&n.referencedDecl.kind==='ParmVarDecl'&&ty(n)===ty(p),'unresolved parameter/constant');
        return param(p.name);
      }
      case 'MemberExpr':{const k=decodeField(u,n);reads.add(k);return field(k);}
      case 'UnaryOperator':
        requireTrue(n.opcode==='!'&&ty(n)==='bool'&&ch(n).length===1,'unsupported unary expression');return un('not',expr(a));
      case 'BinaryOperator':{
        requireTrue(['!=','==','||','&&'].includes(n.opcode)&&ty(n)==='bool'&&ch(n).length===2,'unsupported comparison/connective '+n.opcode);
        const op={'!=':'ne','==':'eq','||':'or','&&':'and'}[n.opcode];
        return bin(op,expr(a),expr(b));
      }
      case 'ConditionalOperator':requireTrue(ch(n).length===3,'conditional expression shape');return ['choose',expr(a),expr(b),expr(c)];
      case 'CXXMemberCallExpr':{
        const method=a;
        requireTrue(ch(n).length===1&&method.kind==='MemberExpr'&&method.name==='operator bool'&&ty(n)==='bool','unsupported member call in expression');
        const k=decodeField(u,stripCasts(single(method),['NoOp']));
        requireTrue(requiredFields[k]==='std::optional<std::uint64_t>'&&method.referencedMemberDecl,'optional presence type mismatch');
        reads.add(k);mark(n,'std::optional::operator bool',{field:k,resolvedReceiverType:ty(single(method))});
        return ['present',field(k)];
      }
      case 'CXXOperatorCallExpr':{
        const target=ref(a);
        requireTrue(ch(n).length===2&&target?.name==='operator*'&&target.kind==='CXXMethodDecl'&&
          /unsigned long long &\(\) & noexcept/.test(target.type.qualType)&&ty(n)==='unsigned long long','unknown overloaded dereference');
        const k=decodeField(u,b);requireTrue(requiredFields[k]==='std::optional<std::uint64_t>','deref type');
        reads.add(k);mark(n,'std::optional::operator*',{field:k,precondition:'engaged; short-circuit guard evaluated in order'});
        return ['get',field(k)];
      }
      case 'CallExpr':{
        const target=ref(a),h=u.helperById.get(target.id);
        if(h){
          requireTrue(ch(n).length===2&&ty(n)==='bool'&&target.name===h&&target.kind==='FunctionDecl','helper signature mismatch');
          calls.add(h);mark(n,'local helper',{name:h});return helper(h,expr(b));
        }
        requireTrue(target.name==='max'&&target.kind==='FunctionDecl'&&ch(n).length===3&&
          ty(n)==='const unsigned short'&&target.type.qualType==='const unsigned short &(const unsigned short &, const unsigned short &)'&&
          span(a,u.sb,u.source).text==='std::max','unmodeled free call '+target.name);
        mark(n,'std::max exact uint16',{signature:target.type.qualType,semantics:'returns larger of two native uint16 values; no arithmetic overflow'});
        return ['max',expr(b),expr(c)];
      }
      default:throw Error('unsupported expression '+n.kind);
      }
    }
    function stmt(n){
      const [a,b,c]=ch(n);
      if(n.kind==='CompoundStmt')return ch(n).map(stmt);
      if(n.kind==='ReturnStmt'){requireTrue(ch(n).length===1,'unsupported return');return ['return',expr(a)];}
      if(n.kind==='IfStmt'){
        requireTrue(ch(n).length===2&&!n.hasInit&&!n.hasVar&&!n.hasElse&&b.kind==='CompoundStmt','unsupported if structure');
        return ['if',expr(a),stmt(b)];
      }
      if(n.kind==='BinaryOperator'&&n.opcode==='='){
        requireTrue(ch(n).length===2,'assignment shape');
        const k=decodeField(u,a);writes.add(k);return ['set',k,expr(b)];
      }
      if(n.kind==='CXXMemberCallExpr'){
        requireTrue(ch(n).length===1&&a.kind==='MemberExpr'&&a.name==='reset'&&a.referencedMemberDecl&&ty(n)==='void','unmodeled effect');
        const receiver=single(a);
        requireTrue(receiver.kind==='ImplicitCastExpr'&&receiver.castKind==='UncheckedDerivedToBase'&&
          ty(receiver)==='std::__optional_destruct_base<unsigned long long>','std optional base not recognized');
        const k=decodeField(u,single(receiver));requireTrue(requiredFields[k]==='std::optional<std::uint64_t>','reset field type mismatch');
        writes.add(k);mark(n,'std::optional::reset',{field:k,semantics:'destroy trivial u64 and disengage optional'});
        return ['reset',k];
      }
      throw Error('unmodeled statement '+n.kind);
    }
    const ir=stmt(body);
    return {status:'EXTRACTED',name,paramTypes,signature:ty(f),source:span(f,u.sb,u.source),ir,reads:[...reads].sort(),writes:[...writes].sort(),
      localHelpers:[...calls].sort(),primitiveAnchors,fieldBindings:u.fieldRecords,enumBindings:u.enumRecords};
  }catch(e){return {status:'UNKNOWN',name,reason:e.message};}
}
const expectIsTerminal=[['return',or(...terminal.map(p=>bin('eq',param('phase'),en(P,p))))]];
const expectIsJob=[['return',or(...job.slice(0,3).map(p=>bin('eq',param('phase'),en(P,p))),helper('is_terminal',param('phase')))]];
const rejects=(includeGen)=>[un('not',field('active_')),
  ...(includeGen?[bin('ne',param('context_generation'),field('context_generation_'))]:[]),
  un('not',['present',field('active_job_token_')]),bin('ne',['get',field('active_job_token_')],param('job_token'))];
const expectStatus=includeGen=>[
  ['if',or(...rejects(includeGen),un('not',helper('is_job_phase',param('phase')))),[['return',en(A,'Stale')]]],
  ['set','phase_',param('phase')],
  ['set','completed_basis_points_',['max',field('completed_basis_points_'),param('completed_basis_points')]],
  ['set','cancellation_requested_',bin('or',field('cancellation_requested_'),param('cancellation_requested'))],
  ['if',un('not',helper('is_terminal',field('phase_'))),[['return',en(A,'Active')]]],
  ['reset','active_job_token_'],
  ['if',bin('eq',field('phase_'),en(P,'Ready')),[['set','materialized_ready_',lit(true)]]],
  ['return',en(A,'Terminal')]];
const expectFail=[
  ['if',or(...rejects(true)),[['return',lit(false)]]],['reset','active_job_token_'],
  ['set','phase_',['choose',field('cancellation_requested_'),en(P,'Cancelled'),en(P,'Failed')]],['return',lit(true)]];
function qualify(u){
  const funcs=Object.fromEntries(['is_terminal','is_job_phase','accept_job_status','fail_active_job','reset_context'].map(n=>[n,lowerFunction(u,n)]));
  for(const n of ['is_terminal','is_job_phase','accept_job_status','fail_active_job'])requireTrue(funcs[n].status==='EXTRACTED',JSON.stringify(funcs[n]));
  requireTrue(eq(funcs.is_terminal.ir,expectIsTerminal)&&eq(funcs.is_job_phase.ir,expectIsJob),'exact enum helper semantics');
  requireTrue(eq(funcs.fail_active_job.ir,expectFail),'fail frame or identity guard changed');
  const normal=eq(funcs.accept_job_status.ir,expectStatus(true)),mutant=eq(funcs.accept_job_status.ir,expectStatus(false));
  requireTrue(normal||mutant,'status guard/update/short-circuit not recognized');
  requireTrue(funcs.reset_context.status==='UNKNOWN','reset/wrap unexpectedly qualified');
  return {qualification:normal?'QUALIFIED_SERIALIZED_FIXED_EPOCH':'PREMISE_FAIL',mode:normal?'full numeric pair':'generation comparison missing',
    functions:funcs};
}
// Interpreter for the bounded, typed ordered IR. C++ short-circuit preserved.
function execute(q,name,input,initial){
  const s=clone(initial);let result,returned=false;
  const enumValue=(t,n)=>{const i=(t===P?phases:acceptance).indexOf(n);requireTrue(i>=0,'enum unknown');return i;};
  const ev=(e,p,st)=>{
    const [op,a,b,c]=e;
    switch(op){
      case 'lit':return a;
      case 'field':return st[a];
      case 'param':return p[a];
      case 'enum':return enumValue(a,b);
      case 'not':return !ev(a,p,st);
      case 'or':return ev(a,p,st)||ev(b,p,st);
      case 'and':return ev(a,p,st)&&ev(b,p,st);
      case 'ne':return ev(a,p,st)!==ev(b,p,st);
      case 'eq':return ev(a,p,st)===ev(b,p,st);
      case 'present':return ev(a,p,st)!==null;
      case 'get':{const x=ev(a,p,st);requireTrue(x!==null,'undefined optional dereference');return x}
      case 'choose':return ev(a,p,st)?ev(b,p,st):ev(c,p,st);
      case 'max':{const x=ev(a,p,st),y=ev(b,p,st);for(const v of [x,y])requireTrue(Number.isInteger(v)&&0<=v&&v<=65535,'u16 domain');return Math.max(x,y);}
      case 'helper':{const helperBody=q.functions[a].ir;requireTrue(helperBody.length===1&&helperBody[0][0]==='return','helper not pure');return ev(helperBody[0][1],{phase:ev(b,p,st)},{});}
      default:throw Error('IR expression '+op);
    }
  };
  function run(list){
    for(const [op,a,b] of list){
      if(returned)break;
      if(op==='if'){if(ev(a,input,s))run(b);}
      else if(op==='set'){s[a]=ev(b,input,s);}
      else if(op==='reset'){s[a]=null;}
      else if(op==='return'){result=ev(a,input,s);returned=true;}
      else throw Error('IR statement '+op);
    }
  }
  run(q.functions[name].ir);
  requireTrue(returned,'missing return');
  return {result,post:s};
}
// Independent specification, not generated from the AST.
// uint64 identifiers use decimal strings to avoid JS precision loss.
function expected(name,p,s){
  const post=clone(s);
  const guard=s.active_&&p.context_generation===s.context_generation_&&s.active_job_token_!==null&&p.job_token===s.active_job_token_;
  if(name==='fail_active_job'){
    if(!guard)return {result:false,post};
    post.active_job_token_=null;post.phase_=s.cancellation_requested_?8:9;return {result:true,post};
  }
  if(!guard||!(p.phase>=3&&p.phase<=9))return {result:0,post};
  post.phase_=p.phase;
  post.completed_basis_points_=p.completed_basis_points>=s.completed_basis_points_?p.completed_basis_points:s.completed_basis_points_;
  post.cancellation_requested_=s.cancellation_requested_?true:p.cancellation_requested;
  if(p.phase<6)return {result:1,post};
  post.active_job_token_=null;
  if(p.phase===6)post.materialized_ready_=true;
  return {result:2,post};
}
function check(q,arg){
  let checked=0,stale=0,accepted=0,terminalCount=0,failCases=0,bad=0,badFirst=null;
  const progressPairs=[[0,0],[1,0],[0,1],[65535,65535],[65535,0],[0,65535]];
  // Exact field/identifier partitions: active/present bits and comparisons,
  // all underlying u8 codes; representative order types for native max.
  // Remaining fields include arbitrary boolean frames.
  for(const active of [false,true])for(const present of [false,true])for(const gm of [false,true])for(const tm of [false,true])
    for(let ph=0;ph<256;ph++)for(const [before,incoming] of progressPairs)for(const pc of [false,true])for(const nc of [false,true])for(const ready of [false,true]){
      const s={context_generation_:'18446744073709551615',active_job_token_:present?'77':null,phase_:5,completed_basis_points_:before,
        active_:active,runtime_known_:true,runtime_available_:false,recipe_enabled_:true,materialized_ready_:ready,cancellation_requested_:pc};
      const p={context_generation:gm?s.context_generation_:'0',job_token:tm?'77':'78',phase:ph,completed_basis_points:incoming,cancellation_requested:nc};
      const got=execute(q,'accept_job_status',p,s),want=expected('accept_job_status',p,s);
      if(!eq(got,want)){bad++;badFirst??={s,p,expected:want,actual:got};}
      else{
        if(got.result===0){stale++;requireTrue(eq(got.post,s),'stale frame');}
        else {accepted++;requireTrue(got.post.completed_basis_points_>=s.completed_basis_points_,'progress regressed');
          requireTrue(!s.cancellation_requested_||got.post.cancellation_requested_,'sticky bit regressed');
          if(got.result===2){terminalCount++;requireTrue(got.post.active_job_token_===null,'terminal grant not consumed');
            const post2=execute(q,'accept_job_status',p,got.post);requireTrue(post2.result===0&&eq(post2.post,got.post),'repeat terminal not rejected');}
        }
      }
      checked++;
    }
  for(const active of [false,true])for(const present of [false,true])for(const gm of [false,true])for(const tm of [false,true])
    for(const cancelled of [false,true])for(const ready of [false,true]){
      const s={context_generation_:'1',active_job_token_:present?'18446744073709551615':null,phase_:5,completed_basis_points_:65535,
        active_:active,runtime_known_:false,runtime_available_:true,recipe_enabled_:false,materialized_ready_:ready,cancellation_requested_:cancelled};
      const p={context_generation:gm?'1':'2',job_token:tm?'18446744073709551615':'0'};
      const got=execute(q,'fail_active_job',p,s),want=expected('fail_active_job',p,s);requireTrue(eq(got,want),'fail closed contract mismatch');
      if(got.result){requireTrue(got.post.active_job_token_===null,'failure grant not consumed');requireTrue(!execute(q,'fail_active_job',p,got.post).result,'repeat failure not rejected');}
      failCases++;
    }
  return {checkedStatusPartitionCells:checked,stale,accepted,terminalCount,failCells:failCases,bad,badFirst,
    proofBasis:'all equality/occupancy/active and enum u8 classes; representative u16 order classes only corroborate typed std::max structural identity, not enumerate all values. Untouched fields structurally no write. Actual guarded short-circuit IR ensures optional get only when engaged.',
    universal:'fixed serialized owner/job epoch without reset/regrant. Accepted nonterminal keeps grant, successful terminal/fail resets it, rejected frame leaves it. By induction ≤1 terminal/fail consumption. Progress nondecreasing and cancellation/ready sticky within admitted operations. Generation/token numeric guard exact; actual hidden identity requires separate no-collision observer-fiber condition.',
    generationWrap:'UNKNOWN; reset_context explicitly wraps generation and regrant/queued event schedule not qualified',
    hiddenIdentity:'(owner, context lifetime, job occurrence) not simply (generation,token); exact numeric comparison is necessary, not universally sufficient for hidden freshness without source lifetime proof'};
}
const original=makeUnit('original'),mutant=makeUnit('mutant');
const a=qualify(original),m=qualify(mutant);
requireTrue(a.qualification==='QUALIFIED_SERIALIZED_FIXED_EPOCH'&&m.qualification==='PREMISE_FAIL','wrong qualification result');
const ca=check(a),cm=check(m);
requireTrue(ca.bad===0&&cm.bad>0,'mutation did not produce counterexample');
const orig=read('original/edit_raw_foundation_state.cpp'),mut=read('mutant/edit_raw_foundation_state.cpp'),header=read('original/edit_raw_foundation_state.hpp');
requireTrue(sha(orig)==='2cbe6eb9276e32c950971cb25eeae45920aa3664a100c18aad8afe4f67a0d652'&&sha(header)==='389cdc990e49fe91fe92ab6cce2e60309f5e3eec71b347756a92f30666a8cbe8','fixed source hash');
requireTrue(header.equals(read('mutant/edit_raw_foundation_state.hpp')),'mutant header differs');
const loc=a.functions.accept_job_status.source, ml=m.functions.accept_job_status.source;
const expectedMutation=Buffer.from(loc.text.replace('context_generation != context_generation_ || ',''));
requireTrue(expectedMutation.equals(Buffer.from(ml.text))&&Buffer.concat([orig.subarray(0,loc.start),expectedMutation,orig.subarray(loc.end)]).equals(mut),'nonisolated source mutation');
const E={format:'sbs.cpp-source-epoch-qualification/1',sourceRevision:rootRevision,
  sourcePath:sourceRel,headerPath:headerRel,originalSourceSha256:sha(orig),headerSha256:sha(header),mutantSourceSha256:sha(mut),
  astSha256:sha(dump),astWrapperSha256:sha(read('ast-wrapper.cpp')),cxx:'C++20',
  original:a,mutant:m,originalCheck:ca,mutantCheck:cm,
  assumptions:['serialized single-owner calls; no data race or concurrent mutation; no atomicity claim',
    'fixed context/job epoch, no reset or new grant in admitted history; exact native numeric equality not cross-generation identity',
    'std::optional<uint64_t> and std::max(uint16_t) primitive semantics, short-circuit C++ logic; named helpers traced by exact declaration IDs',
    'external controller/Qt schedule, actual hidden job identity, wrap/ABA and materialization/device effects UNKNOWN']};
writeFileSync('static-evidence-normalized.json',JSON.stringify(E,null,2)+'\n');
console.log(JSON.stringify({original:a.qualification,mutant:m.qualification,reset:a.functions.reset_context,
  originalCheck:{...ca,badFirst:undefined},mutantBad:cm.bad,mutantFirst:cm.badFirst,sha256:sha(read('static-evidence-normalized.json'))},null,2));

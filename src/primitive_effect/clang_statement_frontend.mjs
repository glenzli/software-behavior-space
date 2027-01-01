// Bounded synthetic C++ typed-syntax adapter. No compiler invocation,
// primitive normal-response authority, current Wave source, or solver here.
import {declarations} from '../behavior/clang.mjs';
import {span,digest,sha,same,need} from '../qualified_cut/admission.mjs';
const OWNER='SbsTypedStatementFixture',ENTRY='collectRetired';
const ATOMIC='std::atomic<unsigned int>',VECTOR='std::vector<std::shared_ptr<SbsStatementPayload>>';
const BOUND='<bound member function type>',U32='unsigned int';
const kid=n=>n?.inner??[],ks=n=>kid(n).map(x=>x.kind),typ=n=>n?.type?.qualType;
const only=(a,why)=>{need(a.length===1,why);return a[0];};
const token=s=>typeof s==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,95}$/.test(s);
const rawID=x=>typeof x==='string'&&x.length>0&&x.length<=128;
const scalar={u32:U32,bool:'bool'};
export const ARTIFACT='sbs.synthetic-clang-typed-statement-roster/1';
export function inspectSyntax(raw,docs,sourceFile){
 // Internal syntax inspection. Actual capture admission must independently
 // bind exact source bytes+raw AST+producer receipt before invoking.
 need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=65536&&typeof sourceFile==='string'&&
  /^[A-Za-z0-9_-]+\.cpp$/.test(sourceFile)&&Array.isArray(docs)&&docs.length<=64,'CLANG_STMT_SOURCE_INPUT');
 const sourceSHA=sha(raw),ledger=[],bindings=new Map(),methodIDs=new Map(),prefix='synthetic/'+sourceSHA+'/';
 const root=only(docs.filter(n=>n.kind==='CXXRecordDecl'&&n.completeDefinition&&n.name===OWNER),'CLANG_STMT_OWNER_ROOT');
 need(!root.bases?.length&&!root.isDependentType&&root.loc?.file===sourceFile,'CLANG_STMT_OWNER_SHAPE');
 function range(node,parent=null){
  const b=node?.range?.begin,e=node?.range?.end;
  const ok=x=>x&&!x.expansionLoc&&!x.spellingLoc&&!x.includedFrom&&(!Object.hasOwn(x,'file')||x.file===sourceFile)&&
   Number.isInteger(x.offset);
  need(ok(b)&&ok(e)&&Number.isInteger(e.tokLen)&&e.tokLen>0,'CLANG_STMT_PHYSICAL_SOURCE_RANGE');
  const r=span(raw,sourceFile,b.offset,e.offset+e.tokLen);
  if(parent)need(r.start>=parent.start&&r.end<=parent.end,'CLANG_STMT_CONTAINED_RANGE');
  return r;
 }
 function anchor(role,n,parent=null,extra={}){
  const s=range(n,parent),site=prefix+role+'-'+s.start+'-'+s.end+'-'+ledger.length;
  const item={site,role,anchor:s,astKind:n.kind,astType:typ(n)??null,...extra};
  ledger.push(item);return item;
 }
 function lex(n,parent,text){
  const r=range(n,parent);need(raw.subarray(r.start,r.end).toString('utf8')===text,'CLANG_STMT_SOURCE_TOKEN');return r;
 }
 function nameLoc(n,where){
  const q=n.loc;
  need(q&&!q.expansionLoc&&!q.spellingLoc&&!q.includedFrom&&(!Object.hasOwn(q,'file')||q.file===sourceFile)&&
   Number.isInteger(q.offset)&&Number.isInteger(q.tokLen)&&q.tokLen>0&&token(n.name),'CLANG_STMT_DECL_NAME_LOCATION');
  const a=span(raw,sourceFile,q.offset,q.offset+q.tokLen,{text:n.name});
  need(a.start>=where.start&&a.end<=where.end,'CLANG_STMT_NAME_RANGE');return a;
 }
 const owner=anchor('owner',root);
 const fields=kid(root).filter(n=>n.kind==='FieldDecl');
 need(fields.length===2,'CLANG_STMT_OWNER_FIELDS');
 const reader=only(fields.filter(n=>n.name==='readers_'),'CLANG_STMT_READER_FIELD'),retired=only(fields.filter(n=>n.name==='retired_'),'CLANG_STMT_RETIRED_FIELD');
 need(typ(reader)===ATOMIC&&typ(retired)===VECTOR&&rawID(reader.id)&&rawID(retired.id)&&reader.id!==retired.id,
  'CLANG_STMT_FIELD_TYPE');
 const ra=anchor('reader-field',reader,owner.anchor),va=anchor('retired-field',retired,owner.anchor);
 ra.nameAnchor=nameLoc(reader,ra.anchor);va.nameAnchor=nameLoc(retired,va.anchor);
 const method=only(kid(root).filter(n=>n.kind==='CXXMethodDecl'&&n.name===ENTRY),'CLANG_STMT_METHOD_IDENTITY');
 need(typ(method)==='bool ()'&&!method.isImplicit&&!method.virtual&&!method.pure&&!method.storageClass&&
  !method.variadic&&!method.explicitlyDeleted&&same(ks(method),['CompoundStmt']),'CLANG_STMT_METHOD_SHAPE');
 // Explicit other declarations cannot enter this fixture roster. Compiler
 // implicit class/special members are excluded, not claimed to run/complete.
 need(kid(root).every(n=>n===method||fields.includes(n)||n.kind==='AccessSpecDecl'||
  n.isImplicit===true&&['CXXRecordDecl','CXXMethodDecl','CXXConstructorDecl','CXXDestructorDecl'].includes(n.kind)),
  'CLANG_STMT_UNEXPECTED_EXPLICIT_OWNER_MEMBER');
 const ma=anchor('method',method,owner.anchor);ma.nameAnchor=nameLoc(method,ma.anchor);
 const compound=kid(method)[0],ba=anchor('body',compound,ma.anchor);
 const outside=Object.freeze({constructorsAndDestructors:'NOT_ANALYZED',caller:'ABSENT',externalLibraryBodies:'NOT_CAPTURED'});
 function rememberMethod(name,id){
  need(rawID(id)&&(!methodIDs.has(name)||methodIDs.get(name)===id)&&
   ![...methodIDs].some(([k,v])=>k!==name&&v===id),'CLANG_STMT_MEMBER_BINDING');methodIDs.set(name,id);
 }
 function member(n,op,parent){
  const load=op==='LoadSC',read=op==='ReadEmpty',name=load?'load':read?'empty':'clear';
  need(n.kind==='CXXMemberCallExpr'&&typ(n)===(load?U32:read?'bool':'void')&&kid(n).length===(load?2:1),
   'CLANG_STMT_MEMBER_CALL_SHAPE');
  const ca=anchor('call-'+name,n,parent),m=kid(n)[0];
  need(m.kind==='MemberExpr'&&m.name===name&&typ(m)===BOUND&&m.isArrow===false&&kid(m).length===1,
   'CLANG_STMT_MEMBER_ROLE');
  rememberMethod(name,m.referencedMemberDecl);
  const mA=anchor('member-'+name,m,ca.anchor);let receiver=kid(m)[0],rA=mA.anchor;
  if(load||read){
   const cast=load?'UncheckedDerivedToBase':'NoOp',to=load?'const std::__atomic_base<unsigned int, false>':'const '+VECTOR;
   need(receiver.kind==='ImplicitCastExpr'&&receiver.castKind===cast&&typ(receiver)===to&&kid(receiver).length===1,
    'CLANG_STMT_RECEIVER_CAST');
   rA=anchor('receiver-cast-'+name,receiver,mA.anchor).anchor;receiver=kid(receiver)[0];
  }
  const field=load?reader:retired,fa=load?ra:va;
  need(receiver.kind==='MemberExpr'&&receiver.referencedMemberDecl===field.id&&receiver.name===field.name&&
   typ(receiver)===typ(field)&&receiver.isArrow===true&&same(ks(receiver),['CXXThisExpr']),
   'CLANG_STMT_DIRECT_FIELD_IDENTITY');
  const rr=anchor('receiver-field-'+name,receiver,rA,{fieldDeclarationRef:fa.anchor.ref});
  lex(receiver,rA,field.name);
  const self=kid(receiver)[0];need(self.implicit===true&&typ(self)===OWNER+' *','CLANG_STMT_DIRECT_THIS');
  anchor('implicit-this-'+name,self,rr.anchor);
  if(load){
   const order=kid(n)[1];
   need(order.kind==='ImplicitCastExpr'&&order.castKind==='LValueToRValue'&&typ(order)==='std::memory_order'&&
    same(ks(order),['DeclRefExpr']),'CLANG_STMT_SEQ_CST_CAST');
   const oa=anchor('order-cast',order,ca.anchor),q=kid(order)[0];
   need(q.referencedDecl?.kind==='VarDecl'&&q.referencedDecl.name==='memory_order_seq_cst'&&
    q.referencedDecl.type?.qualType==='const std::memory_order'&&typ(q)==='const std::memory_order'&&kid(q).length===0,
    'CLANG_STMT_SEQ_CST_DECL');
   anchor('seq-cst',q,oa.anchor);lex(q,oa.anchor,'std::memory_order_seq_cst');
  }
  return {kind:load||read?'PrimitiveRead':'PrimitiveWrite',primitive:op,site:ca.site,
   declaredLocationRole:load?'readerCount':'retiredVector',typedReceiverRole:'DIRECT_THIS_FIELD_CHECKED',
   ...(load||read?{resultType:load?'u32':'bool'}:{}),...(load?{memoryOrder:'SeqCst'}:{})};
 }
 function expr(n,want,parent){
  need(Object.hasOwn(scalar,want),'CLANG_STMT_SCALAR_TYPE');
  if(n.kind==='CXXMemberCallExpr')return member(n,want==='u32'?'LoadSC':'ReadEmpty',parent);
  need(n.kind==='ImplicitCastExpr'&&n.castKind==='LValueToRValue'&&typ(n)===scalar[want]&&
   same(ks(n),['DeclRefExpr']),'CLANG_STMT_LOCAL_VALUE_CAST');
  const cast=anchor('local-value-cast',n,parent),d=kid(n)[0],ref=d.referencedDecl;
  const b=bindings.get(ref?.id);
  need(b&&b.type===want&&ref.kind==='VarDecl'&&ref.name===b.name&&
   ref.type?.qualType==='const '+scalar[want]&&typ(d)==='const '+scalar[want]&&
   d.valueCategory==='lvalue'&&kid(d).length===0,'CLANG_STMT_LOCAL_DEF_USE');
  const a=anchor('local-use',d,cast.anchor,{definitionAnchorRef:b.definitionAnchorRef});
  lex(d,cast.anchor,b.name);return {kind:'Use',site:a.site,binderRef:b.binderRef,type:want};
 }
 const statements=[];let ifs=0,last=ba.anchor.start;
 for(const [i,n] of kid(compound).entries()){
  const r=range(n,ba.anchor);need(r.start>=last,'CLANG_STMT_BODY_SOURCE_ORDER');last=r.end;
  if(n.kind==='DeclStmt'){
   need(i+1<kid(compound).length&&same(ks(n),['VarDecl']),'CLANG_STMT_DECL_STATEMENT');
   const da=anchor('declare',n,ba.anchor),vd=kid(n)[0],t=typ(vd);
   const want=t==='const unsigned int'?'u32':t==='const bool'?'bool':null;
   need(want&&rawID(vd.id)&&!bindings.has(vd.id)&&token(vd.name)&&!vd.storageClass&&!vd.tls&&
    !vd.constexpr&&vd.init==='c'&&kid(vd).length===1,'CLANG_STMT_IMMUTABLE_LOCAL_DECL');
   const binder=anchor('binder',vd,da.anchor),name=nameLoc(vd,binder.anchor);
   binder.nameAnchor=name;
   const initializer=expr(kid(vd)[0],want,binder.anchor);
   const ref=prefix+'binder-definition-'+binder.anchor.start+'-'+binder.anchor.end+'-'+statements.length;
   bindings.set(vd.id,{binderRef:ref,definitionAnchorRef:binder.anchor.ref,name:vd.name,type:want});
   binder.binderRef=ref;
   statements.push({kind:'Declare',site:da.site,binderRef:ref,type:want,const:true,initializer});continue;
  }
  if(n.kind==='IfStmt'){
   need(i+1<kid(compound).length&&++ifs===1&&!n.hasElse&&!n.hasInit&&!n.hasVar&&kid(n).length===2,
    'CLANG_STMT_IF_SHAPE');
   const ia=anchor('if',n,ba.anchor),[g,action]=kid(n);
   need(g.kind==='BinaryOperator'&&g.opcode==='=='&&typ(g)==='bool'&&kid(g).length===2,'CLANG_STMT_BUILTIN_GUARD');
   const ga=anchor('guard',g,ia.anchor),[left,right]=kid(g);
   need(right.kind==='ImplicitCastExpr'&&right.castKind==='IntegralCast'&&typ(right)===U32&&same(ks(right),['IntegerLiteral'])&&
    typ(kid(right)[0])==='int'&&kid(right)[0].value==='0'&&kid(kid(right)[0]).length===0,'CLANG_STMT_TYPED_ZERO');
   const za=anchor('zero-cast',right,ga.anchor);anchor('zero-literal',kid(right)[0],za.anchor);lex(kid(right)[0],za.anchor,'0');
   const operand=expr(left,'u32',ga.anchor);
   let clear=action,cp=ia.anchor;
   if(clear.kind==='CompoundStmt'){
    need(kid(clear).length===1,'CLANG_STMT_THEN_SINGLETON');cp=anchor('then-compound',clear,ia.anchor).anchor;clear=kid(clear)[0];
   }
   statements.push({kind:'If',site:ia.site,condition:{kind:'EqualTypedZero',site:ga.site,operand,zeroType:'u32',zeroValue:0},
    then:[member(clear,'ClearOrdered',cp)],else:[]});continue;
  }
  need(n.kind==='ReturnStmt'&&i===kid(compound).length-1&&kid(n).length===1,'CLANG_STMT_ONLY_FINAL_RETURN');
  const a=anchor('return',n,ba.anchor);
  statements.push({kind:'Return',site:a.site,type:'bool',expression:expr(kid(n)[0],'bool',a.anchor)});
 }
 need(statements.length>0&&statements.length<=24&&statements.at(-1).kind==='Return','CLANG_STMT_FINAL_RETURN_REQUIRED');
 const body={format:ARTIFACT,sourceFile,sourceSHA,ownerName:OWNER,entry:ENTRY,
  tree:{type:'bool()',directOwner:true,statements},ledger,
  fieldRoles:{readerCount:ra.anchor.ref,retiredVector:va.anchor.ref},outside,
  completeSupportedBodyRoster:true,typedSourceAuthority:'SYNTHETIC_TYPED_SYNTAX_ONLY_REQUIRES_EXACT_CAPTURE_ADMISSION',
  externalResponseAuthority:'NOT_ESTABLISHED',actualRuntime:'UNKNOWN',mayPromoteLive:false};
 return {...body,syntaxRef:digest(body)};
}
export function lowerCapturedSyntax(raw,astRaw,capture,sourceFile){
 // This function checks source/AST byte identity against a prior independently
 // admitted capture record. It does not validate a self-issued capture claim.
 const rec=capture.captures?.[sourceFile];
 need(capture.mode==='CXX20_SYNTAX_ONLY_FILTERED_AST_NO_APP_NO_EXECUTION_NO_LINK'&&
  rec?.exitCode===0&&rec.sourceSHA===sha(raw)&&rec.astSHA===sha(astRaw)&&
  rec.astBytes===astRaw.length&&astRaw.length<=4*1024*1024&&Buffer.from(astRaw.toString('utf8')).equals(astRaw),
  'CLANG_STMT_CAPTURE_BINDING');
 const syntax=inspectSyntax(raw,declarations(astRaw.toString('utf8')),sourceFile);
 return {syntax,captureRef:capture.seal,rawASTSHA:rec.astSHA,
  conditionalInterpretationNotEstablished:true,actualRuntime:'UNKNOWN'};
}

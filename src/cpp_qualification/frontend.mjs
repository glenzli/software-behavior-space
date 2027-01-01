// Only independently inspect the pinned, typed Wave declaration AST. External
// library functions are surface-bound by source and typed receiver; their body
// semantics are inherited from the fixed Stage38/42 qualified fixture, not
// established by this AST alone. Do not persist Clang process-local IDs.
import {span,need,same,SOURCE} from './admission.mjs';
const type=n=>n?.type?.qualType;
const kids=n=>n?.inner??[];
const kinds=n=>kids(n).map(x=>x.kind);
const atomic='std::atomic<std::uint32_t>',vec='std::vector<std::shared_ptr<echo::audio::PlaybackStream>>';
const bound='<bound member function type>';
const only=(xs,reason)=>{need(xs.length===1,reason);return xs[0];};
export function inspect(D,entry){
 const root=only(D.ast.filter(x=>x.kind==='CXXRecordDecl'&&x.name==='PlaybackSessionHandoff'&&x.completeDefinition),'CPPQUAL_AST_ROOT');
 const f=only(kids(root).filter(n=>n.kind==='CXXMethodDecl'&&n.name===entry),'CPPQUAL_METHOD_IDENTITY');
 const body=only(kids(f).filter(n=>n.kind==='CompoundStmt'),'CPPQUAL_METHOD_BODY');
 const anchors={};
 function anchor(id,n,expectedText){
  need(!Object.hasOwn(anchors,id),'CPPQUAL_DUPLICATE_ANCHOR');
  const b=n.range?.begin,e=n.range?.end;
  need(b&&!b.expansionLoc&&!b.spellingLoc&&e&&!e.expansionLoc&&!e.spellingLoc&&
   Number.isInteger(b.offset)&&Number.isInteger(e.offset)&&Number.isInteger(e.tokLen),'CPPQUAL_PHYSICAL_SOURCE_RANGE');
  const a=span(D.raw,SOURCE,b.offset,e.offset+e.tokLen,expectedText===undefined?{}:{text:expectedText});
  anchors[id]=a;return a.ref;
 }
 anchor('entry',f);anchor('body',body);
 if(entry==='publish'){
  // Surface census only. In particular CXXOperatorCallExpr, shared ownership,
  // move, nested method call and implicit temporaries do not become effects.
  const sites=[];
  function visit(n){
   if(['IfStmt','ReturnStmt','CXXMemberCallExpr','CXXOperatorCallExpr','CallExpr','CXXConstructExpr','CXXBindTemporaryExpr',
    'CXXThrowExpr','ExprWithCleanups'].includes(n.kind)){
    const id='site'+sites.length;anchor(id,n);
    sites.push({kind:n.kind,anchor:id,type:type(n)??null,status:'OPEN_NOT_A_SEMANTIC_EFFECT'});
   }
   for(const child of kids(n))visit(child);
  }
  visit(body);
  need(sites.filter(x=>x.kind==='IfStmt').length===2&&sites.filter(x=>x.kind==='ReturnStmt').length===1&&
   sites.some(x=>x.kind==='CXXOperatorCallExpr'),'CPPQUAL_PUBLISH_SURFACE_DRIFT');
  return {status:'UNKNOWN',reason:'ownership-alias-move-overload-and-nested-call-outside-qualified-cut',anchors,
   sourceRoster:{completeness:'OPEN_SYNTAX_ONLY_NO_SEMANTIC_ROSTER',branches:[],syntaxSites:sites},
   semanticEffects:null,externalLibraryAuthority:'UNKNOWN'};
 }
 need(entry==='collectRetired'&&type(f)==='bool ()'&&same(kinds(f),['CompoundStmt','WarnUnusedResultAttr'])&&
  same(kinds(body),['IfStmt','ReturnStmt']),'CPPQUAL_COLLECT_METHOD_SHAPE');
 const [if_,ret]=kids(body);
 need(!if_.hasElse&&!if_.hasInit&&!if_.hasVar&&same(kinds(if_),['BinaryOperator','CXXMemberCallExpr'])&&
  same(kinds(ret),['CXXMemberCallExpr']),'CPPQUAL_COLLECT_CONTROL');
 const [guard,clear]=kids(if_),[empty]=kids(ret),[load,zero]=kids(guard);
 need(guard.opcode==='=='&&type(guard)==='bool'&&same(kinds(guard),['CXXMemberCallExpr','ImplicitCastExpr'])&&
  zero.castKind==='IntegralCast'&&type(zero)==='unsigned int'&&same(kinds(zero),['IntegerLiteral'])&&
  kids(zero)[0].value==='0'&&type(kids(zero)[0])==='int','CPPQUAL_COLLECT_ZERO_GUARD');
 const field=name=>only(kids(root).filter(n=>n.kind==='FieldDecl'&&n.name===name),'CPPQUAL_FIELD_IDENTITY');
 const readers=field('readers_'),retired=field('retired_');
 need(type(readers)===atomic&&readers.type.desugaredQualType==='std::atomic<unsigned int>'&&type(retired)===vec&&
  readers.id&&retired.id&&readers.id!==retired.id,'CPPQUAL_FIELD_TYPE_OR_ALIAS');
 anchor('readerField',readers);anchor('retiredField',retired);
 // Member calls typed against a direct this field. The only allowed receiver
 // adapters are the archived base cast for atomic load and const cast for empty.
 function methodCall(call,{method,returnType,owner,cast,args}){
  need(call.kind==='CXXMemberCallExpr'&&type(call)===returnType&&kids(call).length===args+1,'CPPQUAL_CALL_SHAPE');
  const member=kids(call)[0];
  need(member.kind==='MemberExpr'&&member.name===method&&type(member)===bound&&member.isArrow===false&&
   typeof member.referencedMemberDecl==='string'&&kids(member).length===1,'CPPQUAL_CALL_BINDING');
  let r=kids(member)[0];
  if(cast){
   need(r.kind==='ImplicitCastExpr'&&r.castKind===cast.kind&&type(r)===cast.type&&kids(r).length===1,'CPPQUAL_CALL_RECEIVER_CAST');
   r=kids(r)[0];
  }
  need(r.kind==='MemberExpr'&&r.name===owner.name&&r.referencedMemberDecl===owner.id&&
   type(r)===type(owner)&&r.isArrow===true&&same(kinds(r),['CXXThisExpr'])&&
   type(kids(r)[0])==='PlaybackSessionHandoff *'&&kids(r)[0].implicit===true,'CPPQUAL_DIRECT_THIS_FIELD');
  return {member,receiver:r,other:kids(call).slice(1)};
 }
 const a=methodCall(load,{method:'load',returnType:'unsigned int',owner:readers,args:1,
  cast:{kind:'UncheckedDerivedToBase',type:'const std::__atomic_base<unsigned int, false>'}});
 const [order]=a.other;
 need(order.kind==='ImplicitCastExpr'&&type(order)==='std::memory_order'&&order.castKind==='LValueToRValue'&&
  same(kinds(order),['DeclRefExpr']),'CPPQUAL_ORDER_CAST');
 const orderDecl=kids(order)[0];
 need(orderDecl.referencedDecl?.kind==='VarDecl'&&orderDecl.referencedDecl.name==='memory_order_seq_cst'&&
  orderDecl.referencedDecl.type?.qualType==='const std::memory_order'&&type(orderDecl)==='const std::memory_order'&&
  kids(orderDecl).length===0,'CPPQUAL_SEQ_CST_DECLARATION');
 const b=methodCall(clear,{method:'clear',returnType:'void',owner:retired,args:0});
 const c=methodCall(empty,{method:'empty',returnType:'bool',owner:retired,args:0,cast:{kind:'NoOp',type:'const '+vec}});
 // These exact byte spans also establish the source fallback text beside the
 // archived AST, rather than accepting external symbol spellings self-reported
 // by the candidate effect roster.
 anchor('if',if_);anchor('guard',guard,'readers_.load(std::memory_order_seq_cst) == 0');
 anchor('load',load,'readers_.load(std::memory_order_seq_cst)');anchor('order',order,'std::memory_order_seq_cst');anchor('zero',zero,'0');
 anchor('clear',clear,'retired_.clear()');anchor('return',ret,'return retired_.empty()');
 anchor('empty',empty,'retired_.empty()');
 anchor('loadReceiver',a.receiver,'readers_');anchor('clearReceiver',b.receiver,'retired_');anchor('emptyReceiver',c.receiver,'retired_');
 const event=(access,slot,operation,order,anchor)=>({access,slot,operation,order,anchor});
 const loadEffect=event('READ','readerCount','atomic load','SeqCst','guard'),
  clearEffect=event('WRITE','retiredNonempty','vector clear','serial source order','clear'),
  emptyEffect=event('READ','retiredNonempty','vector empty (observed bit is nonempty)','serial source order','return'),
  exit=event('EXIT',null,'return bool','serial source order','return');
 // Derived independently from method control shape (if has no else, common
 // unconditional return after if). No input/requirement can omit a branch.
 const branches=[
  {id:'zero',guardValue:true,exitKind:'RETURN_TO_CALLER',events:[loadEffect,clearEffect,emptyEffect,exit]},
  {id:'nonzero',guardValue:false,exitKind:'RETURN_TO_CALLER',events:[loadEffect,emptyEffect,exit]},
 ];
 return {status:'QUALIFIED_CONDITIONAL_SOURCE_ROSTER',reason:null,anchors,
  sourceRoster:{completeness:'EXACT_NARROW_ARCHIVED_AST_BRANCH_ROSTER',branches,
   guard:{kind:'EQUAL_ZERO',anchor:'guard',sourceValue:'SeqCst load on direct this.readers_'},
   commonExit:{kind:'RETURN_BOOL',anchor:'return',sourceValue:'empty() on direct this.retired_'},
   receiverFields:{readerCount:{declaration:'readerField',type:atomic,origin:'same direct this receiver'},
    retiredNonempty:{declaration:'retiredField',type:vec,origin:'same direct this receiver'}},
   syntaxSites:['if','guard','load','order','zero','clear','return','empty'].map(id=>({anchor:id,status:'EXACT_SOURCE_SPAN'}))},
  semanticEffects:'INHERITED_FIXED_STAGE38_42_PROJECTED_FIXTURE_CONTRACT_ONLY',
  externalLibraryAuthority:'AST_RECEIVER_BINDING_ONLY; EXTERNAL_METHOD_BODIES_NOT_IN_CAPTURE'};
}

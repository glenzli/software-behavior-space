// Independently rederive exact typed ACE-RMW + RAII reference/slot skeleton.
// Fixture caller is pinned source-text contract, not a compiled caller AST.
// Real test and product callers remain OPEN; no invented destructor lifetime.
import {span,need,same,SOURCE,PROBE_FILE,PROBE_SHA,TEST_FILE,TEST_SHA,sha} from './admission.mjs';
import {inspect as collectInspect} from '../cpp_qualification/frontend.mjs';
const kids=n=>n?.inner??[],type=n=>n?.type?.qualType,kinds=n=>kids(n).map(c=>c.kind);
const only=(xs,r)=>{need(xs.length===1,r);return xs[0];};
const atomic='std::atomic<std::uint32_t>',pointer='echo::audio::PlaybackStream *';
export function inspectRelease(D){
 const root=only(D.ast.filter(x=>x.kind==='CXXRecordDecl'&&x.name==='PlaybackSessionHandoff'&&x.completeDefinition),'RAII_RELEASE_AST_OWNER');
 const R=only(kids(root).filter(x=>x.kind==='CXXRecordDecl'&&x.name==='Read'&&x.completeDefinition),'RAII_RELEASE_AST_READ');
 const anchors={};function a(id,n,text){
  need(!Object.hasOwn(anchors,id),'RAII_RELEASE_DUPLICATE_ANCHOR');const b=n?.range?.begin,e=n?.range?.end;
  need(b&&e&&!b.expansionLoc&&!b.spellingLoc&&!e.expansionLoc&&!e.spellingLoc&&Number.isInteger(b.offset)&&Number.isInteger(e.offset)&&Number.isInteger(e.tokLen),
   'RAII_RELEASE_PHYSICAL_AST_RANGE');return anchors[id]=span(D.raw,SOURCE,b.offset,e.offset+e.tokLen,text===undefined?{}:{text});
 }
 const fields=kids(root).filter(x=>x.kind==='FieldDecl'),rf=kids(R).filter(x=>x.kind==='FieldDecl');
 need(!root.bases?.length&&!R.bases?.length&&same(fields.map(f=>[f.name,type(f)]),[['readers_',atomic],['callback_','std::atomic<'+pointer+'>'],
 ['current_','std::shared_ptr<echo::audio::PlaybackStream>'],['retired_','std::vector<std::shared_ptr<echo::audio::PlaybackStream>>']])&&
 same(rf.map(f=>[f.name,type(f)]),[['owner_','PlaybackSessionHandoff &'],['session_',pointer]])&&
 new Set([...fields,...rf].map(x=>x.id)).size===6,'RAII_RELEASE_OWNER_OR_READ_FIELDS');
 const [readers,callback,current,retired]=fields,[owner,session]=rf;
 need(readers.type.desugaredQualType==='std::atomic<unsigned int>'&&same(kinds(owner),[])&&same(kinds(session),[]),'RAII_RELEASE_ATOMIC_OR_MEMBER_TYPE');
 for(const f of [...fields,...rf])a('field_'+f.name,f);
 const ctor=only(kids(R).filter(x=>x.kind==='CXXConstructorDecl'&&type(x)==='void (PlaybackSessionHandoff &)'&&kids(x).some(y=>y.kind==='CompoundStmt')),'RAII_RELEASE_CTOR');
 const copy=only(kids(R).filter(x=>x.kind==='CXXConstructorDecl'&&type(x)==='void (const Read &)'),'RAII_RELEASE_COPY');
 const assign=only(kids(R).filter(x=>x.kind==='CXXMethodDecl'&&x.name==='operator='&&type(x)==='Read &(const Read &)'),'RAII_RELEASE_ASSIGN');
 const dtor=only(kids(R).filter(x=>x.kind==='CXXDestructorDecl'&&x.name==='~Read'),'RAII_RELEASE_DTOR');
 need(copy.explicitlyDeleted===true&&assign.explicitlyDeleted===true&&kids(R).filter(x=>x.kind==='CXXConstructorDecl').length===2&&
  kids(R).filter(x=>x.kind==='CXXMethodDecl'&&x.name==='operator=').length===1&&
  R.definitionData?.copyCtor?.userDeclared===true&&R.definitionData?.copyAssign?.userDeclared===true&&
  same(R.definitionData.moveCtor,{})&&same(R.definitionData.moveAssign,{})&&R.definitionData.dtor?.userDeclared===true,
  'RAII_RELEASE_COPY_MOVE_LIFETIME');
 need(type(dtor)==='void () noexcept'&&same(kinds(dtor),['CompoundStmt'])&&same(kinds(kids(dtor)[0]),['CXXMemberCallExpr'])&&
  same(kinds(ctor),['ParmVarDecl','CXXCtorInitializer','CompoundStmt']),'RAII_RELEASE_DTOR_CTOR_SHAPE');
 const [parameter,initializer,body]=kids(ctor),[dtorBody]=kids(dtor),[sub]=kids(dtorBody);
 need(type(parameter)==='PlaybackSessionHandoff &'&&parameter.name==='owner'&&initializer.anyInit?.id===owner.id&&
  same(kinds(initializer),['DeclRefExpr'])&&kids(initializer)[0].referencedDecl?.id===parameter.id&&
  kids(initializer)[0].referencedDecl?.kind==='ParmVarDecl'&&type(kids(initializer)[0])==='PlaybackSessionHandoff'&&
  same(kinds(body),['CXXMemberCallExpr','BinaryOperator']),'RAII_RELEASE_OWNER_REFERENCE_BINDING');
 a('readClass',R);a('constructor',ctor);a('constructorParameter',parameter);a('ownerInitParameter',kids(initializer)[0],'owner');
 a('copyDeleted',copy,'Read(const Read&) = delete');a('assignDeleted',assign,'Read& operator=(const Read&) = delete');a('destructor',dtor);a('destructorBody',dtorBody);
 function order(n){
  need(n.kind==='ImplicitCastExpr'&&n.castKind==='LValueToRValue'&&type(n)==='std::memory_order'&&same(kinds(n),['DeclRefExpr'])&&
   kids(n)[0].referencedDecl?.kind==='VarDecl'&&kids(n)[0].referencedDecl?.name==='memory_order_seq_cst'&&
   kids(n)[0].referencedDecl?.type?.qualType==='const std::memory_order'&&type(kids(n)[0])==='const std::memory_order','RAII_RELEASE_ORDER');
 }
 function receiver(n,f){
  need(n.kind==='MemberExpr'&&n.name===f.name&&type(n)===type(f)&&n.referencedMemberDecl===f.id&&n.isArrow===false&&same(kinds(n),['MemberExpr']),
   'RAII_RELEASE_ATOMIC_OWNER_FIELD');
  const o=kids(n)[0];need(o.name==='owner_'&&o.referencedMemberDecl===owner.id&&type(o)==='PlaybackSessionHandoff'&&o.isArrow===true&&
   same(kinds(o),['CXXThisExpr'])&&kids(o)[0].implicit===true&&type(kids(o)[0])==='PlaybackSessionHandoff::Read *','RAII_RELEASE_DIRECT_READ_THIS_OWNER');
 }
 function rmw(n,name,prefix){
  need(n.kind==='CXXMemberCallExpr'&&type(n)==='unsigned int'&&same(kinds(n),['MemberExpr','ImplicitCastExpr','ImplicitCastExpr']),
   'RAII_RELEASE_RMW_CALL');const [m,one,sc]=kids(n);
  need(m.name===name&&type(m)==='<bound member function type>'&&m.isArrow===false&&typeof m.referencedMemberDecl==='string'&&
   same(kinds(m),['ImplicitCastExpr']),'RAII_RELEASE_RMW_MEMBER');const c=kids(m)[0];
  need(c.castKind==='UncheckedDerivedToBase'&&type(c)==='std::__atomic_base<unsigned int>'&&same(kinds(c),['MemberExpr']),'RAII_RELEASE_ATOMIC_CAST');
  receiver(kids(c)[0],readers);
  need(one.castKind==='IntegralCast'&&type(one)==='unsigned int'&&same(kinds(one),['IntegerLiteral'])&&kids(one)[0].value==='1'&&type(kids(one)[0])==='int',
   'RAII_RELEASE_UNIT_DECREMENT');order(sc);
  a(prefix+'RMW',n,`owner_.readers_.${name}(1, std::memory_order_seq_cst)`);a(prefix+'Receiver',kids(c)[0],'owner_.readers_');a(prefix+'Owner',kids(kids(c)[0])[0],'owner_');a(prefix+'One',one,'1');a(prefix+'Order',sc,'std::memory_order_seq_cst');
  return m.referencedMemberDecl;
 }
 const [add,assignSession]=kids(body);need(rmw(add,'fetch_add','acquire')!==rmw(sub,'fetch_sub','release'),'RAII_RELEASE_DISTINCT_RMW_BINDING');
 // Acquire provenance fixes the Read-local borrowed pointer and reader count.
 // It does not claim fresh product caller analysis, or a value effect of release.
 need(assignSession.opcode==='='&&type(assignSession)===pointer&&same(kinds(assignSession),['MemberExpr','CXXMemberCallExpr']),'RAII_RELEASE_ACQUIRE_BINDING');
 const [lhs,load]=kids(assignSession);need(lhs.referencedMemberDecl===session.id&&lhs.name==='session_'&&lhs.isArrow===true&&same(kinds(lhs),['CXXThisExpr'])&&
  type(kids(lhs)[0])==='PlaybackSessionHandoff::Read *'&&type(load)===pointer&&same(kinds(load),['MemberExpr','ImplicitCastExpr']),'RAII_RELEASE_BORROW_BINDING');
 const [m,sc]=kids(load);need(m.name==='load'&&m.isArrow===false&&type(m)==='<bound member function type>'&&typeof m.referencedMemberDecl==='string'&&same(kinds(m),['ImplicitCastExpr']),
  'RAII_RELEASE_BORROW_LOAD');const cast=kids(m)[0];need(cast.castKind==='UncheckedDerivedToBase'&&type(cast)==='const std::__atomic_base<'+pointer+'>'&&same(kinds(cast),['MemberExpr']),'RAII_RELEASE_BORROW_CAST');
 receiver(kids(cast)[0],callback);order(sc);a('borrowAssign',assignSession,'session_ = owner_.callback_.load(std::memory_order_seq_cst)');a('borrowLoad',load,'owner_.callback_.load(std::memory_order_seq_cst)');
 // The prior source anchor must be the same RMW, not just a name/string match.
 const prev=D.ir.ops.release;
 need(prev.length===1&&prev[0].op==='decReadersSC'&&prev[0].source.start===anchors.releaseRMW.start&&prev[0].source.end===anchors.releaseRMW.end&&
  prev[0].source.sha256===anchors.releaseRMW.sha256&&same(prev[0].readsAndWrites,['owner_','readers_']),'RAII_RELEASE_OLD_ANCHOR_DRIFT');
 const collect=collectInspect(D,'collectRetired');need(same(collect,D.collect.frontend)&&same(collect.anchors,D.collect.anchors)&&
  collect.anchors.readerField.ref===anchors.field_readers_.ref&&collect.anchors.retiredField.ref===anchors.field_retired_.ref,
  'RAII_RELEASE_COLLECT_SAME_SOURCE_FIELDS');
 return {status:'QUALIFIED_TYPED_DESTRUCTOR_SKELETON',anchors,collect,
  ownerAlias:'Read.owner_ reference initializer resolves exact constructor owner parameter; same outer readers_ declaration in add/sub/collect',
  lifetimeShape:'Read has no bases; only reference and raw pointer members; user destructor single RMW; deleted copy/assign, no move declarations',
  destructorBodyEvents:[{kind:'ATOMIC_RMW',operation:'fetch_sub',order:'SeqCst',delta:-1,anchor:anchors.releaseRMW.ref,field:anchors.field_readers_.ref}],
  libraryAuthority:'STANDARD_ATOMIC_AND_OPTIONAL_IDEAL_SEMANTICS_UNDER_FIXED_FIXTURE_CONTRACT_EXTERNAL_BODIES_NOT_CAPTURED',
  dtorCompletion:'not an independent callable/fixture clock; enclosing engaged optional reset completion required'};
}
function textAnchor(raw,file,txt,lo=0,hi=raw.length){
 const s=raw.indexOf(Buffer.from(txt),lo),next=raw.indexOf(Buffer.from(txt),s+1);need(s>=lo&&s+Buffer.byteLength(txt)<=hi&&(next<0||next>=hi),
  'RAII_RELEASE_UNIQUE_SOURCE_TEXT');return span(raw,file,s,s+Buffer.byteLength(txt),{text:txt});
}
export function fixtureCaller(D){
 need(sha(D.probe)===PROBE_SHA,'RAII_RELEASE_FIXTURE_CALLER_DRIFT');const b=D.probe,f=PROBE_FILE;
 const owner=textAnchor(b,f,'PlaybackSessionHandoff owner;'),slots=textAnchor(b,f,'std::array<std::optional<PlaybackSessionHandoff::Read>,2> slots;'),
  retain=textAnchor(b,f,'std::shared_ptr<Stream> a=std::make_shared<Stream>(),b=std::make_shared<Stream>();'),
  acquire=textAnchor(b,f,'case 0:case 1:{if(slots[action])throw std::runtime_error("already active");slots[action].emplace(owner);return "null";}'),
  release=textAnchor(b,f,'case 8:case 9:{if(!slots[action-8])throw std::runtime_error("not acquired");slots[action-8].reset();return "null";}'),
  collect=textAnchor(b,f,'case 2:return owner.collectRetired()?"true":"false";'),
  serial=textAnchor(b,f,'Fixture f;std::string before,after,answer;'),use=textAnchor(b,f,'before=f.state();answer=f.run(action);after=f.state();');
 const guard=textAnchor(b,f,'if(!slots[action-8])throw std::runtime_error("not acquired")',release.start,release.end),
 reset=textAnchor(b,f,'slots[action-8].reset()',release.start,release.end);
 need(retain.start<owner.start&&owner.start<slots.start&&guard.start<reset.start,'RAII_RELEASE_FIXTURE_ORDER');
 return {authority:'EXACT_PINNED_REVIEWED_CALLER_SOURCE_TEXT_AND_OLD_FIXTURE_CONTRACT_NOT_TYPED_CALLER_AST',sourceSHA:PROBE_SHA,
  anchors:{retain,owner,slots,acquire,release,guard,reset,collect,serial,use},
  structuralGuard:'actions8/9 -> slot index 0/1; explicit engaged guard before reset; acquisition emplaces exact same fixture owner; never move/copy live Read in declared driver',
  clock:'one admitted complete fixture optional reset; old null output is void marker, not null pointer. Slot absent at reset completion; no assertion of internal disengage ordering',
  callerAST:'ABSENT_PINNED_TEXT_AND_CONDITIONAL_STANDARD_OPTIONAL_RULE',actualRuntime:'UNKNOWN'};
}
export function testFrontier(D){
 need(sha(D.test)===TEST_SHA,'RAII_RELEASE_TEST_FRONTIER_DRIFT');const b=D.test,f=TEST_FILE;
 const start=b.indexOf('void inFlightReadSurvivesReplaceAndStop('),end=b.indexOf('void repeatedReplacementReclaimsEverySession(');
 need(start>=0&&end>start,'RAII_RELEASE_TEST_ENTRY');const a=(s)=>textAnchor(b,f,s,start,end);
 const caller={entry:span(b,f,start,end),borrow:a('const auto read = handoff.read();'),borrowPointer:a('auto* const borrowed = read.session();'),
  entered:a('entered.release();'),wait:a('finish.acquire();'),firstReset:a('first.reset();'),secondReset:a('second.reset();'),
  collectBefore:a('assert(!handoff.collectRetired());'),finish:a('finish.release();'),join:a('callback.join();'),
  collectAfter:a('assert(handoff.collectRetired());'),destruction:a('assert(sessions.destroyed == 2);'),
  deleter:textAnchor(b,f,'assert(std::this_thread::get_id() == control);\n                    ++destroyed;\n                    delete session;')};
 need(caller.firstReset.start<caller.secondReset.start&&caller.collectBefore.start<caller.finish.start&&caller.finish.start<caller.join.start&&
  caller.join.start<caller.collectAfter.start&&caller.collectAfter.start<caller.destruction.start,'RAII_RELEASE_TEST_ORDER');
 return {status:'UNKNOWN',authority:'EXACT_SUPPLIED_TEST_CALLER_BYTES_SYNTAX_ONLY',sourceSHA:TEST_SHA,anchors:caller,
  blocker:['test caller AST, preprocessing/build configuration and NDEBUG not qualified; assert contains side-effecting publish/collect',
   'std::thread/semaphore/join and same-owner occurrence/full-frame synchronization not yet qualified',
   'external first/second owners reset; final clear may invoke last-owner custom deleters and delete session (the test intends destroyed==2); actual control blocks/hidden strong refs, destructor effects, timing, normal completion and reentry remain unqualified, unlike retained A/B fixture',
   'actual callback and production controller call path/Qt/dynamic reads, resource/exception/physical lifetime remain outside'],
  after:null,outcome:null,exit:null,journal:null,completedClock:null,Rminus:[],Rplus:{kind:'OPEN',carrierClosed:false},actualRuntime:'UNKNOWN',mayPromoteLive:false};
}

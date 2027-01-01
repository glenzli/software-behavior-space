// Narrow archived syntax intake. No candidate-supplied AST or general Rust parser.
// Does not call rustOffline, cargo, rustc, source application, or user-supplied code.
import {readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ROOT,RUST,pinned,sha,digest,same,span,lineSpan,need} from '../qualified_cut/admission.mjs';
const here=fileURLToPath(import.meta.url),providerFormat='sbs.rust-shadow-lookup-syntax/1';
const file='crates/shadow-desktop-bridge/src/preview_render_registry.rs';
const lookupAstPin='5e1c0b873c104ea0866b06751d0158a1ca60af492013c7c306e61a6698a9e524';
export const STAGE42='experiments/qualified-cut/receipts/proof.json',stagePin='bbc33f4b4c54812491781414166e4b225496a653cbbe0c1f0b8da34c0ab1e025';
function member(name,manifest,expected){
  need(Object.hasOwn(manifest.files,name)&&manifest.files[name].sha256===expected,'LOOKUP_SYNTAX_MEMBER_PIN');
  const p=join(ROOT,RUST,name),s=statSync(p);need(s.isFile()&&s.size===manifest.files[name].bytes&&s.size<1048576,'LOOKUP_SYNTAX_MEMBER_SIZE');
  const b=readFileSync(p);need(sha(b)===expected,'LOOKUP_SYNTAX_MEMBER_DRIFT');return b;
}
const F=n=>n?.form,path=(n,...xs)=>same(F(n),['path',xs]);
const prefix=(n,...xs)=>Array.isArray(F(n))&&same(F(n).slice(0,xs.length),xs);
function* walk(x){if(Array.isArray(x)){for(const y of x)yield*walk(y);}
  else if(x&&typeof x==='object'){if(Array.isArray(x.form))yield x;for(const y of Object.values(x))yield*walk(y);}}
function syntaxIssue(){
  const raw=pinned(RUST+'/registry.rs'),manifestRaw=pinned(RUST+'/MANIFEST.json'),manifest=JSON.parse(manifestRaw),
    lookupRaw=member('lookup-ast.json',manifest,lookupAstPin),lookup=JSON.parse(lookupRaw),
    claim=JSON.parse(pinned(RUST+'/claim-ast.json')),cancel=JSON.parse(pinned(RUST+'/cancel-ast.json')),
    stageRaw=readFileSync(join(ROOT,STAGE42));
  need(sha(stageRaw)===stagePin,'LOOKUP_SYNTAX_STAGE_DRIFT');const old=JSON.parse(stageRaw),by=Object.fromEntries(old.results.map(x=>[x.action.id,x]));
  need(by.lookup.status==='UNKNOWN'&&by.lookup.outerKind==='OPEN'&&by.lookup.lowerCount===0&&by.lookup.gap.Rplus.carrierClosed===false,'LOOKUP_SYNTAX_OLD_STATUS');
  const root=lookup.functions.find(x=>x.name==='entry_handles');
  need(lookup.functions.length===1&&root?.plain===true&&root.implType==='PreviewRenderRegistry'&&root.implPlain===true&&root.attrs.length===0&&root.implAttrs.length===0,'LOOKUP_SYNTAX_FUNCTION');
  need(same(root.params.map(z=>[z.name,z.type]),[['self','& self'],['token','u64']]),'LOOKUP_SYNTAX_PARAMETERS');
  need(root.result==='Result < (Arc < AtomicU8 > , EditPreviewCancellation , CancellationToken) , PreviewRenderRegistryError , >','LOOKUP_SYNTAX_DECLARED_RESULT');
  need(root.effectBody.length===3,'LOOKUP_SYNTAX_BODY');
  const [zeroStmt,letStmt,lastStmt]=root.effectBody;
  const iff=F(zeroStmt)[1];need(prefix(zeroStmt,'stmt')&&prefix(iff,'if')&&F(iff)[3]===null,'LOOKUP_SYNTAX_IF');
  const eq=F(iff)[1];need(prefix(eq,'eq')&&path(F(eq)[1],'token')&&same(F(F(eq)[2]),['int','0','']),'LOOKUP_SYNTAX_ZERO_GUARD');
  const zeroRet=F(F(iff)[2][0])[1],zeroErr=F(zeroRet)[1];
  need(F(iff)[2].length===1&&prefix(zeroRet,'return')&&prefix(zeroErr,'call')&&path(F(zeroErr)[1],'Err')&&
       F(zeroErr)[2].length===1&&path(F(zeroErr)[2][0],'PreviewRenderRegistryError','UnknownToken'),'LOOKUP_SYNTAX_ZERO_EXIT');
  need(prefix(letStmt,'let')&&same(F(F(letStmt)[1]),['id','entries',false,false]),'LOOKUP_SYNTAX_LOCK_LET');
  const tr=F(letStmt)[2],mapErr=F(tr)[1],lock=F(mapErr)[2],field=F(lock)[2];
  need(prefix(tr,'try')&&prefix(mapErr,'method','map_err')&&prefix(lock,'method','lock')&&prefix(field,'field')&&path(F(field)[1],'self')&&F(field)[2]==='entries'&&F(lock)[3].length===0,'LOOKUP_SYNTAX_LOCK');
  const poison=F(mapErr)[3][0];need(F(mapErr)[3].length===1&&prefix(poison,'closure')&&same(F(F(poison)[1][0]),['wild'])&&path(F(poison)[2],'PreviewRenderRegistryError','Poisoned'),'LOOKUP_SYNTAX_POISON');
  const okOr=F(lastStmt)[1];need(prefix(lastStmt,'stmt')&&prefix(okOr,'method','ok_or')&&F(okOr)[3].length===1&&path(F(okOr)[3][0],'PreviewRenderRegistryError','UnknownToken'),'LOOKUP_SYNTAX_MISS');
  const map=F(okOr)[2],find=F(map)[2],iter=F(find)[2],pred=F(find)[3][0];
  need(prefix(map,'method','map')&&prefix(find,'method','find')&&prefix(iter,'method','iter')&&path(F(iter)[2],'entries')&&F(iter)[3].length===0&&F(find)[3].length===1,'LOOKUP_SYNTAX_FIND');
  const predicate=F(pred)[2],keyField=F(predicate)[1];
  need(prefix(pred,'closure')&&same(F(F(pred)[1][0]),['id','entry',false,false])&&prefix(predicate,'eq')&&prefix(keyField,'field')&&path(F(keyField)[1],'entry')&&F(keyField)[2]==='token'&&path(F(predicate)[2],'token'),'LOOKUP_SYNTAX_MATCH');
  const mapping=F(map)[3][0],block=F(mapping)[2],tuple=F(F(block)[1][0])[1];
  need(F(map)[3].length===1&&prefix(mapping,'closure')&&same(F(F(mapping)[1][0]),['id','entry',false,false])&&prefix(block,'block')&&F(block)[1].length===1&&prefix(tuple,'opaque'),'LOOKUP_SYNTAX_OPAQUE');
  need(F(tuple)[1]==='(Arc :: clone (& entry . state) , entry . native_cancellation . clone () , entry . foundation_cancellation . clone () ,)','LOOKUP_SYNTAX_OPAQUE_SHAPE');
  const anchors={};const keep=(n,a)=>{need(!Object.hasOwn(anchors,n),'LOOKUP_SYNTAX_ANCHOR_DUP');anchors[n]=a;return a.ref;};
  const at=(n,x)=>keep(n,span(raw,file,x.span[0],x.span[1],{startLine:x.span[2],endLine:x.span[3]}));
  at('zeroGuard',eq);at('zeroExit',zeroRet);at('lockTry',tr);at('lock',lock);at('poisonMap',poison);at('find',find);at('findPredicate',pred);at('mapClosure',mapping);at('opaqueTuple',tuple);at('okOr',okOr);
  // Narrow reproducible surface extraction of the already sealed opaque tuple; this is
  // NOT a Rust parser, typed tuple validation, DefId resolution or semantic effect proof.
  const text=raw.subarray(tuple.span[0],tuple.span[1]).toString('utf8');
  const shapes=['Arc::clone(&entry.state)','entry.native_cancellation.clone()','entry.foundation_cancellation.clone()'];
  need(/^\(\s*Arc::clone\(&entry\.state\)\s*,\s*entry\.native_cancellation\.clone\(\)\s*,\s*entry\.foundation_cancellation\.clone\(\)\s*,\s*\)$/.test(text),'LOOKUP_SYNTAX_OPAQUE_SURFACE');
  const fields=lookup.storage.find(x=>x.name==='PreviewRenderEntry')?.fields;
  const names=['state','native_cancellation','foundation_cancellation'];
  const fieldTypes=['Arc < AtomicU8 >','EditPreviewCancellation','CancellationToken'];
  need(fields?.length===4&&fields[0].name==='token'&&fields[0].type==='u64'&&same(fields.slice(1).map(x=>x.name),names)&&same(fields.slice(1).map(x=>x.type),fieldTypes),'LOOKUP_SYNTAX_FIELDS');
  const tupleSurface=shapes.map((s,j)=>{
    const idx=text.indexOf(s);need(idx>=0&&text.indexOf(s,idx+1)<0,'LOOKUP_SYNTAX_OPERAND_UNIQUE');
    const offset=tuple.span[0]+Buffer.byteLength(text.slice(0,idx));
    const surfaceAnchor=keep('tupleOperand'+j,span(raw,file,offset,offset+Buffer.byteLength(s),{text:s}));
    const declAnchor=keep('fieldDecl'+j,lineSpan(raw,file,fields[j+1].line));
    return {index:j,surfaceAnchor,fieldDeclarationAnchor:declAnchor,lexicalClosureBinder:'entry@map/221',surfaceCallee:j===0?'Arc::clone':'clone',
      declaredFieldType:fieldTypes[j],expectedReturnTypeFromTupleSignature:fieldTypes[j],
      typedOperandRef:null,resolvedCalleeId:null,actualReturnType:null,semanticTargetProof:null,status:'OPAQUE_PARENT_SURFACE_ONLY'};
  });
  // Wrapper source is exact surface evidence, not a typed AST in this archive.
  const wrapper='self.entry_handles(token).map(|(state, _, _)| state)',ws=raw.indexOf(wrapper);
  need(ws>=0&&raw.indexOf(wrapper,ws+1)<0,'LOOKUP_SYNTAX_WRAPPER');
  keep('wrapperSurface',span(raw,file,ws,ws+Buffer.byteLength(wrapper),{text:wrapper}));
  const cs=claim.functions.find(x=>x.name==='claim_terminal'),ps=cancel.functions.find(x=>x.name==='cancel');
  const firstClaim=cs?.effectBody[0],firstCancel=ps?.effectBody[0];
  need(prefix(firstClaim,'let')&&same(F(F(firstClaim)[1]),['id','state',false,false])&&prefix(F(firstClaim)[2],'try')&&prefix(F(F(firstClaim)[2])[1],'method','state'),'LOOKUP_SYNTAX_CLAIM_BIND');
  // Explicit nested let-else destructuring, not JS array identity comparison.
  const C=F(firstCancel),p=F(C[1]),namesPat=F(p[2][0]);
  need(C[0]==='letElse'&&p[0]==='tupleStruct'&&same(p[1],['Ok'])&&p[2].length===1&&namesPat[0]==='tuple'&&
    same(namesPat[1].map(x=>F(x)),names.map(x=>['id',x,false,false]))&&prefix(C[2],'method','entry_handles')&&prefix(C[3],'block'),'LOOKUP_SYNTAX_CANCEL_TUPLE');
  const callClaim=F(F(firstClaim)[2])[1],callCancel=C[2];
  need([callClaim,callCancel].every(x=>path(F(x)[2],'self')&&F(x)[3].length===1&&path(F(x)[3][0],'token')),'LOOKUP_SYNTAX_CALLER_RECEIVER_ARGUMENT');
  const cancelRet=F(F(C[3])[1][0])[1];need(prefix(cancelRet,'return')&&same(F(F(cancelRet)[1]),['bool',false]),'LOOKUP_SYNTAX_CANCEL_ERROR');
  at('claimLookup',firstClaim);at('cancelLookup',firstCancel);
  const byCas=[['claim',cs,2,firstClaim],['cancel',ps,1,firstCancel]];
  for(const [name,c,n,first] of byCas){
    const xs=[...walk(c.effectBody)].filter(y=>prefix(y,'method','compare_exchange'));
    const look=[...walk(c.effectBody)].filter(y=>prefix(y,'method',name==='claim'?'state':'entry_handles'));
    need(xs.length===n&&look.length===1&&xs.every(x=>path(F(x)[2],'state')&&first.span[1]<x.span[0]),'LOOKUP_SYNTAX_LOCAL_STATE_USE');
    xs.forEach((x,j)=>at(name+'CAS'+j,x));
  }
  const sourceRef=digest({language:'Rust',files:{[file]:sha(raw)}});need(sourceRef===by.lookup.sourceRef,'LOOKUP_SYNTAX_SOURCE_REF');
  // Independently regenerate structural control roster only after recognized syntax;
  // opaque/unknown operation outcome slots are explicit holes, never complete source roster.
  const roster=[];
  const add=(id,kind,ns)=>{need(ns.every(n=>Object.hasOwn(anchors,n)),'LOOKUP_SYNTAX_ROSTER_ANCHOR');
    roster.push({id,rosterKind:kind,anchors:ns.map(n=>anchors[n].ref),currentDisposition:'OPEN',sourceTrace:null});};
  add('lookup.zero','AST_EXPLICIT_BRANCH',['zeroGuard','zeroExit']);
  add('lookup.nonzero','AST_EXPLICIT_BRANCH',['zeroGuard','lock']);
  add('lookup.lock.poison','AST_TRY_ERROR',['lockTry','poisonMap']);
  add('lookup.lock.ok','AST_TRY_NORMAL',['lockTry']);
  add('lookup.lock.open','OPERATION_OUTCOME_HOLE',['lock']);
  add('lookup.find.miss','AST_OPTION_BRANCH',['find','okOr']);
  add('lookup.find.hit','AST_OPTION_BRANCH',['find','mapClosure']);
  add('lookup.find.open','OPERATION_OUTCOME_HOLE',['find']);
  add('lookup.tuple.opaque','OPAQUE_SOURCE_COVERAGE_HOLE',['opaqueTuple']);
  for(const [j,n] of ['arc','native','foundation'].entries())add('lookup.tuple.'+n,'SURFACE_OPERAND_OBLIGATION',['tupleOperand'+j]);
  add('lookup.cleanup.open','OPERATION_OUTCOME_HOLE',['lock','opaqueTuple']);
  add('lookup.hit.normal','CONDITIONAL_CANDIDATE_EXIT',['opaqueTuple','okOr']);
  add('state.wrapper.err','SURFACE_CONTROL_OBLIGATION',['wrapperSurface']);
  add('state.wrapper.ok','SURFACE_CONTROL_OBLIGATION',['wrapperSurface']);
  add('state.wrapper.open','OPERATION_OUTCOME_HOLE',['wrapperSurface']);
  add('claim.lookup.err','AST_CALLER_TRY_BRANCH',['claimLookup']);
  add('claim.lookup.ok','AST_CALLER_TRY_BRANCH',['claimLookup','claimCAS0']);
  add('cancel.lookup.err','AST_CALLER_LET_ELSE_BRANCH',['cancelLookup']);
  add('cancel.lookup.ok','AST_CALLER_LET_ELSE_BRANCH',['cancelLookup','cancelCAS0']);
  add('cancel.tail.open','EXISTING_OPEN_BOUNDARY',[]);
  const scope={authority:'ARCHIVED_SYNTAX_ONLY',clockKind:'UNQUALIFIED',runtime:'UNKNOWN',mayPromoteLive:false,sourceExecution:false};
  const payload={format:providerFormat,providerRef:sha(readFileSync(here)),sourceRef,sourceSHA:sha(raw),oldQualificationRef:by.lookup.qualificationRef,
    archive:{manifestSHA:sha(manifestRaw),lookupASTSHA:sha(lookupRaw),claimASTSHA:manifest.files['claim-ast.json'].sha256,
      cancelASTSHA:manifest.files['cancel-ast.json'].sha256,stage42ReceiptSHA:sha(stageRaw)},
    scope,syntaxScopeRef:digest(scope),anchors,tupleSurface,
    roster:{kind:'INDEPENDENT_SEALED_SYNTAX_SKELETON_PLUS_OPEN_HOLES',languageComplete:false,rows:roster},
    unresolved:['actual resolved DefId/trait/type/method bindings','opaque tuple typed operands','mutex/first-match semantic contract and complete may-write structural frame','Arc allocation/lifetime and native/foundation clone/drop effects','same-row joint identity proof and epoch/invocation trace glue','real response/completion coverage and clock','cancel external effects'],
    status:'ARCHIVED_SYNTAX_ONLY',newQualificationRef:null,actualSourceAdequacy:'UNKNOWN',newActualRows:0,pointRef:null,Rminus:[],Rplus:{kind:'OPEN',carrierClosed:false},after:null,exit:null,journal:null,mayPromoteLive:false};
  return {...payload,syntaxRef:digest(payload)};
}
export {syntaxIssue};

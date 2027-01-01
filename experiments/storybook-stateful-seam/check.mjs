// Exact archived class fragment -> independently pinned existing stateful BIL.
// One syntax AST rebind, one fixed local relation replay, dependent word seams.
// No real application import, source capture, new lowerer, solver or runtime.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, lstatSync, realpathSync } from 'node:fs';
import { join, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('./', import.meta.url));
const ROOT = realpathSync(resolve(HERE, '../..'));
const PREFIX = 'experiments/storybook-stateful-seam/';
const PLAN_SHA = '7db672d52f2604f60a9d5be925cdb889d5ee03ff0647145954832e574f4661ff';
const PRIOR_SHA = '805e2b2b0a388384e033ffbb72994888333fbc86fbef31e2c784d931187422f1';
const COMPILER_SHA = '569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39';
const H = b => createHash('sha256').update(b).digest('hex');
const need = (ok, why) => assert(ok, why);
need(process.argv.length === 2, 'STATEFUL_FIXED_ENTRY');
function bytes(path, limit = 8*1024*1024) {
  need(/^[A-Za-z0-9_./-]+$/.test(path) && path.split('/').every(x => x && x !== '.' && x !== '..'), 'STATEFUL_FIXED_PATH');
  const p = join(ROOT,path), st = lstatSync(p);
  need(st.isFile() && !st.isSymbolicLink() && st.size > 0 && st.size <= limit &&
    realpathSync(p) === p,'STATEFUL_FIXED_FILE');
  const b=readFileSync(p); need(b.length === st.size,'STATEFUL_FILE_SIZE'); return b;
}
function fixed(path, sha) { const b=bytes(path); need(H(b)===sha,'STATEFUL_PIN:'+path); return b; }
function manifest(raw,count,prefix='') {
  const out={};
  for (const line of raw.toString('utf8').trimEnd().split('\n')) {
    const m=/^([a-f0-9]{64})  ([A-Za-z0-9_./-]+)$/.exec(line);
    need(m && !Object.hasOwn(out,prefix+m[2]), 'STATEFUL_MANIFEST_FORMAT');
    fixed(prefix+m[2],m[1]); out[prefix+m[2]]=m[1];
  }
  need(Object.keys(out).length===count,'STATEFUL_MANIFEST_COUNT'); return out;
}
const planPins=manifest(fixed(PREFIX+'PLAN_MANIFEST.sha256',PLAN_SHA),7,PREFIX);
const prior=manifest(fixed(PREFIX+'READ_PINS.sha256',PRIOR_SHA),53);
const CHECKER_SHA=H(bytes(PREFIX+'check.mjs'));
const load=path=>JSON.parse(bytes(path).toString('utf8'));
const C=load(PREFIX+'CONTRACT.json'), O=load(PREFIX+'ORACLE.json'), S=load(PREFIX+'SCOPE.json');
const old=load('experiments/retry/storybook/plan.json');
const oldEvidence=load('experiments/retry/storybook/evidence.json');
const assurance=load('experiments/assurance/evidence/history/plan.json');
const sourceArchive=load(S.source.archive);

// Independent archive/tool commitments before importing any existing owner.
const {canonicalJSON,jsonDigest}=await import('../../src/transfer/challenge.mjs');
const same=(a,b,why)=>assert.equal(canonicalJSON(a),canonicalJSON(b),why);
const sealed=(doc,sha)=>{
  const {seal,...body}=doc; need(seal===sha && jsonDigest(body)===sha,'STATEFUL_OLD_SEAL'); return doc;
};
sealed(old,S.priorRetry.planSeal); sealed(oldEvidence,S.priorRetry.evidenceSeal);
sealed(assurance,S.independentAssurance.planSeal);
need(oldEvidence.plan===old.seal && old.cases.length===230 &&
  oldEvidence.native.rows.length===230 && oldEvidence.summary.stepComparisons===558 &&
  oldEvidence.native.rows.reduce((n,r)=>n+r.retry.length+r.baseline.length,0)===558,'STATEFUL_NATIVE_ARCHIVE_SCOPE');
for (const [p,h] of Object.entries({...old.program,...assurance.program.core,...assurance.program.adapter})) need(prior[p]===h,'STATEFUL_OLD_TOOL_PIN:'+p);
const {verifyPlan}=await import('../retry/storybook/plan.mjs');
verifyPlan(old,S.priorRetry.planSeal); // archived scenario metadata only, no native/model replay
const ex=old.extraction, air=assurance.versions.find(v=>v.revision===C.parentSource.revision);
need(air && ex.revision===C.parentSource.revision && jsonDigest(ex.ir)===S.priorRetry.irRef &&
  jsonDigest(air.ir)===S.independentAssurance.sourceIRRef,'STATEFUL_IR_BINDING');
same(ex.sources,S.priorRetry.sources,'STATEFUL_RETRY_SOURCE');
same(air.sources,S.independentAssurance.source,'STATEFUL_ASSURANCE_SOURCE');
same(air.ir.storage,S.independentAssurance.storage,'STATEFUL_OLD_STORAGE');
same(air.ir.observations,S.independentAssurance.getters,'STATEFUL_OLD_GETTERS');
same(air.ir.actions,S.independentAssurance.actions,'STATEFUL_OLD_ACTIONS');
same(ex.anchors,S.priorRetry.anchors,'STATEFUL_OLD_ANCHORS');
same(ex.ir.state,S.priorRetry.state,'STATEFUL_OLD_STATE_DECL');
same(ex.capability,S.priorRetry.capability,'STATEFUL_OLD_CLONE');
same(ex.caller,S.priorRetry.oldCaller,'STATEFUL_OLD_CALLER');
same(old.nativeScope,S.priorRetry.nativeScope,'STATEFUL_OLD_FIXTURE_SCOPE');
same(ex.compiler,S.priorRetry.compiler,'STATEFUL_OLD_COMPILER');
same(air.ir.tool,ex.compiler,'STATEFUL_ASSURANCE_COMPILER');
const parent={file:C.parentSource.file,sha256:C.parentSource.sha256,blob:C.parentSource.blob};
need(ex.sources.some(x=>canonicalJSON(x)===canonicalJSON(parent)) && air.sources.length===1 &&
  canonicalJSON(air.sources[0])===canonicalJSON(parent),'STATEFUL_PARENT_SOURCE_ID');
const raw=bytes(PREFIX+'HISTORY_CLASS.ts.txt'), text=raw.toString('utf8'), offset=C.parentSource.fragmentStartLine-1;
const fragmentRef={path:PREFIX+'HISTORY_CLASS.ts.txt',sha256:H(raw),bytes:raw.length,parent:{...C.parentSource},fullParentMaterialized:false};
need(Buffer.from(text).equals(raw) && H(raw)===C.sourceFragmentSHA && raw.length===1276 && offset===26 &&
  sourceArchive.sb_history.sha256===parent.sha256 && sourceArchive.sb_history.path===S.source.parentPath &&
  sourceArchive.sb_history.snippets.history.text===text &&
  sourceArchive.sb_history.snippets.history.sha256===H(raw) &&
  sourceArchive.sb_history.snippets.history.start_line===offset+1,'STATEFUL_EXACT_ARCHIVED_FRAGMENT');

// Require an explicit approved pinned compiler dependency path. Never let
// parser() enter the fallback search through application package directories.
const explicit=process.env.SBS_COMPILE_TYPESCRIPT;
need(typeof explicit==='string' && explicit.length>0 && isAbsolute(explicit) &&
  realpathSync(explicit)===explicit,'STATEFUL_EXPLICIT_COMPILER_PATH_REQUIRED');
const compilerStat=lstatSync(explicit);
need(compilerStat.isFile() && !compilerStat.isSymbolicLink() && compilerStat.size>0 &&
  compilerStat.size<=16*1024*1024 && H(readFileSync(explicit))===COMPILER_SHA,'STATEFUL_EXPLICIT_COMPILER_PIN');
const {parser,COMPILER,PARSER}=await import('../../src/typescript_qualification/admission.mjs');
same(COMPILER,ex.compiler,'STATEFUL_PARSER_COMPILER');
const ts=parser();
need(ts && ts.version===COMPILER.version,'STATEFUL_PARSER_UNAVAILABLE'); // exact explicit path
const {parse,inspectClass}=await import('../retry/storybook/source.mjs');
const unit=parse(ts,{file:C.sourceFragmentPath,text,sha256:H(raw)});
const {ast}=unit;
const klass=inspectClass(unit);
need(ast.statements.length===1 && ast.statements[0]===klass.definition,'STATEFUL_SINGLE_CLASS');

// Same structural fingerprint encoding as independent prior assurance
// checker (syntax.mjs); no new lowering rules or parser.
function form(node) {
  const children=[];
  ts.forEachChild(node, c=>{ children.push(form(c)); });
  return children.length ? [node.kind,children] : [node.kind,node.getText(node.getSourceFile())];
}
const signature=node=>H(JSON.stringify(form(node)));
function anchor(node) {
  return {file:parent.file,line:ast.getLineAndCharacterOfPosition(node.getStart(ast)).line+1+offset};
}
function span(node) {
  const start=Buffer.byteLength(text.slice(0,node.getStart(ast)),'utf8');
  const end=Buffer.byteLength(text.slice(0,node.getEnd()),'utf8');
  need(start>=0 && start<end && end<=raw.length,'STATEFUL_FRAGMENT_SPAN');
  return {fragmentSHA:H(raw),start,end,sha256:H(raw.subarray(start,end)),parentAnchor:anchor(node)};
}
const checkRole=(node,expected,fp=signature(node))=>{
  same(anchor(node),expected.at,'STATEFUL_AST_ROLE_ANCHOR');
  need(fp===expected.fingerprint,'STATEFUL_AST_ROLE_FINGERPRINT');
  return {fingerprint:fp,span:span(node)};
};
const storageNodes=[klass.fields.entries,klass.fields.index,klass.ctor];
const storageFingerprint=H(JSON.stringify(storageNodes.map(signature)));
need(storageFingerprint===air.ir.storage.fingerprint && air.ir.storage.maxEntries===50,'STATEFUL_STORAGE_FINGERPRINT');
same(storageNodes.map(anchor),air.ir.storage.anchors,'STATEFUL_STORAGE_ANCHORS');
const roles={storage:{fingerprint:storageFingerprint,spans:storageNodes.map(span),cloneBinding:span(klass.clone)},getters:{},navigation:{}};
function syncNoArgs(node) {
  need(node.body && node.parameters.length===0 && !node.asteriskToken &&
    !node.modifiers?.some(x=>x.kind===ts.SyntaxKind.AsyncKeyword),'STATEFUL_SYNC_NOARGS');
}
for (const [name,node] of Object.entries(klass.getters)) {
  syncNoArgs(node); const ret=node.body.statements[0];
  need(node.body.statements.length===1 && ts.isReturnStatement(ret)&&ret.expression,'STATEFUL_GETTER_SHAPE');
  roles.getters[name]={...checkRole(node,air.ir.observations[name],signature(ret.expression)),expression:span(ret.expression)};
}
for (const [name,node] of Object.entries(klass.methods)) {
  syncNoArgs(node); const [guard,write,last]=node.body.statements;
  need(node.body.statements.length===3 && ts.isIfStatement(guard) && !guard.elseStatement &&
    ts.isReturnStatement(guard.thenStatement) && ts.isExpressionStatement(write) && ts.isReturnStatement(last),'STATEFUL_NAV_ORDER');
  const a=air.ir.actions[name], [g,w,r]=a.body;
  same(anchor(node),a.at,'STATEFUL_NAV_METHOD_ANCHOR');
  need(a.body.length===3 && g.op==='if' && g.then.length===1 && g.else.length===0 &&
    g.test===(name==='undo'?'cannotUndo':'cannotRedo') && g.then[0].op==='returnNull' &&
    w.op===(name==='undo'?'moveBack':'moveForward') && r.op==='returnSnapshot','STATEFUL_OLD_ROLE_ORDER');
  roles.navigation[name]={method:span(node),guard:checkRole(guard,g,signature(guard.expression)),
    directBoundary:checkRole(guard.thenStatement,g.then[0]),write:checkRole(write,w),cloneReturn:checkRole(last,r)};
}
for (const name of ['entries','index','clone','undo','redo','canUndo','canRedo']) {
  const node=({entries:klass.fields.entries,index:klass.fields.index,clone:klass.clone,...klass.methods,...klass.getters})[name];
  const {sha256,...at}=ex.anchors[name];
  need(sha256===parent.sha256,'STATEFUL_RETRY_ANCHOR_SOURCE'); same(anchor(node),at,'STATEFUL_RETRY_ANCHOR_ROLE');
}
// Exact old IR is rebound only after raw AST source-role qualification. Its
// synthetic domain guards, lets, callback/emit/unknown are NOT new source ops.
same(Object.keys(ex.ir.operations).sort(),['canRedo','canUndo','redo','undo'],'STATEFUL_IR_OPS');
function tape(block,path=[]){
  return block.flatMap((n,i)=>{ const p=[...path,i]; return [
    {path:p,op:n.op,at:n.at,...(n.target?{target:n.target}:{}),...(n.name?{name:n.name}:{}),...(n.event?{event:n.event}:{})},
    ...['then','else','ok','fail'].flatMap(k=>n[k]?tape(n[k],[...p,k]):[])];});
}
for (const name of C.moves) {
  const t=tape(ex.ir.operations[name].body), r=roles.navigation[name];
  same(t.filter(n=>n.op==='write').map(n=>[n.target,n.at]),[['index',r.write.span.parentAnchor]],'STATEFUL_IR_WRITE_ROLE');
  same(t.filter(n=>n.op==='call').map(n=>[n.name,n.at]),[['clone',r.cloneReturn.span.parentAnchor]],'STATEFUL_IR_CALL_ROLE');
  need(t.every(n=>n.at.file===parent.file && [r.method,r.guard.span,r.write.span,r.cloneReturn.span].some(s=>s.parentAnchor.line===n.at.line)),'STATEFUL_IR_PARENT_ROLE_RANGE');
  need(t.filter(n=>n.op==='return').some(n=>canonicalJSON(n.at)===canonicalJSON(r.directBoundary.span.parentAnchor)) &&
    t.filter(n=>n.op==='emit'||n.op==='throw').every(n=>canonicalJSON(n.at)===canonicalJSON(r.cloneReturn.span.parentAnchor)),'STATEFUL_IR_EXIT_EFFECT_ROLE');
  r.oldOrderedIRRoles=t;
}
const sourceRef=jsonDigest({fragmentRef,roles,oldIR:S.priorRetry.irRef,assuranceIR:S.independentAssurance.sourceIRRef,parser:PARSER});
const contractRef=jsonDigest(C);
const parserBinding={compiler:COMPILER,syntaxOnly:true,explicitPathRequired:true,parseCount:1,
  fullParentMaterialized:false,newLoweringCount:0,sourceRef,contractRef,roles};

// Fixed local carrier and environment slot list independent of goals. A slot
// is a method + environmental response member, NOT caller choice of response.
const {prepareProgram}=await import('../../src/retry/ir.mjs');
const {initialStates}=await import('../../src/retry/contract.mjs');
const {finiteActions,finiteTable}=await import('../../src/retry/refine.mjs');
const program=prepareProgram(ex.ir);
same(C.carrier.pending,[],'STATEFUL_EMPTY_PENDING_CONTRACT');
const entries=C.carrier.entryVector, entryFields=Object.fromEntries(entries.map((v,i)=>['entry_'+i,v]));
const seeds=initialStates(program,C.carrier.initialPositions.map(index=>({id:'s'+index,
  state:{length:C.carrier.length,index,...entryFields},pending:[]})));
const slots=C.moves.flatMap(op=>C.responses.map(r=>({id:op+'.'+r.id,op,input:{cloneEmits:r.cloneEmits},
  calls:r.choice===null?{}:{clone:[r.choice]}})));
const actions=finiteActions(program,slots);
const table=finiteTable(program,seeds,actions,{sourceFiles:new Set([parent.file])}); // one existing local replay
need(table.edges.size===4 && actions.size===10 && table.missing===6,'STATEFUL_ROSTER_SIZE');
const getters=s=>({canUndo:s.index>0,canRedo:s.index>=0&&s.index<s.length-1}); // independent old AST-qualified formula, no extra runStep
function rowFrom(seed,action,edge) {
  const f=edge.frame, before=f.before, clone=f.journal.filter(j=>j.op==='call');
  same(before,seed.state,'STATEFUL_ENTRY_STATE'); same(f.pendingBefore,[],'STATEFUL_ENTRY_PENDING');
  same(f.pending,[],'STATEFUL_KNOWN_PREFIX_PENDING');
  need(clone.length<=1 && clone.every(v=>v.name==='clone'&&v.occurrence===1),'STATEFUL_CLONE_OCCURRENCE');
  const ci=clone.length?f.journal.indexOf(clone[0]):null;
  const known=f.exit.kind!=='unknown', reached=ci!==null;
  need(known ? ['return','throw'].includes(f.exit.kind) && edge.next!==null : reached && edge.next===null,'STATEFUL_TARGET_QUALIFICATION');
  const prefix=f.journal.slice(0,reached?ci+1:f.journal.length).map(j=>{
    if(j.op!=='call') return j; const {outcome,...request}=j; return request;});
  const cutState={...before};
  for (const event of prefix) if(event.op==='write') {
    need(cutState[event.target]===event.from,'STATEFUL_PREFIX_WRITE_CHAIN'); cutState[event.target]=event.to;
  }
  // Every local known path in this exact scope preserves the whole retained
  // carrier and pending set. OPEN's state is a prefix only, never complete.
  same(cutState,f.state,'STATEFUL_PREFIX_OR_COMPLETE_STATE');
  const target=known?f.state:null;
  if(known) same(seeds.find(s=>s.id===edge.next).state,target,'STATEFUL_COMPLETE_SUCCESSOR');
  const cloneCall=reached?{args:clone[0].args,cursorAtCall:cutState.index,qualifiedResponse:clone[0].outcome,localOccurrence:clone[0].occurrence}:null;
  return {from:seed.id,action,before,beforeGetters:getters(before),sourceMethodArgs:[],modeledEnvironmentInput:f.input,
    cloneResponseScript:f.calls,disposition:reached?'CUT_REACHED':'QUALIFIED_NO_SELECTED_CUT',
    localCutOrdinal:reached?ci+1:null,knownPrefixOrdinal:prefix.length,cutState,cloneCall,
    conditionalTargetStatus:known?'QUALIFIED_TARGET':'OPEN_CONTINUATION',completedClock:known?1:null,
    completePost:target,completePostGetters:known?getters(target):null,nextState:edge.next,exit:f.exit,
    typedBoundary:!known?'OPEN':f.exit.kind==='throw'?'THROW_TO_FIXTURE_CALLER':f.exit.result===null?'RETURN_NULL_BLOCKED':'RETURN_STRING',
    knownEvents:f.events,consumed:f.consumed,journal:f.journal,wholeCallLowerQualified:known,wholeCallUpperClosed:known,
    openTailEffectsUnqualified:!known,qualifiedPrefixJournal:prefix};
}
const rows=seeds.flatMap(s=>[...actions.keys()].map(action=>rowFrom(s,action,table.edges.get(s.id).get(action))));
const key=r=>r.from+':'+r.action, rowIndex=new Map(rows.map(r=>[key(r),r]));
need(rowIndex.size===rows.length && rows.length===40,'STATEFUL_ROW_IDENTITY');
const oracleIndex=new Map(O.rows.map(r=>[key(r),r]));
need(oracleIndex.size===40 && O.rows.length===40,'STATEFUL_ORACLE_ROSTER');
for(const r of rows) same(r,oracleIndex.get(key(r)),'STATEFUL_ORACLE_ROW:'+key(r));
const count=p=>rows.filter(p).length;
const counts={declaredSlots:rows.length,closedMenuSlots:count(r=>C.closedResponseMenu.includes(r.action.split('.')[1])),
  extendedKnownSlots:count(r=>r.wholeCallUpperClosed),extendedOpenSlots:count(r=>!r.wholeCallUpperClosed),
  returns:count(r=>r.typedBoundary==='RETURN_STRING'),throws:count(r=>r.typedBoundary==='THROW_TO_FIXTURE_CALLER'),
  blocked:count(r=>r.typedBoundary==='RETURN_NULL_BLOCKED'),knownEvents:rows.reduce((n,r)=>n+r.knownEvents.length,0),
  reachedCloneCuts:count(r=>r.disposition==='CUT_REACHED'),noSelectedCloneCuts:count(r=>r.disposition==='QUALIFIED_NO_SELECTED_CUT')};
same(counts,O.counts,'STATEFUL_ORACLE_COUNTS');
need(rows.reduce((n,r)=>n+r.journal.length,0)===240,'STATEFUL_JOURNAL_COUNT');
need(rows.filter(r=>C.closedResponseMenu.includes(r.action.split('.')[1])).every(r=>r.wholeCallUpperClosed),'STATEFUL_CLOSED_MENU');

// Provide portable typed input packets for the existing continuation owner.
// This JS archive checker does not invoke or replicate the Python readout/solver.
const scope={format:'sbs.storybook-archived-stateful-seam-local-scope/1',sourceRef,contractRef,
  authority:'DECLARED_ISOLATED_ARCHIVED_FIXTURE_ONLY',targetPhase:'COMPLETE_ISOLATED_HISTORY_METHOD',
  clockKind:'CONFIRMED_METHOD_COMPLETION',prefixClockKind:'BIL_ORDERED_JOURNAL_ORDINAL_NOT_SOURCE_STATEMENT_CLOCK',H:1};
const port=(kind,value)=>({kind,scope,status:value===null?'UNKNOWN':'KNOWN',value});
const rowRef=r=>jsonDigest({sourceRef,contractRef,member:{from:r.from,action:r.action}});
function binder(wordRef,ordinal,row) {
  return {sourceRef,contractRef,ownerRef:jsonDigest({wordRef,role:C.carrier.ownerRole}),
    epochRef:jsonDigest({wordRef,role:C.carrier.epochRole}),wordRef,invocationOrdinal:ordinal,
    invocationRef:jsonDigest({wordRef,ordinal}),templateRef:rowRef(row),
    frameRef:jsonDigest({contractRef,ownerRole:C.carrier.ownerRole,epochRole:C.carrier.epochRole}),
    before:row.before,pendingBefore:[],completedClock:row.completedClock,completePost:row.completePost,
    completePending:row.completedClock===1?[]:null,typedBoundary:row.typedBoundary,
    independentCallerContractRef:jsonDigest(C.callerContinueContract)};
}
function occurrence(b,kind,ordinal) { return jsonDigest({invocationRef:b.invocationRef,kind,ordinal}); }
function packet(row,b) {
  const method=row.action.split('.')[0], role=roles.navigation[method], direct=row.localCutOrdinal===null;
  const boundaryRef=jsonDigest({sourceRef,role:direct?role.directBoundary:role.cloneReturn,kind:direct?'DIRECT_RETURN_NULL':'CLONE_REQUEST'});
  const cutRef=jsonDigest({invocationRef:b.invocationRef,boundaryRef});
  // The opaque response-slot identity is independent of the actual response.
  // Request payload contains no callback outcome; response is target-only.
  const context={sourceRef,contractRef,ownerRef:b.ownerRef,epochRef:b.epochRef,wordRef:b.wordRef,
    invocationRef:b.invocationRef,invocationOrdinal:b.invocationOrdinal,method,entryState:b.before,
    pendingBefore:b.pendingBefore,modeledEnvironmentInput:row.modeledEnvironmentInput,
    responseSlotRef:jsonDigest({template:rowRef(row),kind:'DECLARED_ENVIRONMENT_MEMBER_NOT_CALLER_ACTION'})};
  const contextRef=jsonDigest(context), memberRef=jsonDigest({contextRef,boundaryRef});
  const common={memberRef,contextRef};
  const pointRef=jsonDigest({sourceRef,contractRef,entryState:b.before,method,kind:"CONDITIONAL_ISOLATED_ENTRY"});
  const meta={...common,pointRef,context,cutRef,selectedCutRef:direct?null:cutRef,disposition:row.disposition,
    templateRef:b.templateRef};
  let cloneCall=null;
  if(row.cloneCall!==null){
    const {qualifiedResponse,...request}=row.cloneCall;
    cloneCall={...request,occurrenceRef:occurrence(b,'CLONE_REQUEST',request.localOccurrence)};
  }
  const prefix={...common,prefixRef:cutRef,clockKind:scope.prefixClockKind,knownCutClock:row.localCutOrdinal,
    knownPrefixClock:row.knownPrefixOrdinal,state:row.cutState,pendingAtKnownPrefix:[],journal:row.qualifiedPrefixJournal,cloneCall};
  const known=row.completedClock===1;
  const targetRef=known?jsonDigest({invocationRef:b.invocationRef,templateRef:b.templateRef,phase:scope.targetPhase}):null;
  const target=known?{...common,targetRef,phase:scope.targetPhase,clockKind:scope.clockKind,targetClock:1,
    observation:{completePost:row.completePost,pending:[],exit:row.exit,typedBoundary:row.typedBoundary,
      cloneResponse:row.cloneCall?.qualifiedResponse??null,journal:row.journal,
      knownEvents:row.knownEvents.map((e,i)=>({...e,occurrenceRef:occurrence(b,"EMIT",i+1)}))},rowEvidenceRef:jsonDigest(row)}:null;
  const transport=known?{...common,sourceCutRef:cutRef,targetRef,clockKind:scope.clockKind,qualifiedUpper:true,
    kind:direct?'DIRECT_NO_CUT_TARGET':'SAME_CONTEXT_CONTINUATION',
    transportRef:jsonDigest({memberRef,sourceRef,contractRef,templateRef:b.templateRef,cutRef,targetRef})}:null;
  const lower=known?{...common,sourceCutRef:cutRef,targetRef,transportRef:transport.transportRef,
    witnessRef:jsonDigest({memberRef,targetRef,sourceRef,contractRef,authority:'CONDITIONAL_NOT_ACTUAL'})}:null;
  return {meta:port('STATUS',meta),prefix:port('PREFIX',prefix),candidate:port('ROW',target),
    transport:port('ROW',transport),lower:port('WITNESS',lower),gaps:port('GAPS',known?[]:[{
      cutRef,reason:row.exit.reason,missing:'QUALIFIED_CLONE_RESPONSE_AND_TAIL_FRAME',
      actualRuntime:'UNKNOWN'}])};
}
// Narrow provider invariants only. The common consumer may subsequently
// check these ports; generating them does not execute that consumer.
function checkPacket(p,r,b) {
  const m=p.meta.value, q=p.prefix.value, t=p.candidate.value;
  need(m.contextRef===jsonDigest(m.context) && m.context.invocationRef===b.invocationRef &&
    m.context.ownerRef===b.ownerRef && m.context.epochRef===b.epochRef && q.prefixRef===m.cutRef,
    'STATEFUL_PACKET_CONTEXT');
  need(q.journal.every(j=>!Object.hasOwn(j,'outcome')) &&
    (q.cloneCall===null||!Object.hasOwn(q.cloneCall,'qualifiedResponse')),'STATEFUL_PREFIX_RESPONSE_LEAK');
  same(q.journal,r.qualifiedPrefixJournal,'STATEFUL_PREFIX_JOURNAL'); same(q.state,r.cutState,'STATEFUL_PREFIX_STATE');
  need((m.selectedCutRef===null)===(r.localCutOrdinal===null) &&
    q.knownCutClock===r.localCutOrdinal && q.knownPrefixClock===r.knownPrefixOrdinal,'STATEFUL_SELECTED_CUT_CLOCK');
  need((t!==null)===(r.completedClock===1) && (p.lower.value!==null)===(t!==null) &&
    (p.transport.value!==null)===(t!==null),'STATEFUL_TARGET_PHASE');
  if(t!==null) {
    same(t.observation.completePost,r.completePost,'STATEFUL_PACKET_COMPLETE_POST');
    same(t.observation.pending,[],'STATEFUL_PACKET_COMPLETE_PENDING');
    same(t.observation.exit,r.exit,'STATEFUL_PACKET_TYPED_EXIT');
    same(t.observation.cloneResponse,r.cloneCall?.qualifiedResponse??null,'STATEFUL_PACKET_RESPONSE');
    need(t.targetClock===1 && p.gaps.value.length===0,'STATEFUL_TARGET_CLOCK');
  } else need(p.gaps.value.length===1 && p.gaps.value[0].cutRef===m.cutRef,'STATEFUL_OPEN_GAP');
  return p;
}
const localPackets=rows.map(r=>{
  const b=binder(jsonDigest({kind:'INDEPENDENT_LOCAL_TEMPLATE_WORLD',templateRef:rowRef(r)}),1,r);
  return {binding:b,ports:checkPacket(packet(r,b),r,b)};
});

// Dependent join requires identity and independently declared caller/frame
// authority, not merely equality of projected post/next values.
function glue(prev,next,callerCatchToken) {
  if(prev.completedClock!==1 || prev.completePost===null) return 'NO_CONTINUATION';
  if(prev.sourceRef!==next.sourceRef || prev.contractRef!==next.contractRef ||
    prev.ownerRef!==next.ownerRef || prev.epochRef!==next.epochRef || prev.wordRef!==next.wordRef ||
    prev.frameRef!==next.frameRef || prev.independentCallerContractRef!==next.independentCallerContractRef)
    return 'REJECT_WITHOUT_INDEPENDENT_IDENTITY';
  if(next.invocationOrdinal!==prev.invocationOrdinal+1 || next.invocationRef===prev.invocationRef ||
    next.invocationRef!==jsonDigest({wordRef:next.wordRef,ordinal:next.invocationOrdinal})) return 'REJECT_OCCURRENCE';
  if(canonicalJSON(prev.completePost)!==canonicalJSON(next.before) ||
    canonicalJSON(prev.completePending)!==canonicalJSON([]) || canonicalJSON(next.pendingBefore)!==canonicalJSON([]))
    return 'REJECT_STATE_FRAME_MISMATCH';
  if(prev.typedBoundary==='THROW_TO_FIXTURE_CALLER' && callerCatchToken!==true) return 'OPEN_NEXT_CALLER_CATCH_SEAM';
  return 'QUALIFIED_CONDITIONAL_SEAM';
}
const words=[], wordPackets=[];
for (const w of C.wordCases) {
  let where='s'+w.initialIndex, previous=null, completed=0, stop='NONE';
  const frames=[], knownEvents=[], bindings=[], seams=[];
  const wordRef=jsonDigest({contractRef,case:w.id,declaredWord:w.word,initialIndex:w.initialIndex,
    independentCallerCatchToken:w.catchToken});
  for(const action of w.word) {
    const r=rowIndex.get(where+':'+action); need(r,'STATEFUL_WORD_LOCAL_MEMBER');
    const b=binder(wordRef,frames.length+1,r);
    if(previous!==null) {
      const result=glue(previous,b,w.catchToken);
      seams.push({from:previous.invocationRef,requestedNext:b.invocationRef,status:result,
        nextEntryQualified:result==='QUALIFIED_CONDITIONAL_SEAM'});
      if(result!=='QUALIFIED_CONDITIONAL_SEAM') {stop=result;break;}
    }
    const ports=checkPacket(packet(r,b),r,b);
    bindings.push({binding:b,ports});
    const beforeConfirmedComplete=completed;
    if(r.completedClock===1) completed++;
    frames.push({attemptOrdinal:b.invocationOrdinal,invocationOrdinal:b.invocationOrdinal,beforeConfirmedComplete,
      afterConfirmedComplete:completed,fieldStateBefore:r.before,completePost:r.completePost,prefixState:r.cutState,action,
      typedBoundary:r.typedBoundary,cloneCall:r.cloneCall,localCutOrdinal:r.localCutOrdinal,completedClock:r.completedClock,
      exit:r.exit,knownEvents:r.knownEvents});
    knownEvents.push(...r.knownEvents.map(e=>({invocationOrdinal:b.invocationOrdinal,...e})));
    previous=b;
    if(r.completedClock===null) {stop='OPEN_CLONE_CONTINUATION';break;}
    where=r.nextState;
  }
  const qualifiedFinalTarget=stop==='NONE' && completed===w.word.length;
  const result={...w,attempted:frames.length,confirmedCompleted:completed,knownEvents,frames,stop,
    qualifiedFinalTarget,finalTarget:qualifiedFinalTarget?previous.completePost:null,
    qualifiedFinalTargetClock:qualifiedFinalTarget?completed:null};
  words.push(result);wordPackets.push({id:w.id,wordRef,bindings,seams,actualRuntime:'UNKNOWN'});
}
same(words,O.words,'STATEFUL_ORACLE_WORDS');

// Check existing historical controlled observation pairs. No old native,
// runStep beyond fixed table, or probe is executed by this calibration.
function vis(s){return {index:s.index,entries:entries.map((_,i)=>s['entry_'+i]),...getters(s)};}
function projected(wf){
  return {before:vis(wf.fieldStateBefore),status:wf.exit.kind==='return'?'returned':'throw',
    value:wf.exit.result,...(wf.exit.reason?{reason:wf.exit.reason}:{}),after:vis(wf.completePost),
    calls:wf.cloneCall?[{name:'clone',args:wf.cloneCall.args,cursorAtCall:wf.cloneCall.cursorAtCall}]:[],events:wf.knownEvents};
}
const oldInitial=[], calibration=[];
for(const a of S.priorRetry.oldNativeInitial){
  const oldRow=oldEvidence.native.rows.find(r=>r.id===a.oldRowId);
  same(oldRow.retry[0].before,a.observedInitial,'STATEFUL_OLD_INITIAL');
  same(vis(seeds.find(s=>s.state.index===a.observedInitial.index).state),a.observedInitial,'STATEFUL_DECLARED_INIT_CALIBRATION');
  oldInitial.push(a.oldRowId);
}
for(const w of words.filter(x=>x.oldNativeRow!==null)){
  const oldRow=oldEvidence.native.rows.find(r=>r.id===w.oldNativeRow);
  const oldJournal=oldEvidence.journals.find(r=>r.id===w.oldNativeRow);
  const anchor=S.priorRetry.oldNativeTwoCallAnchors.find(r=>r.oldRowId===w.oldNativeRow);
  same(oldRow.retry,anchor.observedRetry,'STATEFUL_OLD_RETRY_ANCHOR');same(oldRow.baseline,anchor.observedBaseline,'STATEFUL_OLD_BASELINE_ANCHOR');
  same(w.frames.map(projected),oldRow.retry,'STATEFUL_HISTORICAL_RETRY_CALIBRATION');
  same(w.frames.map(f=>rowIndex.get('s'+f.fieldStateBefore.index+':'+f.action).journal.filter(x=>x.op!=='if')),
    oldJournal.retry,'STATEFUL_HISTORICAL_JOURNAL_CALIBRATION');
  calibration.push({id:w.oldNativeRow,projectionMatches:true,archivedJournalProjectionMatches:true});
}
same(calibration,load(PREFIX+'CALIBRATION.json'),'STATEFUL_FROZEN_CALIBRATION');
need(oldInitial.length===4 && calibration.length===3 && words.filter(w=>w.oldNativeRow!==null).reduce((n,w)=>n+w.frames.length,0)===6,'STATEFUL_HISTORICAL_COUNTS');

// Data-only adversarial controls over qualified rows and declared bindings;
// no changed source AST parse, model invocation or new actual observations.
const controls=[];
function control(id,pass){need(pass,'STATEFUL_CONTROL:'+id);controls.push(id);}
function rejects(fn){try{fn();return false;}catch(e){return e instanceof assert.AssertionError;}}
const wp=wordPackets[0], [a,b]=wp.bindings.map(x=>x.binding);
const rowA=rowIndex.get('s2:undo.quiet-throw'), rowB=rowIndex.get('s1:undo.quiet-ok');
control('exact-same-owner-seam',glue(a,b,true)==='QUALIFIED_CONDITIONAL_SEAM');
control('same-value-other-owner',glue(a,{...b,ownerRef:'other'},true)==='REJECT_WITHOUT_INDEPENDENT_IDENTITY');
control('same-value-other-epoch',glue(a,{...b,epochRef:'other'},true)==='REJECT_WITHOUT_INDEPENDENT_IDENTITY');
same(a.completePost,O.negativeGlue.sameValueDifferentOwnerOrEpoch.after,'STATEFUL_CONTROL_FROZEN_IDENTITY');
control('same-index-different-vector',glue(a,{...b,before:O.negativeGlue.sameIndexDifferentEntryVector.before},true)==='REJECT_STATE_FRAME_MISMATCH');
control('nonempty-next-pending',glue(a,{...b,pendingBefore:['external']},true)==='REJECT_STATE_FRAME_MISMATCH');
control('nonempty-completed-pending',glue({...a,completePending:['external']},b,true)==='REJECT_STATE_FRAME_MISMATCH');
control('same-invocation-cannot-repeat',glue(a,{...b,invocationRef:a.invocationRef},true)==='REJECT_OCCURRENCE');
control('missing-throw-catch',glue(a,b,false)==='OPEN_NEXT_CALLER_CATCH_SEAM');
const open=wordPackets.find(w=>w.id==='open-first-no-next-entry').bindings[0].binding;
same(rowIndex.get('s2:undo.open').cutState,O.negativeGlue.openPrefixNotCompletedPost.prefix,'STATEFUL_FROZEN_OPEN_PREFIX');
control('open-prefix-match-not-completed-post',glue(open,{...b,ownerRef:open.ownerRef,epochRef:open.epochRef},true)==='NO_CONTINUATION');
const noisy=wordPackets.find(w=>w.id==='distinct-event-occurrences').bindings;
control('local-one-occurrence-not-global',noisy.every(x=>x.ports.prefix.value.cloneCall.localOccurrence===1) &&
  new Set(noisy.map(x=>x.ports.prefix.value.cloneCall.occurrenceRef)).size===2 &&
  new Set(noisy.map(x=>x.ports.candidate.value.observation.knownEvents[0].occurrenceRef)).size===2);
const badResponse=structuredClone(wp.bindings[0].ports);badResponse.prefix.value.cloneCall.qualifiedResponse='fail';
control('prefix-clone-response-leak-rejected',rejects(()=>checkPacket(badResponse,rowA,a)));
const badJournal=structuredClone(wp.bindings[0].ports);badJournal.prefix.value.journal.at(-1).outcome='fail';
control('prefix-response-journal-leak-rejected',rejects(()=>checkPacket(badJournal,rowA,a)));
const direct=wordPackets.find(w=>w.id==='failure-then-blocked').bindings[1];
control('no-cut-still-completed-with-direct-ref',direct.ports.meta.value.selectedCutRef===null &&
  typeof direct.ports.meta.value.cutRef==='string' && direct.ports.candidate.value.targetClock===1);
const badDirect=structuredClone(direct.ports);badDirect.meta.value.selectedCutRef=badDirect.meta.value.cutRef;
control('direct-selected-cut-fabrication',rejects(()=>checkPacket(badDirect,rowIndex.get('s0:undo.quiet-ok'),direct.binding)));
const badFP={...air.ir.actions.undo.body[1],fingerprint:'0'.repeat(64)};
control('role-fingerprint-drift',rejects(()=>checkRole(klass.methods.undo.body.statements[1],badFP)));
control('role-order-anchor-drift',rejects(()=>checkRole(klass.methods.undo.body.statements[2],air.ir.actions.undo.body[1])));
const sameEndpoint=words.find(w=>w.id==='return-to-same-position-with-throw-and-event');
control('same-endpoint-not-empty-trace',canonicalJSON(sameEndpoint.frames[0].fieldStateBefore)===canonicalJSON(sameEndpoint.finalTarget) &&
  sameEndpoint.confirmedCompleted===2 && sameEndpoint.knownEvents.length===1 && sameEndpoint.frames.at(-1).exit.kind==='throw');
const ob=wordPackets.find(w=>w.id==='open-first-no-next-entry').bindings[0];
const fakeTarget=structuredClone(ob.ports);fakeTarget.candidate=packet(rowB,b).candidate;
control('missing-response-not-qualified-by-other-target',rejects(()=>checkPacket(fakeTarget,rowIndex.get('s2:undo.open'),ob.binding)));
control('archive-not-current-or-actual',C.actualRuntime==='UNKNOWN' && C.actualGateAuthorized===false &&
  O.actualRuntime==='UNKNOWN' && O.newActualRows===0 && S.actual.mayPromoteLive===false && fragmentRef.fullParentMaterialized===false);

const report={format:'sbs.storybook-archived-stateful-seam/1',checked:true,oracleMatched:true,
  checks:{syntaxAstParses:1,existingFiniteTables:1,completeRowsCompared:40,orderedJournalEventsCompared:240,
    wordsCompared:7,historicalInitialRecordsCompared:4,historicalRetryFramesCompared:6,historicalJournalFramesCompared:6,
    nativeExecutions:0,currentSourceReads:0,newSourceLowerings:0,commonConsumerExecutions:0,modelSolves:0},
  authority:{classFragment:'EXACT_ARCHIVED_FRAGMENT_REBOUND_TO_PREVIOUSLY_GENERATED_STATEFUL_IR',
    caller:'DECLARED_ISOLATED_SYNCHRONOUS_FIXTURE_ONLY',words:'CONDITIONAL_OWNED_FRAME_AND_CALLER_COMPOSITION',
    completeMenuIsEnvironmentRosterNotControl:true,productionCaller:'OPEN',differentParentCallerNotJointlyQualified:true,
    actualRuntime:'UNKNOWN',newActualRows:0,actualGateAuthorized:false},
  pins:{prior,planPins,planManifest:PLAN_SHA,checker:CHECKER_SHA},
  source:{fragmentRef,sourceRef,contractRef,parserBinding,priorRetry:S.priorRetry,independentAssurance:S.independentAssurance,
    oldDistinctLaterCallerScope:S.distinctLaterCallerScope},
  counts,rows,portableLocalPackets:localPackets,words,wordPackets,oldInitial,calibration,controls};
const seal=jsonDigest(report);
console.log(JSON.stringify({...report,seal}));

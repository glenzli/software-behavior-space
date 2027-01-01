// Adapters are deliberately narrow consumers of previously qualified AST/MIR
// fragments. Never accepts application code or callbacks from a request.
import {declarations as clangDeclarations} from '../behavior/clang.mjs';
import {check as checkWave} from '../state_erasure/certificate.mjs';
import {archive as waveArchive} from '../state_erasure/admission.mjs';
import {pinned,RUST,PINS,span,lineSpan,rustOffline,digest,need,same} from './admission.mjs';

const lit=v=>['lit',v],v=n=>['var',n],eq=(a,b)=>['eq',a,b],not=x=>['not',x];
const anchors=xs=>[...new Map(xs.map(x=>[x.ref,x])).values()];
function event(access,slot,operation,order,anchor){return {access,slot,operation,order,anchor:anchor.ref};}
const normal=(label,next='caller')=>({kind:'RETURN',label,next});
const continuation=(label,next)=>({kind:'CONTROL_CONTINUATION',label,next});
const boundary=(label,next)=>({kind:'PREFIX_BOUNDARY',label,next});
function plan(source,scope,action,as,fields,locs,pre,branches,resultType,resultProjection,outsideReason){
 return {format:'sbs.qualified-local-cut/1',source,scope,action:{...action,actor:scope.actor,actorKind:scope.actorKind,clock:scope.clock,clockKind:scope.clockKind},
   anchors:anchors(as),status:'QUALIFIED',reason:null,params:[],state:fields,locations:locs,
   precondition:pre,branches,resultType,resultProjection,outsideReason,
   externalCoverage:'ONLY_DECLARED_CUT_LOCAL_EFFECTS',liveRuntime:'UNKNOWN',mayPromoteLive:false};
}
function unknown(source,scope,action,as,reason){
 return {format:'sbs.qualified-local-cut/1',source,scope,action:{...action,actor:scope.actor,actorKind:scope.actorKind,clock:scope.clock,clockKind:scope.clockKind},
   anchors:anchors(as),status:'UNKNOWN',reason,params:null,state:null,locations:null,
   precondition:null,branches:null,resultType:null,resultProjection:null,externalCoverage:'UNKNOWN',
   outsideReason:null,liveRuntime:'UNKNOWN',mayPromoteLive:false};
}

export function wave(){
 const old=JSON.parse(pinned('experiments/state-erasure/receipts/proof.json')),checked=checkWave(old);
 need(checked.checked&&checked.source.genericLower.status==='UNKNOWN'&&checked.finite.actualRows===1402,'CUT_WAVE_OLD_PROOF');
 const raw=waveArchive('original.hpp'),ir=JSON.parse(waveArchive('source-ir.json')),graph=JSON.parse(waveArchive('graph.json.gz')),
    native=JSON.parse(waveArchive('native.json.gz')),file=old.scope.source;
 const A=a=>span(raw,file,a.start,a.end,a),AST=clangDeclarations(waveArchive('ast.raw.jsonseq.gz').toString());
 const root=AST.find(n=>n.kind==='CXXRecordDecl'&&n.name==='PlaybackSessionHandoff'&&n.completeDefinition);
 const method=name=>{
  const ms=root.inner.filter(n=>n.kind==='CXXMethodDecl'&&n.name===name&&n.inner?.some(x=>x.kind==='CompoundStmt'));
  need(ms.length===1,'CUT_WAVE_METHOD');const n=ms[0];return span(raw,file,n.range.begin.offset,n.range.end.offset+n.range.end.tokLen);
 };
 const collect=method('collectRetired'),publish=method('publish');
 const fs=Object.fromEntries(ir.fields.map(f=>[f.name,A(f.source)]));
 const [branch,ret]=ir.ops.collect;
 need(branch.op==='ifReaderCountZero'&&branch.then.length===1&&branch.then[0].op==='clearRetired'&&ret.op==='returnRetiredEmpty'&&
   same(branch.readsAndWrites,['readers_'])&&same(branch.then[0].readsAndWrites,['retired_'])&&same(ret.readsAndWrites,['retired_']),'CUT_WAVE_OPS');
 const read=A(branch.source),clear=A(branch.then[0].source),retired=A(ret.source);
 const source={language:'C++',files:{[file]:old.scope.sourceSHA},evidenceRef:old.seal,sourceIRRef:old.scope.sourceIRSHA,
  typedFrontend:'Stage38 archived narrow Clang AST qualification; generic lower remains UNKNOWN'};
 const scope={authority:'ISOLATED_NATIVE_FIXTURE_BOUNDARY',clockKind:'SERIAL_METHOD_COMPLETION',actorKind:'CONTROL_OWNER',clock:'one completed serial collectRetired method boundary, not a C++ microstep',
  actor:'same Wave fixture control-thread actor',resource:'same PlaybackSessionHandoff owner and its distinct physical fields',epoch:'same fixture lifetime with retained external A/B owners',
  distinctLocations:true,assumptions:['one owner, two reader slots, serial whole methods and at most three publish calls in the old carrier',
    'stable distinct external retained A/B owners, actual readerCount 0..2, no last-owner destruction',
    'projected Boolean retired-vector nonempty only; source AST already checked direct field bindings',
    'successful bounded fixture allocation and actual recorded before/after/return'],
  exclusions:['actual allocation failure, destruction, audio callbacks and concurrent access', 'other method semantics outside this scalar adapter',
    'physical memory effects and arbitrary vectors beyond the old carrier']};
 const state=[{name:'readerCount',type:'int',values:[0,1,2]},{name:'retiredNonempty',type:'bool'}],
       locations=[{slot:'readerCount',selector:'readers_',projection:'exact recorded count',anchor:fs.readers_.ref},
                  {slot:'retiredNonempty',selector:'retired_',projection:'vector nonempty bit only',anchor:fs.retired_.ref}];
 const zero=eq(v('readerCount'),lit(0)),baseRead=event('READ','readerCount','atomic load','SeqCst',read),
       resultRead=event('READ','retiredNonempty','vector empty (observed bit is nonempty)','serial source order',retired),
       exit=event('EXIT',null,'return bool','serial source order',retired);
 // The admitted operation chain is mapped to guarded scalar summaries. A
 // clear is a real modeled referent operation even when the bit stays false.
 const branches=[{id:'zero',guard:zero,updates:{retiredNonempty:lit(false)},result:lit(true),
   exit:normal('complete method bool'),events:[baseRead,event('WRITE','retiredNonempty','vector clear','serial source order',clear),resultRead,exit]},
  {id:'nonzero',guard:not(zero),updates:{},result:not(v('retiredNonempty')),exit:normal('complete method bool'),events:[baseRead,resultRead,exit]}];
 const cut=plan(source,scope,{id:'collect-retired',entry:'call-entry',entryKind:'METHOD_ENTRY',controlRequires:{kind:'METHOD_ENTRY'},anchor:collect.ref},
  [collect,...Object.values(fs),read,clear,retired],state,locations,lit(true),branches,'bool',
  'actual source boolean return and recorded reader-count/nonempty projection; effects structurally derived, not measured operation times','no admitted point outside this six-cell local domain');
 const missing=unknown(source,scope,{id:'publish-untranslated',entry:'call-entry with ownership argument',entryKind:'UNQUALIFIED_ENTRY',controlRequires:{kind:'UNQUALIFIED',reason:'ownership argument not lowered by this adapter'},anchor:publish.ref},[publish],
  'Pointer identity, ownership move, append and nested call are outside this scalar guarded-cut adapter; other Stage38 evidence remains valid.');
 const project=s=>({readerCount:s.readers,retiredNonempty:s.retired.length>0});
 const expectations=new Map();let observed=0;
 for(const [j,r] of graph.requests.entries())if(r.action==='collect'){
  const actual=native.results[j];need(actual&&same(actual.before,graph.full.states[r.i]),'CUT_WAVE_NATIVE_JOIN');
  need(same(actual.after,graph.full.states[graph.full.rows[r.i].edges.collect.to])&&same(actual.out,graph.full.rows[r.i].edges.collect.out),'CUT_WAVE_NATIVE_AFTER');
  const k=digest(project(actual.before)),record={before:project(actual.before),after:project(actual.after),value:actual.out};
  if(expectations.has(k))need(same(expectations.get(k).record,record),'CUT_WAVE_PROJECTED_CONFLICT');
  else expectations.set(k,{record,count:0,examples:[]});
  const o=expectations.get(k);o.count++;if(o.examples.length<2)o.examples.push({nativeRow:digest(actual),path:r.path});
  // Compare the full remaining fixture frame as recorded, not only the bit.
  for(const f of ['fuel','current','callback','readers','slots'])need(same(actual.before[f],actual.after[f]),'CUT_WAVE_NATIVE_FRAME');
  observed++;
 }
 need(observed===252&&expectations.size===6,'CUT_WAVE_NATIVE_DOMAIN');
 return {plans:[cut,missing],expectations:[...expectations.values()],coverage:{sourceFields:checked.source.typedFields,sourceOps:checked.source.operationAnchors,
   actualAllRows:checked.finite.actualRows,actualCollectRows:observed,projectedCells:expectations.size,oldSeal:old.seal}};
}

export function rust(){
 const oldCheck=rustOffline(),E=JSON.parse(pinned(RUST+'/evidence.json')),old=E.original,
    raw=pinned(RUST+'/registry.rs'),file=E.version.path,claimAST=JSON.parse(pinned(RUST+'/claim-ast.json')),
    cancelAST=JSON.parse(pinned(RUST+'/cancel-ast.json')),ledger=JSON.parse(pinned(RUST+'/typed-cas-ledger.json'));
 need(old.status==='QUALIFIED_FIXED_ARC_LINEAGE'&&old.cancel.status==='QUALIFIED_CAS_PREFIX_ONLY'&&
    ledger.sourceEvidenceSha256===PINS[RUST+'/evidence.json']&&E.unsupported.status==='UNKNOWN','CUT_RUST_OLD_SCOPE');
 const source={language:'Rust',files:{[file]:E.version.sourceSha256},evidenceRef:PINS[RUST+'/evidence.json'],
   ASTRef:E.ast.claim,typedFrontend:'prior exact syn AST and std primitive binding, pure archive requalification'};
 const scope={authority:'ARCHIVED_CONDITIONAL_LOCAL_MICROSTEP',clockKind:'ATOMIC_MICROSTEP',actorKind:'INVOCATION_PHASE',clock:'one strong CAS on the same AtomicU8 allocation; match result classified locally',
   actor:'one explicitly selected claim/cancel invocation at named control phase',resource:'same concrete Arc<AtomicU8> allocation α, not numeric token',
   epoch:'fixed entry lineage ε without reset or outside writer, monotone state',distinctLocations:true,
   assumptions:['same α already obtained by an independently qualified lookup; no source proof of token→allocation identity',
     'declared native u8 lifecycle states 0,1,2, standard strong compare_exchange; no spurious failure',
     'success AcqRel/failure Acquire, status monotone in same allocation modification order',
     'claim2 entry only after same invocation claim1 observed CANCELLED; no regression to ACTIVE'],
   exclusions:['global registry lookup, token reuse/wrap and separate owner lineages', 'actual caller scheduling, external cancellation signal, publication and durable effects',
     'function-return timing after CAS, progress/fairness and all other application state']};
 const A=x=>span(raw,file,x.start,x.end,x),N=x=>span(raw,file,x.span[0],x.span[1],{startLine:x.span[2],endLine:x.span[3]});
 const slotBinding=claimAST.storage.find(s=>s.name==='PreviewRenderEntry').fields.find(f=>f.name==='state');
 need(slotBinding.type.replace(/\s/g,'')==='Arc<AtomicU8>'&&slotBinding.line===old.binding.entryState.line,'CUT_RUST_FIELD');
 const field=lineSpan(raw,file,slotBinding.line);
 const states=old.binding.states,labels=Object.keys(states);need(same(states,{ACTIVE:0,CANCELLED:1,TERMINAL_CLAIMED:2}),'CUT_RUST_ENUMS');
 const state=[{name:'lifecycle',type:'int',values:[0,1,2]}],
       locs=[{slot:'lifecycle',selector:'state:Arc<AtomicU8> referent',projection:'same atomic allocation exact declared u8 value',anchor:field.ref}];
 const match=claimAST.functions[0].effectBody[1].form[1],nested=match.form[2][1].form[2];
 need(match.form[0]==='match'&&nested.form[0]==='match','CUT_RUST_MATCH');
 const fromAST=(match,qual,id,entry,entryKind,controlRequires,pre,why)=>{
  const op=match.form[1],opAnchor=N(op),outer=N(match);
  need(op.form[0]==='method'&&op.form[1]==='compare_exchange'&&same(opAnchor,A(qual.anchor))&&qual.strong&&qual.successOrder==='AcqRel'&&qual.failureOrder==='Acquire','CUT_RUST_CAS');
  const branches=[],as=[outer,field,opAnchor];
  // The old syntax checker covers entire match. Map admitted typed arms,
  // not the wildcard unreachable macro, to one local CAS response.
  for(const arm of match.form[2]){
   const [kind,pat,body]=arm.form;need(kind==='arm','CUT_RUST_ARM');
   if(pat.form[0]==='orPat')continue;
   need(pat.form[0]==='tupleStruct'&&pat.form[1].length===1&&pat.form[2].length===1,'CUT_RUST_PAT');
   const type=pat.form[1][0],label=pat.form[2][0].form[1],success=type==='Ok';
   need(['Ok','Err'].includes(type)&&Object.hasOwn(states,label)&&success===(label===qual.from),'CUT_RUST_CAS_ARM_MATCH');
   let result,exit;
   if(body.form[0]==='match'){
    need(!success&&id==='claim1'&&label==='CANCELLED','CUT_RUST_UNKNOWN_CONTINUATION');
    result='observed_cancelled';exit=continuation('failed CAS observed CANCELLED','claim2');
   }else{
    need(body.form[0]==='call'&&body.form[1].form[0]==='path'&&body.form[2].length===1,'CUT_RUST_ARM_RESULT');
    const ctor=body.form[1].form[1][0],variant=body.form[2][0].form[1];
    need((success?ctor==='Ok':ctor==='Err')&&Array.isArray(variant)&&variant.length===2,'CUT_RUST_RETURN_CTOR');
    result=variant[1];exit=normal(ctor+'::'+result,'caller-after-local-cas');
   }
   const resultAnchor=N(body);as.push(resultAnchor);
   branches.push({id:type+'_'+label,guard:eq(v('lifecycle'),lit(states[label])),
     updates:success?{lifecycle:lit(states[qual.to])}:{},result:lit(result),exit,
     events:[event(success?'RMW':'READ','lifecycle','strong compare_exchange '+(success?'success':'failure'),success?qual.successOrder:qual.failureOrder,opAnchor),
             event('EXIT',null,exit.kind,'source control classification',resultAnchor)]});
  }
  return plan(source,scope,{id,entry,entryKind,controlRequires,anchor:outer.ref},as,state,locs,pre,branches,'string',
   'exact source match arm result variant or explicit continue-to-CAS2 tag at local cut; not actual full return latency',why);
 };
 const claim1=fromAST(match,old.cas1,'claim1','lookup-qualified entry to first CAS','QUALIFIED_LOOKUP',{kind:'SOURCE_ASSUMPTION',fact:'same Arc allocation already qualified'},lit(true),'outside declared lifecycle states');
 const claim2=fromAST(nested,old.cas2,'claim2','same invocation after claim1 observed CANCELLED','PRIOR_SCOPED_EXIT',{kind:'PRIOR_SCOPED_EXIT',actionId:'claim1',result:'observed_cancelled',sameResource:true,sameInvocation:true},not(eq(v('lifecycle'),lit(states.ACTIVE))),
    'old monotonic same-allocation premise excludes phase2/ACTIVE; not a source rejection or arbitrary actual reachability claim');
 const gateStmt=cancelAST.functions[0].effectBody[1],gate=gateStmt.form[1],predicate=gate.form[1],cas=predicate.form[2],
   gateAnchor=N(gateStmt),casAnchor=N(cas),predicateAnchor=N(predicate),failureReturn=N(gate.form[2][0]);
 need(same(gateAnchor,A(old.cancel.cas.anchor))&&cas.form[0]==='method'&&cas.form[1]==='compare_exchange'&&
      predicate.form[1]==='is_err'&&gate.form[2][0].form[1].form[0]==='return','CUT_RUST_CANCEL_GATE');
 const c=old.cancel.cas,guard=eq(v('lifecycle'),lit(states[c.from]));
 const cancel=plan(source,scope,{id:'cancel-gate',entry:'lookup-qualified cancellation prefix',entryKind:'QUALIFIED_LOOKUP',controlRequires:{kind:'SOURCE_ASSUMPTION',fact:'same Arc allocation already qualified'},anchor:gateAnchor.ref},
   [gateAnchor,field,casAnchor,predicateAnchor,failureReturn],state,locs,lit(true),[
     {id:'gate-success',guard,updates:{lifecycle:lit(states[c.to])},result:lit('cancel_gate_won'),
      exit:boundary('successful CAS only; later cancellation not qualified','cancel-tail-UNKNOWN'),
      events:[event('RMW','lifecycle','strong compare_exchange success',c.successOrder,casAnchor),
       event('EXIT',null,'fallthrough condition only','source control classification',predicateAnchor)]},
     {id:'gate-failure',guard:not(guard),updates:{},result:lit('cancel_gate_lost'),exit:normal('early source return false','caller-after-local-cas'),
      events:[event('READ','lifecycle','strong compare_exchange failure',c.failureOrder,casAnchor),
       event('EXIT',null,'early return false','source control classification',failureReturn)]},
   ],'string','gate-level tag, not entire cancel function result (failure actual false; successful tail remains unknown)','outside declared lifecycle states');
 const tailSpans=old.cancel.unknownTail.map(A),tailOuter=span(raw,file,tailSpans[0].start,tailSpans.at(-1).end);
 const tailScope={...scope,clockKind:'UNQUALIFIED',clock:'unqualified cancellation tail: no admitted step unit'};
 const tail=unknown(source,tailScope,{id:'cancel-tail',entry:'successful cancel CAS falls through',entryKind:'PRIOR_SCOPED_EXIT',controlRequires:{kind:'PRIOR_SCOPED_EXIT',actionId:'cancel-gate',result:'cancel_gate_won',sameResource:true,sameInvocation:true},anchor:tailOuter.ref},[tailOuter,...tailSpans],
  'Native/foundation cancellation signals, assertion and final function outcome unqualified; no finite upper carrier established.');
 const lookupAnchor=A(old.lookup.slice),lookupScope={...scope,clockKind:'UNQUALIFIED',clock:'unqualified lookup: no admitted step unit'};
 const lookup=unknown(source,lookupScope,{id:'lookup',entry:'before claim lookup',entryKind:'UNQUALIFIED_ENTRY',controlRequires:{kind:'UNQUALIFIED',reason:'actual external lookup domain unresolved'},anchor:lookupAnchor.ref},[lookupAnchor],
  'Actual token→Arc identity, registry and external scheduler unresolved; successful lookup is a premise of later microsteps.');
 return {plans:[claim1,claim2,cancel,tail,lookup],expectations:old.rows,coverage:{
   oldEvidence:PINS[RUST+'/evidence.json'],oldAST:source.ASTRef,oldSealFiles:oldCheck.manifest.sealedFiles,
   sourceBoundarySpans:oldCheck.manifest.sourceBoundarySpans,oldNativeProbe: E.nativeProbe,
   oldLegalMicrocells:old.rows.filter(r=>r.availability==='LEGAL').length,conditionalOutside:old.rows.filter(r=>r.availability!=='LEGAL').length}};
}

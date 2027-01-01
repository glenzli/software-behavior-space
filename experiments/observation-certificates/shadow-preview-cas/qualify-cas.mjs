import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync,writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
const read=p=>readFileSync(p);
const json=p=>JSON.parse(read(p));
const sha=b=>createHash('sha256').update(b).digest('hex');
const hashFile=p=>sha(read(p));
const digest=x=>sha(JSON.stringify(x));
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const requireTrue=(v,r)=>{if(!v)throw Error(r);};
const strip=n=>n&&typeof n==='object'&&!Array.isArray(n)&&Object.hasOwn(n,'form')?strip(n.form):Array.isArray(n)?n.map(strip):n;
const id=(n,mut=false,byref=false)=>['id',n,mut,byref];
const path=(...p)=>['path',p];
const method=(n,r,...a)=>['method',n,r,a];
const call=(p,...a)=>['call',Array.isArray(p)?path(...p):path(p),a];
const ts=(n,p)=>['tupleStruct',[n],[p]];
const wildcard=['wild'];
const arm=(p,b)=>['arm',p,b];
const stm=(e,s=false)=>['stmt',e,s];
const ret=e=>stm(['return',e],true);
const ok=tag=>call('Ok',path('PreviewTerminalClaim',tag));
const error=()=>call('Err',path('PreviewRenderRegistryError','TerminalAlreadyClaimed'));
const unreach=s=>['block',[stm(['literalMacro',['unreachable'],s])]];
const alternate=['orPat',[ts('Ok',wildcard),ts('Err',wildcard)]];
const constPat=n=>id(n);
const cas=(from,to)=>method('compare_exchange',path('state'),path(from),path(to),path('Ordering','AcqRel'),path('Ordering','Acquire'));
const rev='cbc18af56eeef1a584e92fabc4081fe6d8af2423';
const rel='crates/shadow-desktop-bridge/src/preview_render_registry.rs';
const root=process.env.HOME+'/lab/shadow';
const expectedSource='415da987fd3480a452e979398ca6f2c62869cc8beb28284dfb4f3bd185375c5d';
const labels=['ACTIVE','CANCELLED','TERMINAL_CLAIMED'];
function parse(binary,file,name){return JSON.parse(execFileSync(binary,[file,name],{encoding:'utf8',timeout:10_000,maxBuffer:6*1024*1024}));}
function spanRecord(n,b){const [start,end,startLine,endLine]=n.span;return {start,end,startLine,endLine,sha256:sha(b.subarray(start,end)),text:b.subarray(start,end).toString()};}
function validateSpans(n,b,outer){
  if(Array.isArray(n)){n.forEach(x=>validateSpans(x,b,outer));return;}
  if(!n||typeof n!=='object'||!Object.hasOwn(n,'form'))return;
  const [a,z,l1,l2]=n.span;
  requireTrue(a>=outer[0]&&z<=outer[1]&&a<z,'span out of parent');
  requireTrue(b.subarray(0,a).toString().split('\n').length===l1&&b.subarray(0,z-1).toString().split('\n').length===l2,'span line mismatch');
  validateSpans(n.form,b,[a,z]);
}
function constNumber(a,n){
  const found=a.constants.filter(x=>x.name===n);
  requireTrue(found.length===1&&found[0].attrs.length===0&&found[0].type==='u8'&&found[0].value[0]==='integer'&&found[0].value[2]==='','constant shape invalid: '+n);
  return Number(found[0].value[1]);
}
function bindings(a,lib){
  requireTrue(a.attributes.every(x=>x==='doc')&&a.itemMacros.length===0,'module macros/attrs');
  const aliases=a.imports.flatMap(i=>i.aliases.map(p=>({...p,attrs:i.attrs})));
  const exact={Arc:['std','sync','Arc'],AtomicU8:['std','sync','atomic','AtomicU8'],Ordering:['std','sync','atomic','Ordering'],Mutex:['std','sync','Mutex']};
  for(const [name,p] of Object.entries(exact)){
    const x=aliases.filter(i=>i.alias===name);
    requireTrue(x.length===1&&eq(x[0],{alias:name,path:p,attrs:[]}),`missing unambiguous std ${name}`);
  }
  const forbidden=['std','Arc','AtomicU8','Ordering','Mutex','Result','Ok','Err','u8','u64',...labels];
  requireTrue(!aliases.some(x=>x.alias==='*'||(forbidden.includes(x.alias)&&!Object.hasOwn(exact,x.alias))),'uncontrolled import or shadow');
  requireTrue(!a.typeBindings.some(x=>forbidden.includes(x)),'type binding shadow');
  requireTrue(!a.valueBindings.some(x=>forbidden.includes(x)&&!labels.includes(x)),'value binding shadow');
  requireTrue(eq(labels.map(x=>constNumber(a,x)),[0,1,2]),'lifecycle constants not expected exact distinct u8');
  const slot=a.storage.find(x=>x.name==='PreviewRenderEntry')?.fields.find(x=>x.name==='state');
  requireTrue(slot&&slot.attrs.length===0&&slot.type.replace(/\s/g,'')==='Arc<AtomicU8>','entry state type differs');
  const mod=lib.modules.filter(x=>x.name==='preview_render_registry');
  requireTrue(mod.length===1&&mod[0].external&&mod[0].attrs.length===0,'module selection changed');
  requireTrue(!lib.attributes.includes('no_implicit_prelude')&&!lib.typeBindings.includes('std'),'crate binding unknown');
  return {stdBindings:exact,states:Object.fromEntries(labels.map((x,i)=>[x,i])),entryState:slot,module:mod[0],
    caveat:'actual whole crate macro expansion not qualified. Native std-only exact source slice tests concrete primitives, fixed lookup is a harness boundary.'};
}
function select(a,raw,name,sig){
  requireTrue(a.functions.length===1,'selector absent or ambiguous (impl included)');
  const f=a.functions[0];
  requireTrue(f.name===name&&f.implType==='PreviewRenderRegistry'&&f.implPlain===true&&f.implAttrs.length===0&&
    f.attrs.every(x=>x==='doc')&&f.plain&&f.signature.replace(/\s/g,'').replace(/,\)/g,')')===sig,'method signature/owner not admitted');
  f.effectBody.forEach(n=>validateSpans(n,raw,[f.span[0],f.span[1]]));
  return f;
}
function qualifyClaim(a,lib,raw){
  try{
    const bind=bindings(a,lib);
    const f=select(a,raw,'claim_terminal','fnclaim_terminal(&self,token:u64)->Result<PreviewTerminalClaim,PreviewRenderRegistryError>');
    const b=strip(f.effectBody);
    requireTrue(b.length===2&&eq(b[0],['let',id('state'),['try',method('state',path('self'),path('token'))]]),'state lookup or local shadow unknown');
    const dest=b[1]?.[1]?.[1]?.[3]?.[1]?.[1]?.[0];
    requireTrue(['ACTIVE','TERMINAL_CLAIMED'].includes(dest),'CAS destination not recognized');
    const inner=['match',cas('CANCELLED','TERMINAL_CLAIMED'),[
      arm(ts('Ok',constPat('CANCELLED')),ok('Cancelled')),
      arm(ts('Err',constPat('TERMINAL_CLAIMED')),error()),
      arm(alternate,unreach('preview registry lifecycle states advance monotonically'))]];
    const first=['match',cas('ACTIVE',dest),[
      arm(ts('Ok',constPat('ACTIVE')),ok('Completed')),
      arm(ts('Err',constPat('CANCELLED')),inner),
      arm(ts('Err',constPat('TERMINAL_CLAIMED')),error()),
      arm(alternate,unreach('preview registry stores only declared lifecycle states'))]];
    requireTrue(eq(b[1],stm(first)),'CAS match path/primitive/return not fully recognized');
    const m=f.effectBody[1].form[1],cas1=m.form[1],cas2=m.form[2][1].form[2].form[1];
    const [start,end,line]=f.span;
    return {status:dest==='TERMINAL_CLAIMED'?'STATIC_CANDIDATE':'PREMISE_FAIL',
      source:{start,end,line,sha256:sha(raw.subarray(start,end))},binding:bind,
      subject:{owner:{kind:'concrete Arc<AtomicU8> allocation identity',symbol:'α'},epoch:{kind:'same entry lineage',symbol:'ε',notDerivedFrom:'token'}},
      lookup:{slice:spanRecord(f.effectBody[0],raw),admission:'state(token) must resolve the same α or return error; success identity is an explicit scope premise',
        unknown:'entry_handles iteration, token reuse/wrap and global registry schedule not qualified'},
      cas1:{from:'ACTIVE',to:dest,successOrder:'AcqRel',failureOrder:'Acquire',strong:true,anchor:spanRecord(cas1,raw)},
      cas2:{from:'CANCELLED',to:'TERMINAL_CLAIMED',successOrder:'AcqRel',failureOrder:'Acquire',strong:true,anchor:spanRecord(cas2,raw)},
      observations:{cas1ActiveSuccess:'Completed',cas1CancelledFailure:'retry phase, no claim receipt',cas1TerminalFailure:'TerminalAlreadyClaimed',
        cas2CancelledSuccess:'Cancelled',cas2TerminalFailure:'TerminalAlreadyClaimed'},
      stateFrame:'AtomicU8 status only; no claim of external writes, actual publisher, FFI or native signal'};
  }catch(e){return {status:'UNKNOWN',reason:e.message};}
}
function qualifyCancel(a,lib,raw){
  try{
    const bind=bindings(a,lib);
    const f=select(a,raw,'cancel','fncancel(&self,token:u64)->bool');
    const b=strip(f.effectBody);
    requireTrue(b.length>=3&&eq(b[0],['letElse',ts('Ok',['tuple',[id('state'),id('native_cancellation'),id('foundation_cancellation')]]),
      method('entry_handles',path('self'),path('token')),['block',[ret(['bool',false])]]]),'entry handle lookup shape unsupported');
    const test=['if',method('is_err',cas('ACTIVE','CANCELLED')),[ret(['bool',false])],null];
    requireTrue(eq(b[1],stm(test)),'cancel CAS gate unknown');
    const [start,end,line]=f.span;
    return {status:'QUALIFIED_CAS_PREFIX_ONLY',source:{start,end,line,sha256:sha(raw.subarray(start,end))},binding:bind,
      cas:{from:'ACTIVE',to:'CANCELLED',successOrder:'AcqRel',failureOrder:'Acquire',strong:true,anchor:spanRecord(f.effectBody[1],raw)},
      frame:'failed gate causes early false; successful prefix updates only same atomic state status',
      unknownTail:f.effectBody.slice(2).map(n=>spanRecord(n,raw)),
      excluded:'native_cancellation.cancel(), foundation_cancellation.cancel(), debug assertion, final bool/FFI signal effects and completion not qualified'};
  }catch(e){return {status:'UNKNOWN',reason:e.message};}
}
// Lowering uses only the extracted strong CAS operands; each microstep has
// one atomic linearization point. Different threads can run between CAS1/CAS2.
function lower(q,c){
  const rows=[];
  for(const phase of ['cancel','claim1','claim2'])for(const before of labels){
    const descriptor=phase==='cancel'?c.cas:phase==='claim1'?q.cas1:q.cas2;
    if(phase==='claim2'&&before==='ACTIVE'){
      rows.push({phase,before,availability:'UNREACHABLE_IF_MONOTONIC',reason:'claim1 observed CANCELLED; states never regress'});continue;
    }
    const win=before===descriptor.from;
    const after=win?descriptor.to:before;
    let result,next='done',increment=0;
    if(phase==='cancel')result=win?'cancel_gate_won':'cancel_gate_lost';
    else if(win){result=phase==='claim1'?'Completed':'Cancelled';increment=1;}
    else if(phase==='claim1'&&before==='CANCELLED'){result='observed_cancelled';next='claim2';}
    else result='TerminalAlreadyClaimed';
    rows.push({phase,before,availability:'LEGAL',after,result,next,terminalIncrement:increment});
  }
  return rows;
}
const credit=s=>Number(s!=='TERMINAL_CLAIMED');
function independentContract(){
  return [
    ['cancel','ACTIVE','CANCELLED','cancel_gate_won','done',0],
    ['cancel','CANCELLED','CANCELLED','cancel_gate_lost','done',0],
    ['cancel','TERMINAL_CLAIMED','TERMINAL_CLAIMED','cancel_gate_lost','done',0],
    ['claim1','ACTIVE','TERMINAL_CLAIMED','Completed','done',1],
    ['claim1','CANCELLED','CANCELLED','observed_cancelled','claim2',0],
    ['claim1','TERMINAL_CLAIMED','TERMINAL_CLAIMED','TerminalAlreadyClaimed','done',0],
    ['claim2','CANCELLED','TERMINAL_CLAIMED','Cancelled','done',1],
    ['claim2','TERMINAL_CLAIMED','TERMINAL_CLAIMED','TerminalAlreadyClaimed','done',0],
  ].map(([phase,before,after,result,next,terminalIncrement])=>({phase,before,availability:'LEGAL',after,result,next,terminalIncrement}));
}
function checkRows(rows){
  requireTrue(rows.length===9&&new Set(rows.map(r=>r.phase+':'+r.before)).size===9,'microstate domain not fully partitioned');
  const expected=independentContract();
  const failures=[],credits=[];
  for(const want of expected){
    const r=rows.find(x=>x.phase===want.phase&&x.before===want.before);
    if(!eq(r,want))failures.push({kind:'local contract',expected:want,actual:r});
    const monotone=labels.indexOf(r.after)>=labels.indexOf(r.before);
    const conservation=credit(r.before)===credit(r.after)+r.terminalIncrement;
    credits.push({phase:r.phase,before:r.before,after:r.after,monotone,creditBefore:credit(r.before),creditAfter:credit(r.after),
      terminalIncrement:r.terminalIncrement,conservation});
    if(!monotone||!conservation)failures.push({kind:'monotone credit',actual:r});
  }
  requireTrue(rows.find(r=>r.phase==='claim2'&&r.before==='ACTIVE')?.availability==='UNREACHABLE_IF_MONOTONIC','missing unsupported phase condition');
  return {exact:failures.length===0,failures,credits,
    conditionalReachability:'claim2 starts only after strong CAS1 failure observes CANCELLED, then monotone atomic state excludes ACTIVE; unknown if another writer can regress/reset α',
    induction:'For any finite schedule under fixed α and admitted transitions, terminal count + current credit = initial credit ≤ 1. Cancellation changes ACTIVE→CANCELLED without consuming terminal credit. Thus after successful cancellation CAS, later successful claim can only report Cancelled; event order is CAS linearization order.',
    memoryOrder:'Each strong CAS is a single atomic RMW on the same AtomicU8 object; success AcqRel, failure Acquire load, no spurious failure. Uses per-object modification order and state monotonicity only; no ordering assertion for external renderer/stop/publish effects.'};
}
// Finite concurrency examples independently explore all interleavings of two
// claim operations and two cancellation attempts, including phase2 delay.
// The universal bound comes from the separate local invariant, not this graph.
function explore(rows){
  const initial={state:'ACTIVE',claims:['claim1','claim1'],cancels:[false,false],successes:0};
  const queue=[{state:initial,trace:[]}],seen=new Set(),violations=[];let edges=0,sawPhase2=false,phase2Interleaving=false;
  while(queue.length){
    const {state:s,trace}=queue.shift();const key=JSON.stringify(s);
    if(seen.has(key))continue;seen.add(key);
    if(s.successes>1)violations.push(trace);
    if(s.claims.includes('claim2'))sawPhase2=true;
    for(const [i,phase] of s.claims.entries()){
      if(phase==='done')continue;
      const row=rows.find(x=>x.phase===phase&&x.before===s.state);
      requireTrue(row&&row.availability==='LEGAL','purported unreachable phase reached');
      const t=structuredClone(s);t.state=row.after;t.claims[i]=row.next;t.successes+=row.terminalIncrement;
      if(s.claims.some((j,k)=>k!==i&&j==='claim2')&&row.terminalIncrement)phase2Interleaving=true;
      queue.push({state:t,trace:[...trace,{actor:'claim'+i,...row}]});edges++;
    }
    for(const [i,done] of s.cancels.entries()){
      if(done)continue;
      const row=rows.find(x=>x.phase==='cancel'&&x.before===s.state);
      const t=structuredClone(s);t.state=row.after;t.cancels[i]=true;
      queue.push({state:t,trace:[...trace,{actor:'cancel'+i,...row}]});edges++;
    }
  }
  return {reachableStates:seen.size,edges,sawPhase2,phase2Interleaving,violations:violations.length,firstViolation:violations[0]??null};
}
const binary=resolve(process.argv[2]??'cas-parser');
const b=read('registry.rs'),mb=read('registry-mutant.rs');
requireTrue(sha(b)===expectedSource,'fixed registry bytes');
const git=p=>execFileSync('git',['--no-replace-objects','-C',root,'show',rev+':'+p],{timeout:10_000,maxBuffer:8*1024*1024});
for(const [p,f] of [[rel,'registry.rs'],['crates/shadow-desktop-bridge/src/lib.rs','bridge-lib.rs'],
  ['crates/shadow-desktop-bridge/Cargo.toml','bridge-Cargo.toml'],['Cargo.toml','workspace-Cargo.toml']]){
  requireTrue(read(f).equals(git(p)),'fixed blob mismatch '+p);
}
requireTrue(read('workspace-Cargo.toml').toString().includes('edition = "2024"')&&
  read('workspace-Cargo.toml').toString().includes('rust-version = "1.96"'),'toolchain/edition pin changed');
const lib=parse(binary,'bridge-lib.rs','__none__');
const ast=parse(binary,'registry.rs','claim_terminal');
const mutAst=parse(binary,'registry-mutant.rs','claim_terminal');
const cancelAst=parse(binary,'registry.rs','cancel');
const lookupAst=parse(binary,'registry.rs','entry_handles');
const q=qualifyClaim(ast,lib,b),m=qualifyClaim(mutAst,lib,mb),c=qualifyCancel(cancelAst,lib,b);
const unsupported=qualifyClaim(lookupAst,lib,b);
requireTrue(q.status==='STATIC_CANDIDATE',JSON.stringify(q));
requireTrue(m.status==='PREMISE_FAIL',JSON.stringify(m));
requireTrue(c.status==='QUALIFIED_CAS_PREFIX_ONLY',JSON.stringify(c));
requireTrue(unsupported.status==='UNKNOWN','lookup/source callback scope must remain unknown');
const slice=b.subarray(q.source.start,q.source.end);
const mslice=mb.subarray(m.source.start,m.source.end);
requireTrue(slice.toString().trim()===read('claim-method.rs').toString().trim()&&
  mslice.toString().trim()===read('claim-mutant-method.rs').toString().trim(),'native exact method slice mismatch');
requireTrue(Buffer.concat([b.subarray(0,q.source.start),mslice,b.subarray(q.source.end)]).equals(mb),'mutation exceeds method');
requireTrue(read('claim-mutant-method.rs').equals(Buffer.from(read('claim-method.rs').toString().replace('            ACTIVE,\n            TERMINAL_CLAIMED,\n','            ACTIVE,\n            ACTIVE,\n'))),'unexpected mutant change');
requireTrue(c.cas.anchor.text.trim()===read('cancel-gate.rs').toString().trim(),'native CAS gate not AST-identical');
for(const [name,methodFile] of [['original-module.rs','claim-method.rs'],['mutant-module.rs','claim-mutant-method.rs']]){
  const wrapper=read(name);
  for(const f of [methodFile,'constants.rs','enums.rs','cancel-gate.rs'])
    requireTrue(wrapper.includes(read(f)),`verbatim native fixture missing ${f}`);
}
const rows=lower(q,c),mutRows=lower(m,c),check=checkRows(rows),mutCheck=checkRows(mutRows),graph=explore(rows),mutGraph=explore(mutRows);
requireTrue(check.exact&&!mutCheck.exact&&graph.violations===0&&graph.sawPhase2&&graph.phase2Interleaving&&mutGraph.violations>0,'contract/graph contrast');
const native=json('probe-result.json');
for(const [k,v] of Object.entries({sequences:189,calls:774,raceRounds:4,raceClaimantCalls:32,raceCancelCalls:4,raceSuccessfulClaims:4,
  cancelBeforeClaim:true,mutantDuplicateCompleted:true,controlledUnknownToken:true}))assert.equal(native[k],v,k);
requireTrue(Number.isInteger(native.raceCancellationWinsObserved)&&native.raceCancellationWinsObserved>=0&&native.raceCancellationWinsObserved<=4,'native race observation');
const E={format:'sbs.source-cas-epoch-qualification/1',
  version:{revision:rev,path:rel,sourceSha256:expectedSource,crateRootSha256:hashFile('bridge-lib.rs'),
    crateCargoSha256:hashFile('bridge-Cargo.toml'),workspaceCargoSha256:hashFile('workspace-Cargo.toml'),
    parserBaseSha256:hashFile('parser-effect-base.rs'),parserSha256:hashFile('parser-cas.rs'),parserBinarySha256:hashFile(binary),
    probeSha256:hashFile('probe.rs'),probeBinarySha256:hashFile('probe'),probeReceiptSha256:hashFile('probe-result.json'),
    originalMethodSha256:hashFile('claim-method.rs'),mutantMethodSha256:hashFile('claim-mutant-method.rs'),cancelGateSha256:hashFile('cancel-gate.rs')},
  original:{...q,status:'QUALIFIED_FIXED_ARC_LINEAGE',cancel:c,rows,independent:check,finiteInterleavings:graph},
  mutant:{...m,rows:mutRows,independent:mutCheck,finiteInterleavings:mutGraph},
  unsupported,typedLedger:{
    subject:{owner:'concrete Arc<AtomicU8> allocation α',epoch:'fixed entry lineage ε; not inferred from token'},
    initialGrant:{event:'terminal-credit',id:'(α,ε,initial)',capacity:credit('ACTIVE'),perState:{ACTIVE:1,CANCELLED:1,TERMINAL_CLAIMED:0}},
    consume:{event:'successful terminal CAS only',anchor:'same fixed α/ε credit',count:1,linearization:'CAS success',receipt:'Completed for ACTIVE, Cancelled for CANCELLED'},
    cancel:{event:'successful cancellation CAS; changes A→C, preserves terminal credit',externalStopReceipt:null},
    observedFailure:'CAS1 observing CANCELLED is retry phase only, no claim and no grant',
    bound:{event:'successful terminal claim',upper:1,horizon:'all finite microstep schedules on one fixed α under declared monotone transitions'},
    causalBridgeToUI:null,causalBridgeToNativeSignal:null},
  nativeProbe:native,
  assumptionBoundary:['same Arc allocation identity from lookup, no reset or outside writers; no token-wrap or generation-identity proof',
    'std strong compare_exchange semantics, AcqRel success/Acquire failure, per-object atomic modification order',
    'unknown whole Rust macro expansion and native callback errors, FFI stop delivery, cache admission or UI publication',
    'native test wrapper supplies fixed Arc lookup and uses exact method text; actual cancel CAS prefix only; no whole application execution or benchmark'],
  ast:{claim:digest(ast),mutant:digest(mutAst),cancel:digest(cancelAst),lookup:digest(lookupAst),crate:digest(lib)}};
for(const [f,o] of [['claim-ast.json',ast],['mutant-ast.json',mutAst],['cancel-ast.json',cancelAst],['lookup-ast.json',lookupAst],['crate-ast.json',lib],['evidence.json',E]])
  writeFileSync(f,JSON.stringify(o,null,2)+'\n');
console.log(JSON.stringify({original:E.original.status,cancel:c.status,mutant:m.status,unsupported:unsupported.status,graph,mutantGraph:mutGraph,
  nativeProbe:native,evidenceSha256:hashFile('evidence.json')},null,2));

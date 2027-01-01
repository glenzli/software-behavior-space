import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
const hash = x => createHash('sha256').update(x).digest('hex');
const read = p => readFileSync(p);
const json = p => JSON.parse(read(p));
const digest = x => hash(JSON.stringify(x));
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const reject=(p,reason)=>{ if(!p)throw Error(reason); };
const shaFile=p=>hash(read(p));
const id=(name,mut=false,byref=false)=>['id',name,mut,byref];
const path=name=>['path',[name]];
const method=(name,receiver,...args)=>['method',name,receiver,args];
const call=(name,...args)=>['call',path(name),args];
const strip=n=>n&&typeof n==='object'&&!Array.isArray(n)&&Object.hasOwn(n,'form')?strip(n.form):Array.isArray(n)?n.map(strip):n;
const sourceRevision='6f740969ae0c6188e6845a9d62995f7890981669';
const sourcePath='src-tauri/src/recovery.rs';
const sourceHash='eac2405df23cf1240ed5f7d0c7e4250ebf577c9db61b5a4e70816b5e736b356d';
const root=process.env.HOME+'/lab/paint';
const origin='901d34b28f851c343c8d77e24d93ca81cadbe2df';
const required=['Mutex','Option','Result','String','u32','std','Some','None','Ok','Err'];
const owner={resource:'caller-supplied concrete std::sync::Mutex<Option<(u32,T)>> instance',
  identity:'the same mutex instance, not merely equal numeric tickets',slot:'one Option payload',
  epoch:'from one initialization or existing slot state to before the next external replacement',
  horizon:'arbitrary finite sequences of this operation on that mutex within one fixed epoch',
  environment:['standard Rust 2021 bindings; std Mutex/MutexGuard/Option/Result primitives',
    'no other writes/replenishment of this slot within horizon; thread scheduling arbitrary',
    'ordinary execution excluding process abort, memory corruption/unsafe foreign mutation and allocator failure',
    'poisoned lock failure returns error; no fairness or eventual progress assertion']};
function parse(binary,file,entry){
  return JSON.parse(execFileSync(binary,[file,entry],{encoding:'utf8',timeout:10_000,maxBuffer:4*1024*1024}));
}
function spanRecord(n,raw){
  const [start,end,startLine,endLine]=n.span;
  return {start,end,startLine,endLine,sha256:hash(raw.subarray(start,end)),text:raw.subarray(start,end).toString()};
}
function validateSpans(n,raw,outer){
  if(Array.isArray(n)){n.forEach(i=>validateSpans(i,raw,outer));return;}
  if(!n||typeof n!=='object'||!Object.hasOwn(n,'span'))return;
  const [a,b,l1,l2]=n.span;
  reject(Number.isInteger(a)&&Number.isInteger(b)&&a>=outer[0]&&b<=outer[1]&&a<b,'span outside parent source');
  reject(raw.subarray(0,a).toString().split('\n').length===l1&&
    raw.subarray(0,Math.max(a,b-1)).toString().split('\n').length===l2,'span line mismatch');
  validateSpans(n.form,raw,[a,b]);
}
function checkBindings(a,main){
  reject(a.fileAttributeTokens.length===0&&a.itemMacros.length===0,'module attribute or macro may change binding');
  const aliases=a.imports.flatMap(x=>x.aliases.map(y=>({...y,attrs:x.attrs})));
  reject(aliases.filter(x=>x.alias==='Mutex').length===1&&
    equal(aliases.find(x=>x.alias==='Mutex'),{alias:'Mutex',path:['std','sync','Mutex'],attrs:[]}),
    'Mutex is not uniquely from std::sync');
  reject(!aliases.some(x=>x.alias==='*'||(required.includes(x.alias)&&x.alias!=='Mutex')),'shadowed/prelude import');
  reject(![...a.typeBindings,...a.valueBindings].some(x=>required.includes(x)),'shadowed local standard binding');
  const decl=main.modules.filter(x=>x.name==='recovery');
  reject(decl.length===1&&decl[0].external&&decl[0].attrs.length===0,'recovery module selection not uniquely external');
  reject(main.itemMacros.length===0&&
    main.fileAttributeTokens.every(x=>/^#\s*\[\s*cfg_attr\s*\(not\s*\(debug_assertions\)\s*,\s*windows_subsystem\s*=\s*"windows"\s*\)\s*\]$/.test(x)||
      x.replace(/\s+/g,'')==='# ! [cfg_attr(not(debug_assertions),windows_subsystem="windows")]'.replace(/\s+/g,'')),
      'crate prelude or module binding not recognized');
  reject(!main.typeBindings.some(x=>x==='std'),'crate-level std binding');
  return {mutexImport:['std','sync','Mutex'],uniqueUnconditionalModule:decl[0],
    prelude:'Rust 2021 ordinary standard prelude; no no_implicit_prelude in exact crate root and module',
    caveat:'no full-app compiler execution; native isolated compiled test binds real std types'};
}
function qualify(a,main,raw,entry){
  try {
    const bind=checkBindings(a,main);
    reject(a.functions.length===1,'selector absent or non-unique');
    const f=a.functions[0], [start,end,line]=f.span;
    const loc={start,end,line,sha256:hash(raw.subarray(start,end))};
    reject(f.attrs.length===0&&f.params.length===2&&f.params.every(p=>p.name&&p.attrs.length===0),'unsupported function signature');
    const [slot,ticket]=f.params.map(p=>p.name);
    reject(slot!==ticket&&f.params[0].type.replace(/\s/g,'')==='&Mutex<Option<(u32,T)>>'&&f.params[1].type==='u32'&&
      f.result.replace(/\s/g,'')==='Result<T,String>','expected precise standard mutex/option/ticket types');
    const sig=f.signature.replace(/\s/g,'');
    reject(sig===`fn${entry}<T>(${slot}:&Mutex<Option<(u32,T)>>,${ticket}:u32)->Result<T,String>`,'generic scope or hidden signature feature unsupported');
    f.effectBody.forEach(n=>validateSpans(n,raw,[start,end]));
    const body=strip(f.effectBody);
    reject(body.length===3,'unhandled statement count/effects');
    const [lock,branch,tail]=body;
    const guard=lock[1]?.[1];
    const errorName=lock[2]?.[1]?.[3]?.[0]?.[1]?.[0]?.[1];
    reject(typeof guard==='string'&&guard!==ticket&&typeof errorName==='string','unsupported mutable binding/lock map error');
    reject(equal(lock,['let',id(guard,true),['try',method('map_err',method('lock',path(slot)),['closure',[id(errorName)],method('to_string',path(errorName))])]]),
      'lock lifetime/poison error branch not recognized');
    reject(branch[0]==='stmt'&&branch[1]?.[0]==='if'&&branch[2]===false&&branch[1][3]===null,'unsupported guard control flow');
    const condition=branch[1][1];
    const pred=condition[3]?.[0], closureId=pred?.[1]?.[0]?.[1]?.[0]?.[1], operator=pred?.[2]?.[0];
    reject(typeof closureId==='string'&&closureId!==ticket&&['eq','ne'].includes(operator),'ticket predicate not recognized');
    reject(equal(condition,method('is_none_or',method('as_ref',path(guard)),['closure',[['tuple',[id(closureId),['wild']]]],
      [operator,['deref',path(closureId)],path(ticket)]])),'unsupported comparison/capture/alias');
    const ret=branch[1][2];
    const message=ret[0]?.[1]?.[1]?.[2]?.[0]?.[2]?.[1];
    reject(typeof message==='string'&&equal(ret,[['stmt',['return',call('Err',method('into',['str',message]))],true]]),
      'unmodeled rejection side effect');
    reject(equal(tail,['stmt',call('Ok',['tupleField',method('unwrap',method('take',path(guard))),1]),false]),
      'destructive move not the complete successful path');
    const proof={source:loc,bindings:bind,subject:owner,observedKey:{representation:'exact u32',expected:ticket,actual:closureId,
      equality:operator==='ne'?'same current ticket only':'inverted (not a qualification)',authorization:'no cross-generation authorization claim'},
      linearization:{mutex:slot,guardLocal:guard,lock:spanRecord(f.effectBody[0],raw),
        compare:spanRecord(f.effectBody[1].form[1].form[1],raw),
        remove:spanRecord(f.effectBody[2],raw),lockPoison:'return Err before accessing slot',guardLifetime:'lexical entire successful/rejection path'},
      graph:{nodes:['entry','lock','poison-reject','read-occupancy-and-ticket','guard-reject','take','return-owned-payload'],
        edges:[['entry','lock'],['lock','poison-reject','poison'],['lock','read-occupancy-and-ticket','normal'],
          ['read-occupancy-and-ticket','guard-reject',`empty or stored ${operator} requested`],
          ['read-occupancy-and-ticket','take',`present and predicate false`],['take','return-owned-payload']],
        reads:[{location:'slot.occupancy',at:'read-occupancy-and-ticket'},{location:'slot.ticket',at:'read-occupancy-and-ticket'},
          {location:'request.ticket',at:'read-occupancy-and-ticket'},{location:'slot.payload',at:'take'}],
        writes:[{location:'slot',effect:'replace Some with None and move payload',at:'take'}],
        effects:[{event_kind:'success_take',effect:'owned payload leaves slot',at:'take'}],
        frame:'normal mismatch/empty and lock poison produce no slot write by this operation'},
      claim:'For a fixed slot epoch, each successful take uses the same ticket as the currently stored value and total successful takes ≤ 1.',
      countBound:{event_kind:'success_take',initialCredit:'0 if None, 1 if Some',bound:1,horizon:owner.horizon},
      unknownEdges:['outside writer/new grant/reinitialization','ticket wrap/ABA and authorization generation',
        'downstream update.commit/publish success or failure; not interchangeable with success_take',
        'arbitrary with_session callback, reentrancy external effects and other functions',
        'whole application call schedule, fairness and global progress']};
    return {status:operator==='ne'?'STATIC_CANDIDATE':'PREMISE_FAIL',operator,proof};
  }catch(err){return {status:'UNKNOWN',reason:String(err.message)};}
}
// Independent closed transition verifier: exhaustive exact classes for one epoch,
// not sampling a subset of u32 equality values.
function deriveRows(operator){
  const rows=[];
  for(const state of ['none','present'])for(const query of ['same','different'])for(const lock of ['normal','poison']){
    const denied=lock==='poison'||state==='none'||(operator==='ne'?query==='different':query==='same');
    rows.push({state,query,lock,result:denied?'reject':'success_take',next:denied?state:'none',
      writes:!denied,successIncrement:denied?0:1});
  }
  return rows;
}
function independentlyVerify(rows){
  reject(rows.length===8,'transition coverage');
  const by=new Map(rows.map(r=>[[r.state,r.query,r.lock].join('/'),r]));
  reject(by.size===8,'duplicate cells');
  const failed=[];
  const transitions=[];
  for(const state of ['none','present'])for(const query of ['same','different'])for(const lock of ['normal','poison']){
    const row=by.get([state,query,lock].join('/'));
    reject(row,'missing cell');
    // Contract is defined independently of implementation recognition.
    const success=state==='present'&&query==='same'&&lock==='normal';
    const expected={state,query,lock,result:success?'success_take':'reject',next:success?'none':state,
      writes:success,successIncrement:success?1:0};
    if(!equal(row,expected))failed.push({expected,actual:row});
    const c=+(state==='present'),next=+(row.next==='present');
    if(c!==row.successIncrement+next)throw Error('credit conservation violated');
    if(row.result==='reject'&&row.writes)throw Error('rejection write');
    transitions.push({cell:[state,query,lock],creditBefore:c,creditAfter:next,event:row.successIncrement});
  }
  return {exactLocalContract:failed.length===0,counterexamples:failed,allCreditConservation:true,
    symbolicClasses:'For an initial ticket κ, every u32 input is exactly κ or not κ; membership stable until slot is consumed. Lock result is normal or poison.',
    legalHorizon:owner.horizon,induction:'successCount + currentCredit = initialCredit ∈ {0,1} from local conservation, hence all finite prefixes; lock serializes normal calls to same resource.',
    transitions};
}
const binary=resolve(process.argv[2]??'effect-parser');
const base=resolve('recovery.rs'), mutant=resolve('recovery-mutant.rs');
const main=parse(binary,'paint-main.rs','__none__');
const ast=parse(binary,base,'take_session');
const mutantAst=parse(binary,mutant,'take_session');
const unsupported=parse(binary,base,'with_session');
const origRaw=read(base),mutRaw=read(mutant);
reject(hash(origRaw)===sourceHash,'source bytes changed');
reject(shaFile('paint-main.rs')==='af3274a13c413ba42df8ab7a5fc82c10ad6d8a7ce0111e3f9c77fe658fa39e20'&&
  shaFile('paint-Cargo.toml')==='3acd9836effa3db327738bdd9f91f80c19415ec32f576b29803fc18940f21306','crate context changed');
reject(read('paint-Cargo.toml').toString().includes('edition = "2021"'),'Rust edition changed');
const git=(file)=>execFileSync('git',['--no-replace-objects','-C',root,'show',sourceRevision+':'+file],{timeout:10_000,maxBuffer:8*1024*1024});
for(const [file,local] of [[sourcePath,'recovery.rs'],['src-tauri/src/main.rs','paint-main.rs'],['src-tauri/Cargo.toml','paint-Cargo.toml']])
  reject(read(local).equals(git(file)),`exact fixed source mismatch: ${file}`);
const a=qualify(ast,main,origRaw,'take_session');
const m=qualify(mutantAst,main,mutRaw,'take_session');
const u=qualify(unsupported,main,origRaw,'with_session');
reject(a.status==='STATIC_CANDIDATE',`original extraction: ${JSON.stringify(a)}`);
reject(m.status==='PREMISE_FAIL',`mutant extraction: ${JSON.stringify(m)}`);
reject(u.status==='UNKNOWN','unsupported callback qualified');
const ar=a.proof.source, mr=m.proof.source;
reject(origRaw.subarray(ar.start,ar.end).equals(read('original-function.rs'))&&
  mutRaw.subarray(mr.start,mr.end).equals(read('mutant-function.rs')),'native source slice not AST-identical');
reject(Buffer.concat([origRaw.subarray(0,ar.start),read('mutant-function.rs'),origRaw.subarray(ar.end)]).equals(mutRaw),'mutation scope changed');
reject(read('mutant-function.rs').equals(Buffer.from(read('original-function.rs').toString().replace('*id != ticket','*id == ticket'))),'unexpected mutation');
const rows=deriveRows(a.operator),mutRows=deriveRows(m.operator);
const verified=independentlyVerify(rows),mutVerified=independentlyVerify(mutRows);
reject(verified.exactLocalContract&&!mutVerified.exactLocalContract,'theorem qualification contradiction');
const probe=json('probe-result.json');
assert.deepEqual(probe,{singleCases:12,sequences:484,calls:1704,concurrentCalls:16,concurrentSuccesses:1,poisonRejected:true,
  mutantMatchRejected:true,mutantWrongKeyConsumed:true,separateEpochSuccesses:2});
const evidence={format:'sbs.source-effect-qualification/1',
  version:{sourceRevision,sourcePath,sourceFileSha256:sourceHash,originalFunctionSha256:shaFile('original-function.rs'),
    mutantFunctionSha256:shaFile('mutant-function.rs'),crateRootSha256:shaFile('paint-main.rs'),cargoManifestSha256:shaFile('paint-Cargo.toml'),
    extractorBaseRevision:origin,baseParserSha256:shaFile('parser-base.rs'),extendedParserSha256:shaFile('parser-effect.rs'),
    parserBinarySha256:shaFile(binary),probeSourceSha256:shaFile('probe.rs'),probeBinarySha256:shaFile('probe'),
    probeReceiptSha256:shaFile('probe-result.json')},scope:'exact isolated function source only; theorem conditional on fixed slot epoch and standard primitives',
  original:{...a,status:'QUALIFIED_FIXED_EPOCH',rows,independent:verified},mutant:{...m,rows:mutRows,independent:mutVerified},
  unsupported:u,nativeProbe:probe,
  negativeBoundary:{observedSeparateEpochSuccesses:2,whyNotContradiction:'new slot grant resets credit; no cross-epoch proof'},
  ast:{original:digest(ast),mutant:digest(mutantAst),unsupported:digest(unsupported),crateRoot:digest(main)},
  limits:['AST recognition intentionally incomplete; malformed/unhandled functions remain UNKNOWN',
  'source pins identify source version, not a proof of actual application runtime schedule',
  'actual probe compiles verbatim extracted generic Rust function with real std Mutex/Option; not entire Paint build or performance claim',
  'independent closed transition induction + language primitive contracts, not a formal Rust compiler correctness theorem']};
for(const [name,obj] of [['effect-ast.json',ast],['effect-mutant-ast.json',mutantAst],['effect-unsupported-ast.json',unsupported],['effect-main-ast.json',main],['evidence.json',evidence]])
  writeFileSync(name,JSON.stringify(obj,null,2)+'\n');
console.log(JSON.stringify({status:evidence.original.status,mutant:m.status,unsupported:u.status,transitionCells:rows.length,
  mutantCounterexamples:mutVerified.counterexamples.length,nativeProbe:probe,evidenceSha256:shaFile('evidence.json')},null,2));

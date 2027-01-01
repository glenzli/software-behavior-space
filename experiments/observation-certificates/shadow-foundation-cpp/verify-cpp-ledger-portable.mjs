import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const r=p=>readFileSync(p),j=p=>JSON.parse(r(p)),sha=b=>createHash('sha256').update(b).digest('hex');
const archivedLedger=j('typed-cpp-ledger.json');
const E=j('static-evidence-normalized.json'),R=j('static-evidence.json'),normal=j('ast-id-normalization.json'),native=j('probe-result.json');
assert.equal(E.astSha256,normal.normalized_ast_sha256);
assert.equal(R.astSha256,normal.raw_ast_sha256);
const strip=x=>Object.fromEntries(Object.entries(x).filter(([k])=>k!=='astSha256'));
assert.deepEqual(strip(E),strip(R));
assert(normal.no_pointer_ids_in_portable_snapshot);
assert.equal(sha(r('clang-ast-normalized.jsonseq')),E.astSha256);
assert.equal(sha(r('original/edit_raw_foundation_state.cpp')),E.originalSourceSha256);
assert.equal(sha(r('original/edit_raw_foundation_state.hpp')),E.headerSha256);
assert.equal(sha(r('mutant/edit_raw_foundation_state.cpp')),E.mutantSourceSha256);
assert.equal(sha(r('mutant/edit_raw_foundation_state.hpp')),E.headerSha256);
for(const p of ['clang-ast','clang-probe']){
  assert.equal(r(p+'.exit').toString().trim(),'0');assert(j(p+'-gate.json').passed);
}
assert.deepEqual(native,{statusCases:12288,validStatus:84,staleStatuses:12204,terminalStatuses:48,noJobCases:32,
  failCases:8,failSuccesses:2,originalOldGenerationRejected:true,mutantOldGenerationConsumedCurrent:true});
function checkSpan(s){
  const b=r(s.file).subarray(s.start,s.end);assert.equal(sha(b),s.sha256);assert.equal(b.toString(),s.text);
}
function verifySpans(Q){
  for(const f of Object.values(Q.functions))if(f.status==='EXTRACTED'){
    checkSpan(f.source);for(const one of f.primitiveAnchors)checkSpan(one.source);
    for(const v of Object.values(f.fieldBindings))checkSpan(v.anchor);
    for(const v of Object.values(f.enumBindings))checkSpan(v.anchor);
  }
}
verifySpans(E.original);verifySpans(E.mutant);
const phases=['Off','Checking','Available','Queued','Planning','Running','Ready','Unavailable','Cancelled','Failed'];
const accepts=['Stale','Active','Terminal'];
const certifiedFields=Object.keys(E.original.functions.accept_job_status.fieldBindings);
assert.deepEqual(certifiedFields,['context_generation_','active_job_token_','phase_','completed_basis_points_','active_','runtime_known_',
  'runtime_available_','recipe_enabled_','materialized_ready_','cancellation_requested_']);
const certificate={format:'sbs.serialized-generation-job-ledger/1',sourceEvidenceSha256:sha(r('static-evidence-normalized.json')),
  rawPriorEvidenceSha256:sha(r('static-evidence.json')),nativeReceiptSha256:sha(r('probe-result.json')),
  sourcePins:{revision:E.sourceRevision,sourcePath:E.sourcePath,headerPath:E.headerPath,originalSourceSha256:E.originalSourceSha256,
    headerSha256:E.headerSha256,normalizedASTSha256:E.astSha256,rawClangASTSha256:R.astSha256,
    nativeProbeSourceSha256:sha(r('probe.cpp')),nativeProbeBinarySha256:archivedLedger.sourcePins.nativeProbeBinarySha256,compilerShimSha256:archivedLedger.sourcePins.compilerShimSha256,
    desktopCmakeSha256:sha(r('desktop-CMakeLists.txt')),astWrapperSha256:sha(r('ast-wrapper.cpp'))},
  subject:{owner:{kind:'same serialized C++ controller-state object',symbol:'o'},contextLifetime:{kind:'fixed context epoch',symbol:'ε'},
    jobOccurrence:{kind:'one fixed job grant within ε',symbol:'j'}},
  observedKey:{generation:'std::uint64_t',token:'std::uint64_t, stored as optional',guard:'active, engaged slot, exact generation and ticket equality; valid enum for status',
    semanticIdentity:'(owner, context lifetime, job occurrence)',fiberCondition:'to lift numeric guard to authorization of hidden fresh job, all admitted comparison pairs in same observed generation+token fiber must agree on freshness; not qualified across reset/reuse/wrap',
    wrap:'UNKNOWN; source reset_context explicitly wraps maximum uint64 generation to 1; token reuse/queued stale callbacks need separate causal admission'},
  guard:{status:'active && engaged && generation==stored && token==stored && phase∈[Queued,Planning,Running,Ready,Unavailable,Cancelled,Failed]',
    fail:'same numeric owner/job guard, no phase input',shortCircuit:'ordered C++ || in rejection checks; disengaged optional never dereferenced'},
  ledger:{grant:{anchor:'initial active job Some within fixed subject',creditWhenPresent:1,creditWhenAbsent:0,freshGrantWithinEpoch:false},
    consume:[{event:'accepted terminal status',effect:'reset token'},{event:'successful fail_active_job',effect:'reset token'}],
    preserve:['rejected status','rejected fail','accepted nonterminal status'],
    bound:{kind:'terminal-or-fail consumption',upper:1,horizon:'arbitrary finite serialized calls on same object/context/job epoch, no reset or regrant'},
    concurrencyClaim:null,downstreamMaterializationClaim:null},
  effects:{staleFrame:{allFields:certifiedFields,noneWritten:true},progress:{type:'uint16_t',range:[0,65535],operator:'max(old,input)',
      monotone:'within admitted epoch, no 10000 bound inferred'},
    cancellation:{operator:'old || incoming',sticky:true},materializedReady:{operator:'old; set true only on accepted Ready',sticky:true},
    phase:'on accepted job status, set to admitted underlying enum value; fail chooses Cancelled if cancellation flag else Failed'},
  unknown:['global identity and callback schedule across resets/token reuse/generation wrap',
    'concurrent calls or data-race-freedom (no mutex in this owner), outside controller methods/writers',
    'actual device/renderer/materialization validity or success, FFI and UI behavior; not implied by flag/phase'],
  evidenceLevel:{source:'physical Clang AST spans and local declaration ID binding from exact two-file source; canonical IDs only within one AST',
    symbolic:'finite guard classes plus exact typed max/OR/member writes; independent upper-bound induction, not exhaustive all u64/u16 values',
    native:'actual complete isolated two source files, original+one namespace-renamed mutant; tests public observation projection, not all private fields',
    wholeApp:'UNKNOWN'}
};
function verifyClaim(C,source){
  assert.equal(C.subject.owner.kind,'same serialized C++ controller-state object');
  assert.equal(C.subject.contextLifetime.kind,'fixed context epoch');
  assert.equal(C.subject.jobOccurrence.kind,'one fixed job grant within ε');
  assert.equal(C.observedKey.generation,'std::uint64_t');assert.match(C.observedKey.token,/std::uint64_t/);
  assert.match(C.observedKey.fiberCondition,/not qualified across reset\/reuse\/wrap/);
  assert.equal(C.ledger.grant.creditWhenPresent,1);assert.equal(C.ledger.grant.creditWhenAbsent,0);
  assert.equal(C.ledger.grant.freshGrantWithinEpoch,false);assert.equal(C.ledger.bound.upper,1);
  assert.match(C.ledger.bound.horizon,/serialized.*no reset or regrant/);
  assert.equal(C.ledger.concurrencyClaim,null);assert.equal(C.ledger.downstreamMaterializationClaim,null);
  assert.deepEqual(C.effects.staleFrame.allFields,certifiedFields);assert(C.effects.staleFrame.noneWritten);
  assert.equal(C.effects.progress.operator,'max(old,input)');assert.equal(C.effects.cancellation.operator,'old || incoming');
  assert.equal(C.effects.materializedReady.sticky,true);
  assert.equal(source.functions.reset_context.status,'UNKNOWN');
  const funcs=source.functions;
  // Independent lower interpreter, preserving short circuit and lexical statement
  // order. Its test domain is the abstract equality/presence/phase/order
  // partition; source AST checker verifies max/OR exact forms and typed inputs.
  function run(method,initial,args){
    const state=structuredClone(initial);
    const ev=(e,params)=>{
      const x=e[1],y=e[2],z=e[3];
      switch(e[0]){
        case'field':return state[x];case'param':return params[x];case'lit':return x;
        case'enum':return (x==='EditRawFoundationPhase'?phases:accepts).indexOf(y);
        case'not':return !ev(x,params);case'present':return ev(x,params)!==null;
        case'get':{const v=ev(x,params);assert.notEqual(v,null);return v;}
        case'eq':return ev(x,params)===ev(y,params);case'ne':return ev(x,params)!==ev(y,params);
        case'or':{const a=ev(x,params);return a?true:!!ev(y,params);}
        case'and':{const a=ev(x,params);return a?!!ev(y,params):false;}
        case'max':{const a=ev(x,params),b=ev(y,params);return a>=b?a:b;}
        case'choose':return ev(x,params)?ev(y,params):ev(z,params);
        case'helper':{const body=funcs[x].ir;assert.equal(body.length,1);assert.equal(body[0][0],'return');return ev(body[0][1],{phase:ev(y,params)});}
        default:throw Error('unknown operation '+e[0]);
      }
    };
    function list(stmts){
      for(const [op,a,b] of stmts){
        if(op==='if'){if(ev(a,args)){const t=list(b);if(t!==undefined)return t;}}
        else if(op==='return')return ev(a,args);
        else if(op==='set')state[a]=ev(b,args);
        else if(op==='reset')state[a]=null;
        else throw Error('unknown stmt '+op);
      }
    }
    return {ret:list(funcs[method].ir),state};
  }
  // Exact helper membership on every underlying u8 via independent expected
  // contract; type checker already proved literal IDs and enum encoding.
  const fake={};
  for(let code=0;code<256;code++){
    assert.equal(run('is_terminal',fake,{phase:code}).ret,code>=6&&code<=9);
    assert.equal(run('is_job_phase',fake,{phase:code}).ret,code>=3&&code<=9);
  }
  let status=0,fail=0,acceptedTerminal=0,stale=0;
  const progressPairs=[[1,2],[2,2],[2,1]];
  for(const active of [0,1])for(const present of [0,1])for(const gEq of [0,1])for(const tEq of [0,1])
    for(const phase of [2,4,6,9,255])for(const pc of [0,1])for(const nc of [0,1])for(const mr of [0,1])
      for(const [old,ink] of progressPairs){
        const s={context_generation_:'7',active_job_token_:present?'9':null,phase_:5,completed_basis_points_:old,
          active_:!!active,runtime_known_:false,runtime_available_:true,recipe_enabled_:true,materialized_ready_:!!mr,cancellation_requested_:!!pc};
        const p={context_generation:gEq?'7':'8',job_token:tEq?'9':'10',phase,completed_basis_points:ink,cancellation_requested:!!nc};
        const ok=!!(active&&present&&gEq&&tEq&&phase>=3&&phase<=9);
        const actual=run('accept_job_status',s,p);
        if(!ok){assert.equal(actual.ret,0);assert.deepEqual(actual.state,s);stale++;}
        else {
          const expected={...s,phase_:phase,completed_basis_points_:old>=ink?old:ink,cancellation_requested_:!!(pc||nc)};
          const term=phase>=6;
          if(term){expected.active_job_token_=null;if(phase===6)expected.materialized_ready_=true;acceptedTerminal++}
          assert.equal(actual.ret,term?2:1);assert.deepEqual(actual.state,expected);
          assert(actual.state.completed_basis_points_>=s.completed_basis_points_);
          assert(!s.cancellation_requested_||actual.state.cancellation_requested_);
          // 0/1 grant conservation for these admitted transitions.
          assert.equal(+present,Number(actual.state.active_job_token_!==null)+Number(term));
          if(term){const z=run('accept_job_status',actual.state,p);assert.equal(z.ret,0);assert.deepEqual(z.state,actual.state);}
        }
        status++;
      }
  for(const active of [0,1])for(const present of [0,1])for(const gm of [0,1])for(const tm of [0,1])for(const cancelled of [0,1]){
    const s={context_generation_:'3',active_job_token_:present?'5':null,phase_:5,completed_basis_points_:65535,active_:!!active,
      runtime_known_:true,runtime_available_:false,recipe_enabled_:false,materialized_ready_:true,cancellation_requested_:!!cancelled};
    const ok=!!(active&&present&&gm&&tm),p={context_generation:gm?'3':'4',job_token:tm?'5':'6'};
    const actual=run('fail_active_job',s,p),expected=ok?{...s,active_job_token_:null,phase_:cancelled?8:9}:s;
    assert.equal(actual.ret,ok);assert.deepEqual(actual.state,expected);
    assert.equal(+present,Number(actual.state.active_job_token_!==null)+Number(ok));fail++;
  }
  return {underlyingPhaseCodes:256,independentStatusClassCells:status,stale,terminalWithinClasses:acceptedTerminal,
    independentFailCells:fail,fullFrame:true,orderedOptionalSafety:true,allCreditConservation:true,
    upperAnyFiniteSerializedEpoch:1,exactNumericGuardNotHiddenIdentity:true,
    progressOrderPartition:'three relations <,=,>; typed max structurally proven, not all 2^32 numeric pairs'};
}
const verified=verifyClaim(certificate,E.original);
const copy=structuredClone,tests=[];
const neg=[
 ['actual-generation-guard-deletion',certificate,E.mutant],
 ['generation-equality-as-hidden-auth',{...certificate,observedKey:{...certificate.observedKey,fiberCondition:'guaranteed globally'}},E.original],
 ['concurrent-atomicity-claim',{...certificate,ledger:{...certificate.ledger,concurrencyClaim:'atomic'}},E.original],
 ['new-grant-within-epoch',{...certificate,ledger:{...certificate.ledger,grant:{...certificate.ledger.grant,freshGrantWithinEpoch:true}}},E.original],
 ['downstream-materialization-claim',{...certificate,ledger:{...certificate.ledger,downstreamMaterializationClaim:'artifact valid'}},E.original],
 ['stale-frame-write',certificate,(()=>{let q=copy(E.original);q.functions.accept_job_status.ir[0][2].unshift(['set','runtime_known_',['lit',true]]);return q})()],
 ['progress-not-max',certificate,(()=>{let q=copy(E.original);q.functions.accept_job_status.ir[2][2]=['param','completed_basis_points'];return q})()],
 ['cancellation-not-sticky',certificate,(()=>{let q=copy(E.original);q.functions.accept_job_status.ir[3][2]=['param','cancellation_requested'];return q})()],
 ['missing-terminal-reset',certificate,(()=>{let q=copy(E.original);q.functions.accept_job_status.ir.splice(5,1);return q})()]
];
for(const [name,c,q] of neg){let failed=false;try{verifyClaim(copy(c),copy(q))}catch{failed=true;}assert(failed,name);tests.push({name,rejected:true});}
const result={...certificate,independent:verified,negativeTests:tests,nativeReceipt:native,rawStaticQualification:{original:E.originalCheck,mutantBad:E.mutantCheck.bad},
  nativeLimits:'public getters projection, full private-state no-write is AST proof. Controlled reused token after reset is real isolated sequence, not proof that actual scheduler delivers that stale callback.'};
assert.equal(r('typed-cpp-ledger.json').toString(),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({verified,negativeTests:tests,sha256:sha(r('typed-cpp-ledger.json'))},null,2));

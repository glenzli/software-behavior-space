import assert from 'node:assert/strict';
import { readFileSync,writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const read=p=>readFileSync(p),sha=b=>createHash('sha256').update(b).digest('hex');
const json=p=>JSON.parse(read(p)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const E=json('evidence.json'),v=E.version,source=read('registry.rs'),mutation=read('registry-mutant.rs');
for(const [f,h] of [['registry.rs',v.sourceSha256],['bridge-lib.rs',v.crateRootSha256],['bridge-Cargo.toml',v.crateCargoSha256],
  ['workspace-Cargo.toml',v.workspaceCargoSha256],['parser-effect-base.rs',v.parserBaseSha256],['parser-cas.rs',v.parserSha256],
  ['cas-parser',v.parserBinarySha256],['probe.rs',v.probeSha256],['probe',v.probeBinarySha256],['probe-result.json',v.probeReceiptSha256],
  ['claim-method.rs',v.originalMethodSha256],['claim-mutant-method.rs',v.mutantMethodSha256],['cancel-gate.rs',v.cancelGateSha256]])
  assert.equal(sha(read(f)),h,f);
function span(s,b){assert.equal(sha(b.subarray(s.start,s.end)),s.sha256);}
span(E.original.source,source);span(E.mutant.source,mutation);
for(const c of [E.original.cas1,E.original.cas2,E.original.cancel.cas])span(c.anchor,source);
for(const c of [E.mutant.cas1,E.mutant.cas2])span(c.anchor,mutation);
const ast=json('claim-ast.json');
const variants=n=>ast.storage.find(x=>x.name===n&&x.kind==='enum').variants.map(x=>x.name);
assert.deepEqual(variants('PreviewTerminalClaim'),['Completed','Cancelled']);
assert.deepEqual(variants('PreviewRenderRegistryError'),['UnknownToken','TerminalAlreadyClaimed','Poisoned','NativeCancellation']);
const cert={
  format:'sbs.monotone-cas-credit/1',
  sourceEvidenceSha256:sha(read('evidence.json')),
  subject:{resource:{kind:'actual AtomicU8 allocation identity',symbol:'α',not:'token'},epoch:{kind:'fixed entry lineage',symbol:'ε',not:'numeric token equality'}},
  states:{ACTIVE:0,CANCELLED:1,TERMINAL_CLAIMED:2},
  grant:{id:'(α,ε,initial-credit)',capacityByInitialState:{ACTIVE:1,CANCELLED:1,TERMINAL_CLAIMED:0},freshGrantWithinHorizon:false},
  consumption:{eventKind:'successful terminal CAS',receipt:'Completed or Cancelled depending on CAS observed state',
    count:1,anchor:'same α/ε initial terminal credit',notEvent:'cancel CAS, failed CAS observation, native stop, UI publication'},
  cancel:{eventKind:'successful ACTIVE→CANCELLED CAS',creditEffect:0,sourceScope:'prefix only; actual downstream signals UNKNOWN'},
  retry:{firstFailure:'CAS1 observed CANCELLED, zero claims and zero new grants',phase2Condition:'same α remains monotone C or T'},
  ordering:{primitive:'std::sync::atomic::AtomicU8::compare_exchange (strong)',success:'AcqRel',failure:'Acquire',
    requiredProperty:'successful atomic RMW in per-object modification order, failed load does not write and has no spurious failure',
    linearization:'each successful CAS, not function return or callback completion',
    externalOrderingClaim:null},
  claim:{countUpper:1,horizon:'all finite admitted microstep histories on same α/ε, no reset or outside state writer',
    consequence:'if cancellation CAS wins before terminal claim CAS on same α, subsequent successful terminal claim is Cancelled',
    progressClaim:null,downstreamSignalBridge:null,downstreamPublishBridge:null},
  sourcePins:{revision:v.revision,path:v.path,sourceSha256:v.sourceSha256,
    constants:E.original.binding.states,cas1:E.original.cas1,cas2:E.original.cas2,cancel:E.original.cancel.cas,
    lookup:E.original.lookup,unqualifiedTail:E.original.cancel.unknownTail},
  unknownEdges:['token→Arc lookup generation, wrap/ABA, registry replacement, arbitrary external writers, full app macro expansion',
    'native stop delivery and actual native/AI cancellation outcomes, arbitrary callback/FFI behavior, UI/cache/publication',
    'global token-count or cross-lineage ownership, progress/ordering/timing claims beyond fixed atomic object'],
  evidenceLevel:{syntax:'exact AST from pinned source for CAS method and gate prefix',
    mathematical:'local rows + monotone state and conserved credit induction, arbitrary finite history under scope',
    finiteExploration:'two claims/two cancellations explicit interleavings corroborate but not proof of all concurrent schedules',
    native:'isolated verbatim method + actual CAS gate, fixed Arc lookup wrapper and sample schedules; not whole application'}
};
const states=['ACTIVE','CANCELLED','TERMINAL_CLAIMED'];
const phases=['cancel','claim1','claim2'];
const credit=s=>s==='TERMINAL_CLAIMED'?0:1;
function verify(c,rows){
  assert.equal(c.subject.resource.kind,'actual AtomicU8 allocation identity');
  assert.equal(c.subject.epoch.kind,'fixed entry lineage');
  assert.deepEqual(c.states,{ACTIVE:0,CANCELLED:1,TERMINAL_CLAIMED:2});
  assert.deepEqual(c.grant.capacityByInitialState,{ACTIVE:1,CANCELLED:1,TERMINAL_CLAIMED:0});
  assert.equal(c.grant.freshGrantWithinHorizon,false);
  assert.equal(c.consumption.eventKind,'successful terminal CAS');
  assert.equal(c.consumption.count,1);
  assert.equal(c.consumption.anchor,'same α/ε initial terminal credit');
  assert.equal(c.cancel.creditEffect,0);
  assert.match(c.retry.firstFailure,/zero claims and zero new grants/);
  assert.equal(c.ordering.primitive,'std::sync::atomic::AtomicU8::compare_exchange (strong)');
  assert.equal(c.ordering.success,'AcqRel');assert.equal(c.ordering.failure,'Acquire');
  assert.equal(c.ordering.externalOrderingClaim,null);
  assert.equal(c.claim.progressClaim,null);assert.equal(c.claim.countUpper,1);
  assert.equal(c.claim.downstreamSignalBridge,null);assert.equal(c.claim.downstreamPublishBridge,null);
  assert.match(c.claim.horizon,/same α\/ε, no reset or outside state writer/);
  assert.equal(rows.length,9);
  const keyed=new Map(rows.map(r=>[r.phase+'/'+r.before,r]));
  assert.equal(keyed.size,9);
  let legal=0;
  for(const p of phases)for(const s of states){
    const got=keyed.get(p+'/'+s);assert(got);
    if(p==='claim2'&&s==='ACTIVE'){
      assert.equal(got.availability,'UNREACHABLE_IF_MONOTONIC');continue;
    }
    legal++;
    let after=s,inc=0,result,next='done';
    if(p==='cancel'){result=s==='ACTIVE'?'cancel_gate_won':'cancel_gate_lost';if(s==='ACTIVE')after='CANCELLED';}
    else if(p==='claim1'&&s==='ACTIVE'){after='TERMINAL_CLAIMED';result='Completed';inc=1;}
    else if(p==='claim1'&&s==='CANCELLED'){result='observed_cancelled';next='claim2';}
    else if(p==='claim2'&&s==='CANCELLED'){after='TERMINAL_CLAIMED';result='Cancelled';inc=1;}
    else result='TerminalAlreadyClaimed';
    assert.deepEqual(got,{phase:p,before:s,availability:'LEGAL',after,result,next,terminalIncrement:inc});
    assert(states.indexOf(after)>=states.indexOf(s));
    assert.equal(credit(s),credit(after)+inc);
    if(s!=='ACTIVE')assert.notEqual(result,'Completed');
  }
  return {legalMicrocells:legal,conditionalImpossibleCell:'claim2/ACTIVE',allMonotone:true,allCreditConserve:true,
    arbitraryFinitePrefixUpper:1,priorCancelImpliesNoCompleted:true,creditIssuer:'initial resource lineage only'};
}
// DFS over same bounded alphabet, independently written from qualification BFS.
function graph(rows){
  const M=new Map(rows.map(r=>[r.phase+'/'+r.before,r]));
  const visited=new Set();let edges=0,violations=0,phase2Race=false;
  function visit(s,p0,p1,c0,c1,k){
    const key=[s,p0,p1,c0,c1,k].join('|');
    if(visited.has(key))return;visited.add(key);
    if(k>1)violations++;
    for(let i=0;i<2;i++){
      const p=[p0,p1][i];
      if(p!=='done'){
        const row=M.get(p+'/'+s);assert.equal(row.availability,'LEGAL');
        if(row.terminalIncrement&&[p0,p1][1-i]==='claim2')phase2Race=true;
        edges++;visit(row.after,i===0?row.next:p0,i===1?row.next:p1,c0,c1,k+row.terminalIncrement);
      }
      if(![c0,c1][i]){
        const row=M.get('cancel/'+s);
        edges++;visit(row.after,p0,p1,i===0?true:c0,i===1?true:c1,k);
      }
    }
  }
  visit('ACTIVE','claim1','claim1',false,false,0);
  return {states:visited.size,edges,violations,phase2Race};
}
const result=verify(cert,E.original.rows);
const a=graph(E.original.rows),m=graph(E.mutant.rows);
assert.deepEqual(a,{states:31,edges:66,violations:0,phase2Race:true});
assert.deepEqual(m,{states:49,edges:90,violations:7,phase2Race:true});
const witness=E.mutant.finiteInterleavings.firstViolation;
assert.equal(witness.length,2);
assert(witness.every(x=>x.result==='Completed'&&x.before==='ACTIVE'&&x.after==='ACTIVE'&&x.terminalIncrement===1));
const clone=structuredClone,negative=[];
const checks=[
  ['mutated-native-first-CAS',cert,E.mutant.rows],
  ['double-grant', {...cert,grant:{...cert.grant,freshGrantWithinHorizon:true}},E.original.rows],
  ['token-as-owner',{...cert,subject:{...cert.subject,resource:{kind:'token identity'}}},E.original.rows],
  ['failed-CAS-as-consumption',cert,E.original.rows.map(r=>r.result==='observed_cancelled'?{...r,terminalIncrement:1}:r)],
  ['unqualified-phase2-active',cert,E.original.rows.map(r=>r.availability==='UNREACHABLE_IF_MONOTONIC'?{...r,availability:'LEGAL'}:r)],
  ['cancel-consumes-credit',{...cert,cancel:{...cert.cancel,creditEffect:1}},E.original.rows],
  ['external-ordering-claim',{...cert,ordering:{...cert.ordering,externalOrderingClaim:'FFI delivery complete'}},E.original.rows],
  ['publication-bridge',{...cert,claim:{...cert.claim,downstreamPublishBridge:'published once'}},E.original.rows],
  ['missing-row',cert,E.original.rows.slice(1)]
];
for(const [name,c,r] of checks){
  let fail=false;try{verify(clone(c),clone(r));}catch{fail=true;}assert(fail,name);negative.push({name,rejected:true});
}
const output={...cert,independentVerification:result,finiteInterleavingReplay:{original:a,mutant:m,mutantTerminalReceiptCounterexample:witness},negativeTests:negative};
writeFileSync('typed-cas-ledger.json',JSON.stringify(output,null,2)+'\n');
console.log(JSON.stringify({result,original:a,mutant:m,negativeTests:negative,sha256:sha(read('typed-cas-ledger.json'))},null,2));

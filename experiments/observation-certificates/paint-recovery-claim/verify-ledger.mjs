// Pure independent consumer of the extracted evidence. No parser, no native
// execution or repository writes in this checker.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync,writeFileSync } from 'node:fs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=readFileSync('evidence.json');
const E=JSON.parse(source);
const clone=structuredClone;
const read=p=>readFileSync(p);
const src=read('recovery.rs');
const fixed=E.version;
assert.equal(hash(src),fixed.sourceFileSha256);
assert.equal(hash(read('original-function.rs')),fixed.originalFunctionSha256);
assert.equal(hash(read('mutant-function.rs')),fixed.mutantFunctionSha256);
for(const [p,h] of [
  ['parser-base.rs',fixed.baseParserSha256],['parser-effect.rs',fixed.extendedParserSha256],
  ['effect-parser',fixed.parserBinarySha256],['probe.rs',fixed.probeSourceSha256],
  ['probe',fixed.probeBinarySha256],['probe-result.json',fixed.probeReceiptSha256]
])assert.equal(hash(read(p)),h);
const loc=E.original.proof.source;
assert.equal(hash(src.subarray(loc.start,loc.end)),loc.sha256);
assert.equal(loc.start,4308); assert.equal(loc.end,4621);
for(const atom of ['lock','compare','remove']){
  const r=E.original.proof.linearization[atom];
  assert(r.start>=loc.start&&r.end<=loc.end);
  assert.equal(hash(src.subarray(r.start,r.end)),r.sha256);
  assert.equal(src.subarray(r.start,r.end).toString(),r.text);
}
const proposed={
  format:'sbs.epoch-linear-consumption/1',
  sourceEvidenceSha256:hash(source),
  claim:'at most one successful take in a fixed slot epoch, and each successful take has matching current ticket',
  subject:{owner:{kind:'runtime-object-identity',symbol:'μ',notDerivedFrom:'u32 ticket'},slot:{kind:'single-Option-location',symbol:'slot'},
    epoch:{kind:'symbolic-admission-boundary',symbol:'ε',notDerivedFrom:'numeric equality or value reuse'}},
  observedKey:{kind:'native-u32',expected:'request.ticket',actual:'current Some.ticket',comparison:'exact equality',
    authorizationScope:'current-slot value match only; generation authorization not claimed'},
  causalLedger:{grant:{eventKind:'initial_present_credit',id:'(μ,slot,ε,initial-present)',capacity:1,source:'hypothesis on epoch initial Some'},
    initialAbsentCredit:0,take:{eventKind:'success_take',id:'(μ,slot,ε,operation-occurrence)',source:'atomic predicate and Option.take',
      credits:1,causalAnchor:'same subject initial-present credit',linearization:['acquire μ','read occupancy/ticket under guard','take on accepted branch','release guard']},
    downstreamBridge:null,conflationForbidden:['take success ⇏ commit success','u32 equality ⇏ same epoch','new grant ⇏ old grant']},
  domain:{initial:['none','present'],query:['same','different'],lock:['normal','poison'],
    horizon:'arbitrary finite sequence of calls to same μ in same ε without outside slot replenishment'},
  frame:{rejection:'no slot write by this operation',success:'Some→None and owned payload moved to caller'},
  assumptions:['std Mutex and MutexGuard exclusive lock/deref and std Option/Result primitive semantics',
    'exact AST source and ordinary Rust 2021 standard bindings; procedural macro expansion in whole Paint binary unverified',
    'no outside mutation/replenishment within epoch, no unsafe corruption/process abort'],
  unknownEdges:['outside writers and refill, ticket ABA/wrap, generation authentication, arbitrary callbacks',
    'full app proc-macro expansion and runtime caller schedule, downstream update.commit and publication',
    'fairness, eventual success, timing and performance'],
  sourcePins:{revision:E.version.sourceRevision,path:E.version.sourcePath,function:loc,
    lock:E.original.proof.linearization.lock,guard:E.original.proof.linearization.compare,remove:E.original.proof.linearization.remove,
    astDigest:E.ast.original},
  evidenceLevel:{static:'closed narrow syn AST recognition with source-span pins',
    symbolic:'exact eight equality/occupancy/lock cells plus induction on all finite prefixes',
    native:'isolated verbatim generic function; bounded checks corroborate primitives and mutation',
    wholeApplication:'UNKNOWN'}
};
function independentCheck(cert,rows){
  assert.equal(cert.subject.owner.kind,'runtime-object-identity');
  assert.equal(cert.subject.epoch.kind,'symbolic-admission-boundary');
  assert.equal(cert.causalLedger.grant.capacity,1);
  assert.equal(cert.causalLedger.grant.source,'hypothesis on epoch initial Some');
  assert.equal(cert.causalLedger.take.causalAnchor,'same subject initial-present credit');
  assert.equal(cert.causalLedger.take.eventKind,'success_take');
  assert.equal(cert.causalLedger.take.credits,1);
  assert.equal(cert.causalLedger.downstreamBridge,null);
  assert.match(cert.domain.horizon,/same μ in same ε without outside slot replenishment/);
  assert.equal(rows.length,8);
  const cases=new Set();let upper=0;
  for(const r of rows){
    assert(['none','present'].includes(r.state)&&['same','different'].includes(r.query)&&['normal','poison'].includes(r.lock));
    const key=[r.state,r.query,r.lock].join('/');
    assert(!cases.has(key));cases.add(key);
    const c=Number(r.state==='present');
    const requiredSuccess=r.state==='present'&&r.query==='same'&&r.lock==='normal';
    const success=r.result==='success_take';
    assert.equal(success,requiredSuccess);
    assert.equal(r.result,success?'success_take':'reject');
    assert.equal(r.writes,success);
    assert.equal(r.successIncrement,+success);
    assert.equal(r.next,success?'none':r.state);
    assert.equal(c,Number(r.next==='present')+r.successIncrement);
    upper=Math.max(upper,r.successIncrement);
  }
  // This establishes the one-step conserved-credit equation for all classes;
  // induction from initial credit 0/1 yields every finite history bound.
  return {totalCases:cases.size,upperOnOneStep:upper,conservationEveryRow:true,
    arbitraryFinitePrefixUpper:1,scope:cert.domain.horizon,downstreamClaim:false};
}
const verification=independentCheck(proposed,E.original.rows);
const mutants=[
  ['inverted-real-guard',proposed,E.mutant.rows],
  ['duplicate-cell',proposed,[...E.original.rows.slice(1),E.original.rows[1]]],
  ['cross-epoch-identity',{...proposed,subject:{...proposed.subject,epoch:{kind:'ticket equality'}}},E.original.rows],
  ['downstream-success-conflation',{...proposed,causalLedger:{...proposed.causalLedger,downstreamBridge:'commit success'}},E.original.rows],
  ['missing-causal-anchor',{...proposed,causalLedger:{...proposed.causalLedger,take:{...proposed.causalLedger.take,causalAnchor:null}}},E.original.rows],
  ['double-credit-consumption',proposed,E.original.rows.map(r=>r.result==='success_take'?{...r,successIncrement:2}:r)]
];
const negativeTests=[];
for(const [name,c,r] of mutants){
  let rejected=false;try{independentCheck(clone(c),clone(r));}catch{rejected=true;}
  assert(rejected,name+' was not rejected');negativeTests.push({name,rejected});
}
const receipt={...proposed,verification,negativeTests};
writeFileSync('typed-ledger-evidence.json',JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify({verification,negativeTests,sha256:hash(read('typed-ledger-evidence.json'))},null,2));

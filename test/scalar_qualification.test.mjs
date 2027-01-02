import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {issue,REQUEST,CONTRACTS} from '../src/scalar_qualification/compile.mjs';
const fx=JSON.parse(readFileSync(new URL('./fixtures/scalar_ordinary_cases.json',import.meta.url),'utf8'));
const compiler=process.env.SBS_SCALAR_TEST_COMPILER;
const hash=b=>createHash('sha256').update(b).digest('hex');
function req(c,raw){return {format:REQUEST,source:{language:c.language,file:c.language==='Python'?'sample.py':'sample.ts',sha256:hash(raw)},entry:c.entry,caller:{id:c.id,contract:CONTRACTS[c.language],params:c.params,returnType:c.returnType,points:c.points}};}
function run(c){const raw=Buffer.from(c.source,'utf8');return issue(req(c,raw),raw,c.language==='TypeScript'?compiler:null);}
test('independent ordinary scalar shapes in both parsers',()=>{
 assert.ok(compiler);
 const receipts=new Map();
 for(const c of fx.cases){
  const p=run(c);receipts.set(c.id,p);assert.equal(p.frontendStatus,'QUALIFIED_NARROW_SYNTAX',c.id+':'+p.reason);assert.equal(p.sourceRoster.syntaxComplete,c.syntaxComplete,c.id);
  assert.equal(p.sourceRoster.semanticRosterClosed,c.expected.every(x=>x!==null),c.id);
  assert.deepEqual(p.roster.rows.map(r=>r.outcome?.value??null),c.expected,c.id);
  assert.deepEqual(p.roster.rows.map(r=>r.branch),c.branches,c.id);
  assert.deepEqual(p.roster.rows.map(r=>r.completedClock),c.expected.map(x=>x===null?null:1),c.id);
  assert.ok(p.roster.rows.every(r=>r.historicalEvidence===null));assert.equal(p.actualRuntime,'UNKNOWN');assert.equal(p.actualProbeExecuted,false);
  if(c.localValues)assert.deepEqual(p.records.map(r=>r.journal.filter(e=>e.kind==='IMMUTABLE_LOCAL_BOUND').map(e=>e.value)),c.localValues,c.id);
  if(c.gapPhases)assert.deepEqual(p.records.map(r=>r.firstGap?.phase??null),c.gapPhases,c.id);
  for(const [i,r] of p.roster.rows.entries())if(c.expected[i]===null){assert.equal(r.relationRef,null);assert.equal(r.journalRef,null);assert.equal(p.records[i].exit,null);assert.equal(p.records[i].journal,null);assert.equal(r.reason,'SCALAR_INTERMEDIATE_INTEGER_OUTSIDE_SAFE_RANGE');}
  else{assert.equal(r.outcome.type,c.returnType);assert.equal(p.records[i].journal.at(-1).kind,'RETURN');assert.equal(p.records[i].journal.at(-1).value,c.expected[i]);}
 }
 for(const type of ['branch','expr','bind','short','eager','logic']){const a=receipts.get('py-'+type),b=receipts.get('ts-'+type);assert.notEqual(a.sourceRef,b.sourceRef);assert.notEqual(a.qualificationRef,b.qualificationRef);assert.notEqual(a.scopeRef,b.scopeRef);}
 assert.equal(receipts.get('py-branch').sourceRoster.completeTerminalBranches.length,2);
 assert.equal(receipts.get('ts-branch').sourceRoster.completeTerminalBranches.length,2);
});
test('unsupported syntax and typed state remain OPEN, no invented completion',()=>{
 for(const c of fx.negative){const p=run({...c,params:[{name:'x',type:'int'}],returnType:'int',points:[{x:2}]});assert.equal(p.frontendStatus,'OPEN',c.id);assert.equal(p.reason,c.reason,c.id);assert.equal(p.roster.rows[0].status,'OPEN');assert.equal(p.roster.rows[0].outcome,null);assert.equal(p.roster.rows[0].completedClock,null);assert.equal(p.roster.semanticRosterClosed,false);}
});
test('invalid input is refused, and parser absence leaves source OPEN',()=>{
 const c=fx.cases.find(x=>x.id==='ts-expr'),raw=Buffer.from(c.source),q=req(c,raw);
 assert.throws(()=>issue({...q,caller:{...q.caller,points:[{x:true}]}},raw,compiler),/SCALAR_POINT_DOMAIN/);
 assert.throws(()=>issue({...q,caller:{...q.caller,points:[{x:-0}]}},raw,compiler),/SCALAR_POINT_DOMAIN/);
 assert.throws(()=>issue({...q,caller:{...q.caller,points:[{x:1.5}]}},raw,compiler),/SCALAR_POINT_DOMAIN/);
 const p=issue(q,raw,null);assert.equal(p.reason,'TS_SCALAR_PARSER_UNQUALIFIED');assert.ok(p.roster.rows.every(r=>r.outcome===null&&r.completedClock===null));
});

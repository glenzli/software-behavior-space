import assert from 'node:assert/strict';
import test from 'node:test';
import { canReuseExtraction, analyzeRevision } from '../src/compile/incremental.mjs';
import { parseContract, prepareContract } from '../src/compile/constraints.mjs';
import { executeIR } from '../src/compile/ir.mjs';
import { checkNativeTrace, nativeStepInput, solveContract } from '../src/compile/obligations.mjs';

const variable = name => ['var', name];
const literal = value => ['lit', value];

function contract(fields) {
  return { format: 'sbs.compile-contract/1', params: [], result: 'bool', requires: literal(true),
    ensures: [{ id: 'outcome', expr: variable('result') }], ...fields };
}

test('the three independent ordered axes close a 2^48 domain with 27 boxes', () => {
  const params = [
    { name: 'threshold', type: 'int', min: -32768, max: 32767 },
    { name: 'attack', type: 'int', min: 0, max: 65535 },
    { name: 'release', type: 'int', min: 0, max: 65535 },
  ];
  const within = (name, first, last) => ['and', ['ge', variable(name), literal(first)], ['le', variable(name), literal(last)]];
  const permitted = ['and', within('threshold', -6000, 0), ['and', within('attack', 1, 200), within('release', 20, 2000)]];
  const ir = { params, result: 'bool', expr: permitted, effects: [] };
  const requirement = contract({ params, ensures: [{ id: 'range', expr: ['eq', variable('result'), permitted] }] });
  const result = solveContract(requirement, ir, { cells: 27, native: 3 });
  assert.equal(result.verdict, 'holds-in-model');
  assert.equal(result.proof.domainSize, (2n ** 48n).toString());
  assert.equal(result.proof.gridSize, '27');
  assert.equal(result.proof.omittedInputs, '0');
  assert(Number(result.proof.uniformGridSize) > 27);
  assert.equal(result.nativePlan.length, 3);
  assert.equal(solveContract(requirement, ir, { cells: 26, native: 0 }).verdict, 'unknown');
});

test('an empty premise, a contradiction, a model counterexample, and unknown stay distinct', () => {
  const model = { params: [], result: 'bool', expr: literal(false), effects: [] };
  const confused = [{ id: 'yes', expr: variable('result') }, { id: 'no', expr: ['not', variable('result')] }];
  assert.equal(solveContract(contract({ requires: literal(false), ensures: confused }), model).verdict, 'empty-precondition');
  const conflict = solveContract(contract({ ensures: confused }), model);
  assert.equal(conflict.verdict, 'contract-conflict');
  assert.deepEqual(conflict.witness.conflict.choices.map(row => row.result), [false, true]);
  assert.equal(solveContract(contract(), model).verdict, 'model-counterexample');
  assert.equal(solveContract(contract(), { ...model, effects: ['external-timer'] }).verdict, 'unknown');
  const contradicted = contract({ result: 'int', ensures: [
    { id: 'one', expr: ['eq', variable('result'), literal(1)] },
    { id: 'two', expr: ['eq', variable('result'), literal(2)] },
  ] });
  assert.equal(solveContract(contradicted).verdict, 'unknown');
});

test('exact enumeration keeps all 512 boolean inputs before the native budget is exhausted', () => {
  const params = Array.from({ length: 9 }, (_, index) => ({ name: 'flag' + index, type: 'bool' }));
  const checked = solveContract(contract({ params }), { params, result: 'bool', expr: literal(true), effects: [] },
    { cells: 512, native: 512 });
  assert.equal(checked.proof.domainSize, '512');
  assert.equal(checked.work.cells, 512);
  assert.equal(checked.nativePlan.length, 512);
});

test('short circuit and typed finite legal domains are evaluated before original requests', () => {
  const overflow = ['gt', ['add', literal(Number.MAX_SAFE_INTEGER), literal(1)], literal(0)];
  const ir = { params: [], result: 'bool', expr: ['and', literal(false), overflow], effects: [] };
  assert.deepEqual(executeIR(ir, {}), { kind: 'ok', result: false, effects: [] });
  assert.equal(executeIR({ ...ir, expr: ['and', literal(true), overflow] }, {}).kind, 'unknown');
  const params = [{ name: 'mode', type: 'int', values: [1, 3, 8] }];
  const allowed = { ...ir, params, expr: ['eq', variable('mode'), literal(3)] };
  assert.equal(executeIR(allowed, { mode: 2 }).kind, 'unknown');
  assert.equal(executeIR(allowed, { mode: 3 }).result, true);
  assert.throws(() => prepareContract(contract({ params: [{ ...params[0], values: [2] }] }), allowed), /超出 IR/);
});

test('the parsed contract rejects duplicate decoded keys, empty postconditions and undeclared reads', () => {
  assert.throws(() => parseContract('{"requires":true,"r\\u0065quires":false}'), /键重复/);
  assert.throws(() => prepareContract(contract({ ensures: [] })), /缺少/);
  assert.throws(() => prepareContract(contract({ requires: variable('hidden') })), /未声明/);
});

test('state updates use one pre-state, while the next native step takes the real post-state', () => {
  const state = [{ name: 'active', type: 'bool' }, { name: 'prior', type: 'bool' }];
  const ir = {
    params: [], state, result: 'bool', expr: ['not', variable('active')], effects: [],
    updates: { active: literal(true), prior: variable('active') },
  };
  const requirement = contract({
    state, steps: [{ id: 'first', args: {} }, { id: 'again', args: {} }],
    ensures: [
      { id: 'first_requests', expr: ['eq', variable('step.first'), ['not', variable('pre.active')]] },
      { id: 'again_coalesces', expr: ['not', variable('result')] },
    ],
    invariants: [{ id: 'prior_is_pre', expr: ['eq', variable('post.prior'), variable('pre.active')] }],
    observe: { coarse: { active: variable('post.active') }, fine: { first: variable('step.first') } },
  });
  const output = solveContract(requirement, ir, { cells: 4, native: 8 });
  assert.equal(output.verdict, 'holds-in-model');
  const sample = output.nativePlan[0];
  assert.equal(sample.model.trace[0].state.prior, false);
  assert.equal(sample.model.trace[1].state.prior, true);
  assert.deepEqual(nativeStepInput(requirement, ir, sample.input, sample.model.trace.slice(0, 1)), {
    id: 'again', input: { active: true, prior: false },
  });
  const altered = [{ ...sample.model.trace[0], state: { active: false, prior: true } }];
  assert.deepEqual(nativeStepInput(requirement, ir, sample.input, altered), { id: 'again', input: { active: false, prior: true } });
  assert.equal(checkNativeTrace(requirement, ir, sample.input, sample.model.trace).kind, 'holds');
});

test('a newly present module invalidates extraction even when every positive source is byte-identical', () => {
  const source = { file: 'entry.rs', blob: 'a'.repeat(40), sha256: 'b'.repeat(64), line: 1 };
  const ir = { params: [], result: 'bool', expr: literal(true), effects: [] };
  const candidate = { ok: true, ir, sources: [source], absentSources: ['adjustment/mod.rs'] };
  const fixed = { 'entry.rs': { status: 'present', ...source }, 'adjustment/mod.rs': { status: 'absent' } };
  assert(canReuseExtraction(candidate, fixed));
  assert(!canReuseExtraction(candidate, { ...fixed, 'adjustment/mod.rs': { status: 'present' } }));
  assert(!canReuseExtraction(candidate, { ...fixed, 'adjustment/mod.rs': { status: 'unknown' } }));
  const budget = { cells: 4, native: 0 };
  const first = analyzeRevision(contract(), candidate, budget);
  const rebound = { ...candidate, sources: [{ ...source, blob: 'c'.repeat(40), sha256: 'd'.repeat(64) }] };
  const next = analyzeRevision(contract(), rebound, budget, first);
  assert(next.reused);
  assert.equal(next.key, first.key);
});

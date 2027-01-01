import assert from 'node:assert/strict';
import test from 'node:test';
import { solveContract } from '../../../src/compile/obligations.mjs';
import { compileText } from '../contract-text.mjs';
import { analyzeVersion } from './analyze.mjs';

const bool = name => ({ name, type: 'bool' });
const lit = value => ['lit', value];
const read = name => ['var', name];
const spec = fields => ({
  format: 'sbs.compile-contract/1', result: 'bool', params: [], requires: lit(true),
  ensures: [{ id: 'ok', expr: lit(true) }], ...fields,
});

function inspect(contract, ir, options = {}) {
  return analyzeVersion(contract, { extraction: { ok: true, ir }, model: solveContract(contract, ir, options) },
    undefined, undefined, options);
}

test('whole traces and final bits differ, and all smallest repairs of the observation are found', () => {
  const state = [bool('pending')];
  const ir = { params: [], state, expr: ['not', read('pending')], effects: [], result: 'bool', updates: { pending: lit(true) } };
  const contract = spec({
    state, steps: [{ id: 'first', args: {} }, { id: 'again', args: {} }],
    observe: {
      coarse: { after: read('post.pending') },
      fine: { first: read('step.first'), was_pending: read('pre.pending'), last: read('result') },
    },
  });
  const result = inspect(contract, ir);
  assert.equal(result.coverage.admitted, '2');
  assert.equal(result.coarseReturns.classes, 1);
  assert.equal(result.coarseReturns.status, 'model-counterexample');
  assert.deepEqual(result.coarseReturns.pair.map(row => row.outcome.map(step => step.result)), [[true, false], [false, false]]);
  assert.equal(result.coarseReturns.native.first.status, 'unknown');
  assert.equal(result.fineReturns.status, 'determines-in-model');
  assert.deepEqual(result.minimumAdditions.returns.sets, [['first'], ['was_pending']]);
  assert.equal(inspect(contract, ir, { subsets: 1 }).minimumAdditions.returns.status, 'unknown');
});

test('a value observation can determine the return without determining the obligation vector', () => {
  const params = [bool('hidden')];
  const contract = spec({
    params, ensures: [{ id: 'guard', expr: ['not', read('hidden')] }],
    observe: { coarse: { answer: read('result') }, fine: { flag: read('hidden') } },
  });
  const ir = { params, result: 'bool', expr: lit(true), effects: [] };
  const result = inspect(contract, ir);
  assert.equal(result.coarseReturns.status, 'determines-in-model');
  assert.equal(result.coarseVerdicts.status, 'model-counterexample');
  assert.deepEqual(result.coarseVerdicts.pair.map(row => row.outcome[0].value), [true, false]);
  assert.deepEqual(result.minimumAdditions.verdicts.sets, [['flag']]);
});

test('an empty input domain or variable outputs within a cell never prove the rule', () => {
  const params = [{ type: 'int', name: 'x', min: 0, max: 1000 }];
  const ir = { params, result: 'int', expr: read('x'), effects: [] };
  const contract = spec({ params, result: 'int', observe: { coarse: { marker: lit(true) }, fine: { original: read('x') } } });
  const abstract = inspect(contract, ir, { cells: 2 });
  assert.equal(abstract.coverage.admitted, '1001');
  assert.equal(abstract.coarseReturns.status, 'unknown');
  assert.equal(abstract.fineReturns.status, 'unknown');
  assert.equal(inspect({ ...contract, requires: lit(false) }, ir, { cells: 2 }).status, 'unknown');
});

test('readable contracts preserve precedence, input domains, missing symbols, and strict rejection', () => {
  const parsed = compileText('param x int in [-1,0,2]\nresult bool\nrequires true\nensure p result == (x >= -1 && x <= 2)\n');
  assert.deepEqual(parsed.params, [{ name: 'x', type: 'int', values: [-1, 0, 2] }]);
  assert.deepEqual(parsed.ensures[0].expr,
    ['eq', read('result'), ['and', ['ge', read('x'), lit(-1)], ['le', read('x'), lit(2)]]]);
  assert.throws(() => compileText('result bool\nrequires true\nrequires false\nensure p result'), /重复/);
  assert.throws(() => compileText('result bool\nrequires true\nensure p result > missing'), /未声明/);
  assert.throws(() => compileText('result bool\nrequires true\nensure p (true ")"'), /右括号/);
  assert.throws(() => compileText('param true bool\nresult bool\nrequires true\nensure p result'), /保留名称/);
});

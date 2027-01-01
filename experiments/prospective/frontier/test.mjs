import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pack } from '../typescript/evaluate.mjs';
import { deriveFrontier, normalize, verifyInsertion } from './guards.mjs';

const leaf = (value) => ['literal', value];
const local = (name) => ['local', name];
const result = (value) => ['return', leaf(value)];
const strictGuard = (key, value, output) => ['if', ['binary', '===', local(key), leaf(value)], result(output), null];
const input = (value) => ({ args: [pack(value)] });
const definition = (body, options = {}) => ({
  units: {
    test: { kind: 'function', params: [{ name: 'raw', domain: options.domain ?? [['string']], initial: options.initial ?? null }], body },
  },
  params: [{ name: 'raw', domain: options.domain ?? [['string']], initial: options.initial ?? null }],
});
const branch = strictGuard('key', 'mint', 'new');
const trimmed = ['locals', [['key', ['method', local('raw'), 'trim', []]]]];
const alias = ['locals', [['key', local('raw')]]];
const defaults = ['locals', [['key', ['binary', '||', local('raw'), leaf('mint')]]]];
const tail = result('old');

test('trim literal selects one minimal explicit input, with a checked nonmatching class', () => {
  const before = definition([trimmed, tail]);
  const after = definition([trimmed, branch, tail]);
  const result = deriveFrontier({ before, after }, 'test', [input(' MINT ')]);
  assert.equal(result.frontier.length, 1);
  assert.deepEqual(result.frontier[0].input, input('mint'));
  assert.equal(result.frontier[0].predicted.changed, true);
  assert.equal(result.outside.predicted.changed, false);
  assert.equal(verifyInsertion(result.certificate), true);
  assert.equal(normalize(' MINT ', [['trim']]), 'MINT');
  assert.equal(result.certificate.form, 'guard-insertion');
});

test('falsey default has a shorter input than the literal itself when admitted by both sides', () => {
  const result = deriveFrontier({
    before: definition([defaults, tail]), after: definition([defaults, branch, tail]),
  }, 'test', []);
  assert.deepEqual(result.frontier[0].input, input(''));
  assert.equal(result.frontier[0].predicted.changed, true);
});

test('old input normalization and actual defaulted arguments count as already covered', () => {
  const before = definition([trimmed, tail], { domain: [['string'], ['undefined']], initial: leaf('mint') });
  const after = definition([trimmed, branch, tail], { domain: [['string'], ['undefined']], initial: leaf('mint') });
  for (const seed of [' mint ', undefined]) {
    const result = deriveFrontier({ before, after }, 'test', [input(seed)]);
    assert.equal(result.frontier.length, 0);
    assert.equal(result.guards[0].verdict, 'already-covered-by-old-seeds');
  }
});

test('unreachable, unretargeted, and unverified normalizers are not extra test inputs', () => {
  for (const [before, after, reasons] of [
    [definition([alias, branch, tail]), definition([alias, branch, branch, tail]), ['minimal-input-does-not-reach-guard']],
    [definition([alias, branch, tail]), definition([alias, strictGuard('key', 'mint', 'changed body'), tail]), []],
    [definition([trimmed, tail]), definition([trimmed, strictGuard('key', ' mint ', 0), tail]),
      ['normalization-has-no-certified-minimal-preimage']],
  ]) {
    const result = deriveFrontier({ before, after }, 'test', []);
    assert.equal(result.frontier.length, 0);
    assert.deepEqual(result.guards.map(({ verdict }) => verdict), reasons);
  }
});

test('changed continuation refuses the universal nonmatch certificate even when a witness exists', () => {
  const derived = deriveFrontier({ before: definition([alias, tail]),
    after: definition([alias, branch, result('different fallthrough')]) }, 'test', []);
  assert.equal(derived.frontier.length, 1);
  assert.equal(derived.certificate, null);
});

test('guard removal is recognized and corrupt insertion evidence is rejected', () => {
  const result = deriveFrontier({ before: definition([alias, branch, tail]), after: definition([alias, tail]) }, 'test', []);
  assert.equal(result.certificate.form, 'guard-deletion');
  assert.equal(result.frontier[0].guard.side, 'base');
  const wrong = structuredClone(result.certificate);
  wrong.guards[0].index = 0;
  assert.throws(() => verifyInsertion(wrong));
});

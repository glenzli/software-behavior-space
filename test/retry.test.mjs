import assert from 'node:assert/strict';
import test from 'node:test';
import { checkRetry, verifyRetry } from '../src/retry/contract.mjs';
import { executeStep } from '../src/retry/ir.mjs';
import { checkConflict } from '../src/retry/conflict.mjs';
import { buildLaws } from '../experiments/retry/laws.mjs';

const lit = value => ['lit', value];
const variable = name => ['var', name];
const state = [{ name: 'bit', type: 'bool' }];
const seed = { id: 'start', state: { bit: false } };
const write = value => ({ op: 'write', target: 'bit', expr: lit(value) });
const finish = { op: 'return', value: lit(true) };
const thrown = { op: 'throw', reason: 'injected' };
const script = { op: 'submit', calls: { inject: 'ok' } };
const inject = (ok, fail) => ({ op: 'call', name: 'inject', ok, fail });

function program(body, operations = {}) {
  return { format: 'sbs.retry-ir/1', state, operations: { submit: { body }, ...operations } };
}

function contract(fields = {}) {
  return {
    format: 'sbs.retry-contract/1', initial: [seed], failure: [{ op: 'submit', calls: { inject: 'fail' } }],
    retry: [script], baseline: [script], expectFailure: 'throw', observe: { state: ['bit'] }, ...fields,
  };
}

test('a failure retains overwritten writes as events in the journal while its post-state is unchanged', () => {
  const machine = program([write(true), write(false), inject([finish], [thrown])]);
  const proof = checkRetry(machine, contract());
  assert.equal(proof.status, 'safe-in-model');
  assert.deepEqual(proof.rows[0].failurePrefix.writes.map(row => row.to), [true, false]);
  assert.deepEqual(proof.rows[0].failurePrefix.changed, []);
  assert.equal(verifyRetry(machine, contract(), proof).seal, proof.seal);
  const forged = structuredClone(proof);
  forged.rows[0].failurePrefix.writes.pop();
  assert.throws(() => verifyRetry(machine, contract(), forged), /不相同/);
});

test('identical post-state and successful return still allow a counterexample from repeated visible effects', () => {
  const machine = program([{ op: 'emit', event: 'send' }, write(true), inject([finish], [thrown])]);
  const carried = checkRetry(machine, contract());
  assert.equal(carried.status, 'different');
  assert.equal(carried.witness.difference.field, 'events');
  assert.deepEqual(carried.rows[0].failurePrefix.changed, [{ name: 'bit', from: false, to: true }]);
  assert.throws(() => checkRetry(machine, contract({ observe: { events: ['snd'] } })), /未知事件/);
  assert.equal(checkRetry(machine, contract({ observe: { events: 'ignore', state: ['bit'] } })).status, 'safe-in-model');
});

test('a pending callback blocks direct retry but an explicit valid recovery can discharge it', () => {
  const open = { op: 'open', name: 'finished' };
  const settle = { op: 'settle', name: 'finished' };
  const machine = program([open, inject([settle, finish], [thrown])], { release: { body: [settle, finish] } });
  const blocked = checkRetry(machine, contract({ observe: { pending: 'exact' } }));
  assert.equal(blocked.status, 'retry-blocked');
  assert.deepEqual(blocked.rows[0].failurePrefix.pending, ['finished']);
  assert.equal(checkRetry(machine, contract({ recover: [{ op: 'release' }] })).status, 'safe-in-model');
  assert.equal(executeStep(machine, seed.state, [], { op: 'release' }).exit.kind, 'unknown');
  assert.equal(executeStep(machine, seed.state, ['finished'], { op: 'submit' }).exit.kind, 'unknown');
});

test('a missing or untriggered failure path is not a safe case in a mixed domain', () => {
  const machine = program([{ op: 'if', test: variable('bit'), then: [finish], else: [
    inject([finish], [thrown]),
  ] }]);
  const initial = [seed, { id: 'early', state: { bit: true } }];
  const checked = checkRetry(machine, contract({ initial }));
  assert.equal(checked.status, 'unknown');
  assert.equal(checked.counts['safe-in-model'], 1);
  assert.deepEqual(checked.coverage, { submitted: 2, excluded: 0, qualified: 2, premiseUnknown: 0, unresolved: 1 });
  assert.equal(checkRetry(machine, contract({ initial, requires: ['not', variable('bit')] })).status, 'safe-in-model');
  assert.equal(checkRetry(machine, contract({ failure: [{ op: 'submit' }] })).status, 'unknown');
  assert.throws(() => checkRetry(machine, contract({ retry: [{ op: 'submit' }] })), /同一成功动作/);
});

test('unbound effects, excess writes, and exhausted failure scripts never invent a successful path', () => {
  const machine = program([write(true), inject([], [thrown]), inject([finish], [thrown])]);
  const partial = executeStep(machine, seed.state, [], { ...script });
  assert.equal(partial.exit.kind, 'unknown');
  assert.equal(partial.state.bit, true);
  assert.equal(executeStep(machine, seed.state, [], { ...script, calls: { inject: ['ok', 'ok'] } }).exit.kind, 'return');
  assert.match(executeStep(machine, seed.state, [], script, { sourceFiles: new Set() }).exit.reason, /源码锚/);
  assert.equal(executeStep(machine, { bit: 12 }, [], script).exit.kind, 'unknown');
  const narrow = { ...program([{ op: 'write', target: 'idx', expr: lit(5) }, finish]),
    state: [{ name: 'idx', type: 'int', min: 0, max: 2 }] };
  assert.match(executeStep(narrow, { idx: 1 }, [], { op: 'submit' }).exit.reason, /状态域/);
});

test('conflict is not inferred by treating unknown alternatives as false', () => {
  const ir = program([inject([finish], [thrown])]);
  const base = { initial: [seed], result: 'bool',
    alternatives: [{ id: 'a', steps: [{ op: 'submit' }] }],
    clauses: [{ id: 'guard', expr: variable('result') }],
  };
  assert.equal(checkConflict(ir, base).groups[0].status, 'unknown');
  assert.throws(() => checkConflict(ir, { ...base, clauses: [{ id: 'typo', expr: variable('missing') }] }), /未声明/);
});

test('the sealed original supports finite refinement, renaming and shortest recovery with negative controls', () => {
  const laws = buildLaws();
  const { history, resume, policy } = laws;
  assert.deepEqual(['movement', 'backwards', 'both', 'visibleEvents'].map(key => history.refine[key].count), [3, 7, 24, 24]);
  assert.equal(history.refine.missing.count, null);
  assert.equal(history.refine.backwards.requested[0].word.length, 2);
  assert.equal(history.rename.original.canonicalCount, 12);
  assert.equal(history.rename.original.checked, 192);
  assert.equal(history.rename.missing.status, 'unknown');
  assert.equal(history.rename.nameSensitive.status, 'counterexample');
  assert.equal(history.saturation.matches, 25);
  assert.equal(resume.profiles[0].groups[2].shortest, 4);
  assert.equal(resume.profiles[1].groups[2].status, 'conflict');
  assert.deepEqual(policy.profiles.map(profile => profile.minimum), [[['matchedReceipt']], [['headMoved', 'matchedReceipt']]]);
});

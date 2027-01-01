import assert from 'node:assert/strict';
import test from 'node:test';
import { jsonDigest } from '../src/transfer/challenge.mjs';
import { compile } from '../experiments/diagnosis/questions.mjs';
import { consult, issue, loadData, named, verifyEnvelope } from '../experiments/diagnosis/workflow.mjs';

const data = await loadData();
const question = name => issue(named(name), data);
const status = (name, readings) => consult(question(name), readings);
const levels = name => {
  const { depth, fixed } = status(name).initial;
  return [depth, fixed];
};

test('a single run can answer conjunction, separate outcomes and a full transcript at different costs', () => {
  assert.deepEqual(levels('atomic'), [3, 3]);
  assert.deepEqual(levels('once'), [2, 2]);
  assert.deepEqual(levels('both'), [3, 5]);
  assert.deepEqual(levels('separate'), [4, 5]);
  assert.deepEqual(levels('timeline'), [5, 5]);
  for (const name of ['both', 'conditional']) {
    const result = question(name);
    const local = readings => consult(result, readings).local;
    assert.equal(local([]).next, 'receipt');
    assert.equal(local([['receipt', true]]).next, 'retry');
    assert.equal(local([['receipt', false]]).next, 'canRedo');
    assert.deepEqual(local([['receipt', false], ['canRedo', false]]).possibilities, [[false]]);
    assert.deepEqual(local([['receipt', true], ['retry', false], ['count', 1]]).possibilities, [[true]]);
    assert.equal(local([['retry', true]]).status, 'unresolvable');
    assert.throws(() => local([['receipt', 'true']]));
    assert.throws(() => local([['retry', true], ['retry', false]]));
  }
});

test('the reduction really depends on the number of callback publications', () => {
  const original = question('law'), changed = question('weakened');
  assert.deepEqual(consult(original).local.possibilities, [[true]]);
  assert.equal(consult(original).initial.depth, 0);
  const mismatch = changed.problem.worlds.filter(row => row.label === '[false]');
  assert.deepEqual(mismatch.map(row => row.id), [data.expanded.at(-1).id]);
  assert.notEqual(original.envelope.binding.corpus, changed.envelope.binding.corpus);
  assert.deepEqual(original.envelope.binding.requirement, changed.envelope.binding.requirement);
  assert.equal(changed.problem.worlds.length, 33);
  const extra = data.expanded.at(-1);
  assert.equal(extra.first.ok, false);
  assert.equal(extra.first.canRedo, true);
  assert.equal(extra.first.notices, 0);
  assert.equal(extra.retry.notices, 2);
});

test('checking all continuations before retry is different from diagnosing a completed retry', () => {
  const prefix = [['receipt', false], ['canRedo', true], ['count', 0]];
  const passive = source => issue({ ...named('once'), source, view: 'readonly' }, data);
  const prior = consult(passive('history'), prefix).local;
  assert.equal(prior.possibleWorlds, 4);
  assert.deepEqual(prior.possibilities, [[true]]);
  const changed = passive('expanded');
  const now = consult(changed, prefix).local;
  assert.equal(now.possibleWorlds, 5);
  assert.deepEqual(now.possibilities, [[false], [true]]);
  assert.equal(now.status, 'unresolvable');
  assert.equal(now.equivalentFutures.length, 2);
  assert.throws(() => consult(changed, [...prefix, ['retry', true]]));
  const active = question('expanded');
  assert.equal(consult(active, prefix).local.next, 'retry');
  const completed = [...prefix, ['retry', true]];
  for (const count of [1, 2]) {
    assert.deepEqual(consult(active, [...completed, ['count', count]]).local.possibilities, [[count === 1]]);
  }
});

test('knowing either bit on demand is weaker than a joint or conjunctive answer', () => {
  for (const name of ['acknowledged', 'silent', 'snapshot']) assert.deepEqual(levels(name), [1, 1]);
  for (const name of ['simultaneous', 'accepted', 'race']) {
    const result = question(name);
    const first = consult(result).local;
    assert.equal(first.status, 'unresolvable');
    assert.equal(first.equivalentFutures, null);
    assert(first.alternatives.every(a => a.worstRemaining === null));
  }
  const after = status('simultaneous', [['receipt', true], ['retry', true], ['count', 1]]);
  assert.equal(after.local.status, 'unresolvable');
  assert.equal(after.local.equivalentFutures.length, 2);
  assert.deepEqual(status('snapshot', [['capture', [true, 0]]]).local.possibilities, [[true, true]]);
});

test('a missing observer cannot be replaced by the world id or a cheap reset', () => {
  for (const name of ['readonly', 'late', 'missed', 'blind', 'service', 'jobs']) {
    const { local } = status(name);
    assert.equal(local.remaining, null);
    assert.equal(local.equivalentFutures.length, 2);
    const [left, right] = local.equivalentFutures;
    assert.notDeepEqual(left.answer, right.answer);
  }
  assert.equal(status('traced').initial.depth, 1);
  assert.throws(() => status('readonly', [['retry', false]]));
});

test('a public timing witness is lost under skipped samples, not under a different observer name', () => {
  assert.deepEqual(levels('before'), [2, 2]);
  assert.deepEqual(levels('pooled'), [2, 2]);
  assert.deepEqual(levels('after'), [1, 1]);
  assert.deepEqual(levels('unstable'), [null, null]);
  assert.deepEqual(levels('newer'), [0, 0]);
  const { local } = status('before', [['t1', [false, false, '']]]);
  assert.equal(local.next, 't2');
  assert.equal(local.possibleWorlds, 4);
  const answer = status('before', [['t1', [false, false, '']], ['t2', [true, false, '']]]);
  assert.deepEqual(answer.local.possibilities, [[false]]);
  assert.throws(() => status('before', [['t2', [true, false, '']], ['t1', [false, false, '']]]));
  assert.throws(() => status('unstable', [['t1', [false, false, '']], ['t2', [true, false, '']]]));
});

test('typed requests cannot read unarchived fields and equivalent finite labels require fresh scope bindings', () => {
  const other = named('before');
  other.ask = [['var', 'callback.startedWorker']];
  assert.throws(() => compile(other, data), /未声明/);
  const invalid = named('atomic');
  invalid.ask = [['and', ['var', 'first.ok'], ['var', 'retry.notices']]];
  assert.throws(() => compile(invalid, data));
  const { envelope } = question('both');
  const copy = JSON.parse(JSON.stringify(envelope));
  assert.deepEqual(verifyEnvelope(copy, data).envelope, envelope);
  const asPolicy = question('conditional');
  assert.equal(envelope.certificate.problem, asPolicy.envelope.certificate.problem);
  copy.request = named('conditional');
  assert.throws(() => verifyEnvelope(copy, data), /改变/);
  copy.request = named('both');
  copy.binding.corpus = jsonDigest({});
  assert.throws(() => verifyEnvelope(copy, data), /改变/);
});

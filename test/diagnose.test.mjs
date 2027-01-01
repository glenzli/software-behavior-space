import assert from 'node:assert/strict';
import test from 'node:test';
import { buildArena, certify, check, solve, step, summarize } from '../src/diagnose/index.mjs';
import { jsonDigest } from '../src/transfer/challenge.mjs';

const move = (probe, seen, to) => ({ probe, seen, to });
const state = (id, ...moves) => ({ id, moves });
const world = (id, start, label) => ({ id, start, label });

function verify(problem) {
  const arena = buildArena(problem);
  const certificate = certify(arena, solve(arena));
  assert(check(problem, JSON.parse(JSON.stringify(certificate))));
  return { arena, certificate, summary: summarize(certificate) };
}

function branching(allowFixed = true) {
  const states = [state('done')];
  const worlds = [];
  for (const direction of ['left', 'right']) {
    for (const bit of ['0', '1']) {
      const id = direction + bit;
      const other = direction === 'left' ? 'right' : 'left';
      states.push(state(id, move('gate', direction, id + '-gated')));
      states.push(state(id + '-gated', move(direction, bit, 'done'), ...(allowFixed ? [move(other, 'waiting', id + '-gated')] : [])));
      worlds.push(world(id, id, bit));
    }
  }
  return { probes: ['gate', 'left', 'right'], states, worlds };
}

test('active second questions beat a fixed word, which no longer acts on already classified branches', () => {
  const problem = branching();
  const { arena, certificate, summary } = verify(problem);
  assert.deepEqual([summary.depth, summary.fixed, summary.first, summary.fixedWord], [2, 3, 'gate', ['gate', 'left', 'right']]);
  assert.equal(summary.beliefs, 7);
  assert.equal(summary.unknown, 0);
  const gated = step(arena, arena.start, 'gate');
  assert.deepEqual(gated.map(edge => edge.seen), ['left', 'right']);
  for (const { seen, to } of gated) {
    assert.equal(certificate.beliefs.find(row => row.id === to).first, seen);
    for (const bit of ['0', '1']) {
      const goal = step(arena, to, seen, bit);
      assert.deepEqual(certificate.beliefs.find(row => row.id === goal).labels, [bit]);
    }
  }
  const noCommonFixedStep = verify(branching(false)).summary;
  assert.equal(noCommonFixedStep.depth, 2);
  assert.equal(noCommonFixedStep.fixed, null);
  assert.equal(noCommonFixedStep.fixedWord, null);
});

function erasure() {
  return {
    probes: ['erase', 'read', 'partial'], worlds: [world('yes', 'a', 'yes'), world('no', 'b', 'no')],
    states: [state('a', move('erase', 'done', 'sink'), move('read', 'yes', 'sink'), move('partial', 'present', 'sink')),
      state('b', move('erase', 'done', 'sink'), move('read', 'no', 'sink')),
      state('sink', move('read', 'same', 'sink'), move('erase', 'same', 'sink'))],
  };
}

test('a premature action can erase the initial label, and missing actions cannot be queried', () => {
  const { arena, certificate, summary } = verify(erasure());
  assert.deepEqual([summary.depth, summary.fixed, summary.first, summary.unknown], [1, 1, 'read', 1]);
  assert.throws(() => step(arena, arena.start, 'partial'), /不共同合法/);
  assert.throws(() => step(arena, arena.start, 'read', 'maybe'), /没有这一读数/);
  const destroyed = step(arena, arena.start, 'erase', 'done');
  const row = certificate.beliefs.find(candidate => candidate.id === destroyed);
  assert.deepEqual(row.pairs, [['yes', 'sink'], ['no', 'sink']]);
  assert.deepEqual(row.labels, ['no', 'yes']);
  assert.equal(row.depth, null);
  assert.equal(step(arena, destroyed, 'read', 'same'), destroyed);
  assert.deepEqual(certificate.beliefs[0].counters.find(counter => counter.probe === 'erase'),
    { probe: 'erase', seen: 'done', to: destroyed, depth: null });
});

test('non-deterministic outcomes merge all compatible current states and may keep the initial label unknown', () => {
  const problem = {
    probes: ['gate', 'listen', 'wait'], worlds: [world('w0', 'a', 'yes'), world('w1', 'b', 'no')],
    states: [state('a', move('gate', 'm', 'x'), move('gate', 'm', 'y'), move('gate', 'clear', 'x')),
      state('b', move('gate', 'm', 'y')),
      state('x', move('listen', 'one', 'x'), move('wait', 'quiet', 'x')),
      state('y', move('wait', 'quiet', 'y'))],
  };
  const { arena, certificate, summary } = verify(problem);
  assert.equal(summary.depth, null);
  assert.equal(summary.fixed, null);
  const mixed = step(arena, arena.start, 'gate', 'm');
  assert.deepEqual(certificate.beliefs.find(row => row.id === mixed).pairs, [['w0', 'x'], ['w0', 'y'], ['w1', 'y']]);
  assert.throws(() => step(arena, mixed, 'listen'), /不共同合法/);
  assert.equal(step(arena, mixed, 'wait', 'quiet'), mixed);
  const forged = structuredClone(certificate);
  const root = forged.beliefs[0];
  const clear = root.actions[0].branches.find(row => row.seen === 'clear');
  root.counters[0] = { probe: 'gate', seen: clear.seen, to: clear.to, depth: 0 };
  assert.throws(() => check(problem, forged), /反制没有取得最坏后继/);
});

test('getting a distinctive outcome eventually would require an unstated fairness assumption', () => {
  const problem = { probes: ['try'], worlds: [world('w0', 'a', 'yes'), world('w1', 'b', 'no')],
    states: [state('a', move('try', 'retry', 'a'), move('try', 'yes', 'a')),
      state('b', move('try', 'retry', 'b'), move('try', 'no', 'b'))] };
  const { arena, certificate, summary } = verify(problem);
  assert.deepEqual([summary.depth, summary.fixed, summary.first], [null, null, null]);
  assert.equal(step(arena, arena.start, 'try', 'retry'), arena.start);
  assert.equal(certificate.beliefs[0].counters[0].seen, 'retry');
  const forged = structuredClone(certificate);
  forged.beliefs[0].depth = 1;
  forged.beliefs[0].first = 'try';
  forged.beliefs[0].counters[0].depth = 1;
  assert.throws(() => check(problem, forged), /局部递推/);
});

test('purity is a property of initial labels and an empty common action set supplies no information', () => {
  const problem = { probes: ['partial'], states: [state('a', move('partial', 'here', 'a')), state('b')],
    worlds: [world('w0', 'a', 'yes'), world('w1', 'b', 'yes')] };
  const pure = verify(problem).summary;
  assert.deepEqual([pure.depth, pure.fixed, pure.beliefs, pure.fixedWord], [0, 0, 1, []]);
  problem.worlds[1].label = 'no';
  const mixed = verify(problem);
  assert.deepEqual([mixed.summary.depth, mixed.summary.fixed, mixed.summary.beliefs], [null, null, 1]);
  assert.deepEqual(mixed.certificate.beliefs[0].actions, []);
});

test('the checker binds all legal branches and the fixed closure independently of an optimal branch', () => {
  const problem = erasure();
  const { certificate } = verify(problem);
  const omitted = structuredClone(certificate);
  omitted.beliefs = omitted.beliefs.filter(row => row.depth !== null);
  assert.throws(() => check(problem, omitted), /读数后继未完整合并/);
  const hidden = structuredClone(certificate);
  hidden.beliefs[0].actions = hidden.beliefs[0].actions.filter(action => action.probe === 'read');
  assert.throws(() => check(problem, hidden), /遗漏共同合法的探针/);
  const wrongClass = structuredClone(certificate);
  wrongClass.beliefs[0].labels = ['yes'];
  assert.throws(() => check(problem, wrongClass), /信念标签/);
  problem.states[1].moves[1].seen = 'renamed';
  assert.throws(() => check(problem, certificate), /问题摘要/);
  const rebound = { ...certificate, problem: jsonDigest(problem) };
  assert.throws(() => check(problem, rebound), /读数分支未知/);

  const fixedProblem = branching();
  const fixed = verify(fixedProblem).certificate;
  const next = fixed.fixed.states.find(row => row.id === fixed.fixed.states[0].actions[0].to);
  next.actions[0].to = fixed.fixed.states.find(row => row.pending.length === 0).id;
  assert.throws(() => check(fixedProblem, fixed), /固定问序后继必须覆盖所有未决信念/);
});

test('a finite fixed-question closure exceeding the size budget reports refusal explicitly', () => {
  const removals = Array.from({ length: 13 }, (_, i) => 'resolve' + i);
  const worlds = [];
  const states = [state('done')];
  for (const [index, action] of removals.entries()) {
    for (const bit of ['0', '1']) {
      const id = `g${index}-${bit}`;
      const gated = id + '-gated';
      worlds.push(world(id, id, bit));
      states.push(state(id, move('gate', String(index), gated)));
      states.push(state(gated, ...removals.map(probe => probe === action
        ? move(probe, bit, 'done') : move(probe, 'pending', gated))));
    }
  }
  const problem = { probes: ['gate', ...removals], worlds, states };
  assert.throws(() => buildArena(problem), error => error.code === 'SBS_DIAGNOSE_BUDGET' && error.stage === 'fixed');
  const overlongCatalog = { ...problem, probes: Array.from({ length: 25 }, (_, i) => String(i)) };
  assert.throws(() => buildArena(overlongCatalog), error => error.code === 'SBS_DIAGNOSE_BUDGET' && error.stage === 'problem');
});

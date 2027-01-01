import assert from 'node:assert/strict';
import test from 'node:test';
import { loadBudgetEvidence } from '../experiments/assurance/evaluate.mjs';
import { historyMachine } from '../experiments/refinement/history.mjs';
import { analyzeRetention, retentionReport } from '../experiments/refinement/retention.mjs';

const report = retentionReport();
const { plan } = loadBudgetEvidence('history');

function replay(machine, start, trace) {
  let state = start;
  const evictions = [];
  for (const row of trace) {
    const out = machine.step(state, row.action, 'normal');
    assert.deepEqual(row, { from: state, action: row.action, to: out.state, exit: out.exit, evicted: out.evicted });
    evictions.push(out.evicted);
    state = out.state;
  }
  return evictions;
}

test('finite models supply earliest eviction traces for both relevant profiles', () => {
  assert.equal(report.plan, plan.seal);
  for (const [index, version] of report.versions.entries()) {
    const machine = historyMachine(plan.versions[index].ir);
    const { editing, navigation } = version.profiles;
    assert.deepEqual([editing.states, editing.transitions, navigation.transitions], [1275, 6375, 5100]);
    const expected = [...Array(49).fill(false), true];
    assert.equal(editing.initial.maximumSafeSteps, 49);
    assert.equal(editing.initial.firstPossibleEviction, 50);
    assert.deepEqual(replay(machine, machine.initial, editing.initial.shortestTrace), expected);
    assert(editing.initial.shortestTrace.every(({ action }) => action === 'edit'));
    if (index === 0) {
      assert.equal(navigation.initial.firstPossibleEviction, 50);
      assert.deepEqual(replay(machine, machine.initial, navigation.initial.shortestTrace), expected);
      assert(navigation.initial.shortestTrace.every(({ action }) => action === 'keys'));
    } else {
      assert.equal(navigation.initial.status, 'unbounded-in-model');
      assert.equal(navigation.initial.firstPossibleEviction, null);
      assert.equal(navigation.noReachableEviction, 1275);
      assert.deepEqual(navigation.distanceProjection.choices, [[]]);
      assert(navigation.horizons.every(row => row.guaranteed === 1275 && row.initialSafe));
      assert.deepEqual(navigation.wordPartition, { stabilizationHorizon: 0, stableClasses: 1 });
    }
    assert.deepEqual(editing.horizons.map(row => row.fixedWordClasses), [2, 211, 1226, 1275, 1275]);
    assert.deepEqual(editing.wordPartition, { stabilizationHorizon: 50, stableClasses: 1275 });
  }
});

test('all minimum-cost projections and a fixed-word cursor counterexample are exposed', () => {
  const { editing } = report.versions[2].profiles;
  assert.deepEqual(editing.horizons.map(row => row.guaranteed), [1274, 1065, 50, 0, 0]);
  assert.deepEqual(editing.horizons.map(row => row.projections.choices),
    [[['i']], [['i']], [['i'], ['canUndo']], [[]], [[]]]);
  assert(editing.horizons.every(row => row.projections.examined === 16));
  assert.deepEqual(editing.distanceProjection.choices, [['i']]);
  const insufficiency = editing.distanceProjection.counterexamples
    .find(({ fields }) => fields.join(',') === 'canUndo,canRedo');
  const machine = historyMachine(plan.versions[2].ir);
  assert.deepEqual(machine.observe(insufficiency.left.state), machine.observe(insufficiency.right.state));
  assert.notEqual(insufficiency.left.answer, insufficiency.right.answer);
  const witness = editing.wordCheck.counterexample;
  assert.deepEqual(witness.word, ['redo', 'edit']);
  assert.equal(witness.firstPossibleEviction, 2);
  assert.deepEqual(witness.left.state, { n: 49, i: 48 });
  assert.deepEqual(witness.right.state, { n: 50, i: 48 });
  assert.deepEqual(replay(machine, witness.left.state, witness.left.trace), [false, false]);
  assert.deepEqual(replay(machine, witness.right.state, witness.right.trace), [false, true]);
});

test('charging only edit is certified edge by edge and rejected on the old comparator', () => {
  const [old, ...newer] = report.versions.map(version => version.profiles.editing.editBudget);
  assert.equal(old.checkedEdges, 6375);
  assert.equal(old.proved, false);
  assert.equal(old.guaranteedEdits, null);
  assert.equal(old.firstViolation.edge.action, 'keys');
  assert.equal(old.firstViolation.badGrowth, true);
  assert.equal(old.evictionViolations, 1);
  for (const budget of newer) {
    assert.deepEqual(budget, { chargedAction: 'edit', initialLength: 1, capacity: 50, checkedEdges: 6375,
      growthViolations: 0, evictionViolations: 0, firstViolation: null, proved: true, guaranteedEdits: 49 });
  }
});

const limited = { format: 'sbs.retention/1', requirement: '保持最初槽位', forbid: 'evicted', environment: 'normal',
  horizons: [1], profiles: { editing: ['edit'] }, features: ['i', 'canUndo'] };
const start = { n: 1, i: 0 }, gap = { n: 2, i: 0 }, end = { n: 2, i: 1 };
const synthetic = {
  capacity: 2,
  states: [start, gap, end],
  initial: start,
  moves: [{ name: 'edit', action: 'edit' }],
  observe: ({ n, i }) => ({ canUndo: i > 0, canRedo: i + 1 < n }),
  step(state) {
    if (state.n === 1) return { state: gap, exit: 'ok', evicted: false };
    if (state.i === 0) return { state: end, exit: 'ok', evicted: false };
    return { state: end, exit: 'ok', evicted: true };
  },
};

test('a horizon shorter than the counterexample cannot certify closure', () => {
  const { editing } = analyzeRetention(synthetic, limited);
  assert.equal(editing.horizons[0].initialSafe, true);
  assert.equal(editing.initial.status, 'bounded');
  assert.equal(editing.initial.firstPossibleEviction, 3);
  assert.equal(editing.initial.maximumSafeSteps, 2);
  assert.deepEqual(editing.wordPartition, { stabilizationHorizon: 2, stableClasses: 3 });
  assert.deepEqual(editing.initial.shortestTrace.map(row => row.evicted), [false, false, true]);
  assert.deepEqual(editing.distanceProjection.choices, []);
  const closedInitial = { ...synthetic, step: state => state.n === 1
    ? { state, exit: 'blocked', evicted: false } : synthetic.step(state) };
  const closure = analyzeRetention(closedInitial, limited).editing;
  assert.equal(closure.initial.status, 'unbounded-in-model');
  assert.equal(closure.noReachableEviction, 1);
  assert.equal(closure.evictionEdges, 1);
  const large = analyzeRetention(synthetic, { ...limited, horizons: [Number.MAX_SAFE_INTEGER] }).editing;
  assert.equal(large.horizons[0].fixedWordClasses, 3);
  assert.equal(large.horizons[0].initialSafe, false);
});

test('the solver declines incomplete graphs and undeclared requirements', () => {
  assert.throws(() => analyzeRetention({ ...synthetic, states: [start, gap] }, limited), /细状态域不完整/);
  assert.throws(() => analyzeRetention({ ...synthetic, step: () => undefined }, limited), /未定义.*转移/);
  assert.throws(() => analyzeRetention({ ...synthetic, step: () => ({ state: start, exit: 'ok' }) }, limited),
    /未定义.*转移/);
  assert.throws(() => analyzeRetention({ ...synthetic, step: () => ({ state: { n: '1', i: 0 }, exit: 'ok',
    evicted: false }) }, limited), /未定义.*转移/);
  assert.throws(() => analyzeRetention(synthetic, { ...limited, maxEdits: 1 }), /未声明的顶层字段/);
  assert.throws(() => analyzeRetention(synthetic, { ...limited, environment: 'fail' }), /正常复制/);
  assert.throws(() => analyzeRetention(synthetic, { ...limited, profiles: { editing: ['reset'] } }), /未定义.*动作/);
});

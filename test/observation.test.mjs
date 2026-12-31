import assert from 'node:assert/strict';
import test from 'node:test';
import { collisions, distinguish, refusalHorizon } from '../src/observation/separate.mjs';
import { cover, positionalTokens } from '../src/observation/selection.mjs';
import { upperBounds } from '../src/observation/thresholds.mjs';
import { archive, raw, refs } from '../experiments/paint/observation/study.mjs';
import { typescript } from '../experiments/paint/discovery/source.mjs';
import { evaluatePixels, verifyPixels } from '../experiments/paint/observation/pixels.mjs';
import { localRules, assessFeather } from '../experiments/paint/observation/local.mjs';
import { plan, acquire } from '../experiments/paint/observation/active.mjs';
import { evaluateCapacity } from '../experiments/paint/observation/capacity.mjs';

const measured = raw(archive, refs[1]);
const { rows, capacity, feather } = measured.data;
test('the same observation can mix multiple future answers and pairs count once', () => {
  const xs = [1, 1, 2, 3].map((answer) => ({ now: 0, answer }));
  assert.deepEqual(collisions(xs, ['now'], ['answer']), {
    groups: 1,
    outcomes: 3,
    pairs: 6,
    split: 5,
    mixed: 1,
    witness: [0, 2],
  });
  assert.throws(() => collisions(xs, ['missing'], ['answer']), /missing/);
  assert.ok(distinguish(xs, [], ['now'], [], ['answer']).unresolved);
});

test('exhaustive pixel observations give four different quotient sizes', () => {
  const { comparison: c, minimal: m } = evaluatePixels(rows);
  assert.deepEqual(
    ['display', 'saved', 'one', 'two'].map((k) => m[k].entries),
    [8, 64, 216, 512],
  );
  assert.equal(c.displaySaved.split, 29952);
  assert.equal(c.editingSaved.split, 0);
  assert.equal(c.oneTwo.split, c.oneTwo.pairs);
  assert.deepEqual(m.saved.selected, ['brush', 'clear']);
  assert.deepEqual(m.two.selected, ['brush', 'clear', 'undoThenBrush']);
  for (const r of Object.values(m))
    assert.deepEqual(r.audit, { queries: 512, known: 512, wrong: 0, unknown: 0 });
});
test('a flattened file can preserve all displayed pixels while destroying future edits', () => {
  const r = rows.find((r) => r.p === 7 && r.m === 0);
  const flattened = { ...r, restoredClear: r.now };
  assert.equal(flattened.now, flattened.restored);
  assert.throws(() => verifyPixels([flattened]), /restoredClear/);
});
test('short histories fail to predict undo followed by a brush even after checking undo', () => {
  const [a, b] = rows;
  for (const key of ['info', 'now', 'clear', 'brush', 'undo', 'restored', 'restoredClear', 'restoredBrush'])
    assert.deepEqual(a[key], b[key]);
  assert.notEqual(a.undoThenBrush, b.undoThenBrush);
  const broken = rows.map((r) => ({ ...r, undoThenBrush: r.undo }));
  assert.throws(() => verifyPixels(broken), /undoThenBrush/);
});
test('local rule compression has a held out product test and fails on a changed output', () => {
  const stats = localRules(rows);
  assert.equal(stats.train, 8);
  assert.equal(stats.tests, 1008);
  assert.equal(stats.failed + stats.unknown, 0);
  const changed = rows.slice();
  changed[1] = { ...changed[1], clear: 1 };
  assert.equal(localRules(changed).failed, 1);
});
test('refusal is the stopping event and the useful capacity depends on the horizon', () => {
  const seq = [true, true, true, false];
  assert.equal(refusalHorizon(seq, 1).outcomes, 2);
  assert.equal(refusalHorizon(seq, 2).outcomes, 3);
  assert.equal(refusalHorizon(seq, 3).outcomes, 4);
  assert.throws(() => refusalHorizon(seq.slice(0, -1), 1));
  assert.throws(() => refusalHorizon([true, false, true, false], 1));
});
test('AST thresholds require an actual failing guard, translations disprove coordinate proxies', () => {
  const toy = 'const N=12;function f(x){if(x.length >= N) throw Error();if(x.length >= 7) return false;}';
  assert.deepEqual(
    upperBounds(typescript(), 'x.ts', toy).map((g) => g.limit),
    [12],
  );
  const r = evaluateCapacity(capacity, measured.hints);
  assert.equal(r.firstRefusal.strokes, 255);
  assert.equal(r.prior.after, 0);
  assert.equal(r.full.after, 7);
  assert.deepEqual(r.angle.initial, ['boundary', 'x', 'y']);
  assert.deepEqual(r.angle.selected, ['boundary']);
  assert.equal(r.angle.auditRaw.wrong, 10);
  assert.equal(r.angle.audit.wrong, 0);
});
test('feathering needs neighborhood samples, not only the center', () => {
  const stats = assessFeather(feather, 12);
  assert.deepEqual(
    stats.map((r) => r.radius),
    [0, 1, 2, 3],
  );
  assert.equal(stats[3].localErrors, 36220);
  assert.equal(stats[3].unknown, 20572);
  assert.equal(stats[3].formulaErrors, 0);
});
test('sampling respects equal budgets and excludes all stripe-equivalent grid masks', () => {
  assert.equal(positionalTokens(5, 9, 3).length, 84);
  assert.equal(positionalTokens(5, 9, 4).length, 126);
  assert.deepEqual(cover([0, 1, 2], [['a'], ['a', 'b'], ['c']], [], 2), [1, 2]);
  const schedules = plan(12, 3, [], 2);
  for (const { audit, strategies } of schedules) {
    assert.equal(audit.length, 249);
    for (const ids of Object.values(strategies)) {
      assert.equal(ids.length, 8);
      assert.ok(ids.every((n) => !audit.includes(n)));
      for (const m of [...ids, ...audit]) {
        assert.notEqual(m & 7, ((m >> 3) & 7) === ((m >> 6) & 7) ? (m >> 3) & 7 : -1);
        assert.ok([0, 3, 6].some((i) => ![0, 7].includes((m >> i) & 7)));
      }
    }
  }
  const { summary } = acquire(feather, 12, 3, 3, 2);
  assert.ok(summary.local[2].unknown < summary.random[2].unknown);
});

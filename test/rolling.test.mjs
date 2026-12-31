import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build, codec, walk } from '../src/versions/space.mjs';
import { advance } from '../src/versions/advance.mjs';
import { begin, patch, restore, simulate } from '../experiments/rolling/history.mjs';
import { changes, witnesses, assess } from '../experiments/rolling/judge.mjs';
import { cumulative } from '../experiments/rolling/score.mjs';

const c = codec({
  actions: ['flip', 'look', 'reset'],
  features: ['bit'],
  fields: ['bit', 'visible'],
  fixture: [],
});
const paths = ['011', '012', '001', '111', '200', '020'];
function rows(switched) {
  return paths.map((path) => {
    let bit = 0;
    const row = [0, 0];
    for (const a of path) {
      if (a === '0' && switched) bit = 1 - bit;
      if (a === '2') bit = 0;
      row.push(bit, a === '1' ? bit : 0);
    }
    return row;
  });
}
const initial = rows(false),
  target = rows(true),
  a = build(c, paths, initial),
  b = { ...build(c, paths, target), rows: target };
const pay = (ids) => ids.map((k) => target[k]);
const update = (seed, options = {}) => advance(c, paths, a, seed, pay, options);

test('new edges cause paid follow-up until every reachable prefix can run', () => {
  const limited = update([0]);
  assert.ok(limited.report.pending > 0);
  const { space, report } = update([0], { frontierLimit: 10, reviewLimit: 10 });
  assert.equal(walk(c, paths, space).pending, 0);
  assert.ok(report.batches.some((x) => x.kind === 'frontier'));
  assert.equal(report.paid, new Set(report.batches.flatMap((x) => x.ids)).size);
  assert.equal(report.added, 3);
  const delta = changes(c, a, b),
    score = assess(c, space, paths, b, delta);
  assert.equal(score.wrongPaths + score.unknownPaths + score.failedRules, 0);
  assert.equal(score.checkedFresh, delta.fresh.size);
  assert.ok(report.invalid['flip.bit']);
  assert.ok(report.invalid['look.visible']);
  assert.equal(a.edges.size, 3);
});
test('same input can require a second action-wide check without new states', () => {
  const old = b;
  const current = target.map((row, k) => {
    const v = row.slice();
    for (const [j, digit] of [...paths[k]].entries()) if (digit === '1') v[(j + 1) * 2 + 1] += 2;
    return v;
  });
  const { space, report } = advance(c, paths, old, [3], (ids) => ids.map((k) => current[k]), {
    reviewLimit: 10,
  });
  assert.equal(report.added, 0);
  assert.equal(report.batches[1].kind, 'recheck');
  assert.equal(report.altered, 2);
  assert.equal(space.edges.get('1:1').values[1], 3);
});
test('a silent update neither certifies inherited edges nor earns credit for late alarms', () => {
  const delayed = update([3]);
  assert.equal(delayed.report.altered, 0);
  const delta = changes(c, a, b);
  assert.ok(assess(c, delayed.space, paths, b, delta).wrongPaths > 0);
  const later = advance(c, paths, delayed.space, [0], pay);
  const results = witnesses(c, b, b, later.report);
  assert.deepEqual(results.valid, []);
  assert.ok(results.stale.includes('flip.bit'));
});
test('version patches restore prior rule tables and preserve observation dates', () => {
  const log = begin(a);
  const { space, report } = update([0], { frontierLimit: 10 });
  const ids = report.batches.flatMap((x) => x.ids);
  patch(log, 1, a, space, report, c.read(paths, ids, pay(ids)).edges);
  const now = restore(log, 1);
  assert.deepEqual(now.rules, space.rules);
  assert.deepEqual(now.edges, space.edges);
  assert.deepEqual(restore(log, 0).edges, a.edges);
  assert.equal(simulate(c, now, '01')[1].checked, 1);
  assert.equal(simulate(c, restore(log, 0), '0')[0].values[0], 0);
});
test('conflicting observations and duplicate charges must not be absorbed', () => {
  const damaged = structuredClone(initial);
  damaged[1][2] = 1;
  assert.throws(() => build(c, paths, damaged), /ambiguous/);
  assert.throws(() => update([2, 2]), /duplicate/);
});
test('a closed frontier can still contain out-of-date transitions', () => {
  const data = target.map((row, k) => {
    const v = row.slice();
    for (const [j, a] of [...paths[k]].entries()) if (a === '1') v[2 * j + 3] += 2;
    return v;
  });
  const current = { ...build(c, paths, data), rows: data };
  const small = advance(c, paths, b, [3], (ids) => ids.map((k) => data[k]), { frontierLimit: 10 });
  assert.equal(small.report.pending, 0);
  const score = assess(c, small.space, paths, current, changes(c, b, current));
  assert.equal(score.missingEdges, 0);
  assert.ok(score.wrongPaths > 0);
  assert.equal(score.wrongEdges, 1);
});
test('initial costs and a temporary lead do not imply lasting savings', () => {
  const g = { plan: { triples: [0, 1] } };
  const f = { refs: [1, 2, 3, 4], groups: { a: g, b: g }, paths: [0, 1, 2] };
  const ticks = [1, 2, 3].flatMap((t) =>
    [0, 1].map(() => ({
      t,
      methods: {
        sbs: { paths: t === 2 ? 4 : 1 },
        triples: { paths: 3 },
      },
    })),
  );
  const r = cumulative(f, ticks, 'triples', false);
  assert.equal(r.firstAhead, 1);
  assert.equal(r.stayedAheadFrom, 3);
  assert.equal(r.ours, 18);
  assert.equal(r.other, 22);
});

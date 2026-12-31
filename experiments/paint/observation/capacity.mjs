import assert from 'node:assert/strict';
import { refusalHorizon } from '../../../src/observation/separate.mjs';

// The candidate grammar pays one additional slot for one present truthy
// property. Its cost and expressiveness are assumptions, not extracted laws.
function test(rows, limit, key = null) {
  const misses = rows.filter((r) => r.edits + Number(key !== null && !!r.inputs[key]) < limit !== r.ok);
  return { total: rows.length, wrong: misses.length, first: misses[0] ?? null };
}
export function infer(rows, limit) {
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r.inputs)))].sort();
  const basic = rows.filter((r) => !r.x && !r.y);
  const train = rows.filter((r) => [0, 15, 45, 90].includes(r.angle) && (!r.x || !r.y));
  const audit = rows.filter((r) => !train.includes(r));
  const choose = (data) => keys.filter((k) => !test(data, limit, k).wrong);
  const initial = choose(basic.filter((r) => train.includes(r)));
  const selected = choose(train);
  return {
    initial,
    selected,
    train: train.length,
    raw: test(rows, limit),
    auditRaw: test(audit, limit),
    audit: selected.length === 1 ? test(audit, limit, selected[0]) : null,
    discarded: Object.fromEntries(
      initial.filter((k) => !selected.includes(k)).map((k) => [k, test(train, limit, k)]),
    ),
  };
}
export function evaluateCapacity(
  { steps, prior, full, original, redo, replace, replaced, afterReplace, afterReplaceView, rotation },
  hints,
) {
  const guards = hints.filter((g) => g.owner === 'combineMask');
  assert.equal(guards.length, 1);
  const guard = guards[0];
  assert.ok(steps.every((s, i) => s.view === 7 && s.strokes === i));
  assert.equal(steps.at(-1).edits, guard.limit);
  assert.deepEqual(prior.state.box, full.state.box);
  for (const p of [prior, full]) {
    assert.equal(p.state.view, 7);
    assert.equal(p.loaded.view, 7);
    assert.equal(p.state.edits, p.loaded.edits);
    assert.equal(p.loaded.undo, null);
  }
  assert.deepEqual(redo, full.state);
  assert.equal(prior.next.ok, true);
  assert.equal(prior.after, 0);
  assert.equal(full.next.ok, false);
  assert.equal(full.after, 7);
  assert.deepEqual(full.next, original);
  assert.ok(replace.ok && replaced.view === 7 && afterReplace.ok && afterReplaceView === 0);
  const horizons = Object.fromEntries(
    [1, 2, 4, 8, 16, 64, 255].map((h) => [
      h,
      refusalHorizon(
        steps.map((r) => r.ok),
        h,
      ),
    ]),
  );
  const combinations = new Set(rotation.map((r) => [r.angle, r.x, r.y, r.edits].join('/')));
  assert.equal(combinations.size, 96);
  assert.equal(rotation.length, 96);
  const angle = infer(rotation, guard.limit);
  return { guard, firstRefusal: steps.at(-1), prior, full, horizons, angle };
}

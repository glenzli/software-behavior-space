import assert from 'node:assert/strict';
import { collisions, distinguish } from '../../../src/observation/separate.mjs';

const display = ['now'];
const saved = ['restored', 'restoredClear', 'restoredBrush', 'canUndo'];
const editing = ['now', 'clear', 'brush'];
const one = [...editing, 'undo'];
const two = [...one, 'undoThenBrush'];
export const questions = { display, saved, editing, one, two };

// Independent oracle for opaque white or transparent stripes at integer boundaries.
export function expected({ p, m, h }) {
  const now = p & m;
  return {
    now,
    clear: p,
    brush: m,
    undo: p & h,
    redo: now,
    undoClear: now,
    undoBrush: now,
    undoThenBrush: h,
    restored: now,
    canUndo: false,
    restoredClear: p,
    restoredBrush: m,
  };
}
export function verifyPixels(rows) {
  for (const r of rows) {
    for (const [field, value] of Object.entries(expected(r)))
      assert.equal(r[field], value, [r.axis, r.p, r.m, r.h, field].join('/'));
  }
}
function witness(rows, pair, fields) {
  return (
    pair?.map((i) => Object.fromEntries(['p', 'm', 'h', ...fields].map((k) => [k, rows[i][k]]))) ?? null
  );
}
export function evaluatePixels(rows) {
  const byAxis = ['x', 'y'].map((axis) => rows.filter((r) => r.axis === axis));
  const [train, audit] = byAxis;
  assert.equal(rows.length, 1024);
  for (const set of byAxis) {
    assert.equal(set.length, 512);
    set.forEach(({ p, m, h }, n) => assert.deepEqual([p, m, h], [n >> 6, (n >> 3) & 7, n & 7]));
    verifyPixels(set);
  }
  const comparison = {};
  for (const [label, base, goal] of [
    ['infoDisplay', ['info'], display],
    ['displaySaved', display, saved],
    ['displayEditing', display, editing],
    ['editingSaved', editing, saved],
    ['editingOne', editing, one],
    ['oneTwo', one, two],
    ['twoAll', two, [...two, ...saved, 'redo', 'undoBrush', 'undoClear']],
  ]) {
    const counts = collisions(train, base, goal);
    assert.deepEqual(counts, collisions(audit, base, goal));
    comparison[label] = { ...counts, example: witness(train, counts.witness, [...base, ...goal]) };
  }
  const minimal = {};
  for (const [label, goal] of Object.entries(questions)) {
    const probes = label === 'two' ? two.slice(1) : one.slice(1);
    minimal[label] = distinguish(train, audit, display, probes, goal);
  }
  return { comparison, minimal };
}

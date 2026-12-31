import { test } from 'node:test';
import assert from 'node:assert/strict';
import { explore, follow } from '../src/graph.mjs';
import { signatures } from '../src/quotient.mjs';
import { minimumSets, learn, partition, predict } from '../src/refinement/learn.mjs';
import { lookup, compileTable, factor, checkFactors } from '../src/refinement/table.mjs';
import { bookmarks } from '../src/refinement/features.mjs';
import { indexCoverage, choosePaths, triplesIn } from '../src/refinement/greedy.mjs';
import { product } from '../src/refinement/product.mjs';
import { design, full } from '../experiments/paint/model.mjs';
import { loadPaint } from '../experiments/paint/load.mjs';
import { controlledIO } from '../experiments/paint/port.mjs';
import { observePath } from '../experiments/paint/refinement/selection.mjs';
import { normalRow, schedule } from '../experiments/paint/refinement/normal.mjs';
import { catalog } from '../experiments/paint/refinement/catalog.mjs';

const word = (s) => s.split(' ');
const row = (id, features, value) => ({ path: [id, 'finish'], state: null, features, value });

test('minimum hitting sets agree with brute force, including alternative and empty cases', () => {
  const symbols = ['a', 'b', 'c', 'd'];
  const subsets = Array.from({ length: 16 }, (_, i) => symbols.filter((_, j) => i & (1 << j)));
  for (const a of subsets)
    for (const b of subsets) {
      const clauses = [a, b, ['a', 'd'], ['b', 'c']];
      const valid = subsets.filter((s) => clauses.every((c) => s.some((k) => c.includes(k))));
      const best = Math.min(...valid.map((s) => s.length));
      assert.deepEqual(
        minimumSets(clauses)
          .map((s) => s.join(''))
          .sort(),
        valid
          .filter((s) => s.length === best)
          .map((s) => s.join(''))
          .sort(),
      );
    }
  assert.deepEqual(minimumSets([]), [[]]);
});

test('a new counterexample can replace a prior feature, never hide a contradiction', () => {
  const data = [row('a', { x: 0, y: 0 }, false), row('b', { x: 1, y: 1 }, true)];
  assert.equal(learn(data, ['x', 'y']).alternatives.length, 2);
  data.push(row('c', { x: 0, y: 1 }, true));
  const fit = learn(data, ['x', 'y']);
  assert.deepEqual(fit.selected, ['y']);
  assert.equal(partition(data, []).conflicts, 2);
  assert.equal(partition(data, fit.selected).conflicts, 0);
  const failed = learn(data, ['x']);
  assert.equal(failed.unresolved.length, 2);
  assert.deepEqual(failed.alternatives, []);
  assert.throws(() => compileTable(data, ['x']), /contradictory/);
  assert.equal(predict(data, [row('d', { x: 2 }, true)], ['x']).unknown, 1);
});

test('factorized output contracts cover unseen combinations and abstain on unseen values', () => {
  const rows = [
    row('a', { x: false, y: false }, { a: false, b: false }),
    row('b', { x: true, y: false }, { a: true, b: false }),
    row('c', { x: false, y: true }, { a: false, b: true }),
  ];
  const f = factor(rows, ['x', 'y']);
  assert.deepEqual(f.a.table.features, ['x']);
  assert.deepEqual(f.b.table.features, ['y']);
  assert.deepEqual(lookup(compileTable(rows, ['x', 'y']), { x: true, y: true }), { known: false });
  const test = [
    row('d', { x: true, y: true }, { a: true, b: true }),
    row('e', { x: 42, y: false }, { a: true, b: true }),
  ];
  assert.deepEqual(checkFactors(f, test), { queries: 2, known: 1, unknown: 1, wrong: 0 });
});

test('bookmarks distinguish a fresh branch from redo at equal stack height', () => {
  const features = (s) =>
    bookmarks(
      word(s),
      word(s).map(() => ({})),
      ['start', 'edit', 'undo', 'redo'],
      { push: 'edit', back: 'undo', forward: 'redo' },
      [],
      [-1, 1],
    );
  assert.equal(features('edit start undo redo')['same-revision@start'], true);
  assert.equal(features('edit start undo edit')['same-revision@start'], false);
  assert.equal(features('edit start undo')['revision(1)@start'], true);
  assert.equal(features('edit start edit')['revision(-1)@start'], true);
  assert.throws(() => features('edit undo edit redo'), /invalid reversible/);
});

test('saturated count uses prior occurrences, marking only the risky edge', () => {
  const { model, observation } = product(design('recovery'), full, {
    ok: [{ action: 'ok', threshold: 2 }],
  });
  const g = explore(model, 8);
  let node = g.root;
  for (let i = 0; i < 4; i++) {
    const start = node.edges.get('start');
    assert.deepEqual(start.output.guard, []);
    const ok = start.to.edges.get('ok');
    assert.deepEqual(ok.output.guard, [i >= 2]);
    node = ok.to;
    assert.equal(node.state.memory.ok, Math.min(2, i + 1));
  }
  const sig = signatures(g, observation);
  assert.equal(sig(g.root, 2), sig(follow(g.root, word('start ok')), 2));
  assert.notEqual(sig(g.root, 2), sig(follow(g.root, word('start ok start ok')), 2));
});

test('greedy coverage counts each token once and keeps the same budgets when prefixed', () => {
  const pool = [
    ['a', 'a', 'b'],
    ['c', 'd', 'e'],
    ['a', 'b', 'c'],
    ['d', 'e', 'z'],
  ];
  const idx = indexCoverage(pool, [['z']], (p) => p);
  assert.deepEqual(choosePaths(idx, [0, 1, 2, 3], 4, { stopAtZero: true }), { ids: [1, 0], gains: [3, 2] });
  assert.deepEqual(choosePaths(idx, [0, 1, 2, 3], 3, { prefix: [2] }), {
    ids: [2, 1, 0],
    gains: [3, 2, 0],
  });
});

test('completion schedule keeps longer original witnesses out of the holdout', () => {
  const p = schedule();
  const seen = new Set([...p.base, ...p.extra].map((p) => p.join(' ')));
  assert.equal(seen.size, 349);
  assert.equal(p.test.length, 5522);
  assert.ok(p.test.every((q) => q.length >= 7 && !seen.has(q.join(' '))));
  assert.equal(new Set(p.triples.flatMap(triplesIn)).size, 216);
});

test('offline controls score first hits once, with no lookahead', () => {
  const g = explore(design('recovery'), 5);
  const controls = catalog(g, {}, 0);
  const p = word('edit edit edit undo edit');
  const hits = controls.hits(p);
  assert.equal(new Set(hits).size, hits.length);
  const name = 'count/edit/1/0/edit/1';
  const id = controls.cases.findIndex((c) => c.names.includes(name));
  assert.ok(id >= 0);
  assert.equal(controls.hits(p.slice(0, 1)).includes(id), false);
  assert.equal(controls.hits(p.slice(0, 2)).includes(id), true);
  assert.equal(hits.filter((i) => i === id).length, 1);
});

test('real Paint distinguishes equal triple sets and equal saved layer names', async () => {
  const api = await loadPaint();
  await controlledIO(async (select) => {
    const paths = [
      word('edit edit undo start edit undo edit undo ok'),
      word('edit edit undo start undo edit edit undo ok'),
    ];
    assert.deepEqual(new Set(triplesIn(paths[0])), new Set(triplesIn(paths[1])));
    const rows = [];
    for (const path of paths) {
      const steps = await observePath(api, select, path);
      const logs = Object.fromEntries(steps.map((step, i) => [path.slice(0, i + 1).join(' '), step]));
      const r = normalRow(path, logs);
      rows.push(r);
      const last = logs[path.join(' ')];
      last.view.dirty = !last.view.dirty;
      last.file.layer = 'tampered';
      assert.deepEqual(normalRow(path, logs).features, r.features);
    }
    assert.deepEqual(rows[0].state, rows[1].state);
    assert.deepEqual(
      rows.map((r) => r.value.layer),
      ['B', 'B'],
    );
    assert.deepEqual(
      rows.map((r) => r.value.dirty),
      [false, true],
    );
    assert.deepEqual(
      rows.map((r) => r.features['same-revision@start']),
      [true, false],
    );
  });
  api.checkSources();
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { targets } from '../src/discovery/features.mjs';
import { fit, score } from '../src/discovery/rules.mjs';
import { frontier } from '../src/discovery/search.mjs';
import { archive, readData } from '../experiments/paint/discovery/storage.mjs';
import { inspect } from '../src/discovery/syntax.mjs';
import { typescript, commits, snapshot } from '../experiments/paint/discovery/source.mjs';
import { driver } from '../experiments/paint/discovery/driver.mjs';
import { panel, rowButton, question } from '../experiments/paint/discovery/queries.mjs';
import { check, decide, routing } from '../experiments/paint/intent/contract.mjs';
import { vocabulary } from '../experiments/paint/intent/evolution.mjs';
import { readManifest } from '../experiments/paint/discovery/persistence.mjs';

const version = (ref) => readData(archive, ref + '.json.gz');
const { findings, changes } = readData(archive, 'index.json.gz');

test('AST keeps a disabled expression, handler and source, excluding a comment', () => {
  const code =
    '// <button onClick={fiction}/>\nfunction Unit({x}){const y=x.n; return <button disabled={y < 1} onClick={()=>f()}>Run</button>}';
  const out = inspect(typescript(), 'Unit.tsx', code);
  assert.equal(out.sites.length, 1);
  assert.equal(out.sites[0].label, 'Run');
  assert.equal(out.sites[0].disabled, '{y < 1}');
  assert.equal(out.locals.find((l) => l.name === 'y').line, 2);
  assert.ok(out.reads.has('x.n'));
  assert.equal(out.comparisons[0].left, 'y');
  assert.match(out.instrumented, /__observe/);
});
test('keyed row facts include all ancestors, not siblings or the selected row', () => {
  const tree = {
    items: [
      {
        id: 'a',
        visible: false,
        locked: false,
        items: [
          { id: 'b', visible: true, locked: true, items: [{ id: 'c', visible: true, locked: false }] },
        ],
      },
      { id: 'd', visible: true, locked: false },
    ],
  };
  const map = targets(tree);
  assert.equal(map.get('c')['target.visible'], true);
  assert.equal(map.get('c')['ancestor.noneFalse.visible'], false);
  assert.equal(map.get('c')['ancestor.some.locked'], true);
  assert.equal(map.get('d')['ancestor.noneFalse.visible'], true);
  assert.equal(map.get('d')['ancestor.some.locked'], false);
});
test('feature choice ignores audit labels, unresolved training cannot silently pass', () => {
  const q = (n, v) => ({ path: ['a'], state: null, features: { n }, value: v });
  const tr = [q(1, true), q(2, false)];
  const f = fit(tr, [q(1, false), q(3, true)]),
    g = fit(tr, [q(1, true), q(3, false)]);
  assert.deepEqual(f.table, g.table);
  assert.equal(f.compact.wrong, 1);
  assert.equal(f.compact.unknown, 1);
  assert.equal(score(f.table, [{ features: {} }]).unknown, 1);
  const conflict = fit([...tr, q(1, false)], tr);
  assert.equal(conflict.table, null);
  assert.equal(conflict.compact.unknown, tr.length);
});
test('beam does not count repeated signatures as new samples', () => {
  const xs = ['a', 'a', 'b', 'c'].map((signature, i) => ({ signature, tokens: [signature], path: [i] }));
  assert.deepEqual(frontier(xs, 3), [[0], [2], [3]]);
  assert.equal(frontier(xs, 2).length, 2);
});
test('control availability is never copied into the feature vector', () => {
  const r = version('a506f02').rows[0];
  const q = question(r, panel, 'access'),
    e = question({ ...r, pre: { ...r.pre, enabled: [], disabled: [panel] } }, panel, 'access');
  assert.deepEqual(q.features, e.features);
  assert.notEqual(q.value, e.value);
  assert.ok(Object.keys(q.features).every((k) => !/Disabled$|\.can[A-Z]|\.disabled$/.test(k)));
});
test('hidden ancestor gives a genuine enabled no-op in the committed TSX and prevents forced execution', () => {
  const d = driver(snapshot(commits.at(-1)));
  const at = d.replay(['将所选图层编组', '隐藏/显示', 'layer-label#2']);
  assert.ok(at.observed.App.parentHidden);
  assert.equal(at.controls.get(panel).disabled, false);
  const after = d.step(at, panel);
  assert.ok(!after.observed.App.activeMaskEdit);
  assert.ok(!after.observed.App.layer.mask);
  const locked = d.replay(['解锁/锁定']);
  assert.throws(() => d.step(locked, panel), /unavailable/);
});
test('new source vocabulary separates an incompatible pair on the same training set', () => {
  const a = vocabulary(version('ddbf9b5'), version('06ae83d'));
  assert.ok(a.restricted.unresolved);
  assert.deepEqual(a.additions, ['App.parentHidden']);
  assert.equal(a.augmented.compact.correct, 141);
  assert.equal(a.full.compact.correct, 141);
  assert.deepEqual(changes[2].changed, {});
  assert.equal(changes[2].added.length, 6);
});
test('an extra row route can violate feedback without writing through the lock', () => {
  const v = version('worktree'),
    stats = decide(v),
    c = routing(v.matrix);
  assert.equal(stats.M1.failures, 0);
  assert.equal(stats.M2.failures, 15);
  assert.equal(stats.M3.failures, 0);
  assert.equal(c.disableBoth.readLost, 15);
  assert.equal(c.split.readLost, 0);
  const meta = v.matrix.find((r) => r.route === 'meta' && r.loaded);
  assert.equal(check({ ...meta, layerWrite: true }).M3, false);
  const ok = v.matrix.find((r) => r.route === 'panel' && !r.bits && !r.mask);
  assert.equal(check({ ...ok, layerWrite: false }).M1, false);
});
test('exploration and independent tests are kept apart, including the deeper tree', () => {
  const w = findings.at(-1),
    ext = w.acceptance.extension;
  assert.equal(ext.overlap, 0);
  assert.equal(ext.oldMatrix.correct, 1);
  assert.equal(ext.newMatrix.correct, 13);
  assert.equal(w.entry[rowButton].fit.alternatives, 40);
  assert.equal(w.entry[rowButton].fit.compact.wrong, 3);
  assert.equal(ext.final.compact.correct, 64);
  assert.equal(ext.deepEntered, 1);
  assert.deepEqual(ext.final.table.features, [
    'ancestor.noneFalse.visible',
    'ancestor.some.locked',
    'target.locked',
    'target.visible',
  ]);
  const v = version('worktree');
  assert.equal(new Set(v.deeper.map((r) => r.bits)).size, 64);
  assert.ok(v.deeper.every((r) => r.q.value === (r.bits === 0)));
});
test('persistence and undo are independent obligations with negative controls', () => {
  const v = version('a506f02');
  assert.equal(decide(v).F1.failures, 0);
  v.carry[0].manifest = 'different';
  assert.equal(decide(v).F1.failures, 1);
  assert.equal(decide(v).H1.failures, 0);
  v.carry[0].redo = 'different';
  assert.equal(decide(v).H1.failures, 1);
  assert.throws(() => readManifest(Buffer.from('PNT1\0\0\0\0extra')), /unobserved assets/);
});

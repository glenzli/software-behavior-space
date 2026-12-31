import { observe, delta } from './driver.mjs';
import { targets } from '../../../src/discovery/features.mjs';
import { panel, rowButton, family, question, samples } from './queries.mjs';
import { fit, score } from '../../../src/discovery/rules.mjs';
import assert from 'node:assert/strict';

function trial(d, path, id, mod) {
  const scene = d.replay(path);
  const pre = observe(scene, d.features);
  const target = pre.keys[id] ?? pre.selected;
  assert.ok(target);
  const offered = pre.enabled.includes(id);
  if (!offered) assert.ok(pre.disabled.includes(id), 'missing ' + id + ' at ' + path);
  const after = offered ? d.step(scene, id, mod) : scene;
  const post = observe(after, d.features);
  const change = delta(pre, post);
  const q = question({ path, pre, effects: { [id]: change } }, id, 'enter');
  return {
    path,
    id,
    offered,
    q,
    active: post.active,
    layerWrite: change.layers,
    loaded: !!after.observed.App.selection,
    object: pre.records[target],
  };
}
// A second acquisition pass around enabled keyed controls, independent of test answers.
// Require a fresh concrete replay for each extension. Keep failed as well as successful calls.
export function extend(d, v, name) {
  const seen = new Set(v.rows.filter((r) => r.train).map((r) => JSON.stringify(r.path)));
  const trials = [];
  let searched = 0;
  for (const row of v.rows) {
    if (!row.train || !row.pre.enabled.some((id) => family(id) === name)) continue;
    for (const op of row.pre.enabled) {
      const path = [...row.path, op],
        key = JSON.stringify(path);
      if (seen.has(key)) continue;
      seen.add(key);
      searched++;
      const at = d.replay(path);
      if (at.observed.App.activeMaskEdit) continue;
      for (const a of at.controls.values())
        if (a.label === name && !a.disabled) trials.push(trial(d, path, a.id));
    }
  }
  const cross = crossTargets(d, trials, name);
  return { searched, trials, cross };
}

// No knowledge of the names of the flags or the buttons that change them.
// One representative per boolean record, follow other keyed controls in its tree.
function crossTargets(d, trials, name) {
  const queue = [],
    extra = [],
    seen = new Set();
  let searched = 0;
  function offer(path, id, record) {
    const key = JSON.stringify(record);
    if (!record || seen.has(key)) return false;
    seen.add(key);
    queue.push({ path, id });
    return true;
  }
  for (const t of trials) offer(t.path, t.id, t.object);
  const seeds = queue.length;
  for (const { path, id } of queue) {
    const origin = d.replay(path);
    const target = origin.controls.get(id).target;
    for (const action of origin.controls.values()) {
      if (!action.target || action.disabled || action.label === name) continue;
      const next = [...path, action.id],
        at = d.replay(next);
      searched++;
      const entry = [...at.controls.values()].find(
        (a) => a.label === name && a.target === target && !a.disabled,
      );
      if (!entry || at.observed.App.activeMaskEdit) continue;
      const record = targets(at.observed.App.doc).get(target);
      if (offer(next, entry.id, record)) extra.push(trial(d, next, entry.id));
    }
  }
  return { seeds, searched, extra };
}

// Locked before scoring the last pass. Different topology and additional unrelated sibling.
export function deeper(d) {
  const cases = [];
  for (let bits = 0; bits < 64; bits++) {
    const path = [
      '新建像素图层',
      '图层属性',
      panel,
      '完成蒙版编辑',
      '将所选图层编组',
      '将所选图层编组',
      'layer-label#3',
    ];
    for (const [i, suffix] of ['#3', '#2', ''].entries()) {
      if (bits & (1 << (2 * i))) path.push('隐藏/显示' + suffix);
      if (bits & (2 << (2 * i))) path.push('解锁/锁定' + suffix);
    }
    const before = d.replay(path),
      { layer, location } = before.observed.App;
    assert.equal(location.parents.length, 2);
    assert.equal(before.controls.get(rowButton).target, layer.id);
    const flags = [layer, ...Array.from(location.parents).reverse()].flatMap((l) => [!l.visible, l.locked]);
    assert.equal(
      flags.reduce((n, b, i) => n + (Number(b) << i), 0),
      bits,
    );
    cases.push({ ...trial(d, path, rowButton), bits });
  }
  return cases;
}

// Independent, human specified acceptance matrix. Do not feed it into discovery.
export function matrix(d) {
  const initial = d.replay([]).controls;
  if (!initial.has('将所选图层编组')) return [];
  const drawer = initial.has('图层属性');
  const tests = [];
  for (const mask of [false, true])
    for (let bits = 0; bits < 16; bits++) {
      const path = [];
      if (mask) path.push(...(drawer ? ['图层属性'] : []), panel, '完成蒙版编辑');
      path.push('将所选图层编组', 'layer-label#2');
      for (const [i, op] of ['隐藏/显示#2', '解锁/锁定#2', '隐藏/显示', '解锁/锁定'].entries())
        if (bits & (1 << i)) path.push(op);
      const before = d.replay(path);
      const { layer, location, selection } = before.observed.App;
      const parent = location.parents[0];
      assert.equal(location.parents.length, 1);
      assert.equal(layer.kind, 'raster');
      assert.equal(!!layer.mask, mask);
      assert.ok(!selection);
      assert.equal(
        [!layer.visible, layer.locked, !parent.visible, parent.locked].reduce(
          (n, b, i) => n + (Number(b) << i),
          0,
        ),
        bits,
      );
      const open = before.controls.has(panel) ? path : [...path, '图层属性'];
      tests.push({ ...trial(d, open, panel), mask, bits, route: 'panel' });
      if (mask && before.controls.has(rowButton)) {
        assert.equal(before.controls.get(rowButton).target, layer.id);
        tests.push({ ...trial(d, path, rowButton), mask, bits, route: 'row' });
        tests.push({ ...trial(d, path, rowButton, { metaKey: true }), mask, bits, route: 'meta' });
      }
    }
  return tests;
}

export function evaluate(v) {
  const out = {};
  for (const route of ['panel', 'row', 'meta']) {
    const rows = v.matrix.filter((q) => q.route === route);
    if (!rows.length) continue;
    const enabled = rows.filter((q) => q.offered);
    const guard = route === 'meta' ? rows : rows.filter((q) => !q.bits);
    out[route] = {
      cases: rows.length,
      offered: enabled.length,
      unresponsive: enabled.filter((r) => !(route === 'meta' ? r.loaded : r.q.value)).length,
      required: guard.length,
      reached: guard.filter((r) => (route === 'meta' ? r.loaded : r.q.value)).length,
      blockedWrites: rows.filter((q) => q.bits && q.layerWrite).length,
      blockedEntry: rows.filter((q) => q.bits && q.active).length,
      blocked: rows.filter((q) => q.bits).length,
      created: rows.filter((q) => !q.bits && !q.mask && q.layerWrite && q.q.value).length,
      existingRewritten: rows.filter((q) => q.mask && q.layerWrite).length,
      disabledByWholeButton: rows.filter((q) => q.bits && q.loaded).length,
    };
  }
  if (v.extension) {
    const train = samples(v, rowButton, 'enter', true);
    const test = samples(v, rowButton, 'enter', false);
    const holdout = v.matrix.filter((t) => t.route === 'row' && t.offered).map((t) => t.q);
    const original = fit(train, test);
    const added = v.extension.trials.map((t) => t.q);
    const expanded = fit([...train, ...added], test);
    const cross = v.extension.cross,
      combined = [...train, ...added, ...cross.extra.map((t) => t.q)];
    const deeper = v.deeper.map((t) => t.q);
    const used = new Set(combined.map((q) => JSON.stringify(q.path)));
    assert.ok(deeper.every((q) => !used.has(JSON.stringify(q.path))));
    const final = fit(combined, deeper);
    out.extension = {
      searched: v.extension.searched,
      extra: added.length,
      failed: added.filter((q) => !q.value).length,
      expanded,
      oldMatrix: score(original.table, holdout),
      newMatrix: score(expanded.table, holdout),
      overlap: holdout.filter((q) => used.has(JSON.stringify(q.path))).length,
      seeds: cross.seeds,
      crossSearched: cross.searched,
      crossAdded: cross.extra.length,
      final,
      correctedMatrix: score(final.table, holdout),
      easy: score(final.table, test),
      deepBefore: score(original.table, deeper),
      deepAfter: score(expanded.table, deeper),
      deepOffered: v.deeper.filter((t) => t.offered).length,
      deepEntered: deeper.filter((t) => t.value).length,
    };
  }
  return out;
}

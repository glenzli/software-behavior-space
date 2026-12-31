import assert from 'node:assert/strict';
import { site, key } from './schedule.mjs';

export const fields = {
  start: ['busy', 'transport'],
  ok: ['layer', 'checked', 'style', 'dirty', 'identity', 'format'],
  afterUndo: ['dirty'],
  fail: ['dirtyPreserved'],
  flush: ['layer', 'checked', 'style', 'identity', 'storage'],
  race: ['completed', 'recovered', 'writes'],
};
const technical = new Set(['transport', 'format', 'storage', 'writes']);
export const kind = (field) => (technical.has(field) ? 'protocol' : 'product');
export const scope = (q, f) => q + '.' + f;

// The same vocabulary for all snapshots. Every feature can be calculated
// before executing the probe. No version IDs, traces or future labels enter.
export function describe(path) {
  const q = site(path);
  assert.ok(q);
  const history = path.slice(0, q === 'afterUndo' ? -2 : -1);
  const stack = [0];
  let cursor = 0,
    toggles = 0,
    style = false,
    start = null;
  const layer = () => (cursor % 2 ? 'B' : 'Base');
  for (const [i, a] of history.entries()) {
    if (a === 'edit') {
      stack.length = ++cursor;
      stack.push(i + 1);
    }
    if (a === 'undo') cursor--;
    if (a === 'redo') cursor++;
    if (a === 'toggle') toggles++;
    if (a === 'style') style = true;
    if (a === 'start') start = { revision: stack[cursor], toggles, style, layer: layer() };
    if (a === 'ok' || a === 'fail') start = null;
  }
  const features = {
    layer: layer(),
    checked: !!(toggles % 2),
    plan: toggles > 0,
    style,
    undo: cursor > 0,
    redo: cursor + 1 < stack.length,
  };
  if (q === 'ok' || q === 'afterUndo' || q === 'fail') {
    assert.ok(start);
    Object.assign(features, {
      'layer@start': start.layer,
      'checked@start': !!(start.toggles % 2),
      'plan@start': start.toggles > 0,
      'style@start': start.style,
      'same-revision@start': start.revision === stack[cursor],
      'revision(-1)@start': start.revision === stack[cursor - 1],
      'toggle-since-start': toggles !== start.toggles,
      'style-since-start': style !== start.style,
    });
  }
  return { q, k: key(path), path, features };
}

export function queriesFor(paths, index) {
  const selected = new Map();
  for (const p of paths)
    for (let i = 1; i <= p.length; i++) {
      const k = key(p.slice(0, i)),
        entry = index.get(k);
      if (entry) selected.set(k, entry);
    }
  return [...selected.values()];
}

export function observations(record, domain) {
  for (const { q, k } of domain) {
    const item = record.log[k];
    assert.ok(item, k);
    assert.deepEqual(Object.keys(item).sort(), fields[q].slice().sort());
  }
  return record.log;
}

import { digest } from '../blind/ledger.mjs';
import assert from 'node:assert/strict';

// Persist changed values once. An observed but identical edge moves its
// verification date without making its earlier observations disappear.
export function begin(space) {
  return {
    initial: { start: space.start, edges: [...space.edges.values()], rules: space.rules },
    patches: [],
  };
}
export function patch(log, t, before, space, report, seen) {
  const put = [],
    remove = [],
    rules = {};
  for (const [key, e] of space.edges) if (before.edges.get(key) !== e) put.push(e);
  for (const key of before.edges.keys()) if (!space.edges.has(key)) remove.push(key);
  for (const id of new Set([...Object.keys(before.rules), ...Object.keys(space.rules)])) {
    if (
      before.rules[id] !== space.rules[id] &&
      digest(before.rules[id] ?? null) !== digest(space.rules[id] ?? null)
    )
      rules[id] = space.rules[id] ?? null;
  }
  assert.equal(put.length, report.added + report.altered);
  assert.equal(remove.length, report.retired);
  log.patches.push({
    t,
    put,
    remove,
    rules,
    checked: [...seen.keys()],
    start: report.moved ? space.start : null,
    pending: report.pending,
    remember: space.remember,
  });
}
export function restore(log, until) {
  const { initial } = log;
  const edges = new Map(initial.edges.map((e) => [e.key, e])),
    rules = { ...initial.rules };
  const checked = new Map(initial.edges.map((e) => [e.key, 0])),
    changed = new Map(checked);
  let start = initial.start,
    pending = 0,
    remember = [];
  for (const p of log.patches) {
    if (p.t > until) break;
    if (p.start) start = p.start;
    pending = p.pending;
    remember = p.remember;
    for (const key of p.remove) {
      edges.delete(key);
      checked.delete(key);
      changed.delete(key);
    }
    for (const e of p.put) {
      edges.set(e.key, e);
      changed.set(e.key, p.t);
    }
    for (const key of p.checked) checked.set(key, p.t);
    for (const [id, r] of Object.entries(p.rules))
      if (r) rules[id] = r;
      else delete rules[id];
  }
  return { start, edges, rules, checked, changed, pending, remember };
}
export function simulate(c, model, path) {
  let current = c.state(model.start);
  const steps = [];
  for (const action of path) {
    const key = c.key(current, action),
      edge = model.edges.get(key);
    if (!edge) {
      steps.push({ key, unknown: true });
      break;
    }
    steps.push({
      key,
      action: edge.q,
      checked: model.checked.get(key),
      changed: model.changed.get(key),
      values: edge.values,
    });
    current = edge.to;
  }
  return steps;
}

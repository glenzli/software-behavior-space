import { fit } from '../blind/policies.mjs';
import { output } from '../../src/versions/transfer.mjs';
import { same } from '../../src/versions/space.mjs';

// Reference changes use the immediately preceding complete snapshot, not
// each policy's own partial memory. The judge runs only after capture.
export function truth(module, paths, rows, c) {
  const rules = fit(module, paths, rows);
  const graph = c.read(
    paths,
    paths.map((_, i) => i),
    rows,
  );
  return { ...graph, rules, rows };
}
export function changes(c, before, after) {
  const invalid = new Set(),
    unknown = new Set(),
    events = new Map(),
    fresh = new Set();
  let altered = 0,
    retired = 0;
  for (const key of before.edges.keys()) if (!after.edges.has(key)) retired++;
  for (const [key, e] of after.edges) {
    const prev = before.edges.get(key);
    if (!prev) fresh.add(key);
    else if (!same(prev.values, e.values)) altered++;
    else continue;
    const { features, after: post } = c.label(e);
    for (const f of c.spec.fields) {
      const id = e.q + '.' + f,
        rule = before.rules[id],
        p = output(rule, features);
      if (p.known && p.value === post[f]) continue;
      const cell = id + JSON.stringify(rule.features.map((name) => features[name]));
      if (!p.known) unknown.add(cell);
      else invalid.add(id);
      if (!events.has(key)) events.set(key, []);
      events.get(key).push({ id, cell, field: f, absent: !p.known });
    }
  }
  return { invalid: [...invalid].sort(), unknown, events, fresh, altered, retired };
}
export function witnesses(c, before, after, report) {
  const valid = [],
    stale = [];
  for (const [id, w] of Object.entries(report.invalid)) {
    const [q, f] = id.split('.');
    const key = c.key(w.pre, c.spec.actions.indexOf(q));
    const e = after.edges.get(key);
    const { features, after: post } = c.label(e);
    const p = output(before.rules[id], features);
    if (p.known && p.value !== post[f]) valid.push(id);
    else stale.push(id);
  }
  return { valid: valid.sort(), stale: stale.sort() };
}
export function assess(c, space, paths, after, delta) {
  const missed = new Set(),
    wrong = new Set(),
    failedCells = new Set();
  let missingEdges = 0,
    wrongEdges = 0,
    checkedFresh = 0;
  for (const [key, e] of after.edges) {
    const predicted = space.edges.get(key);
    if (!predicted) missingEdges++;
    else if (!same(predicted.values, e.values)) wrongEdges++;
    else if (delta.fresh.has(key)) checkedFresh++;
    const { features, after: post } = c.label(e);
    for (const f of c.spec.fields) {
      const id = e.q + '.' + f,
        p = output(space.rules[id], features);
      if (!p.known) missed.add(id);
      else if (p.value !== post[f]) wrong.add(id);
    }
    for (const event of delta.events.get(key) ?? []) {
      if (!event.absent) continue;
      const p = output(space.rules[event.id], features);
      if (!p.known || p.value !== post[event.field]) failedCells.add(event.cell);
    }
  }
  let unknownPaths = 0,
    wrongPaths = 0;
  const init = same(space.start, after.start);
  for (const [k, path] of paths.entries()) {
    if (!init) {
      wrongPaths++;
      continue;
    }
    const row = after.rows[k];
    let from = c.state(space.start);
    for (let j = 0; j < path.length; j++) {
      const edge = space.edges.get(c.key(from, path[j]));
      if (!edge) {
        unknownPaths++;
        break;
      }
      const actual = row.slice((j + 1) * c.width, (j + 2) * c.width);
      if (!same(edge.values, actual)) {
        wrongPaths++;
        break;
      }
      from = edge.to;
    }
  }
  return {
    checkedFresh,
    missingEdges,
    wrongEdges,
    unknownPaths,
    wrongPaths,
    failedCells: failedCells.size,
    wrongRules: [...wrong].sort(),
    unknownRules: [...missed].sort(),
    failedRules: new Set([...wrong, ...missed]).size,
  };
}

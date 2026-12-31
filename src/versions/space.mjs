import { train, output } from './transfer.mjs';

// Input alphabet is a string of single-digit action indices. A trace contains
// the initial frame followed by one complete frame per action.
export function codec(spec) {
  const { fields, fixture, features, actions } = spec;
  const names = fields.concat(fixture),
    width = names.length;
  const offsets = features.map((f) => names.indexOf(f));
  if (offsets.includes(-1) || actions.length > 10) throw Error('unsupported alphabet or state');
  const state = (row, start = 0) => offsets.map((i) => row[start + i]).join(',');
  const key = (s, a) => a + ':' + s;
  const edge = (row, j, path, k) => {
    const i = j * width,
      a = path[j],
      from = state(row, i);
    return {
      key: key(from, a),
      from,
      to: state(row, i + width),
      q: actions[a],
      values: row.slice(i + width, i + width * 2),
      k,
      step: j + 1,
    };
  };
  function read(paths, ids, rows) {
    if (!ids.length || ids.length !== rows.length) throw Error('incorrect batch length');
    const edges = new Map(),
      start = rows[0].slice(0, width);
    for (const [i, k] of ids.entries()) {
      const path = paths[k],
        row = rows[i];
      if (row.length !== width * (path.length + 1) || !same(start, row.slice(0, width)))
        throw Error('inconsistent initial frame');
      for (let j = 0; j < path.length; j++) {
        const e = edge(row, j, path, k),
          prior = edges.get(e.key);
        if (prior && !same(prior.values, e.values)) throw Error('ambiguous observed transition ' + e.key);
        if (!prior) edges.set(e.key, e);
      }
    }
    return { start, edges };
  }
  function label(e) {
    const v = e.from.split(',').map(Number);
    const pre = Object.fromEntries(features.map((f, i) => [f, v[i]]));
    const after = Object.fromEntries(fields.map((f, i) => [f, e.values[i]]));
    return { features: pre, after };
  }
  return { spec, width, key, state, read, label };
}
export const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

// Only materialized edges participate. Do not turn a prediction for an
// unseen state into training evidence. Re-fit the queries whose support changed.
export function fitEdges(c, edges, previous = null, affected = null) {
  const { fields, actions } = c.spec;
  const queries = Object.fromEntries(
    actions.filter((q) => !affected || affected.has(q)).map((q) => [q, fields]),
  );
  const data = [],
    labels = [];
  for (const e of edges.values()) {
    if (!queries[e.q]) continue;
    const { features, after } = c.label(e);
    data.push({ path: [e.q], q: e.q, k: data.length, features });
    labels.push(after);
  }
  const { rules, decisions } = train(data, labels, queries);
  const merged = { ...previous };
  for (const [id, d] of Object.entries(decisions)) {
    if (d === 'unresolved') throw Error('unresolved rule ' + id);
    if (d === 'untested') delete merged[id];
    else merged[id] = rules[id];
  }
  return merged;
}
export function build(c, paths, rows) {
  const graph = c.read(
    paths,
    paths.map((_, i) => i),
    rows,
  );
  return { ...graph, rules: fitEdges(c, graph.edges), pending: 0, remember: [] };
}

export function diagnose(c, rules, edges) {
  const invalid = {},
    unknown = {};
  for (const e of edges.values()) {
    const { features, after } = c.label(e);
    for (const f of c.spec.fields) {
      const id = e.q + '.' + f;
      const p = output(rules[id], features);
      if (p.known && p.value === after[f]) continue;
      const target = p.known ? invalid : unknown;
      target[id] ??= {
        k: e.k,
        step: e.step,
        pre: e.from,
        expected: p.known ? p.value : null,
        actual: after[f],
      };
    }
  }
  return { invalid, unknown };
}

// Walk only from the current initial state, stopping at the first unknown
// transition. A changed upstream edge can make a former action unreachable.
export function walk(c, paths, space) {
  const reached = new Map(),
    frontier = new Map();
  let pending = 0;
  const initial = c.state(space.start);
  for (const [k, path] of paths.entries()) {
    let from = initial;
    for (const action of path) {
      const key = c.key(from, action),
        edge = space.edges.get(key);
      if (!edge) {
        if (!frontier.has(key)) frontier.set(key, k);
        pending++;
        break;
      }
      if (!reached.has(key)) reached.set(key, k);
      from = edge.to;
    }
  }
  return { reached, frontier, pending };
}

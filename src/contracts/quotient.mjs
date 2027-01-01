// Reachable deterministic Mealy machines. State observations can be hidden
// independently of the values returned on action boundaries.
const key = JSON.stringify;
export function reachable(initial, expand) {
  const states = [],
    ids = new Map(),
    rows = [];
  function intern(state) {
    const name = key(state);
    if (!ids.has(name)) {
      ids.set(name, states.length);
      states.push(state);
    }
    return ids.get(name);
  }
  intern(initial);
  for (const state of states) {
    const { value, edges } = expand(state);
    const entries = Object.keys(edges)
      .sort()
      .map((op) => {
        const { to, out } = edges[op];
        return [op, { out, to: intern(to) }];
      });
    rows.push({ value, edges: Object.fromEntries(entries) });
  }
  return { states, rows, initial: 0 };
}
function classes(signatures) {
  const table = new Map();
  return signatures.map((signature) => {
    const s = key(signature);
    if (!table.has(s)) table.set(s, table.size);
    return table.get(s);
  });
}
const observe = (r, map) => [r.value, Object.entries(r.edges).map(([op, e]) => [op, e.out, map[e.to]])];

// The projection must preserve the current observation, legal action set,
// all outputs, and commute with every transition. No partition search here.
export function checkQuotient(source, { rows, map, initial }) {
  if (
    map.length !== source.rows.length ||
    map[source.initial] !== initial ||
    new Set(map).size !== rows.length
  )
    return false;
  const identity = rows.map((_, i) => i);
  return source.rows.every((row, i) => {
    const projected = rows[map[i]];
    return !!projected && key(observe(row, map)) === key(observe(projected, identity));
  });
}
export function quotient(m) {
  let map = classes(m.rows.map((r) => [r.value, Object.keys(r.edges)]));
  const sizes = [new Set(map).size];
  for (;;) {
    const next = classes(m.rows.map((row, i) => [map[i], observe(row, map)]));
    if (next.every((id, i) => map[i] === id)) break;
    map = next;
    sizes.push(new Set(map).size);
  }
  const rows = [];
  for (const [i, row] of m.rows.entries()) {
    if (rows[map[i]]) continue;
    const edges = Object.fromEntries(
      Object.entries(row.edges).map(([a, e]) => [a, { to: map[e.to], out: e.out }]),
    );
    rows[map[i]] = { value: row.value, edges };
  }
  const result = { initial: map[m.initial], rows, map, sizes };
  if (!checkQuotient(m, result)) throw Error('unstable projection');
  return result;
}
export const sameBehavior = (left, right) =>
  left.initial === right.initial && key(left.rows) === key(right.rows);

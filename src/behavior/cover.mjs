// A may abstraction retains every labelled edge of every representative.
// Extra edges may manufacture traces. Only absence of a bad trace transfers.
const key = JSON.stringify;
export function partition(values) {
  const ids = new Map();
  return values.map((x) => {
    const k = key(x);
    if (!ids.has(k)) ids.set(k, ids.size);
    return ids.get(k);
  });
}

export function union(machine, map) {
  const rows = Array.from({ length: new Set(map).size }, () => []);
  for (const [i, r] of machine.rows.entries()) {
    const block = rows[map[i]];
    for (const [op, { out, to }] of Object.entries(r.edges)) {
      const e = { op, out, to: map[to] };
      if (!block.some((prior) => key(prior) === key(e))) block.push(e);
    }
  }
  return { initial: map[machine.initial], map, rows };
}

// env is a finite monitor. null forbids a label; the other values are states.
function search(graph, env, bad) {
  const reached = [],
    seen = new Set(),
    queue = [];
  function add(i, q, path) {
    const pair = [i, q];
    if (seen.has(key(pair))) return;
    seen.add(key(pair));
    reached.push(pair);
    queue.push({ i, q, path });
  }
  add(graph.initial, env.initial, []);
  for (const { i, q, path } of queue)
    for (const e of graph.rows[i]) {
      const label = { op: e.op, out: e.out };
      const next = env.step(q, label);
      if (next === null) continue;
      const trail = [...path, { from: i, ...e }];
      if (bad(label)) return { trail, reached };
      add(e.to, next, trail);
    }
  return { trail: null, reached };
}

function matches(machine, map, i, e) {
  const actual = machine.rows[i].edges[e.op];
  return actual && map[actual.to] === e.to && key(actual.out) === key(e.out);
}

// Follow a candidate in reverse. If a block has both supporting and
// nonsupporting states, split it by the preimage of this labelled target.
export function refine(machine, view, env, bad) {
  let map = partition(machine.rows.map(view));
  const rounds = [];
  for (;;) {
    const graph = union(machine, map);
    const { trail, reached } = search(graph, env, bad);
    const attempt = { kind: 'overapprox', graph, trail, reached };
    rounds.push(attempt);
    if (!trail) return { kind: 'excluded', rounds };
    let i = machine.initial;
    for (const e of trail) {
      if (!matches(machine, map, i, e)) {
        i = null;
        break;
      }
      i = machine.rows[i].edges[e.op].to;
    }
    if (i !== null) return { kind: 'witness', word: trail.map((e) => e.op), rounds };
    for (const e of trail.toReversed()) {
      const next = partition(map.map((b, j) => [b, b === e.from && !!matches(machine, map, j, e)]));
      if (new Set(next).size > graph.rows.length) {
        attempt.split = e;
        map = next;
        break;
      }
    }
    if (!attempt.split) throw Error('infeasible candidate without a separating predecessor');
  }
}

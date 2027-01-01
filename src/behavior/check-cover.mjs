// Certificate checker independent of partitioning, witness search and
// refinement. Only the labelled language from the designated start is used.
import { isDeepStrictEqual as eq } from 'node:util';
const index = (i, n) => Number.isInteger(i) && i >= 0 && i < n;
export function covers(machine, graph) {
  if (!graph || !Array.isArray(graph.rows) || !Array.isArray(graph.map)) return false;
  const { map, rows, initial } = graph;
  if (
    !rows.length ||
    !index(initial, rows.length) ||
    map.length !== machine.rows.length ||
    map[machine.initial] !== initial ||
    new Set(map).size !== rows.length ||
    !map.every((i) => index(i, rows.length))
  )
    return false;
  if (!rows.every((es) => Array.isArray(es) && es.every((e) => e && index(e.to, rows.length))))
    return false;
  for (let i = 0; i < machine.rows.length; i++)
    for (const [a, step] of Object.entries(machine.rows[i].edges)) {
      if (
        !index(step.to, map.length) ||
        !rows[map[i]].some((e) => e.op === a && eq(e.out, step.out) && e.to === map[step.to])
      )
        return false;
    }
  return true;
}

export function checkResult(machine, env, bad, result) {
  if (
    !Array.isArray(result?.rounds) ||
    !result.rounds.length ||
    !result.rounds.every((r) => r && covers(machine, r.graph))
  )
    return false;
  for (const [j, { graph, trail, reached, split }] of result.rounds.entries()) {
    const final = j === result.rounds.length - 1;
    if (!trail) {
      if (
        trail !== null ||
        !final ||
        result.kind !== 'excluded' ||
        !Array.isArray(reached) ||
        !reached.every((p) => Array.isArray(p) && p.length === 2)
      )
        return false;
      // A closed superset of the product's reachable pairs suffices.
      const has = (b, q) => reached.some(([i, k]) => i === b && eq(q, k));
      if (!has(graph.initial, env.initial)) return false;
      for (const [b, q] of reached) {
        if (!index(b, graph.rows.length)) return false;
        for (const edge of graph.rows[b]) {
          const label = { op: edge.op, out: edge.out };
          const next = env.step(q, label);
          if (next !== null && (bad(label) || !has(edge.to, next))) return false;
        }
      }
      return true;
    }
    if (!Array.isArray(trail) || !trail.every((e) => e && typeof e.op === 'string')) return false;
    let block = graph.initial,
      q = env.initial,
      real = machine.initial;
    for (const { from, op, out, to } of trail) {
      const edge = { op, out, to };
      if (block !== from || !graph.rows[block].some((e) => eq(e, edge))) return false;
      q = env.step(q, { op, out });
      if (q === null) return false;
      block = to;
      const x = machine.rows[real]?.edges[op];
      real = x && eq(x.out, out) && graph.map[x.to] === block ? x.to : null;
    }
    if (!trail.length || !bad({ op: trail.at(-1).op, out: trail.at(-1).out })) return false;
    if (final)
      return (
        result.kind === 'witness' &&
        real !== null &&
        eq(
          result.word,
          trail.map((e) => e.op),
        )
      );
    if (real !== null || !trail.some((e) => eq(e, split))) return false;
    const next = result.rounds[j + 1].graph;
    if (next.rows.length !== graph.rows.length + 1) return false;
    const signature = new Map();
    for (const [i, b] of graph.map.entries()) {
      const x = machine.rows[i].edges[split.op];
      const yes = b === split.from && !!x && eq(x.out, split.out) && graph.map[x.to] === split.to;
      const pair = [b, yes],
        k = next.map[i];
      if (signature.has(k) && !eq(signature.get(k), pair)) return false;
      signature.set(k, pair);
    }
    if (new Set([...signature.values()].map((x) => JSON.stringify(x))).size !== next.rows.length)
      return false;
  }
  return false;
}

import { follow } from '../../src/graph.mjs';
import { separate } from '../../src/quotient.mjs';
import { current, dirty, flag, full, proposals } from './model.mjs';

function compact(n) {
  return { path: n.path, current: current(n.state), pending: n.state.pending, saved: n.state.saved };
}

// Each reachable source appears once at its shortest depth, so every admissible
// pre-completion group is present. Multiplicity does not change ambiguity.
function inspect(graph, key, suffix, value) {
  const groups = new Map();
  for (const n of graph.nodes) {
    if (n.path.length + suffix.length > graph.depth || n.state.pending === null) continue;
    if (suffix.includes('undo') && !n.state.cursor) continue;
    const group = JSON.stringify(key(n.state));
    if (!groups.has(group)) groups.set(group, new Map());
    const output = value(follow(n, suffix).state);
    if (!groups.get(group).has(output)) groups.get(group).set(output, n);
  }
  let ambiguous = 0,
    example = null,
    score = Infinity;
  for (const options of groups.values()) {
    if (options.size < 2) continue;
    ambiguous++;
    const [[a, x], [b, y]] = options;
    if (x.path.length + y.path.length < score) {
      score = x.path.length + y.path.length;
      example = { left: compact(x), right: compact(y), suffix, observed: [a, b] };
    }
  }
  return { groups: groups.size, ambiguous, example };
}

export function diagnose(graph) {
  const results = {};
  for (const [name, key] of Object.entries(proposals)) {
    results[name] = {
      file: inspect(graph, key, ['ok'], (s) => s.saved),
      dirty: inspect(graph, key, ['ok'], dirty),
      undoDirty: inspect(graph, key, ['ok', 'undo'], dirty),
    };
  }
  // Separately search *any* distinguishing suffix on a pair sharing the same current bit.
  const p = results.bit.undoDirty.example;
  if (p) {
    const x = follow(graph.root, p.left.path),
      y = follow(graph.root, p.right.path);
    const h = graph.depth - Math.max(x.path.length, y.path.length);
    results.bit.shortestForPair = { flag: separate(x, y, flag, h), full: separate(x, y, full, h) };
  }
  const first = graph.nodes.find((n) => n.edges.has('ok') && dirty(n.edges.get('ok').to.state));
  const direct = graph.nodes.find(
    (n) => n.edges.has('ok') && n.state.pending !== current(n.state) && n.state.draft !== null,
  );
  return {
    ...results,
    oldAlwaysCleanCounterexample: first ? [...first.path, 'ok'] : null,
    staleSuccessWithDraft: direct ? [...direct.path, 'ok'] : null,
  };
}

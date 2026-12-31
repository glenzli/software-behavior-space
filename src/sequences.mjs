// Ordered subsequence coverage (gaps and repeated symbols allowed).
// A product BFS with a k+1 state matcher finds one shortest trace per feasible tuple.
export function contains(path, tuple) {
  let i = 0;
  for (const a of path) if (a === tuple[i]) i++;
  return i === tuple.length;
}

function shortest(graph, tuple) {
  const queue = [{ node: graph.root, matched: 0, path: [] }];
  const visited = new Uint8Array(graph.nodes.length * tuple.length);
  visited[graph.root.id * tuple.length] = 1;
  for (const { node, matched, path } of queue) {
    for (const e of node.edges.values()) {
      const progress = matched + Number(e.action === tuple[matched]);
      if (progress === tuple.length) return [...path, e.action];
      if (path.length + 1 + tuple.length - progress > graph.depth) continue;
      const key = e.to.id * tuple.length + progress;
      if (visited[key]) continue;
      visited[key] = 1;
      queue.push({ node: e.to, matched: progress, path: [...path, e.action] });
    }
  }
  return null;
}

// Index the ordered k-subsequences in one pass over the selected paths. The order of
// candidate tuples and the shortest witnesses do not depend on this lookup strategy.
function indexPath(root, path, k, start = 0) {
  for (let i = start; i <= path.length - k; i++) {
    const a = path[i];
    if (!root.has(a)) root.set(a, new Map());
    if (k > 1) indexPath(root.get(a), path, k - 1, i + 1);
  }
}

function present(root, tuple) {
  for (const a of tuple) {
    root = root.get(a);
    if (!root) return false;
  }
  return true;
}

export function orderedCover(graph, k, existing = []) {
  if (!Number.isInteger(k) || k < 1 || k > graph.depth) throw new Error('invalid tuple length');
  const actions = new Set(graph.nodes.flatMap((n) => [...n.edges.keys()]));
  let tuples = [[]];
  for (let i = 0; i < k; i++) tuples = tuples.flatMap((t) => Array.from(actions, (a) => [...t, a]));
  const added = [];
  const baseline = new Map(),
    supplement = new Map();
  for (const path of existing) indexPath(baseline, path, k);
  let feasible = 0,
    already = 0;
  for (const t of tuples) {
    if (present(baseline, t)) {
      feasible++;
      already++;
      continue;
    }
    if (present(supplement, t)) {
      feasible++;
      continue;
    }
    const path = shortest(graph, t);
    if (path) {
      feasible++;
      added.push(path);
      indexPath(supplement, path, k);
    }
  }
  return { feasible, already, added };
}

// Deterministic partial Fisher-Yates. Last path may be truncated to match the budget exactly.
export function sampleActions(paths, budget, seed) {
  let s = seed >>> 0;
  if (!s) throw new Error('nonzero seed required');
  const pool = paths.slice(),
    result = [];
  for (let i = 0; budget > 0; i++) {
    if (i === pool.length) throw new Error('budget exceeds population');
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    const j = i + Math.floor(((s >>> 0) / 4294967296) * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
    const path = pool[i].length <= budget ? pool[i] : pool[i].slice(0, budget);
    result.push(path);
    budget -= path.length;
  }
  return result;
}

// Equivalence over all common continuations through h steps.
// Each horizon has its own intern table. Equality is structural, not a hash heuristic.
export function signatures(graph, observation) {
  const tables = Array.from({ length: graph.depth + 1 }, () => new Map());
  const memo = graph.nodes.map(() => []);
  function id(node, h) {
    if (h < 0 || h + node.path.length > graph.depth) throw new RangeError('outside exploration bound');
    const row = memo[node.id];
    if (row[h] !== undefined) return row[h];
    const successors =
      h === 0
        ? []
        : [...node.edges.keys()].sort().map((a) => {
            const e = node.edges.get(a);
            return [a, observation.output(e), id(e.to, h - 1)];
          });
    const signature = JSON.stringify([observation.state(node.state), successors]);
    const table = tables[h];
    if (!table.has(signature)) table.set(signature, table.size);
    row[h] = table.get(signature);
    return row[h];
  }
  return id;
}

// An earlier representative may replace a later occurrence only through the latter's horizon.
// Replaying maximal retained paths also exercises all their prefixes.
export function plan(graph, observation = null) {
  const id = observation && signatures(graph, observation);
  const expanded = new Set();
  const covered = Array.from({ length: graph.depth + 1 }, () => new Set());
  const queue = [{ node: graph.root, path: [] }];
  const paths = [];
  let edges = 0;
  for (const { node, path } of queue) {
    const h = graph.depth - path.length;
    if (!h || !node.edges.size || (id ? covered[h].has(id(node, h)) : expanded.has(node))) {
      paths.push(path);
      continue;
    }
    expanded.add(node);
    if (id) {
      for (let k = 1; k <= h; k++) covered[k].add(id(node, k));
    }
    for (const e of node.edges.values()) {
      queue.push({ node: e.to, path: [...path, e.action] });
      edges++;
    }
  }
  // Every reachable state has a representative with sufficient remaining depth.
  for (const n of graph.nodes) {
    const h = graph.depth - n.path.length;
    if (h && n.edges.size && !(id ? covered[h].has(id(n, h)) : expanded.has(n))) {
      throw new Error('missing representative: ' + n.key);
    }
  }
  return { paths, expanded: expanded.size, edges };
}

export function allPaths(graph) {
  const paths = [];
  function walk(node, path) {
    if (path.length === graph.depth || !node.edges.size) paths.push(path);
    else for (const e of node.edges.values()) walk(e.to, [...path, e.action]);
  }
  walk(graph.root, []);
  return paths;
}

// BFS on pairs yields a shortest distinguishing suffix, also for unequal enabled sets.
export function separate(left, right, observation, horizon) {
  const queue = [[left, right, [], 'state']];
  const seen = new Set();
  for (const [x, y, suffix, kind] of queue) {
    if (kind !== 'state') return { suffix, kind, left: x, right: y };
    const pair = x.id + '/' + y.id;
    if (seen.has(pair)) continue;
    seen.add(pair);
    const a = observation.state(x.state),
      b = observation.state(y.state);
    if (JSON.stringify(a) !== JSON.stringify(b)) return { suffix, kind, left: a, right: b };
    if (suffix.length === horizon) continue;
    for (const action of new Set([...x.edges.keys(), ...y.edges.keys()])) {
      const p = x.edges.get(action),
        q = y.edges.get(action);
      const next = [...suffix, action];
      if (!p || !q) queue.push([!!p, !!q, next, 'enabled']);
      else {
        const u = observation.output(p),
          v = observation.output(q);
        if (JSON.stringify(u) !== JSON.stringify(v)) queue.push([u, v, next, 'output']);
        else queue.push([p.to, q.to, next, 'state']);
      }
    }
  }
  return null;
}

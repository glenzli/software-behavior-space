// Finite deterministic transition systems. Values and observations are canonical JSON data.
// A rule is a pure function of the complete state. An edit to a rule must replace its identity.
export function explore(model, depth, prior = null) {
  if (!Number.isInteger(depth) || depth < 1) throw new RangeError('positive depth required');
  const states = new Map();
  const nodes = [];
  const work = { evaluated: 0, reused: 0, replaced: 0, added: 0, removed: 0 };
  function intern(state, path) {
    const key = JSON.stringify(state);
    if (!states.has(key)) {
      const node = { id: nodes.length, key, state, path, edges: new Map() };
      nodes.push(node);
      states.set(key, node);
    }
    return states.get(key);
  }
  const root = intern(model.initial, []);
  // BFS ensures the first path is shortest even through cycles. Guards run every time.
  for (const node of nodes) {
    if (node.path.length === depth) continue;
    const old = prior?.states.get(node.key);
    for (const action of model.enabled(node.state)) {
      if (node.edges.has(action)) throw new Error('duplicate action: ' + action);
      const rule = model.rules[action];
      if (typeof rule !== 'function') throw new Error('missing rule: ' + action);
      const cached = old?.edges.get(action);
      const reuse = cached?.rule === rule;
      if (reuse) work.reused++;
      else {
        work.evaluated++;
        if (cached) work.replaced++;
        else work.added++;
      }
      const { state, output } = reuse
        ? { state: cached.to.state, output: cached.output }
        : rule(node.state);
      const to = intern(state, [...node.path, action]);
      node.edges.set(action, { action, to, output, rule });
    }
  }
  if (prior) work.removed = prior.edges - work.reused - work.replaced;
  return { model, depth, root, states, nodes, work, edges: work.evaluated + work.reused };
}

export function graphRecords(graph) {
  return graph.nodes.map((n) => [
    n.key,
    n.path,
    [...n.edges.values()].map((e) => [e.action, e.output, e.to.id]),
  ]);
}

export function follow(root, path) {
  let node = root;
  for (const action of path) {
    const edge = node.edges.get(action);
    if (!edge) throw new Error('illegal or out of budget: ' + path.join(' '));
    node = edge.to;
  }
  return node;
}

// Count all occurrences, including loops and merged histories, without unrolling their tree.
export function census(graph, completionAction) {
  const widths = [];
  let frontier = new Map([[graph.root, 1]]);
  for (let i = 0; i < graph.depth; i++) {
    const next = new Map();
    let width = 0,
      completions = 0;
    for (const [node, count] of frontier) {
      for (const e of node.edges.values()) {
        next.set(e.to, (next.get(e.to) ?? 0) + count);
        width += count;
        if (e.action === completionAction) completions += count;
      }
    }
    if (!Number.isSafeInteger(width)) throw new Error('unsafe count');
    widths.push({ width, distinct: next.size, completions });
    frontier = next;
  }
  return {
    states: graph.nodes.length,
    edges: graph.edges,
    widths,
    prefixes: widths.reduce((a, w) => a + w.width, 0),
    completions: widths.reduce((a, w) => a + w.completions, 0),
  };
}

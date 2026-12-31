import { signatures, separate } from './quotient.mjs';

// Compare only states present in both designs at an identical horizon.
// Newly admitted aliases of old states are handled separately by testing a proposed key.
export function partitionDrift(before, after, observation) {
  const oldId = signatures(before, observation),
    newId = signatures(after, observation);
  const depth = Math.min(before.depth, after.depth);
  const buckets = new Map();
  for (const n of before.nodes) {
    const m = after.states.get(n.key);
    if (!m) continue;
    const h = depth - Math.max(n.path.length, m.path.length);
    if (h < 1) continue;
    const key = h + '/' + oldId(n, h);
    if (!buckets.has(key)) buckets.set(key, { h, parts: new Map(), size: 0 });
    const group = buckets.get(key);
    group.size++;
    group.parts.set(newId(m, h), m);
  }
  let splits = 0,
    comparable = 0,
    witness = null;
  for (const { h, parts, size } of buckets.values()) {
    if (size > 1) comparable++;
    if (parts.size < 2) continue;
    splits++;
    if (!witness) {
      const [x, y] = parts.values();
      witness = { historyA: x.path, historyB: y.path, horizon: h, ...separate(x, y, observation, h) };
    }
  }
  return { comparable, splits, witness };
}

// A pass belongs to the exact input prefix and its complete transcript, never a model class.
// The evidence context is the environment/implementation/test identity, not the design name.
export function passedPrefixes(graph, passed, obs, identity) {
  const root = new Map();
  for (const path of passed) {
    let node = graph.root,
      trie = root;
    for (const a of path) {
      const edge = node.edges.get(a);
      if (!edge) throw new Error('cannot certify an illegal trace');
      if (!trie.has(a))
        trie.set(a, {
          next: new Map(),
          step: JSON.stringify([obs.output(edge), obs.state(edge.to.state)]),
        });
      trie = trie.get(a).next;
      node = edge.to;
    }
  }
  return { identity, root, initial: JSON.stringify(obs.state(graph.root.state)) };
}

export function selectReruns(graph, paths, obs, identity, prior) {
  if (identity !== prior.identity || JSON.stringify(obs.state(graph.root.state)) !== prior.initial)
    return { reuse: [], run: paths };
  const reuse = [],
    run = [];
  // Each shared trace prefix is rechecked only once in this call. Stop at the first gap.
  const checked = new Map();
  function matches(path) {
    let node = graph.root,
      trie = prior.root;
    for (const a of path) {
      const entry = trie.get(a);
      if (!entry) return false;
      const edge = node.edges.get(a);
      if (!edge) return false;
      if (!checked.has(entry))
        checked.set(entry, entry.step === JSON.stringify([obs.output(edge), obs.state(edge.to.state)]));
      if (!checked.get(entry)) return false;
      trie = entry.next;
      node = edge.to;
    }
    return true;
  }
  for (const path of paths) (matches(path) ? reuse : run).push(path);
  return { reuse, run };
}

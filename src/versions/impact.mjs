/** Checkpoint values are immutable, individually encoded strings. */
export function difference(before, after) {
  return Object.fromEntries(Object.entries(after).filter(([key, value]) => before[key] !== value));
}
export function carry(before, patch) {
  const next = { ...before };
  for (const [field, value] of Object.entries(patch)) if (Object.hasOwn(before, field)) next[field] = value;
  return next;
}

export function support(edge, previous, current) {
  const deps = new Set([...edge.calls, ...Object.keys(edge.patch)]);
  for (const name of deps) {
    for (const index of [previous.index, current.index]) {
      for (const ref of index[name]?.refs ?? []) deps.add(ref);
    }
  }
  return [...deps].sort();
}
const owner = (key) => key.split('.')[0];
export function explain(policy, edge, previous, current, oldBefore, before, upstream) {
  if (!edge || policy === 'full') return { cause: edge ? 'full' : 'initial', keys: [] };
  const deps = support(edge, previous, current);
  const owners = new Set(deps.map(owner));
  if (policy === 'files') {
    const dirty = [...owners].filter((o) => previous.files[o] !== current.files[o]);
    if (dirty.length) return { cause: 'file', keys: dirty };
  } else {
    const dirty = deps.filter((key) => previous.index[key]?.hash !== current.index[key]?.hash);
    if (dirty.length) return { cause: 'code', keys: dirty };
  }
  if (policy === 'direct') return null;
  if (policy === 'suffix' || policy === 'files') return upstream ? { cause: 'suffix', keys: [] } : null;
  const inputs =
    policy === 'component'
      ? [...new Set([...previous.fields, ...current.fields])].filter((key) => owners.has(owner(key)))
      : deps;
  const changed = inputs.filter((key) => oldBefore[key] !== before[key]);
  return changed.length ? { cause: 'input', keys: changed } : null;
}

export function measurement(before, { after, calls, reply, events }) {
  return { patch: difference(before, after), calls, reply, events };
}

// Only pay() has access to new observations. Parents are settled before
// querying their children. Keep the original check date on inherited edges.
export async function update({ policy, nodes, old, catalog, initial, version, pay }) {
  if (!['full', 'files', 'suffix', 'direct', 'component', 'slice'].includes(policy))
    throw Error('unknown policy');
  const frontier = [[0]],
    states = [initial],
    edges = [null],
    reasons = [null];
  for (let i = 1; i < nodes.length; i++) {
    const { parent, depth } = nodes[i];
    if (parent >= i || depth !== nodes[parent].depth + 1) throw Error('invalid history');
    (frontier[depth] ??= []).push(i);
  }
  for (const level of frontier.slice(1)) {
    const jobs = [];
    for (const id of level) {
      const { parent, op } = nodes[id];
      const before = states[parent],
        edge = old?.edges[id];
      const why = explain(
        policy,
        edge,
        old?.catalog,
        catalog,
        old?.states[parent],
        before,
        reasons[parent],
      );
      reasons[id] = why;
      if (why) jobs.push({ id, op, before });
      else {
        edges[id] = edge;
        states[id] = carry(before, edge.patch);
      }
    }
    if (!jobs.length) continue;
    const results = await pay(jobs);
    if (results.length !== jobs.length) throw Error('missing evidence');
    for (const [i, { id, before }] of jobs.entries()) {
      const observation = results[i];
      edges[id] = { ...observation, checked: version };
      states[id] = carry(before, observation.patch);
    }
  }
  return { catalog, states, edges, reasons };
}

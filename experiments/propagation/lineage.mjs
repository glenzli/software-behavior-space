import { nodes } from './online.mjs';
import { validity } from './score.mjs';

// Edges are time-ordered. For every changed candidate input, trace its
// nearest write on either version of the same history. 0 means initial state.
// This gives reasons to check, not a counterfactual proof of necessity.
export function parents(id, old, model) {
  const why = model.reasons[id];
  if (why?.cause !== 'input') return [];
  const writers = new Map();
  for (const key of why.keys) {
    let writer = nodes[id].parent;
    while (
      writer &&
      !Object.hasOwn(old.edges[writer].patch, key) &&
      !Object.hasOwn(model.edges[writer].patch, key)
    )
      writer = nodes[writer].parent;
    if (!writers.has(writer)) writers.set(writer, []);
    writers.get(writer).push(key);
  }
  return [...writers].map(([writer, fields]) => ({ writer, fields }));
}

export function flow(prior, current) {
  const model = current.models.slice,
    old = prior.models.slice;
  const changed = Object.keys(model.catalog.files).filter(
    (owner) => model.catalog.files[owner] !== old.catalog.files[owner],
  );
  const matrix = {},
    summary = { cross: 0, unchanged: 0, visible: 0, depth: 0, propagated: 0, business: 0 };
  const ranks = [0];
  for (let id = 1; id < nodes.length; id++) {
    const why = model.reasons[id];
    ranks[id] = 0;
    if (why?.cause !== 'input') continue;
    const reads = parents(id, old, model);
    ranks[id] = 1 + Math.max(...reads.map((r) => ranks[r.writer]));
    const result = validity(prior, current, id);
    if (!result.invalid) continue;
    const entry = nodes[id].op[0];
    const owners = [...new Set(why.keys.map((k) => k[0]))].sort();
    const key = owners.join('+') + '→' + entry;
    matrix[key] = (matrix[key] ?? 0) + 1;
    summary.propagated++;
    if (result.visible) summary.business++;
    if (owners.some((owner) => owner !== entry)) summary.cross++;
    if (!changed.includes(entry)) {
      summary.unchanged++;
      if (result.visible) summary.visible++;
    }
    summary.depth = Math.max(ranks[id], summary.depth);
  }
  return { ...summary, matrix };
}

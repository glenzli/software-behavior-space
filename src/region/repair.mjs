import { supportsDistance } from './solve.mjs';

function prune(state, seeds) {
  const { model, terminal, distance, predecessors, touched, work } = state;
  const queue = [...seeds];
  const waiting = new Set(seeds);
  const expired = new Set();
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head];
    waiting.delete(index);
    const level = distance[index];
    if (level === 0) continue;

    touched.add(index);
    work.rowsScanned++;
    const supported = model.rows[index].edges.some(edge => {
      work.edgeReads++;
      return supportsDistance(edge, distance, level, terminal);
    });
    if (supported) continue;
    distance[index] = 0;
    expired.add(index);
    // Old shortest support always goes to a vertex with a strictly lower label.
    // A cycle therefore cannot keep an unsupported finite label alive.
    for (const parent of predecessors()[index]) {
      work.edgeReads++;
      if (distance[parent] !== level + 1 || waiting.has(parent)) continue;
      waiting.add(parent);
      queue.push(parent);
    }
  }
  return expired;
}

function reflow(state, seeds, expired) {
  const { model, terminal, distance, predecessors, touched, work } = state;
  const count = model.rows.length;
  const buckets = new Array(count + 1);
  const changed = new Set(expired);
  let firstBucket = count + 1;
  let lastBucket = 0;
  function relax(index, level) {
    // A shortest terminal path can have at most one visit to each vertex.
    if (level > count || (distance[index] > 0 && distance[index] <= level)) return;
    distance[index] = level;
    changed.add(index);
    (buckets[level] ??= []).push(index);
    firstBucket = Math.min(firstBucket, level);
    lastBucket = Math.max(lastBucket, level);
  }

  for (const index of new Set([...seeds, ...expired])) {
    touched.add(index);
    work.rowsScanned++;
    let best = Infinity;
    for (const edge of model.rows[index].edges) {
      work.edgeReads++;
      if (edge.kind === terminal) { best = 1; break; }
      if (edge.kind === 'pass' && distance[edge.to] > 0) best = Math.min(best, distance[edge.to] + 1);
    }
    relax(index, best);
  }
  for (let level = firstBucket; level <= lastBucket; level++) {
    for (const index of buckets[level] ?? []) {
      if (distance[index] !== level) continue;
      touched.add(index);
      work.propagated++;
      for (const parent of predecessors()[index]) {
        work.edgeReads++;
        relax(parent, level + 1);
      }
    }
  }
  return changed;
}

function reselect(state, first, before, pending, seeds, orderChanged) {
  const { model, terminal, distance, predecessors, touched, work } = state;
  const rows = new Set(seeds);
  for (const index of pending) {
    const oldLevel = before[index];
    const newLevel = distance[index];
    if (oldLevel === newLevel) continue;
    rows.add(index);
    for (const parent of predecessors()[index]) {
      work.edgeReads++;
      if ((oldLevel > 0 && distance[parent] === oldLevel + 1)
        || (newLevel > 0 && distance[parent] === newLevel + 1)) rows.add(parent);
    }
  }
  if (orderChanged) {
    for (const [index, level] of distance.entries()) if (level > 0) rows.add(index);
  }
  for (const index of rows) {
    touched.add(index);
    work.firstRechecked++;
    const level = distance[index];
    first[index] = level === 0 ? null : model.rows[index].edges.find(edge => {
      work.edgeReads++;
      return supportsDistance(edge, distance, level, terminal);
    })?.action ?? null;
  }
}

export function repairLabels(model, { terminal, previous, alignment, seeds, orderChanged, predecessors }) {
  const before = Int32Array.from(alignment, index => previous?.distance[index] ?? 0);
  const distance = before.slice();
  const first = alignment.map(index => previous?.first[index] ?? null);
  const work = { mode: previous ? seeds.size || orderChanged ? 'repair' : 'reuse' : 'cold', seeds: seeds.size,
    invalidated: 0, propagated: 0, rowsScanned: 0, edgeReads: 0, firstRechecked: 0, changed: 0, reused: 0 };
  const touched = new Set();
  const state = { model, terminal, distance, predecessors, touched, work };
  const expired = prune(state, seeds);
  work.invalidated = expired.size;
  const pending = seeds.size ? reflow(state, seeds, expired) : expired;
  reselect(state, first, before, pending, seeds, orderChanged);
  for (const [index, old] of alignment.entries()) {
    if (old < 0) continue;
    if (distance[index] !== before[index] || first[index] !== previous.first[old]) work.changed++;
    if (!touched.has(index)) work.reused++;
  }
  return { distance, first, work };
}

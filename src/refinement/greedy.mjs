// Equal-length candidates. A token is scored once even if it occurs several times
// on a path. Update scores via the inverse relation as tokens are covered.
export function indexCoverage(pool, base, tokens) {
  const fixed = new Set(base.flatMap(tokens));
  const ids = new Map(),
    owners = [];
  const items = pool.map((p, i) => {
    const list = [];
    for (const t of new Set(tokens(p))) {
      if (fixed.has(t)) continue;
      if (!ids.has(t)) {
        ids.set(t, ids.size);
        owners.push([]);
      }
      const id = ids.get(t);
      owners[id].push(i);
      list.push(id);
    }
    return list;
  });
  return { items, owners, fixed: fixed.size };
}

export function choosePaths(index, order, size, { prefix = [], stopAtZero = false } = {}) {
  const { owners, items } = index;
  if (order.length !== items.length || size > order.length) throw new RangeError('invalid pool or budget');
  const used = new Uint8Array(owners.length);
  const score = Int32Array.from(items, (x) => x.length);
  const ids = [],
    gains = [];
  for (let round = 0; round < size; round++) {
    let best = -1,
      value = -1;
    for (let j = 0; j < order.length; j++) {
      const i = order[j];
      if (score[i] > value) {
        best = i;
        value = score[i];
      }
    }
    if (best < 0) throw new Error('invalid candidate order');
    if (round < prefix.length) {
      best = prefix[round];
      value = score[best];
      if (!(value >= 0)) throw new Error('invalid fixed prefix');
    } else if (stopAtZero && value === 0) break;
    ids.push(best);
    gains.push(value);
    for (const token of items[best])
      if (!used[token]) {
        used[token] = 1;
        for (const p of owners[token]) score[p]--;
      }
    score[best] = -1;
  }
  return { ids, gains };
}

export function triplesIn(path) {
  const out = [];
  for (let i = 0; i < path.length; i++)
    for (let j = 0; j < i; j++)
      for (let k = 0; k < j; k++) out.push(JSON.stringify([path[k], path[j], path[i]]));
  return out;
}

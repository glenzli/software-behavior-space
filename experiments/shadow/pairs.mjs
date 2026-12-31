import { ids, cases, path } from './cases.mjs';
import { project, fit } from './model.mjs';
import { shuffle } from '../../src/observation/selection.mjs';

// Supplemental offline design. Keep an old decision cell and change ONE input symbol
// and ONE pre-query feature. Each eligible column gets a turn before another round.
export function pairs(old) {
  const { inputs } = project(old);
  const names = fit(old)['retry.admit'].features;
  const byColumn = new Map();
  const retry = ids.filter((i) => cases[i].query === 'retry');
  const paths = cases.map(path);
  for (const i of retry) {
    const a = inputs[i].features;
    for (const j of retry) {
      if (i >= j || old[i].accepted !== old[j].accepted) continue;
      const b = inputs[j].features;
      if (names.some((k) => a[k] !== b[k])) continue;
      const diff = Object.keys(a).filter((k) => a[k] !== b[k]);
      if (diff.length !== 1 || paths[i].filter((v, k) => v !== paths[j][k]).length !== 1) continue;
      const [name] = diff;
      if (!byColumn.has(name)) byColumn.set(name, []);
      byColumn.get(name).push([i, j]);
    }
  }
  return byColumn;
}
export function pickPairs(groups, seed, budget) {
  const chosen = new Set();
  const order = shuffle([...groups.keys()], seed);
  const queues = order.map((name, n) => shuffle(groups.get(name), seed + 7919 * (n + 1)));
  while (chosen.size < budget) {
    const start = chosen.size;
    for (const q of queues) {
      const pair = q.find(([i, j]) => !chosen.has(i) && !chosen.has(j));
      if (pair) for (const id of pair) chosen.add(id);
      if (chosen.size >= budget) break;
    }
    if (chosen.size === start) throw Error('ran out of pairs');
  }
  return [...chosen].slice(0, budget);
}

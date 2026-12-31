import { learn } from '../refinement/learn.mjs';
import { compileTable, checkTable } from '../refinement/table.mjs';

// Count distinctions lost when a concrete observation is used in place of
// the requested future outcomes. A pair is unordered and counted once.
const key = (r, names) =>
  JSON.stringify(
    names.map((n) => {
      if (!Object.hasOwn(r, n)) throw Error('missing column ' + n);
      return r[n];
    }),
  );
export function collisions(rows, visible, future) {
  const classes = new Map(),
    outcomes = new Set();
  let pairs = 0,
    split = 0,
    witness = null;
  for (const [i, r] of rows.entries()) {
    const k = key(r, visible),
      v = key(r, future);
    outcomes.add(v);
    if (!classes.has(k)) classes.set(k, { size: 0, counts: new Map(), first: i });
    const bucket = classes.get(k),
      same = bucket.counts.get(v) ?? 0;
    pairs += bucket.size;
    split += bucket.size - same;
    if (bucket.size !== same && !witness) witness = [bucket.first, i];
    bucket.size++;
    bucket.counts.set(v, same + 1);
  }
  return {
    groups: classes.size,
    outcomes: outcomes.size,
    pairs,
    split,
    mixed: [...classes.values()].filter((c) => c.counts.size > 1).length,
    witness,
  };
}

// Exact minimal subsets are relative to the supplied probes, not all possible software inputs.
export function distinguish(train, audit, base, candidates, goal) {
  const sample = (r) => ({ path: ['observe'], state: key(r, base), value: key(r, goal), features: r });
  const rows = train.map(sample);
  const fit = learn(rows, candidates);
  if (fit.unresolved) return { unresolved: true, alternatives: [] };
  const table = compileTable(rows, [...base, ...fit.selected]);
  return {
    unresolved: false,
    selected: fit.selected,
    alternatives: fit.alternatives,
    entries: Object.keys(table.entries).length,
    audit: checkTable(table, audit.map(sample)),
  };
}

export function refusalHorizon(sequence, h) {
  if (
    !Number.isSafeInteger(h) ||
    h < 0 ||
    !sequence.length ||
    sequence.at(-1) !== false ||
    sequence.slice(0, -1).some((v) => v !== true)
  )
    throw Error('a complete success prefix followed by one refusal is required');
  const rows = sequence.map((ready, i) => ({ ready, result: sequence.slice(i, i + h) }));
  return collisions(rows, ['ready'], ['result']);
}

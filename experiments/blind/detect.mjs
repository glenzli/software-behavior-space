import { lookup } from '../../src/refinement/table.mjs';
import { specs, unpack } from './cases.mjs';

// No full target table enters this function. A missing key cannot contradict the old table.
export function detect(module, paths, ids, observations, rules, old) {
  const witnesses = {},
    cells = new Set(),
    unknownIds = new Set();
  let wrong = 0,
    unknown = 0,
    badPaths = 0,
    rawPaths = 0,
    first = null;
  const { fields } = specs[module];
  for (const [i, k] of ids.entries()) {
    const trace = observations[i];
    if (trace.some((n, j) => old[k][j] !== n)) rawPaths++;
    let bad = false;
    for (const [j, { q, features, after }] of unpack(module, paths[k], trace).entries()) {
      for (const f of fields) {
        const id = q + '.' + f,
          rule = rules[id],
          answer = lookup(rule, features);
        if (!answer.known) {
          unknown++;
          unknownIds.add(id);
          continue;
        }
        if (answer.value === after[f]) continue;
        first ??= i + 1;
        bad = true;
        wrong++;
        const key = rule.features.map((n) => features[n]);
        cells.add(id + JSON.stringify(key));
        witnesses[id] ??= { k, step: j + 1, key, expected: answer.value, actual: after[f] };
      }
    }
    if (bad) badPaths++;
  }
  return {
    witnesses,
    wrong,
    unknown,
    unknownIds: [...unknownIds],
    cells: cells.size,
    badPaths,
    rawPaths,
    first,
  };
}

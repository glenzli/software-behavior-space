import assert from 'node:assert/strict';
import { sampleActions } from '../../../src/sequences.mjs';
import { queriesFor } from './queries.mjs';
import { cost } from './policies.mjs';
import { key } from './schedule.mjs';

function sample(suite, pool, budget, seed) {
  const first = cost(suite).actions;
  if (first >= budget) return sampleActions(suite, budget, seed);
  const fixed = new Set(suite.map(key));
  const more = sampleActions(
    pool.filter((p) => !fixed.has(key(p))),
    budget - first,
    seed,
  );
  return [...suite, ...more];
}

// These controls see a perfect old rule, even when their own training would
// have been insufficient. This isolates selection at equal scheduling cost.
export function equalBudget(ordered, pool, index, diff, budget) {
  const results = {};
  for (const [method, { paths }] of Object.entries(ordered)) {
    const runs = [];
    for (let i = 1; i <= 16; i++) {
      const trial = sample(paths, pool, budget, Math.imul(i, 0x9e3779b1));
      assert.equal(cost(trial).actions, budget);
      const observed = queriesFor(trial, index);
      const hit = new Set(observed.flatMap((r) => (diff.hits.get(r.k) ?? []).map((e) => e.id)));
      runs.push([...hit].sort());
    }
    results[method] = runs;
  }
  return results;
}

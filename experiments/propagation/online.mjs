import { createHash } from 'node:crypto';
import { update, measurement } from '../../src/versions/impact.mjs';
import { trie } from './cases.mjs';
import assert from 'node:assert/strict';

export const policies = ['direct', 'slice', 'component', 'suffix', 'files', 'full'];
export const { nodes, routes } = trie();

// Replay the same scheduler offline. Bind every paid reply to its exact job,
// including the reconstructed version of the parent checkpoint.
export async function advance(policy, old, catalog, initial, version, ask) {
  const queries = createHash('sha256');
  const checks = [];
  const model = await update({
    policy,
    nodes,
    old,
    catalog,
    initial,
    version,
    pay: async (jobs) => {
      for (const job of jobs) {
        checks.push(job.id);
        queries.update(JSON.stringify(job) + '\n');
      }
      return ask(jobs);
    },
  });
  return { model, queries: queries.digest('hex'), checks };
}

export async function online({ request, version, catalog, previous }) {
  const initial = await request([]);
  assert.deepEqual(Object.keys(initial), catalog.fields);
  const pool = [],
    ids = new Map(),
    runs = {},
    models = {};
  const index = (result) => {
    const key = JSON.stringify(result);
    if (!ids.has(key)) {
      ids.set(key, pool.length);
      pool.push(result);
    }
    return ids.get(key);
  };
  for (const policy of previous ? policies : ['full']) {
    const start = performance.now();
    const results = [];
    const { model, queries, checks } = await advance(
      policy,
      previous?.[policy],
      catalog,
      initial,
      version,
      async (jobs) => {
        const paid = await Promise.all(
          jobs.map(async ({ op, before }) => {
            const [actual] = await request([op], before);
            assert.deepEqual(Object.keys(actual.after), catalog.fields);
            return measurement(before, actual);
          }),
        );
        results.push(...paid);
        return paid;
      },
    );
    const ms = Math.round(performance.now() - start);
    runs[policy] = { queries, checks, receipts: results.map(index), ms };
    models[policy] = model;
  }
  if (!previous) for (const p of policies) models[p] = models.full;
  return { record: { version, catalog, initial, pool, runs }, models };
}

import assert from 'node:assert/strict';
import { digest } from '../blind/ledger.mjs';
export function record(worker) {
  const pool = [],
    seen = new Map(),
    batches = [];
  function intern(row) {
    const key = JSON.stringify(row);
    if (!seen.has(key)) {
      seen.set(key, pool.length);
      pool.push(row);
    }
    return seen.get(key);
  }
  function run(jobs) {
    const replies = [];
    for (let i = 0; i < jobs.length; i += 160) {
      const group = worker.run(jobs.slice(i, i + 160));
      replies.push(...group.map((route) => route.map(intern)));
    }
    batches.push({ queries: digest(jobs), replies });
    return replies.map((route) => route.map((k) => pool[k]));
  }
  return { tape: { pool, batches }, run };
}
export function readTape({ pool, batches }) {
  let i = 0;
  const used = new Set();
  function run(jobs) {
    const batch = batches[i++];
    assert.equal(batch.queries, digest(jobs), 'wrong restoration or unrecorded batch');
    assert.equal(batch.replies.length, jobs.length);
    return batch.replies.map((route, j) => {
      assert.equal(route.length, jobs[j].ops.length + 1 - (jobs[j].from ?? 0));
      return route.map((k) => {
        assert.ok(pool[k]);
        used.add(k);
        return pool[k];
      });
    });
  }
  return {
    run,
    done() {
      assert.equal(i, batches.length);
      assert.equal(used.size, pool.length);
    },
  };
}

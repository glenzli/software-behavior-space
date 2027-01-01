// Time only the already translated IR. Alternate order. Include discovery,
// action reevaluation, reachability, observations and quotient construction.
// Both arms have to discover the new parameter boundary.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { read } from './archive.mjs';
import { erase, prepareRefresh } from '../../src/behavior/erasure.mjs';
import { findSplit, schema } from './partition.mjs';

const {
  inputs: {
    programs: { store },
    trial: { ir },
  },
} = read();
const start = performance.now();
const update = prepareRefresh(store, schema);
const setupMs = performance.now() - start;
const cold = () => erase(ir, schema, findSplit(ir).split);
const local = () => update(ir).result;
assert.deepEqual(cold(), local());
const warmup = 10,
  pairs = 31,
  batch = 3;
const costs = { local: [], cold: [] };
for (let i = 0; i < warmup + pairs; i++) {
  for (const key of i % 2 ? ['local', 'cold'] : ['cold', 'local']) {
    const run = key === 'local' ? local : cold;
    const t = performance.now();
    let size = 0;
    for (let j = 0; j < batch; j++) size += run().quotient.rows.length;
    const time = (performance.now() - t) / batch;
    assert.equal(size, 24 * batch);
    if (i >= warmup) costs[key].push(time);
  }
}
function quantiles(xs) {
  const sorted = xs.toSorted((a, b) => a - b);
  return [3, 15, 27].map((i) => Number(sorted[i].toFixed(3)));
}
console.log(
  JSON.stringify(
    {
      scope:
        'same-process IR update, excluding compilation, previous-version preparation and native probes',
      node: process.version,
      arch: process.arch,
      platform: process.platform,
      setupMs,
      warmup,
      pairs,
      batch,
      p10_p50_p90_ms: { local: quantiles(costs.local), cold: quantiles(costs.cold) },
      costs,
    },
    null,
    2,
  ),
);

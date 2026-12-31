import assert from 'node:assert/strict';
import { digest } from '../blind/ledger.mjs';
import { initialize } from './run.mjs';
import { begin, patch, restore } from './history.mjs';
import { finish } from './replay.mjs';

// Rebuild the second model only from the paid native batches; the saved
// response hashes must match. Keep it separate from the registered model.
export function reconstruct(study, ticks, records) {
  const { frozen, entries } = study;
  assert.equal(entries.length, records.length);
  const agents = {},
    models = {},
    alarms = [];
  let paths = 0,
    totalMs = 0,
    nativeMs = 0;
  for (const [m, g] of Object.entries(frozen.groups)) {
    agents[m] = initialize(m, frozen.paths, g.old);
    models[m] = begin(agents[m].space);
  }
  for (const [i, { module, t, data, source }] of entries.entries()) {
    const agent = agents[module],
      old = agent.space,
      proof = records[i],
      runs = [];
    assert.equal(proof.source, source);
    assert.equal(proof.module, module);
    assert.equal(proof.t, t);
    const result = finish(frozen, module, t, 'sbs', agent, (ids) => {
      const rows = ids.map((k) => data[k]);
      runs.push(rows);
      return rows;
    });
    assert.equal(proof.report, digest(result));
    assert.equal(proof.responses, digest(runs));
    assert.equal(proof.batches, runs.length);
    assert.equal(proof.paid, result.paid);
    assert.ok(proof.totalMs >= proof.nativeMs && proof.nativeMs > 0);
    const tick = ticks.find((x) => x.t === t && x.module === module);
    assert.equal(tick.methods['finish-sbs'].paths, result.paid);
    const ids = result.batches.flatMap((x) => x.ids);
    const seen = agent.c.read(frozen.paths, ids, runs.flat()).edges;
    patch(models[module], t, old, agent.space, result, seen);
    const restored = restore(models[module], t);
    assert.deepEqual(restored.rules, agent.space.rules);
    assert.deepEqual(restored.edges, agent.space.edges);
    alarms.push({ module, t, invalid: result.invalid, unknown: result.unknown });
    paths += result.paid;
    totalMs += proof.totalMs;
    nativeMs += proof.nativeMs;
  }
  return { models, alarms, paths, totalMs, nativeMs };
}

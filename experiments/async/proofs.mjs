import assert from 'node:assert/strict';
import { explain } from './logic.mjs';
import { history } from './replay.mjs';
import { specification, infer } from './operators.mjs';
import { compareMachines, verifyInvariant } from './invariant.mjs';
import { materialize } from './bridge.mjs';
import { read, evidence } from './archive.mjs';
import { examine } from './public.mjs';

export function proofs(dir = evidence) {
  const sample = read(dir, 'public-sample').find((t) => t.script === 'AB!' && t.schedule === 'held');
  const abstract = sample.samples.map(({ busy, results }) => ({ busy, results }));
  const result = {
    clash: explain('both', 'AB'),
    weaker: explain('latest', 'AB!', abstract),
    restored: explain('latest', 'AB!', sample.samples),
    source: sample,
    versions: {},
  };
  for (const { actual, v } of history(dir)) {
    const spec = specification(),
      table = infer(actual.mapped);
    const certificate = compareMachines(spec, table);
    assert.ok(verifyInvariant(spec, table, certificate));
    const traces = materialize(actual);
    const { timing, hidden } = examine(traces);
    result.versions[v.n] = { certificate, timing: timing.length, hidden: hidden.length };
  }
  return result;
}

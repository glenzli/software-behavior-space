import assert from 'node:assert/strict';
import { methods } from './policies.mjs';
import { breakdown, snapshotLabels } from './divergence.mjs';
import { followup } from './analysis.mjs';
import { cohorts, sum } from './study.mjs';

// Everything here is exploratory. Keep separate from the sealed prediction record.
export function additional(study) {
  const { history, mutation } = cohorts(study.cases);
  const drill = (group) =>
    Object.fromEntries(methods.filter((m) => m !== 'cells').map((m) => [m, followup(group, m, 'cells')]));
  const first = breakdown(study, history);
  return {
    first,
    atFirst: Object.fromEntries(methods.map((m) => [m, sum(first, (x) => x.samples[m].length)])),
    fullAtFirst: sum(first, (x) => x.direct.length),
    snapshotLabels: { history: snapshotLabels(study, history), mutation: snapshotLabels(study, mutation) },
    expandToCells: { history: drill(history), mutation: drill(mutation) },
  };
}
export function timing(study, records) {
  const { distinct } = cohorts(study.cases);
  const median = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
  const result = {};
  assert.equal(records.length, distinct.length * 25);
  for (const method of ['sbs', 'triples', 'quads', 'cells', 'answers']) {
    const measurements = distinct.map((t) => {
      const runs = records.filter((r) => r.method === method && r.i === t.i);
      assert.deepEqual(
        runs.map((r) => r.round),
        [0, 1, 2, 3, 4],
      );
      for (const r of runs) {
        assert.equal(r.observed, t.p.tests[method].digest);
        assert.ok(r.diagnosisMs > 0 && r.simpleMs > 0);
      }
      return {
        i: t.i,
        snapshot: median(runs.map((r) => r.simpleMs)),
        rules: median(runs.map((r) => r.diagnosisMs)),
      };
    });
    result[method] = {
      snapshot: sum(measurements, (x) => x.snapshot),
      rules: sum(measurements, (x) => x.rules),
      measurements,
    };
  }
  return result;
}

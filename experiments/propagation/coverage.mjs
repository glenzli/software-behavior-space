import assert from 'node:assert/strict';
import { classifyAll } from './changes.mjs';
import { validity } from './score.mjs';
import { nodes } from './online.mjs';

export function coverage(prior, current) {
  const old = prior.models.slice,
    next = current.models.slice;
  const { counts, changes } = classifyAll(old, next);
  const truth = [];
  const common = { edges: 0, checked: 0, invalid: 0, missingBoth: 0 };
  const unchanged = { invalid: 0, viaCode: 0, viaInput: 0 };
  for (let id = 1; id < nodes.length; id++) {
    const test = validity(prior, current, id);
    const active = prior.truth.edges[id].reply !== '@absent' && current.truth.edges[id].reply !== '@absent';
    if (active) {
      common.edges++;
      if (next.reasons[id]) common.checked++;
      if (test.invalid) common.invalid++;
    } else if (!test.absent) common.missingBoth++;
    if (!test.invalid) continue;
    truth.push(id);
    const owner = nodes[id].op[0];
    if (next.catalog.files[owner] === old.catalog.files[owner]) {
      unchanged.invalid++;
      if (next.reasons[id]?.cause === 'code') unchanged.viaCode++;
      if (next.reasons[id]?.cause === 'input') unchanged.viaInput++;
    }
  }
  assert.deepEqual(
    changes.map((change) => change.id),
    truth,
    'automatic diagnoses disagree with continuous executions',
  );
  return { counts, common, unchanged };
}

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { challenges, verify } from './adapter.mjs';
import { infer } from './proof.mjs';

const evidence = JSON.parse(await readFile(new URL('./evidence.json', import.meta.url), 'utf8'));

test('independent budget verification recovers six same-display pairs', () => {
  const result = verify(evidence);
  assert.equal(result.endpointJudgments, 30);
  assert.equal(result.challengePairs, 6);
  assert.deepEqual(result.adaptive,
    { 'budget-bypass': 2, 'accept-from-display': 2, 'reject-from-display': 2, 'refine-frames': 9 });
  const [first, second] = challenges(evidence);
  assert.deepEqual(first.coarse, second.coarse);
  assert.equal(first.continuation, second.continuation);
  assert.equal(first.status, 'observed');
  assert.equal(second.status, 'rejected');
});

test('the mutant cutoff is strict at the half-millisecond boundary', () => {
  const last = evidence.records.find(row => row.id === 'vox-display-last-over');
  const first = evidence.records.find(row => row.id === 'vox-display-first-long');
  assert.deepEqual([last.voxDisplay, first.voxDisplay], [250, 251]);
  assert.deepEqual([last.roundedAccepted, first.roundedAccepted], [true, false]);
});

test('altered boundary result and bound certificate both fail', () => {
  const changed = structuredClone(evidence);
  changed.records.find(row => row.id === 'nondivisible-over').wave = 'OK';
  assert.throws(() => verify(changed));
  const widened = structuredClone(evidence);
  widened.certificate.domain.rateMax += 1;
  assert.throws(() => verify(widened));
  const changedSubtraction = structuredClone(evidence);
  changedSubtraction.normalizedForms.wave.subtract = 'wrapping';
  assert.throws(() => verify(changedSubtraction));
  const detachedProof = structuredClone(evidence);
  detachedProof.leanProof.sha256 = 'a'.repeat(64);
  assert.throws(() => verify(detachedProof));
});

test('missing order and frame-bound premises produce unknown', () => {
  const input = evidence.fixtures.find(row => row.id === 'outside-order');
  assert.deepEqual(infer(input), { id: input.id, status: 'unknown', reason: 'ordered-range' });
  assert.equal(infer({ ...input, start: 0, frames: Number.MAX_SAFE_INTEGER }).reason, 'frame-bound');
});

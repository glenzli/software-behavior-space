import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { challenges, verify } from './adapter.mjs';

const evidence = JSON.parse(await readFile(new URL('./evidence.json', import.meta.url), 'utf8'));

test('Wave native evidence reproduces the bounded oracle and exposes the projection counterexample', () => {
  const result = verify(evidence);
  assert.equal(result.cases, 6);
  assert.equal(result.readsPerVariant, 21);
  const [unpublished, published] = challenges(evidence);
  assert.deepEqual(unpublished.coarse, published.coarse);
  assert.equal(unpublished.scope, published.scope);
  assert.equal(unpublished.continuation, published.continuation);
  assert.equal(unpublished.answer.result, 'cancelled');
  assert.deepEqual(published.answer.samples, [8388607, 0]);
});

test('Wave verifier rejects a float bit change with the same integer projection', () => {
  const invalid = structuredClone(evidence);
  const read = invalid.variants.after.trace.find((row) => row.op === 'read');
  read.sampleBits[1] ^= 1;
  assert.throws(() => verify(invalid), /native trace disagrees/);
});

test('Wave verifier rejects the claim that short-read fileBytes measured transferred bytes', () => {
  const invalid = structuredClone(evidence);
  const read = invalid.variants.after.trace.find((row) => row.result === 'short-read');
  assert.equal(read.fileBytes, 12);
  read.fileBytes = 6;
  assert.throws(() => verify(invalid), /native trace disagrees/);
});

test('Wave verifier rejects suppressing the controlled hole read', () => {
  const invalid = structuredClone(evidence);
  invalid.variants.negative.trace = invalid.variants.after.trace;
  assert.throws(() => verify(invalid), /native trace disagrees/);
});

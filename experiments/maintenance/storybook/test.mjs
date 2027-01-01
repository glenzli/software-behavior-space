import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { models, verify } from './adapter.mjs';

const evidence = JSON.parse(await readFile(new URL('./evidence.json', import.meta.url), 'utf8'));

test('fixed revisions and three original mocked tests verify offline', () => {
  const result = verify(evidence);
  assert.deepEqual([result.sourceVersions, result.nativeProbes, result.upstreamTests], [4, 64, 3]);
  assert.deepEqual(result.staircase.map(row => row.attempts), [2, 4, 6, 8, 10, 12, 14]);
  assert.deepEqual(models(evidence).map(model => model.kind), ['real', 'real', 'real', 'real', 'control']);
});

test('re-read is material and the outer transfer guard has its own scope', () => {
  const { rereadControl } = verify(evidence);
  assert.equal(rereadControl.original.kind, 'return');
  assert.equal(rereadControl.withoutReread.kind, 'throw');
  assert.equal(evidence.versions[1].helperHash, evidence.versions[2].helperHash);
  const { facts } = models(evidence)[2];
  assert.equal(facts.clientTransferAdmissionGuard.scope, 'outer');
  assert.equal(facts.requiresSameReread.scope, 'helper');
});

test('rejects distorted conclusion and altered immutable provenance', () => {
  const altered = structuredClone(evidence);
  altered.versions.at(-1).outputs.find(row => row.id === 'staircase-4').prepares.pop();
  assert.throws(() => verify(altered));
  const anchor = structuredClone(evidence);
  anchor.versions[1].facts.requiresSameReread.line += 1;
  assert.throws(() => verify(anchor));
  const extra = structuredClone(evidence);
  extra.versions[1].facts.requiresSameReread.expr = null;
  assert.throws(() => models(extra));
});

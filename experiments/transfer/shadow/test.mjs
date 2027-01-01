import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { challenges, verify } from './adapter.mjs';

const evidence = JSON.parse(await readFile(new URL('./evidence.json', import.meta.url), 'utf8'));
const inVersion = (data, version, id) => data.captures[version].records.find(row => row.id === id);

test('the original QML has a same-ready-selection admission counterexample', () => {
  const result = verify(evidence);
  assert.equal(result.nativeEntries, 24);
  assert.equal(result.sourceTests, 2);
  const rows = challenges(evidence);
  const [single, waiting] = ['single-ready', 'waiting-pair']
    .map(id => rows.find(row => row.id === 'shadow/after/' + id));
  assert.deepEqual(single.coarse, waiting.coarse);
  assert.equal(single.continuation, waiting.continuation);
  assert.equal(single.status, 'rejected');
  assert.deepEqual(waiting.answer, { entered: true, comparisonReady: false, groupCount: 2 });
});

test('entry and preview readiness remain distinct under partial or mismatched inputs', () => {
  const changed = structuredClone(evidence);
  inVersion(changed, 'after', 'waiting-pair').post.comparisonReady = true;
  assert.throws(() => verify(changed));
  const wrongIdentity = structuredClone(evidence);
  inVersion(wrongIdentity, 'after', 'wrong-preview-identity').refresh.post.comparisonReady = true;
  assert.throws(() => verify(wrongIdentity));
});

test('an unsupported prior projection is not claimed as observed', () => {
  const changed = structuredClone(evidence);
  const { pre } = inVersion(changed, 'before', 'waiting-pair');
  pre.includeWaiting = { status: 'observed', snapshots: pre.readyOnly };
  assert.throws(() => verify(changed));
});

test('the fixture preserves arena, reentry and deduplication guards', () => {
  const changed = structuredClone(evidence);
  inVersion(changed, 'after', 'arena-guard').accepted = true;
  assert.throws(() => verify(changed));
  assert.equal(inVersion(evidence, 'after', 'active-compare-guard').repeat.accepted, false);
  assert.equal(inVersion(evidence, 'after', 'duplicate-only').accepted, false);
  assert.equal(inVersion(evidence, 'after', 'duplicate-plus-waiting').post.groupCount, 2);
});

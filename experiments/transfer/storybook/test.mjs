import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { challenges, verify } from './adapter.mjs';

const evidence = JSON.parse(await readFile(new URL('./evidence.json', import.meta.url), 'utf8'));

test('fixed-source replay recovers the path-spelling counterexample', () => {
  const result = verify(evidence);
  assert.equal(result.nativeTransitions, 16);
  assert.deepEqual(result.quotientCounterexample.outputs, [[], ['alias.scproj']]);
  const [oldTarget, oldAlias, newTarget, newAlias] = challenges(evidence);
  assert.notEqual(oldTarget.scope, newTarget.scope);
  assert.deepEqual(oldTarget.answer, oldAlias.answer);
  assert.deepEqual(newTarget.coarse, newAlias.coarse);
  assert.equal(newTarget.continuation, newAlias.continuation);
  assert.notDeepEqual(newTarget.answer, newAlias.answer);
});

test('verifier rejects erasure of a historical alias using file identity', () => {
  const changed = structuredClone(evidence);
  const { returned, persisted } = changed.records.after[0];
  returned.splice(1, 1);
  persisted.recentProjects.splice(1, 1);
  assert.throws(() => verify(changed));
});

test('verifier rejects an extra historical-resolution call in the new revision', () => {
  const changed = structuredClone(evidence);
  changed.records.after[0].trace.push({ kind: 'resolve', path: 'missing.scproj' });
  assert.throws(() => verify(changed));
});

test('verifier rejects an unrelated settings change and a different source hash', () => {
  const persisted = structuredClone(evidence);
  persisted.records.after[0].persisted.theme = 'replaced';
  assert.throws(() => verify(persisted));
  const source = structuredClone(evidence);
  source.originals.after['app/src-tauri/src/recent_projects.rs'] = 'a'.repeat(64);
  assert.throws(() => verify(source));
});

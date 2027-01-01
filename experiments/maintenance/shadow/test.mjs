import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { models, policyFacts, verify } from './adapter.mjs';

const evidence = JSON.parse(await readFile(new URL('./evidence.json', import.meta.url), 'utf8'));

test('real history and capability expansion remain separately observable', () => {
  const { sourceVersions, nativeSchedules, originalTestRuns } = verify(evidence);
  assert.deepEqual([sourceVersions, nativeSchedules, originalTestRuns], [5, 28, 15]);
  assert.deepEqual(models(evidence).map(model => [model.kind, model.claims.length]),
    [['real', 3], ['real', 5], ['real', 5], ['real', 8], ['real', 8],
      ['control', 8], ['control', 8], ['control', 8]]);
});

test('same visible state and request have opposite required policy responses', () => {
  const [fresh, stale] = policyFacts(evidence);
  assert.deepEqual(fresh.seen, stale.seen);
  assert.deepEqual([fresh.detail.headEqual, stale.detail.headEqual], [true, false]);
  assert.deepEqual([fresh.truth, stale.truth], [true, false]);
});

test('rejection does not imply rollback after an early commit', () => {
  const { controls } = verify(evidence);
  const byId = Object.fromEntries(controls.map(row => [row.id, row]));
  assert.equal(byId['undo-early-commit'].outcome, byId['undo-no-front'].outcome);
  assert.equal(byId['undo-early-commit'].after.albums, 0);
  assert.equal(byId['undo-no-front'].after.albums, 1);
  assert.equal(byId['undo-no-both'].outcome, 'undone');
  assert.equal(byId['initial-wrong-head-no-front'].outcome, 'accepted');
});

test('tampered transaction outcome and source provenance fail offline verification', () => {
  const changed = structuredClone(evidence);
  changed.native.at(-1).rows.find(row => row.id === 'undo-aba').after.albums = 0;
  assert.throws(() => verify(changed));
  const source = structuredClone(evidence);
  source.versions[1].facts.applyShared.line += 1;
  assert.throws(() => verify(source));
  const surplus = structuredClone(evidence);
  surplus.versions[1].facts.applyShared.expr = null;
  assert.throws(() => models(surplus));
});

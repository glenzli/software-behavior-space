import assert from 'node:assert/strict';
import test from 'node:test';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { verify } from './index.mjs';
import { checkObservations } from './verify.mjs';

const evidence = verify();

function row(version, site, id) {
  return evidence.storybook[version][site].find(item => item.id === id);
}

test('queue and in-flight identities separate page, target and workspace-target', () => {
  for (const [version, site, id, expected] of [
    ['book0', 'enqueue', 'same-page-different-region', false],
    ['book1', 'enqueue', 'same-page-different-region', true],
    ['book2', 'enqueue', 'same-page-same-region-cross-workspace', false],
    ['book2', 'promote', 'same-page-same-region-cross-workspace', true],
    ['book0', 'promote', 'missing-versus-empty-region', false],
    ['book1', 'promote', 'missing-versus-empty-region', true],
  ]) {
    const found = row(version, site, id);
    assert.equal(site === 'enqueue' ? found.accepted[1] : found.secondEntered, expected);
  }
});

test('failure clears only the failing key, and both failure and success allow re-entry', () => {
  const found = row('book2', 'promote', 'same-page-same-region-cross-workspace');
  const [first, second] = found.keysWhileFirstPending;
  assert.notEqual(first, second);
  assert.deepEqual(found.afterFailure.keys, [second]);
  assert.deepEqual(found.afterFailure.afterRepeat, [second]);
  assert.deepEqual(found.afterFailure.afterAll, []);
  assert(found.afterFailure.repeatEntered && found.afterSuccess.repeatEntered);
});

test('offline checks reject re-signed and inconsistent recorded decisions', () => {
  const altered = structuredClone(evidence);
  altered.storybook.book2.promote[3].secondEntered = false;
  const { seal, ...body } = altered;
  assert.throws(() => checkObservations(body), /准入或释放/);
  assert.throws(() => verify({ ...body, seal: jsonDigest(body) }), /独立锚|登记锚/);
  const other = structuredClone(evidence);
  other.rhythm.splitStore.double.writes.pop();
  assert.throws(() => checkObservations(other));
});

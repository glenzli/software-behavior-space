import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { challenges, verify } from './adapter.mjs';

function sealed() {
  return JSON.parse(readFileSync(new URL('./evidence.json', import.meta.url), 'utf8'));
}

test('verifies the hook, worker reply, and two ways to handle the common delivery', () => {
  const evidence = sealed();
  assert.equal(verify(evidence).checkedSteps, 31);
  const [direct, queued, overwritten, old, queuedTwice, overwrittenTwice] = challenges(evidence);
  assert.deepEqual(direct.coarse, queued.coarse);
  assert.notDeepEqual(queued.answer, direct.answer);
  assert.deepEqual(queued.answer, overwritten.answer);
  assert.deepEqual(overwritten.post.posts, [[0, 'source'], [0, 22], [0, 75]]);
  assert.equal(old.status, 'unsupported');
  assert.equal(queuedTwice.facets.queued, overwrittenTwice.facets.queued);
  assert.notEqual(queuedTwice.facets.queuedTolerance, overwrittenTwice.facets.queuedTolerance);
  assert.notDeepEqual(queuedTwice.answer, overwrittenTwice.answer);
});

test('rejects replacing the original queued result by the controlled guard mutation', () => {
  const wrong = sealed();
  wrong.runs.queued[2].after = wrong.negative.run[2].after;
  assert.throws(() => verify(wrong), /queued/);
});

test('rejects inventing transport delivery after termination and stale publication after injection', () => {
  const wrongTransport = sealed();
  wrongTransport.runs.transportCancel[2].transport = 'delivered';
  assert.throws(() => verify(wrongTransport), /transportCancel/);
  const wrongCallback = sealed();
  wrongCallback.runs.replaced[3].after.preview = { alpha: [255, 255, 0] };
  assert.throws(() => verify(wrongCallback), /replaced/);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fixturePanel, verifyNative } from '../experiments/refinement/native.mjs';
import { jsonDigest } from '../src/transfer/challenge.mjs';

const saved = () => JSON.parse(readFileSync(new URL('../experiments/refinement/native.json', import.meta.url), 'utf8'));
const first = (version, id) => version.cases.find(entry => entry.id === id).steps[0];

test('a panel of reset/edit/undo prefixes includes all four observations and the directed boundary scripts', () => {
  const panel = fixturePanel();
  for (const [n, i] of [[1, 0], [2, 0], [3, 1], [2, 1]]) {
    const steps = panel.filter(row => row.n === n && row.i === i && row.steps.length === 1).flatMap(row => row.steps);
    assert.equal(steps.length, 15);
    assert.equal(new Set(steps.map(row => [row.action, row.environment].join(':'))).size, 15);
  }
  assert.equal(panel.find(row => row.id === 'n1-i0-keys-50').steps.length, 50);
  assert.deepEqual(panel.filter(row => row.id.endsWith('redo-edit')).map(row => [row.n, row.i]), [[49, 48], [50, 48]]);
});

test('all three independent original batches agree with the sealed fine model', async () => {
  const result = await verifyNative();
  assert.equal(result.status, 'verified');
  assert.deepEqual(result.mismatches, []);
  assert.deepEqual(result.versions.map(row => row.cases), [77, 77, 77]);
  assert.equal(result.steps, 384);
});

test('original disabled actions skip the copy and enabled failures preserve effects and earlier writes', () => {
  for (const version of saved().versions) {
    const blocked = first(version, 'n1-i0-undo-notifyFail');
    assert.deepEqual([blocked.observed.exit, blocked.observed.calls, blocked.observed.events], ['blocked', 0, []]);
    const moved = first(version, 'n2-i1-undo-fail');
    assert.deepEqual([moved.observed.exit, moved.observed.canUndo, moved.observed.canRedo, moved.observed.events],
      ['throw', false, true, []]);
    const truncated = first(version, 'n2-i0-edit-fail');
    assert.deepEqual([truncated.observed.n, truncated.observed.canRedo, truncated.observed.evicted], [1, false, false]);
    const notified = first(version, 'n1-i0-metadata-notifyFail');
    assert.deepEqual([notified.observed.exit, notified.observed.n, notified.observed.events], ['throw', 1, ['clone-notice']]);
  }
});

test('the capacity boundary checks the original first slot, including opposite redo results at i=48', () => {
  for (const version of saved().versions) {
    const beforeFull = first(version, 'n49-i48-edit-normal').observed;
    const atFull = first(version, 'n50-i49-edit-normal').observed;
    assert.deepEqual([beforeFull.n, beforeFull.i, beforeFull.firstScript, beforeFull.evicted], [50, 49, 'snapshot-0', false]);
    assert.deepEqual([atFull.n, atFull.i, atFull.firstScript, atFull.evicted], [50, 49, 'snapshot-1', true]);
    const traces = [49, 50].map(n => version.cases.find(row => row.id === `n${n}-i48-redo-edit`).steps);
    assert.deepEqual(traces.map(trace => [trace[0].observed.exit, trace[1].observed.evicted]), [['blocked', false], ['ok', true]]);
  }
});

test('50 alternating identical-content key shuffles distinguish replacement from capacity eviction', () => {
  for (const [index, version] of saved().versions.entries()) {
    const steps = version.cases.find(row => row.id === 'n1-i0-keys-50').steps;
    for (const step of steps) assert.notEqual(step.start.currentOrder, step.observed.currentOrder);
    const tail = steps.slice(-2).map(({ observed }) => [observed.n, observed.i, observed.firstOriginal, observed.firstRetained,
      observed.secondBecameFirst, observed.evicted, observed.firstScript]);
    assert.deepEqual(tail, index === 0 ? [
      [50, 49, true, true, false, false, 'snapshot-0'], [50, 49, false, false, true, true, 'snapshot-0'],
    ] : [
      [1, 0, false, false, false, false, 'snapshot-0'], [1, 0, false, false, false, false, 'snapshot-0'],
    ]);
  }
});

test('a resealed change is exposed as a semantic mismatch and rejected by an external seal', async () => {
  const { seal, ...body } = saved();
  body.versions[0].cases[0].steps[0].observed.calls++;
  const resealed = { ...body, seal: jsonDigest(body) };
  const result = await verifyNative(resealed);
  assert.equal(result.status, 'original-model-mismatch');
  assert.equal(result.mismatches.length, 1);
  assert.equal(result.mismatches[0].id, 'n1-i0-undo-normal');
  await assert.rejects(verifyNative(resealed, seal), /独立公布的原件记录摘要不符/);
});

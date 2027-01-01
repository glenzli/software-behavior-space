import assert from 'node:assert/strict';
import test from 'node:test';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { verify } from './index.mjs';

const evidence = verify();

test('the held promotion blocks the baseline until it releases the shared key', () => {
  const record = evidence.probes.heldThenNormal;
  assert.deepEqual(record.held.keys, record.afterBlocked.keys);
  assert.equal(record.held.keys.length, 1);
  assert.deepEqual(record.blocked, { kind: 'returned', value: false });
  assert.deepEqual(record.normal, { kind: 'returned', value: true });
  assert.deepEqual(record.end.keys, []);
});

test('the setter and apply faults straddle the scope of the cleanup', () => {
  const { beforeTry, insideTry } = evidence.probes;
  assert.ok(evidence.source.anchors.register.line < evidence.source.anchors.pending.line);
  assert.ok(evidence.source.anchors.pending.line < evidence.source.anchors.enterTry.line);
  assert.ok(evidence.source.anchors.enterTry.line < evidence.source.anchors.apply.line);
  assert.deepEqual([beforeTry.baseline.kind, beforeTry.afterBaseline.keys.length, beforeTry.entered.calls.stub], ['threw', 1, 0]);
  assert.deepEqual([insideTry.baseline.value, insideTry.afterBaseline.keys.length, insideTry.entered.calls.stub], [false, 0, 1]);
});

test('reentrant read can leave an in-flight call unrepresented in the shared set in this fixture', () => {
  const record = evidence.probes.getterReentry;
  assert.deepEqual([record.afterBaseline.inFlight, record.afterBaseline.keys.length], [1, 0]);
  assert.equal(record.entered.inFlight, 2);
  assert.deepEqual([record.afterReentered.inFlight, record.afterReentered.keys.length], [1, 0]);
});

test('a re-signed altered source pin or original observation does not match the published anchor', () => {
  for (const change of [copy => copy.source.anchors.pending.line++, copy => copy.probes.beforeTry.afterBaseline.keys.pop()]) {
    const { seal, ...copy } = structuredClone(evidence);
    change(copy);
    assert.notEqual(jsonDigest(copy), seal);
    assert.throws(() => verify({ ...copy, seal: jsonDigest(copy) }), /归档锚不同/);
  }
});

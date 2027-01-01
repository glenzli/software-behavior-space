import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { model, verify as verifyHistory } from '../history/index.mjs';
import { verify } from './index.mjs';

const existing = verifyHistory();
const dual = verify();
const saved = JSON.parse(readFileSync(new URL('./evidence.json', import.meta.url), 'utf8'));

function policies({ first, retry }) {
  const idle = first.canRedo && first.notices === 0;
  const atomic = first.ok || idle;
  const once = retry.notices <= 1;
  return { atomic, once, both: atomic && once, conditional: first.ok ? once : idle };
}

test('two retry notices separate requirements that agree in the earlier 32 worlds', () => {
  const old = model(existing);
  assert.equal(old.length, 32);
  for (const row of old) assert.equal(policies(row).both, policies(row).conditional);
  assert.deepEqual(policies(dual), { atomic: true, once: false, both: false, conditional: true });
  assert.equal(dual.evidenceSeal, saved.seal);
});

test('the only changed effect is an extra notice during the retry copy callback', () => {
  assert.deepEqual(dual.first, { ok: false, canRedo: true, notices: 0 });
  assert.deepEqual(dual.retry, { ok: true, canRedo: true, notices: 2 });
  const { first, retry } = saved.original;
  assert.deepEqual(first.pushArgument, retry.pushArgument);
  assert.deepEqual([first.futureAtClone, retry.futureAtClone, first.truncated, retry.truncated], [true, true, false, false]);
  assert.deepEqual(first.trace.map(event => event.kind), ['compare', 'clone', 'throw']);
  assert.deepEqual(retry.trace.map(event => event.kind), ['compare', 'clone', 'notice', 'notice']);
  assert.equal(saved.calls.baselinePushes, 0);
  assert.equal(saved.calls.pushes, 2);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { model, verify } from './index.mjs';

const archive = verify();
const worlds = model(archive);
const locate = id => worlds.find(row => row.id === id);
const names = row => row.trace[0].args.map(value => value.project_name);

test('all 32 worlds bind two independent measured rounds to the sealed IR', () => {
  assert.equal(worlds.length, 32);
  assert.equal(new Set(worlds.map(row => row.id)).size, 32);
  assert.equal(archive.original.length, 32);
  for (const batch of [archive.timing.first, archive.timing.warmFull]) {
    assert.equal(batch.calls.targetPushCalls, 64);
    assert.deepEqual(batch.calls.rounds.map(row => [row.pushCalls, row.cumulativePushCalls, row.comparisons, row.clones]),
      [[32, 32, 32, 32], [32, 64, 32, 32]]);
  }
  assert.equal(archive.timing.targetPushCallsTotal, 128);
});

test('successful first pushes change the retry comparison inputs', () => {
  const { first, retry } = locate('changed.ok.notify-throw');
  assert.deepEqual(names(first), ['B', 'X']);
  assert.deepEqual(names(retry), ['X', 'X']);
  assert.deepEqual([first.eq, retry.eq, first.ok, retry.ok], [false, true, true, false]);
  assert.deepEqual([first.cursor, retry.cursor, retry.notices], [2, 2, 1]);
  const saved = locate('same.notify-ok.throw');
  assert.deepEqual(names(saved.retry), ['X', 'X']);
  assert.deepEqual([saved.first.canRedo, saved.retry.canRedo, saved.retry.notices], [true, true, 1]);
});

test('first failure preserves the earlier truncation and does not reset before retry', () => {
  const { first, retry } = locate('changed.notify-throw.notify-ok');
  assert.deepEqual(first.trace.map(event => event.kind), ['compare', 'clone', 'notice', 'throw']);
  assert.deepEqual(retry.trace.map(event => event.kind), ['compare', 'clone', 'notice']);
  assert.deepEqual(names(first), ['B', 'X']);
  assert.deepEqual(names(retry), ['B', 'X']);
  assert.deepEqual([first.length, first.cursor, first.canRedo, first.notices], [2, 1, false, 1]);
  assert.deepEqual([retry.length, retry.cursor, retry.canRedo, retry.notices], [3, 2, false, 2]);
});

test('notifications are cumulative and model predictions ignore the native receipts', () => {
  for (const { id, first, retry } of worlds) {
    const [, f, r] = id.split('.');
    const notices = mode => Number(mode.startsWith('notify-'));
    assert.equal(first.notices, notices(f));
    assert.equal(retry.notices, notices(f) + notices(r));
  }
  const changed = structuredClone(archive);
  changed.original[0].first.canRedo = !changed.original[0].first.canRedo;
  changed.original[1].retry.trace = [];
  assert.deepEqual(model(changed), worlds);
});

test('the model follows the IR when the cloning operation is moved before truncation', () => {
  const modified = structuredClone(archive);
  const body = modified.ir.actions.push.body;
  const index = body.findIndex(row => row.op === 'truncateFuture');
  assert(index !== -1 && body[index + 1].op === 'append');
  body.splice(index, 2, { op: 'captureClone' }, body[index], { op: 'appendCaptured' });
  const old = locate('changed.throw.ok');
  const control = model(modified).find(row => row.id === old.id);
  assert.deepEqual([old.first.ok, old.first.canRedo, old.first.length], [false, false, 2]);
  assert.deepEqual([control.first.ok, control.first.canRedo, control.first.length], [false, true, 3]);
});

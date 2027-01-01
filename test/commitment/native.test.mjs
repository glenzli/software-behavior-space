import assert from 'node:assert/strict';
import test from 'node:test';
import { prepare } from '../../experiments/commitment/native.mjs';
import { original } from '../../src/closure/source.mjs';

const bytes1 = original('book1');
const versions = [prepare(bytes1), prepare(original('book2'))];
const call = (run, fault, sink = 'append', repeat = false) => run({ fault, sink, repeat });
const row = (events, result = 'ok') => ({ events, result, held: false });
const installed = ['add', 'invoke', 'commit', 'receipt'];
const success = row([...installed, 'apply', 'local', 'delete']);
const ensured = row(['add', 'invoke', 'receipt', 'apply', 'local', 'delete']);

test('the original closures distinguish failure before effect, after effect, and after receipt', async () => {
  const cases = [
    ['preflight', ['add', 'delete']],
    ['beforeCommit', ['add', 'invoke', 'delete']],
    ['lostReceipt', ['add', 'invoke', 'commit', 'delete']],
    ['afterReceipt', [...installed, 'delete']],
    ['beforeApply', [...installed, 'apply', 'delete']],
    ['afterApply', [...installed, 'apply', 'local', 'delete']],
  ];
  for (const run of versions) {
    for (const [fault, events] of cases) {
      assert.deepEqual(await call(run, fault), [row(events, 'error')], fault);
    }
    assert.deepEqual(await call(run, 'none', 'append', true), [success]);
  }
});

test('application-level retry preserves the effects of the failed attempt', async () => {
  for (const run of versions) {
    const before = row(['add', 'invoke', 'delete'], 'error');
    const lost = row(['add', 'invoke', 'commit', 'delete'], 'error');
    const after = row([...installed, 'apply', 'local', 'delete'], 'error');
    assert.deepEqual(await call(run, 'beforeCommit', 'ensure', true), [before, success]);
    assert.deepEqual(await call(run, 'lostReceipt', 'append', true), [lost, success]);
    assert.deepEqual(await call(run, 'lostReceipt', 'ensure', true), [lost, ensured]);
    assert.deepEqual(await call(run, 'afterApply', 'append', true), [after, success]);
    assert.deepEqual(await call(run, 'afterApply', 'ensure', true), [after, ensured]);
  }
});

test('the book2 stale retry repeats local apply without outer retry or another invoke', async () => {
  const [book1, book2] = versions;
  assert.deepEqual(await call(book1, 'staleBefore', 'append', true),
    [row([...installed, 'apply', 'delete'], 'error'), success]);
  assert.deepEqual(await call(book1, 'staleAfter', 'ensure', true),
    [row([...installed, 'apply', 'local', 'delete'], 'error'), ensured]);
  assert.deepEqual(await call(book2, 'staleBefore', 'append', true),
    [row([...installed, 'apply', 'apply', 'local', 'delete'])]);
  assert.deepEqual(await call(book2, 'staleAfter', 'ensure', true),
    [row([...installed, 'apply', 'local', 'apply', 'local', 'delete'])]);
});

test('fresh fixture invocations do not share installs or accept edited sources', async () => {
  const [book1] = versions;
  assert.deepEqual(await call(book1, 'none', 'ensure'), [success]);
  assert.deepEqual(await call(book1, 'none', 'ensure'), [success]);
  assert.throws(() => prepare(Buffer.concat([bytes1, Buffer.from('\n// Source extension.\n')])), /only exact Storybook/);
  await assert.rejects(book1({ fault: 'madeUp', sink: 'append', repeat: false }), /invalid commitment fixture/);
});

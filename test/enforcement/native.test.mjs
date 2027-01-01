import assert from 'node:assert/strict';
import test from 'node:test';
import { capture } from '../../experiments/enforcement/native.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';

const keyA = '["w0","p0","r0"]';
const keyB = '["w0","p0","r1"]';
const kinds = observation => observation.events.map(event => event.kind);
const job = (state, id) => state.jobs.find(row => row.id === id);

test('the witness compiler preserves the second owner in the reverse order and refuses unsupported races', async () => {
  const word = ['start-B', 'start-A', 'finish-A'];
  const { observations } = await capture({ word });
  assert.deepEqual(observations[2].after.pending, ['B']);
  assert.equal(observations[3].events[1].key, keyB);
  await assert.rejects(capture({ word: ['start-B', 'start-A', 'finish-B'] }), /unsupported settlement/);
  await assert.rejects(capture({ word: ['start-A', 'start-A', 'finish-A'] }), /distinct starts/);
});

test('pinned accept and direct promote diverge at busy admission on a genuine two-key schedule', async () => {
  const { seal, ...record } = await capture();
  assert.equal(jsonDigest(record), seal);
  assert.equal(record.source.revision, '9e3353d39418f1577248dfe74d986099ebd4e16f');
  assert.equal(record.source.slices.accept.line, 1319);
  assert.equal(record.guard, null);
  const rows = record.observations;
  assert.deepEqual(rows.slice(0, 3).map(row => row.id), ['start-A', 'start-B', 'finish-B-first']);
  const [a, b, first, filtered, thrown, failure, retry, finished] = rows;
  assert.deepEqual(a.outcome, { kind: 'pending' });
  assert.deepEqual(a.after.keys, [keyA]);
  assert.equal(job(a.after, 'A').status, 'applying');
  assert.deepEqual(b.outcome, { kind: 'pending' });
  assert.deepEqual(b.after.keys, [keyA, keyB]);
  assert.deepEqual(b.after.pending, ['A', 'B']);
  assert.deepEqual(first.before, b.after);
  assert.deepEqual(first.outcome, { kind: 'return', value: true });
  assert.deepEqual(kinds(first), ['gate-resolve', 'set.delete', 'finish-applying-call', 'settled']);
  assert.deepEqual(first.events[1], { kind: 'set.delete', key: keyB, removed: true });
  assert.deepEqual(first.after.pending, ['A']);
  assert.deepEqual(first.after.keys, [keyA]);
  assert.equal(job(first.after, 'A').status, 'applying');

  assert.deepEqual(filtered.outcome, { kind: 'return', value: false });
  assert.deepEqual(kinds(filtered), ['accept-call', 'set.has', 'settled']);
  assert.deepEqual(filtered.events[1], { kind: 'set.has', key: keyA, held: true });
  assert.deepEqual(filtered.before, filtered.after);
  assert.equal(job(filtered.after, 'S').status, 'review');
  assert.deepEqual(thrown.outcome, { kind: 'throw', reason: 'studio.alreadyQueued' });
  assert.deepEqual(kinds(thrown), ['promote-call', 'set.has', 'translate', 'settled']);
  assert.deepEqual(thrown.before, thrown.after);
  assert.deepEqual(thrown.before, filtered.after);

  assert.deepEqual(failure.outcome, { kind: 'return', value: false });
  assert.deepEqual(kinds(failure), ['gate-reject', 'set.delete', 'replace-jobs', 'settled']);
  assert.deepEqual(failure.events[1], { kind: 'set.delete', key: keyA, removed: true });
  assert.deepEqual(job(failure.after, 'A'), { id: 'A', status: 'review', error: 'FIXTURE_PROMOTION_REJECTED' });
  assert.deepEqual(failure.after.pending, []);
  assert.deepEqual(retry.outcome, { kind: 'pending' });
  assert.deepEqual(retry.after.keys, [keyA]);
  assert.deepEqual(finished.outcome, { kind: 'return', value: true });
  assert.deepEqual(finished.after.keys, []);
});

test('external guard denies B before any inner action and admits a retry after A releases', async () => {
  const guard = { 0: ['start-A', 'start-B'], 1: [] };
  const record = await capture({ guard });
  assert.deepEqual(record.guard, guard);
  const [start, denied, release, retry, final] = record.observations;
  assert.deepEqual(start.outcome, { kind: 'pending' });
  assert.deepEqual(denied.outcome, { kind: 'guard-rejected', reason: 'COMMAND_FORBIDDEN' });
  assert.deepEqual(denied.events, [{ kind: 'guard-denied', job: 'B', count: 1, command: 'start-B', reason: 'COMMAND_FORBIDDEN' }]);
  assert.deepEqual(denied.before, denied.after);
  assert.deepEqual(denied.before, start.after);
  assert.deepEqual(release.after.keys, []);
  assert.deepEqual(retry.outcome, { kind: 'pending' });
  assert.deepEqual(retry.events[0], { kind: 'guard-allowed', job: 'B', count: 0, command: 'start-B' });
  assert.deepEqual(retry.after.keys, [keyB]);
  assert.deepEqual(final.after.pending, []);
});

test('missing guard counts fail closed and malformed tables are refused', async () => {
  await assert.rejects(capture({ guard: { 0: ['start-S'] } }), /invalid guard commands/);
  const record = await capture({ guard: { 0: ['start-A', 'start-B'] } });
  const denied = record.observations.find(row => row.id === 'try-B-while-A');
  assert.deepEqual(denied.outcome, { kind: 'guard-rejected', reason: 'MISSING_COUNT' });
  assert.deepEqual(denied.events, [{ kind: 'guard-denied', job: 'B', count: 1, command: 'start-B', reason: 'MISSING_COUNT' }]);
  assert.deepEqual(denied.before, denied.after);
  assert.deepEqual(record.observations.find(row => row.id === 'retry-B').outcome, { kind: 'pending' });
});

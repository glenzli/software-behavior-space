import assert from 'node:assert/strict';
import test from 'node:test';
import { capture, verify } from './index.mjs';

const archive = verify();

test('the captured payload replays without native execution or compilation', () => {
  const { timing, ...replayed } = capture();
  const { timing: recorded, ...expected } = archive;
  assert.deepEqual(replayed, expected);
  assert.equal(recorded.nativeRunMs, null);
  assert.equal(recorded.compileMs, null);
  assert.equal(timing.staticSourceSliceMs, null);
  assert.equal(archive.crossChecks.fullPublicTraceComparisons, 16);
});

test('sixteen public rows preserve their own five snapshots and explicit unknown private fields', () => {
  assert.equal(archive.rows.length, 16);
  for (const row of archive.rows) {
    assert.equal(row.frames.length, 5);
    assert.deepEqual(row.frames.map(frame => frame.stage), ['initial', 'request', 'request', 'request', 'drain']);
    for (const frame of row.frames) {
      for (const field of ['taskInput', 'running', 'returned', 'checkpoint', 'pending', 'events', 'dispatch']) {
        assert.equal(frame[field], null);
      }
    }
  }
  assert.deepEqual(archive.rows.filter(row => !row.latest).map(row => [row.revision, row.word]),
    [['353', 'aBA!'], ['353', 'aBa!']]);
  const held = archive.rows.find(row => row.revision === '493' && row.word === 'ABA!');
  const returned = archive.rows.find(row => row.revision === '493' && row.word === 'aba!');
  assert.equal(returned.frames[1].releaseRequested, true);
  assert.equal(held.frames[1].releaseRequested, false);
  assert.deepEqual(returned.frames.map(frame => frame.busy), held.frames.map(frame => frame.busy));
});

test('the independently instrumented ABA routes preserve F, P, worker starts and pending replacement', () => {
  assert.deepEqual(archive.instrumentedRows.map(({ revision, word, workers, dispatchStarted }) =>
    [revision, word, workers, dispatchStarted]),
  [['353', 'ABA!', 1, false], ['353', 'aba!', 3, false], ['493', 'ABA!', 2, true], ['493', 'aba!', 2, true]]);
  for (const row of archive.instrumentedRows) {
    const original = archive.originalRows.find(item => item.revision === row.revision && item.schedule === row.schedule);
    assert(original);
    assert.deepEqual(row.frames.map(({ point, busy, results, query, events }) => ({ point, busy, results, query, events })),
      original.frames);
    assert.deepEqual(row.frames.slice(1).map(frame => frame.action), [...row.operations]);
    assert(row.latest);
    if (row.revision === '493') {
      assert.deepEqual(row.frames.filter(frame => frame.action === 'B' || frame.submissions === 3 && frame.action === 'A')
        .map(frame => frame.pending), ['B', 'A']);
      assert(row.frames.some(frame => frame.dispatch?.returnedBefore && frame.dispatch.startedWorker));
    }
  }
  const newerReturned = archive.instrumentedRows.find(row => row.revision === '493' && row.schedule === 'returned');
  const firstRelease = newerReturned.frames.find(frame => frame.action === 'F');
  assert.equal(firstRelease.busy, true);
  assert.equal(firstRelease.running, false);
  assert.equal(firstRelease.returned, true);
  assert.equal(firstRelease.taskInput, 'A');
});

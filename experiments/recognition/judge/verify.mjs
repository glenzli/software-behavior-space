import assert from 'node:assert/strict';
import { compiler, fixtures, sources } from './fixtures.mjs';

const fulfilled = { status: 'fulfilled' };
const rejected = message => ({ status: 'rejected', message });
const lines = {
  book0: { enqueue: 295, promote: 425 },
  book1: { enqueue: 395, promote: 581, targetKey: 108 },
  book2: { enqueue: 690, promote: 916, targetKey: 263, illustrationMutationKey: 271 },
  midi: { groupChords: 204, simplifyOverlaps: 243, splitGuard: 112, splitStore: 108 },
};

function checkSources(entries) {
  assert.equal(entries.length, sources.length);
  for (const [index, { slices, ...entry }] of entries.entries()) {
    assert.deepEqual(entry, sources[index], '原件固定版本或文件不符');
    const expected = lines[entry.id];
    assert.deepEqual(Object.keys(slices).sort(), Object.keys(expected).sort(), '原件声明缺失');
    for (const [name, mark] of Object.entries(slices)) {
      assert.equal(mark.line, expected[name]);
      assert.match(mark.sha256, /^[a-f0-9]{64}$/);
      assert(Number.isInteger(mark.column) && mark.column > 0 && Number.isInteger(mark.endColumn) && mark.endColumn > 0);
      assert(Number.isInteger(mark.endLine) && (mark.endLine > mark.line ||
        mark.endLine === mark.line && mark.endColumn > mark.column), '原件范围无效');
    }
  }
}

function expectedBook(version, { id, first, second }) {
  const queueKey = job => version === 'book0' ? job.page.id : JSON.stringify([job.page.id, job.region?.id]);
  const promoteKey = job => version === 'book2'
    ? JSON.stringify([job.workspaceId, job.page.id, job.region?.id]) : queueKey(job);
  const queue = [queueKey(first), queueKey(second)];
  const accepted = queue[0] !== queue[1];
  const enqueue = { id, accepted: [true, accepted], keys: [...new Set(queue)] };
  const a = promoteKey(first);
  const b = promoteKey(second);
  const secondEntered = a !== b;
  const keysWhileFirstPending = secondEntered ? [a, b] : [a];
  const keys = secondEntered ? [b] : [];
  const call = (job, lane, keys) => ({ job, lane, keys, available: true, stale: 'studio.staleImage' });
  const promote = { id, secondEntered, keysWhileFirstPending,
    afterFailure: { outcome: rejected('fixture: promotion rejected'), keys, repeatEntered: true,
      repeatOutcome: fulfilled, afterRepeat: keys, secondOutcome: secondEntered ? fulfilled : rejected('studio.alreadyQueued'), afterAll: [] },
    afterSuccess: { outcome: fulfilled, keys: [], repeatEntered: true, repeatOutcome: fulfilled, afterRepeat: [] },
    stubCalls: [call('a', 'failure', [a]), ...(secondEntered ? [call('b', 'failure', [a, b])] : []),
      call('a', 'failure', [...keys, a]), call('a', 'success', [a]), call('a', 'success', [a])], attempts: 5 };
  return { enqueue, promote };
}

function checkBook(version, output) {
  const expected = fixtures.pairs.map(pair => expectedBook(version, pair));
  assert.deepEqual(output, { enqueue: expected.map(row => row.enqueue), promote: expected.map(row => row.promote) },
    '同一合成夹具上的键、准入或释放记录不同 ' + version);
}

function chord({ start, pitch, velocity, end }, endAt = end) {
  return { start, end: endAt, pitches: [pitch], velocities: [velocity] };
}

function checkRhythm(rhythm) {
  const [same, tails, starts] = fixtures.rhythm;
  const grouped = [[chord(same.notes[0])], tails.notes.map(note => chord(note)), starts.notes.map(note => chord(note))];
  const simplified = [[chord(same.notes[0])], [chord(tails.notes[0], 3)], [chord(starts.notes[0], 2), chord(starts.notes[1])]];
  assert.deepEqual(rhythm.groupChords, fixtures.rhythm.map(({ id, notes }, index) => ({ id, input: notes, output: grouped[index] })));
  assert.deepEqual(rhythm.simplifyOverlaps, fixtures.rhythm.map(({ id, notes }, index) => ({ id,
    input: notes.map(note => chord(note)), output: simplified[index].map(row => ({ ...row, voice: 1 })) })));
  const { channel, settings } = fixtures.splitStore;
  const writes = settings.map(volume => ({ key: channel, setting: { volume } }));
  const mix = writes.at(-1).setting;
  assert.deepEqual(rhythm.splitStore, { double: { writes, mix, heard: [], warningCount: 0 },
    afterHeard: { writes, mix, heard: [channel], warningCount: 1 }, attempts: 3 });
}

export function countCalls({ storybook, rhythm }) {
  const calls = { git: sources.length };
  for (const [version, { enqueue, promote }] of Object.entries(storybook)) {
    calls[version] = { enqueue: enqueue.reduce((n, row) => n + row.accepted.length, 0),
      promote: promote.reduce((n, row) => n + row.attempts, 0), promoteStub: promote.reduce((n, row) => n + row.stubCalls.length, 0) };
  }
  calls.midi = { groupChords: rhythm.groupChords.length, simplifyOverlaps: rhythm.simplifyOverlaps.length, splitStore: rhythm.splitStore.attempts };
  return calls;
}

function checkTiming(ms, outputs) {
  assert.deepEqual(Object.keys(ms.compiler).sort(), ['hash', 'load']);
  assert.deepEqual(Object.keys(ms.files).sort(), Object.keys(outputs).sort());
  const values = [...Object.values(ms.compiler)];
  for (const [version, { git, locate, prepare, execute }] of Object.entries(ms.files)) {
    assert.deepEqual(Object.keys(execute).sort(), Object.keys(outputs[version]).sort());
    values.push(git, locate, prepare, ...Object.values(execute));
  }
  assert(values.every(value => Number.isFinite(value) && value >= 0), '原件计时缺失或无效');
}

export function checkObservations(body) {
  assert.deepEqual(body.compiler, compiler);
  assert.deepEqual(body.fixtures, fixtures, '合成夹具不同');
  checkSources(body.sources);
  assert.deepEqual(Object.keys(body.storybook), ['book0', 'book1', 'book2']);
  for (const [version, output] of Object.entries(body.storybook)) checkBook(version, output);
  checkRhythm(body.rhythm);
  assert.deepEqual(body.calls, countCalls(body));
  checkTiming(body.ms, { ...body.storybook, midi: body.rhythm });
}

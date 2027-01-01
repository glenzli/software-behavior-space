import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { sources } from '../../experiments/recognition/judge/fixtures.mjs';
import { qualify } from '../../src/feedback/typescript/frontend.mjs';
import { prepare } from '../../src/feedback/typescript/native.mjs';

const lab = process.env.SBS_REPO_ROOT ?? fileURLToPath(new URL('../../../', import.meta.url));
const admitted = new Map();

function source(variant) {
  const pin = sources.find(pin => pin.id === variant);
  return execFileSync('git', ['--no-replace-objects', '-C', join(lab, pin.repo), 'show', `${pin.revision}:${pin.file}`], {
    env: { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
    maxBuffer: 100_000, timeout: 5_000,
  });
}

function runtime(variant) {
  if (!admitted.has(variant)) admitted.set(variant, prepare(qualify(source(variant))));
  return admitted.get(variant);
}

const action = (op, job) => ({ id: `${op}-${job}`, params: { op, job }, choices: {} });
const kinds = row => row.events.map(event => event.kind);

test('old page key rejects the second region through the original guard', async () => {
  const run = runtime('book0');
  const first = await run({ held: [] }, action('start', 'A'));
  assert.deepEqual(first, {
    before: { held: [] }, after: { held: ['A'] }, outcome: { kind: 'return', value: 'held' },
    keysBefore: [], keysAfter: ['p0'], rebuildStarts: 0, cleanupFinishes: 1,
    events: [{ kind: 'set.has', job: 'A', key: 'p0', present: false },
      { kind: 'set.add', job: 'A', key: 'p0' }, { kind: 'await', job: 'A' }],
  });
  const duplicate = await run({ held: ['A'] }, action('start', 'B'));
  assert.deepEqual(duplicate.outcome, { kind: 'source-throw', reason: 'studio.alreadyQueued' });
  assert.deepEqual(duplicate.after, duplicate.before);
  assert.deepEqual(duplicate.keysAfter, ['p0']);
  assert.equal(duplicate.rebuildStarts, 1);
  assert.equal(duplicate.cleanupFinishes, 1);
  assert.deepEqual(duplicate.events, [{ kind: 'set.has', job: 'B', key: 'p0', present: true },
    { kind: 'settle', job: 'B', status: 'rejected', name: 'Error' }]);
  await assert.rejects(run({ held: ['A', 'B'] }, action('finish', 'A')), /cannot reconstruct/);
});

test('real Node completion and cancellation release only the acted-on key', async () => {
  for (const [variant, keys] of [['book1', ['["p0","r0"]', '["p0","r1"]']],
    ['book2', ['["w0","p0","r0"]', '["w0","p0","r1"]']]]) {
    const run = runtime(variant);
    const aborted = await run({ held: ['A', 'B'] }, action('abort', 'A'));
    assert.deepEqual(aborted.outcome, { kind: 'external-throw', reason: 'AbortError' });
    assert.deepEqual(aborted.keysBefore, keys);
    assert.deepEqual(aborted.keysAfter, [keys[1]]);
    assert.deepEqual(aborted.after, { held: ['B'] });
    assert.equal(aborted.rebuildStarts, 2);
    assert.equal(aborted.cleanupFinishes, 1);
    assert.deepEqual(aborted.events, [{ kind: 'abort', job: 'A' },
      { kind: 'await-settle', job: 'A', status: 'rejected', name: 'AbortError', code: 'ABORT_ERR' },
      { kind: 'set.delete', job: 'A', key: keys[0], removed: true },
      { kind: 'settle', job: 'A', status: 'rejected', name: 'AbortError', code: 'ABORT_ERR' }]);
    const finished = await run({ held: ['A', 'B'] }, action('finish', 'B'));
    assert.deepEqual(finished.outcome, { kind: 'return', value: 'completed' });
    assert.deepEqual(finished.after, { held: ['A'] });
    assert.deepEqual(finished.keysAfter, [keys[0]]);
    assert.deepEqual(kinds(finished), ['emit', 'await-settle', 'set.delete', 'settle']);
    assert.equal(finished.events.at(-1).status, 'fulfilled');
    const idle = await run({ held: ['A'] }, action('abort', 'B'));
    assert.deepEqual(idle.outcome, { kind: 'return', value: 'idle' });
    assert.deepEqual(idle.events, [{ kind: 'idle', job: 'B', op: 'abort' }]);
    assert.deepEqual(idle.after, idle.before);
    assert.equal(idle.cleanupFinishes, 1);
  }
});

test('continuous replay permits reopening and erases the order of two still-held starts', async () => {
  const startA = action('start', 'A'), startB = action('start', 'B');
  const finishA = action('finish', 'A'), abortA = action('abort', 'A'), abortB = action('abort', 'B');
  for (const variant of ['book0', 'book1', 'book2']) {
    const rows = await runtime(variant).replay([startA, abortA, startA, finishA]);
    assert.deepEqual(rows.map(row => row.outcome), [
      { kind: 'return', value: 'held' }, { kind: 'external-throw', reason: 'AbortError' },
      { kind: 'return', value: 'held' }, { kind: 'return', value: 'completed' },
    ]);
    assert.deepEqual(rows.map(row => row.after.held), [['A'], [], ['A'], []]);
  }
  for (const variant of ['book1', 'book2']) {
    const run = runtime(variant);
    for (const suffix of [[finishA, abortB], [abortB, finishA]]) {
      const ab = await run.replay([startA, startB, ...suffix]);
      const ba = await run.replay([startB, startA, ...suffix]);
      assert.deepEqual(ab[1].after, { held: ['A', 'B'] });
      assert.deepEqual(ba[1].after, ab[1].after);
      assert.deepEqual(ba[1].keysAfter, ab[1].keysAfter);
      assert.deepEqual(ba.slice(2), ab.slice(2));
    }
  }
});

test('reviewed terminal comments rebind the source while forged receipts and changed cuts are refused', async () => {
  const base = source('book2');
  const qualified = qualify(Buffer.concat([base, Buffer.from('\n// Native replay note.\n')]));
  assert(qualified.sourceReceipt.suffixBytes > 0);
  assert.notEqual(qualified.sourceReceipt.sourceSHA, qualified.sourceReceipt.origin.sha256);
  const run = prepare(qualified);
  assert.deepEqual(await run({ held: ['A'] }, action('abort', 'A')),
    await runtime('book2')({ held: ['A'] }, action('abort', 'A')));
  assert.throws(() => prepare({ ...qualified, sourceReceipt: { ...qualified.sourceReceipt, sourceSHA: 'f'.repeat(64) } }),
    /source binding differs/);
  assert.throws(() => prepare({ ...qualified, code: { ...qualified.code, promote: `${qualified.code.promote};` } }),
    /slice pin differs/);
});

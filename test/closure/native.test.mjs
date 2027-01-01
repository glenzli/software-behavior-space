import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { prepare } from '../../experiments/closure/native.mjs';

const parent = process.env.SBS_REPO_ROOT ?? fileURLToPath(new URL('../../../', import.meta.url));
const file = 'app/src/components/studio/useIllustrationQueue.ts';
const gitEnv = { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0',
  GIT_TERMINAL_PROMPT: '0' };
const revisions = ['20acd8960ae4be26166aeda07c6f507dee2dc8bd', '9e3353d39418f1577248dfe74d986099ebd4e16f'];
const bytes = revisions.map(revision => execFileSync('git', ['--no-replace-objects', '-C',
  join(parent, 'storybook-co-editor'), 'show', revision + ':' + file],
  { env: gitEnv, maxBuffer: 200_000, timeout: 5000 }));
const [book1, book2] = bytes.map(prepare);
const ready = {
  busy: false, mounted: true, automatic: false, enabled: true, hasCurrent: false, invalidated: false,
  current: 'yes', translate: 'ok', delivery: 'fulfill',
};
const entered = ['has', 'add', 't.stale', 'invoke', 'callback'];
const point = (events, result, held = false) => ({ events, result, held });

test('busy evaluates only its translation and preserves the existing key', async () => {
  for (const run of [book1, book2]) {
    assert.deepEqual(await run({ ...ready, busy: true, hasCurrent: true, current: 'throw', delivery: 'reject' }),
      point(['has', 't.busy'], 'busy', true));
    assert.deepEqual(await run({ ...ready, busy: true, translate: 'throw' }),
      point(['has', 't.busy'], 'translation-error', true));
  }
});

test('translation inside try unwinds the actual registration before invoking the capability', async () => {
  for (const run of [book1, book2]) {
    assert.deepEqual(await run({ ...ready, translate: 'throw', hasCurrent: true, current: 'throw' }),
      point(['has', 'add', 't.stale', 'delete'], 'translation-error'));
  }
});

test('unmounted or disabled automatic calls veto before any later current predicate', async () => {
  for (const run of [book1, book2]) {
    for (const gate of [{ mounted: false }, { automatic: true, enabled: false }]) {
      assert.deepEqual(await run({ ...ready, ...gate, hasCurrent: true, current: 'throw' }),
        point([...entered, 'callback.no', 'delete'], 'veto'));
    }
  }
});

test('the current callback and transfer veto distinguish the original book1 and book2 closures', async () => {
  for (const config of [
    { hasCurrent: true, current: 'no' },
    { hasCurrent: true, current: 'throw' },
    { hasCurrent: true, current: 'yes', invalidated: true },
  ]) {
    assert.deepEqual(await book1({ ...ready, ...config }),
      point([...entered, 'callback.yes', 'gate', 'delete'], 'success'));
    const [tag, result] = config.current === 'throw' ? ['callback.throw', 'current-error'] : ['callback.no', 'veto'];
    assert.deepEqual(await book2({ ...ready, ...config }), point([...entered, 'current', tag, 'delete'], result));
  }
  assert.deepEqual(await book2({ ...ready, enabled: false, current: 'throw' }),
    point([...entered, 'callback.yes', 'gate', 'delete'], 'success'));
  assert.deepEqual(await book2({ ...ready, invalidated: true, current: 'throw' }),
    point([...entered, 'callback.no', 'delete'], 'veto'));
});

test('a pending observation retains the key and controlled settlement releases it', async () => {
  for (const run of [book1, book2]) {
    const gate = [...entered, 'callback.yes', 'gate'];
    const pending = { ...ready, delivery: 'pending' };
    assert.deepEqual(await run(pending), point(gate, 'pending', true));
    assert.deepEqual(await run(pending), point(gate, 'pending', true));
    assert.deepEqual(await run({ ...ready, delivery: 'reject' }), point([...gate, 'delete'], 'delivery-error'));
    assert.deepEqual(await run(ready), point([...gate, 'delete'], 'success'));
  }
});

test('the native fixture rejects source variants and input accessors', async () => {
  assert.throws(() => prepare(Buffer.from('function substitute() {}')), /only exact Storybook/);
  assert.throws(() => prepare(Buffer.concat([bytes[0], Buffer.from('\n// Valid frontend-only extension.\n')])),
    /only exact Storybook/);
  let reads = 0;
  const descriptor = { ...ready, get current() { reads++; return 'yes'; } };
  await assert.rejects(book2(descriptor), /accessor/);
  assert.equal(reads, 0);
  await assert.rejects(book1({ ...ready, delivery: 'invented' }), /invalid closure capability/);
});

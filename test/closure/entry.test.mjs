import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { original } from '../../src/closure/source.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const saved = 'experiments/closure/receipts/';
const archived = name => JSON.parse(readFileSync(new URL('../../' + saved + name + '.json', import.meta.url)));
const book2 = original('book2');

function invoke(input, args, error = null) {
  const cli = ['--max-old-space-size=192', 'scripts/closure.mjs', '--source', '-', ...args];
  const result = spawnSync(process.execPath, cli, { cwd: root, input, timeout: 15000 });
  assert.equal(result.status, error ? 2 : 0, result.stdout.toString().slice(0, 140));
  const doc = JSON.parse(result.stdout);
  if (error) assert.deepEqual(doc, { checked: false, status: 'UNKNOWN', liveRuntime: 'UNKNOWN', reason: error });
  return doc;
}

test('source bytes rebind the full cover, reject old version, or refuse an unqualified change', () => {
  assert.equal(invoke(book2, ['--check', saved + 'book2.json']).seal, archived('book2').seal);
  invoke(book2, ['--check', saved + 'book1.json'], 'STALE_OR_DIFFERENT_SOURCE');
  invoke(Buffer.concat([book2, Buffer.from('\n// Fresh boundary.\n')]),
    ['--check', saved + 'book2.json'], 'STALE_OR_DIFFERENT_SOURCE');
  invoke(Buffer.from(book2.toString().replace('!isCurrent || isCurrent()', 'true')), [], 'TS_UNREVIEWED_SOURCE');
});

test('the public command exports only a closed design, and never treats a probe as a contract', () => {
  const cert = archived('book2');
  const design = invoke(book2, ['--design', 'controlled']);
  assert.equal(jsonDigest(design), cert.tables.controlled.designRef);
  invoke(book2, ['--design', 'opaque-current'], 'OPEN_RESPONSE_SET');
  const result = invoke(book2, ['--probe', 'opaque-current', '--budget', '4']);
  assert.deepEqual(result, archived('probe'));
  assert.equal(result.originalOpenAfter, 54);
  assert.equal(result.liveRuntime, 'UNKNOWN');
});

test('ambiguous input cannot reach the frontend', () => {
  invoke(book2, ['--check', '-'], 'INVALID_ARGUMENTS');
  invoke(book2, ['--design', 'controlled', '--probe', 'opaque-current', '--budget', '1'], 'INVALID_ARGUMENTS');
  invoke(book2, ['--source', 'elsewhere'], 'REPEATED_OPTION');
});

test('restricted export preserves the premise and forbids selecting a favorable future', () => {
  const option = ['--design', 'opaque-current', '--given'];
  const model = invoke(book2, [...option, 'hasCurrent=false']);
  assert.deepEqual(model.actions[0].choices.entryGuard, { hasCurrent: false });
  assert.equal(model.initial.length, 2);
  assert(!model.rows.some(r => r.options[0].branches.some(b => b.outcome.events.includes('current'))));
  invoke(book2, [...option, 'automatic=false'], 'OPEN_RESPONSE_SET');
  invoke(book2, [...option, 'delivery=fulfill'], 'INVALID_ENTRY_GUARD');
});

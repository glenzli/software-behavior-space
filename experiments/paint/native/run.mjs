import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { hash, loadPaint, paintRoot } from '../load.mjs';
import { fixture, readDraft } from '../driver.mjs';
import { controlledIO, FilePort } from '../port.mjs';

const cwd = fileURLToPath(new URL('.', import.meta.url));
const api = await loadPaint();
const store = resolve(paintRoot, 'src-tauri/src/recovery_store.rs');
const sourceHash = hash(readFileSync(store));
const main = readFileSync(resolve(paintRoot, 'src-tauri/src/main.rs'), 'utf8');
assert.match(main, /const MAX_PROJECT_BYTES: usize = 4 \* 1024 \* 1024 \* 1024;/);
const fixtures = await controlledIO(async (select) => {
  const editor = fixture(api),
    recovery = new api.ProjectRecovery(editor);
  const port = new FilePort('finish');
  select(port);
  const blobs = [];
  recovery.start(false);
  try {
    for (const name of ['L1', 'L2']) {
      editor.editLayer(editor.getSnapshot().selectedId, 'rename', (x) => ({ ...x, name }));
      assert.equal(await recovery.flush(), true);
      assert.equal(await readDraft(api, port), name);
      blobs.push([...port.draft.bytes]);
    }
  } finally {
    recovery.stop();
  }
  return blobs;
});

const env = { ...process.env, PAINT_STORE_RS: store, CARGO_TARGET_DIR: resolve(cwd, 'target') };
function cargo(command, input) {
  return execFileSync('cargo', [command, '--locked', '--offline', '--quiet'], {
    cwd,
    env,
    input,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'inherit'],
  }).trim();
}
const tests = cargo('test');
const native = JSON.parse(cargo('run', JSON.stringify(fixtures)));
assert.deepEqual([native.before, native.afterExit, native.afterRetry], ['L1', 'L1', 'L2']);
assert.equal(hash(readFileSync(store)), sourceHash);
api.checkSources();
console.log(
  JSON.stringify(
    {
      rust: execFileSync('rustc', ['-V'], { encoding: 'utf8' }).trim(),
      recoveryStore: sourceHash,
      harness: hash(readFileSync(resolve(cwd, 'src/main.rs'))),
      driver: hash(readFileSync(fileURLToPath(import.meta.url))),
      lock: hash(readFileSync(resolve(cwd, 'Cargo.lock'))),
      tests,
      native,
      paint: api.evidence,
    },
    null,
    2,
  ),
);

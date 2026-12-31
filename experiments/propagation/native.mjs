import { spawn, execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { mkdtempSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { files, instrument, catalog } from './source.mjs';
import { deck } from './cases.mjs';
import assert from 'node:assert/strict';

export function compile() {
  const dir = mkdtempSync(join(tmpdir(), 'sbs-propagation-'));
  const bin = join(dir, 'probe');
  const close = () => rmSync(dir, { recursive: true, force: true });
  try {
    const flags = execFileSync('pkg-config', ['--cflags', '--libs', 'Qt6Quick', 'Qt6Qml'], {
      encoding: 'utf8',
    })
      .trim()
      .split(/\s+/);
    execFileSync('c++', [
      '-std=c++20',
      '-O1',
      '-fPIC',
      join(import.meta.dirname, 'probe.cpp'),
      '-o',
      bin,
      ...flags,
    ]);
    copyFileSync(join(import.meta.dirname, 'Harness.qml'), join(dir, 'Harness.qml'));
    return { close, open: (texts, trace) => open(bin, dir, texts, trace) };
  } catch (e) {
    close();
    throw e;
  }
}

function open(bin, dir, texts, trace) {
  const { fields } = catalog(texts);
  for (const [id, name] of Object.entries(files)) {
    writeFileSync(join(dir, name), trace ? instrument(texts[id], id) : texts[id]);
  }
  const proc = spawn(bin, [join(dir, 'Harness.qml')], { stdio: 'pipe' });
  const queue = [];
  let warnings = '',
    error;
  proc.stderr.setEncoding('utf8');
  proc.stderr.on('data', (chunk) => {
    if (warnings.length < 4000) warnings += chunk;
  });
  proc.stdin.on('error', () => {}); // Report the process diagnostic on close.
  const closed = new Promise((resolve) =>
    proc.once('close', (code, signal) => {
      if (code !== 0 || warnings) {
        error = new Error('Qt runner ' + (code ?? signal) + ' ' + warnings);
        for (const pending of queue) pending.reject(error);
      }
      resolve();
    }),
  );
  createInterface({ input: proc.stdout }).on('line', (line) => {
    const { resolve, reject } = queue.shift();
    try {
      resolve(JSON.parse(line));
    } catch (e) {
      reject(e);
    }
  });
  function request(ops, base) {
    if (error) throw error;
    return new Promise((resolve, reject) => {
      queue.push({ resolve, reject });
      proc.stdin.write(JSON.stringify({ fields, deck, trace, ops, base }) + '\n');
    });
  }
  return {
    request,
    async close() {
      proc.stdin.end();
      await closed;
      if (error) throw error;
      assert.equal(queue.length, 0);
    },
  };
}

export async function withProbe(build, texts, trace, fn) {
  const worker = build.open(texts, trace);
  try {
    return await fn(worker.request);
  } finally {
    await worker.close();
  }
}

import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { name, catalog } from './source.mjs';
import assert from 'node:assert/strict';

// Use exactly the frozen barriers and service. Time inside the C++ process,
// after reading requests and before serializing the answer.
export function compileClock(text) {
  const cwd = mkdtempSync(join(tmpdir(), 'sbs-cost-'));
  const close = () => rmSync(cwd, { recursive: true, force: true });
  const run = (file, args, opts = {}) =>
    execFileSync(file, args, { cwd, encoding: 'utf8', timeout: 240000, ...opts });
  try {
    mkdirSync(join(cwd, 'backend'));
    for (const [key, body] of Object.entries(text)) writeFileSync(join(cwd, key), body);
    const driver = readFileSync(join(import.meta.dirname, 'probe.cpp'), 'utf8').split('int main(')[0];
    writeFileSync(
      join(cwd, 'trial.cpp'),
      driver + readFileSync(join(import.meta.dirname, 'clock.cpp'), 'utf8'),
    );
    const moc = join(run('pkg-config', ['--variable=libexecdir', 'Qt6Core']).trim(), 'moc');
    const flags = run('pkg-config', ['--cflags', '--libs', 'Qt6Core', 'Qt6Concurrent']).trim().split(/\s+/);
    run(moc, [...flags.filter((x) => /^-[IDF]/.test(x)), name + '.hpp', '-o', 'meta.cpp']);
    const tokens = catalog(text).schema.excluded.includes('begin_');
    run('c++', [
      '-std=c++20',
      '-O2',
      '-fPIC',
      ...(tokens ? ['-DTOKENS'] : []),
      'trial.cpp',
      '-o',
      'trial',
      ...flags,
    ]);
    return {
      close,
      time(items) {
        const input =
          items.map((c) => (c.schedule === 'returned' ? '1' : '0') + c.script).join('\n') + '\n';
        const lines = run('./trial', [], { input }).trimEnd().split('\n');
        const ms = lines.splice(0, 3).map((ns) => Number(ns) / 1e6);
        assert.equal(lines.length, items.length);
        return { ms, lines };
      },
    };
  } catch (e) {
    close();
    throw e;
  }
}

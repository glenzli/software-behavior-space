import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { name, access, catalog } from './source.mjs';
import assert from 'node:assert/strict';

export function build(texts, inspect = true) {
  const cwd = mkdtempSync(join(tmpdir(), 'sbs-async-'));
  const close = () => rmSync(cwd, { recursive: true, force: true });
  const run = (bin, args, options = {}) =>
    execFileSync(bin, args, {
      cwd,
      encoding: 'utf8',
      timeout: 120000,
      maxBuffer: 128 * 1024 ** 2,
      ...options,
    });
  try {
    const meta = catalog(texts);
    mkdirSync(join(cwd, 'backend'));
    for (const [file, src] of Object.entries(texts)) {
      const code =
        inspect && file === name + '.hpp'
          ? src.replace('    Q_OBJECT', '    Q_OBJECT\n    friend struct StateAccess;')
          : src;
      writeFileSync(join(cwd, file), code);
    }
    if (inspect) writeFileSync(join(cwd, 'fields.inc'), access(meta.schema));
    copyFileSync(join(import.meta.dirname, 'probe.cpp'), join(cwd, 'probe.cpp'));
    const moc = join(run('pkg-config', ['--variable=libexecdir', 'Qt6Core']).trim(), 'moc');
    const flags = run('pkg-config', ['--cflags', '--libs', 'Qt6Core', 'Qt6Concurrent']).trim().split(/\s+/);
    run(moc, [...flags.filter((x) => /^-[IDF]/.test(x)), name + '.hpp', '-o', 'meta.cpp']);
    const defines = [
      ...(inspect ? ['-DINSPECT'] : []),
      ...(meta.schema.excluded.includes('begin_') ? ['-DTOKENS'] : []),
      ...(meta.methods.setRelevanceFilter ? ['-DFILTER'] : []),
    ];
    run('c++', ['-std=c++20', '-O1', '-fPIC', ...defines, 'probe.cpp', '-o', 'runner', ...flags]);
    return {
      close,
      meta,
      run(jobs) {
        if (!jobs.length) return [];
        const input = jobs.map((j) => JSON.stringify(j)).join('\n') + '\n';
        const lines = run('./runner', [], { input }).trimEnd().split('\n');
        assert.equal(lines.length, jobs.length);
        return lines.map((line, i) => {
          const result = JSON.parse(line);
          assert.equal(result.length, jobs[i].ops.length + 1 - (jobs[i].from ?? 0));
          return result;
        });
      },
    };
  } catch (e) {
    close();
    throw e;
  }
}

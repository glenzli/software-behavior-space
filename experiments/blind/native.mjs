import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const base = '7219c8b04735359e7c00beb8ffba7f75db6a6f72';
export const end = '7e1adf75013f20f7bee987870f0eaeab46b151e9';
export const here = fileURLToPath(new URL('.', import.meta.url));
export const hash = (data) => createHash('sha256').update(data).digest('hex');
export const modules = { filter: 'review_filter_model', layout: 'justified_review_layout_model' };
const repo = resolve(process.env.SHADOW_ROOT ?? join(here, '../../../shadow'));
const source = 'apps/desktop/src/';
function command(bin, args, options = {}) {
  return execFileSync(bin, args, {
    encoding: 'utf8',
    stdio: 'pipe',
    maxBuffer: 32 * 1024 * 1024,
    timeout: 90000,
    ...options,
  });
}
export const git = (...args) => command('git', ['-C', repo, ...args]).trimEnd();
export function history(module) {
  const files = ['hpp', 'cpp'].map((ext) => source + modules[module] + '.' + ext);
  return git('rev-list', '--reverse', '--first-parent', base + '..' + end, '--', ...files)
    .split('\n')
    .filter(Boolean);
}
export function sources(module, ref) {
  const name = modules[module];
  if (!name || !/^[0-9a-f]{40}$/.test(ref)) throw Error('invalid subject');
  const files = [name + '.hpp', name + '.cpp', ...(module === 'filter' ? ['review_model.hpp'] : [])];
  const result = {};
  for (const f of files) {
    const text = command('git', ['-C', repo, 'show', ref + ':' + source + f]);
    result[f] = text;
    for (const [, header] of text.matchAll(/^\s*#include\s+"([\w.-]+\.h(?:pp)?)"/gm))
      if (!files.includes(header)) files.push(header);
  }
  return result;
}
export function environment() {
  return {
    node: process.version,
    qt: command('pkg-config', ['--modversion', 'Qt6Core']).trim(),
    compiler: command('c++', ['--version']).split('\n')[0],
  };
}
export function compile(module, files) {
  const cwd = mkdtempSync(join(tmpdir(), 'sbs-qt-'));
  const close = () => rmSync(cwd, { recursive: true, force: true });
  try {
    const start = performance.now();
    const name = modules[module];
    for (const [file, src] of Object.entries(files)) writeFileSync(join(cwd, file), src);
    writeFileSync(join(cwd, 'model.cpp'), '#include "' + name + '.cpp"\n');
    writeFileSync(join(cwd, 'probe.cpp'), readFileSync(join(here, 'probe.cpp')));
    const moc = join(command('pkg-config', ['--variable=libexecdir', 'Qt6Core']).trim(), 'moc');
    const flags = command('pkg-config', ['--cflags', '--libs', 'Qt6Core']).trim().split(/\s+/);
    command(moc, [...flags.filter((x) => /^-[IDF]/.test(x)), name + '.hpp', '-o', 'meta.cpp'], { cwd });
    command(
      'c++',
      [
        '-std=c++20',
        '-O1',
        '-fPIC',
        ...(module === 'filter' ? ['-DFILTER'] : []),
        'probe.cpp',
        '-o',
        'trial',
        ...flags,
      ],
      { cwd },
    );
    return {
      buildMs: performance.now() - start,
      close,
      run(paths) {
        const input = paths.join('\n') + '\n';
        const start = performance.now();
        const stdout = command(join(cwd, 'trial'), [], { input, cwd });
        const ms = performance.now() - start;
        const rows = stdout
          .trim()
          .split('\n')
          .map((x) => x.trim().split(/ +/).map(Number));
        const width = module === 'filter' ? 12 : 16;
        if (
          rows.length !== paths.length ||
          rows.some((r, i) => r.length !== width * (paths[i].length + 1) || !r.every(Number.isSafeInteger))
        )
          throw Error('invalid trace');
        return { rows, ms };
      },
    };
  } catch (e) {
    close();
    throw e;
  }
}

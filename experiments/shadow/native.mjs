import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { cases } from './cases.mjs';

export const base = '78c8bfcf2cb90060c57142dae1ec42eb03b9e036';
export const next = '4e0d9225cc3b1fc126a68a57d074b8566c9bb2f7';
export const control = 'cbc18af56eeef1a584e92fabc4081fe6d8af2423';
export const root = fileURLToPath(new URL('../../', import.meta.url));
const shadow = resolve(process.env.SHADOW_ROOT ?? join(root, '../shadow'));
const queue = 'crates/shadow-catalog/src/export_queue';
export const hash = (data) => createHash('sha256').update(data).digest('hex');
const git = (...args) => execFileSync('git', ['-C', shadow, ...args], { maxBuffer: 64 * 1024 * 1024 });

export function prepare(ref, dir) {
  if (![base, next, control].includes(ref)) throw Error('unregistered revision');
  const bytes = git(
    'archive',
    '--format=tar',
    ref,
    '--',
    'Cargo.toml',
    'Cargo.lock',
    'crates',
    'apps/shadow-cli',
    'xtask',
  );
  const cwd = resolve(dir, ref);
  mkdirSync(cwd);
  execFileSync('tar', ['-xf', '-', '-C', cwd], { input: bytes });
  const sources = {
    ref,
    queueTree: git('rev-parse', ref + ':' + queue)
      .toString()
      .trim(),
    cargoLock: hash(readFileSync(join(cwd, 'Cargo.lock'))),
    archive: hash(bytes),
    rust: execFileSync('rustc', ['--version'], { encoding: 'utf8' }).trim(),
    cargo: execFileSync('cargo', ['--version'], { encoding: 'utf8' }).trim(),
  };
  return { sources, cwd };
}
export function bindings(cwd) {
  const src = readFileSync(join(cwd, queue, 'publication.rs'), 'utf8');
  const match = (pattern) => {
    const hits = [...src.matchAll(pattern)];
    if (hits.length !== 1) throw Error('expected one export binding: ' + pattern);
    return hits[0];
  };
  const [, list] = match(/pub fn (\w+_export_outputs)\s*\(&self\)/g);
  const [, claim, args] = match(/pub fn (claim_\w+_export_item)\s*\(([^)]*)\)/g);
  const types = args
    .replace(/\s/g, '')
    .replace(/,$/, '')
    .split(',')
    .map((a) => a.split(':').at(-1))
    .join(',');
  if (!['&mutself,ExportItemId,i64', '&mutself,ExportItemId,ExportItemState,i64'].includes(types))
    throw Error('unexpected claim signature ' + types);
  return { list, claim, expected: types.includes('ExportItemState') };
}
export function render(api) {
  return readFileSync(new URL('probe.rs', import.meta.url), 'utf8')
    .replace('__LIST__', api.list)
    .replace('__CLAIM__', api.claim)
    .replace('__TIME__', api.expected ? 'target.state, 20' : '20');
}
export function build(cwd, probe) {
  const args = [
    'build',
    '--quiet',
    '--offline',
    '--locked',
    '--jobs',
    '4',
    '-p',
    'shadow-catalog',
    '--target-dir',
    join(cwd, 'target'),
  ];
  const dir = join(cwd, 'crates/shadow-catalog/examples');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'sbs_probe.rs'), probe, { flag: 'wx' });
  args.push('--example', 'sbs_probe');
  execFileSync('cargo', args, {
    cwd,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, CARGO_PROFILE_DEV_DEBUG: '0', CARGO_INCREMENTAL: '0' },
  });
  return join(cwd, 'target/debug/examples/sbs_probe');
}
export function temporary(fn) {
  const path = mkdtempSync(join(tmpdir(), 'sbs-shadow-'));
  try {
    return fn(path);
  } finally {
    rmSync(path, { recursive: true, force: true });
  }
}
export function run(binary, ids, disk = false) {
  const input = ids.map((id) => JSON.stringify({ ...cases[id], disk })).join('\n') + '\n';
  const start = performance.now();
  const raw = execFileSync(binary, [], { input, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  const ms = Math.round(performance.now() - start);
  const rows = raw
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  if (rows.length !== ids.length) throw Error('incomplete native run');
  return { rows, ms };
}
export function nativeRun(ref, fn) {
  return temporary((dir) => {
    const start = performance.now();
    const { cwd, sources } = prepare(ref, dir);
    const api = bindings(cwd);
    const generated = render(api);
    const binary = build(cwd, generated);
    const buildMs = Math.round(performance.now() - start);
    return fn({ ...sources, api, probe: hash(generated), buildMs }, (ids, disk) => run(binary, ids, disk));
  });
}

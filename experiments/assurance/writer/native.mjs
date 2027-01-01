import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { toolchain } from '../../compile/rust/parser.mjs';
import { digest, project } from './source.mjs';

const scratch = join(project, 'runs', 'assurance', 'writer');
const relativeCache = 'runs/maintenance/core/shadow-TtOnBC/target/debug/deps';
const crates = ['rusqlite', 'bitflags', 'fallible_iterator', 'fallible_streaming_iterator', 'hashbrown',
  'hashlink', 'libsqlite3_sys', 'smallvec', 'foldhash'];
const probePath = new URL('./probe.rs', import.meta.url);
const helperParts = ['commit_recipe_in_transaction', 'ensure_photo', 'ensure_commit_absent', 'ensure_commit_owner',
  'upsert_ref', 'validate_ref_name'];

function locateLibraries() {
  const cache = process.env.SBS_WRITER_DEPS ?? join(project, relativeCache);
  assert(isAbsolute(cache), 'SBS_WRITER_DEPS 需要现成依赖的绝对目录');
  let entries;
  try { entries = readdirSync(cache); }
  catch {
    throw Error('找不到 Writer 原件依赖。请用 SBS_WRITER_DEPS 指向包含已编译 .rlib 的目录，所需包为 ' + crates.join(', '));
  }
  const names = crates.map((crate) => {
    const pattern = new RegExp(`^lib${crate}-[a-f0-9]+\\.rlib$`);
    const candidates = entries.filter((name) => pattern.test(name));
    assert.equal(candidates.length, 1, 'Writer 需要同一构建的唯一 .rlib ' + crate);
    return candidates[0];
  });
  const dependencies = Object.fromEntries(names.map((name) => [name, digest(readFileSync(join(cache, name)))]));
  return { cache, library: names[0], dependencies };
}

export function localProcess(command, args, cwd, timeout) {
  try {
    return execFileSync('nice', ['-n', '12', command, ...args], {
      cwd, timeout, maxBuffer: 2_000_000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
      env: { PATH: process.env.PATH ?? '/usr/bin:/bin', TMPDIR: cwd },
    });
  } catch (error) {
    const detail = (error.stderr || error.message).split('\n').filter((line) => !line.startsWith('nice:')).slice(0, 15).join('\n');
    throw Error(detail.replace(/\/(?:Users|home|private|tmp)\/\S+/g, '<work>'), { cause: error });
  }
}

export function runtime() {
  mkdirSync(scratch, { recursive: true });
  assert.equal(process.platform, 'darwin', '本 Writer 原件适配器需要已登记的 macOS SQLite 环境');
  const { dependencies } = locateLibraries();
  const rustc = toolchain().rustc;
  const rust = localProcess(rustc, ['--version'], scratch, 4000).trim();
  const sqlite = localProcess('/usr/bin/sqlite3', ['--version'], scratch, 4000).trim().split(' ')[0];
  const system = localProcess('/usr/bin/sw_vers', ['-buildVersion'], scratch, 4000).trim();
  return { rust, sqlite, system, arch: process.arch, platform: process.platform, dependencies,
    fixture: digest(readFileSync(probePath)), flags: ['--edition=2024', 'codegen-units=1', 'debuginfo=0'] };
}

function rustString(value) {
  assert(!value.includes('"###'));
  return 'r###"' + value + '"###';
}

export function renderDriver(parts) {
  let code = readFileSync(probePath, 'utf8');
  const replacements = {
    DDL: rustString(Object.entries(parts).filter(([name]) => name.startsWith('table_')).map(([, sql]) => sql).join('\n')),
    HANDLE_TYPE: parts.handleType,
    ENVELOPE: parts.envelope,
    VARIANT_MESSAGE: parts.variantMessage,
    REQUEST: parts.request,
    HANDLE_METHOD: parts.handleMethod,
    COMMIT_METHOD: parts.commitMethod,
    DISPATCH: parts.dispatch,
    ENSURE_REF: parts.ensure_ref_expectation,
    ENSURE_VARIANT: parts.ensure_active_variant,
    UPDATE_VARIANT: parts.update_active_variant_head,
    HELPERS: helperParts.map((name) => parts[name]).join('\n\n'),
  };
  for (const [name, body] of Object.entries(replacements)) {
    const token = '/* SOURCE_' + name + ' */';
    assert.equal(code.split(token).length, 2, 'Rust 夹具嵌入点不唯一');
    code = code.replace(token, () => body);
  }
  assert(!code.includes('/* SOURCE_'));
  return code;
}

export function compileDriver(code, checkedRuntime, { lintOnly = false, directory = scratch } = {}) {
  const { cache, library, dependencies } = locateLibraries();
  assert.deepEqual(dependencies, checkedRuntime.dependencies, 'Rust 链接依赖指纹变动');
  mkdirSync(directory, { recursive: true });
  const work = mkdtempSync(join(directory, lintOnly ? 'syntax-' : 'native-'));
  const source = join(work, 'fixture.rs');
  const binary = join(work, lintOnly ? 'fixture.rmeta' : 'probe');
  writeFileSync(source, code, { flag: 'wx' });
  const { rustc } = toolchain();
  const [edition, ...options] = checkedRuntime.flags;
  localProcess(rustc, [edition, ...options.flatMap((opt) => ['-C', opt]), '-L', 'dependency=' + cache,
    '--extern', 'rusqlite=' + join(cache, library), ...(lintOnly ? ['--emit=metadata'] : []), source, '-o', binary], work, 30_000);
  return { work, binary };
}

export function checkNativeSyntax(parts) {
  return compileDriver(renderDriver(parts), runtime(), { lintOnly: true });
}

export function captureNative(parts, cases) {
  assert(cases.length && cases.length <= 32, '单次 Writer 进程输入预算');
  const checkedRuntime = runtime();
  const { work, binary } = compileDriver(renderDriver(parts), checkedRuntime);
  const args = cases.flatMap(({ id, input }) => [id, input.fault, input.race, String(input.variantMatches), input.attempt, input.intent]);
  const [host, ...rows] = localProcess(binary, args, work, 10_000).trim().split('\n').map((line) => JSON.parse(line));
  assert.equal(host.sqlite, checkedRuntime.sqlite, '原件链接 SQLite 与已登记系统 SQLite 不同');
  assert.deepEqual(rows.map(({ id }) => id), cases.map(({ id }) => id), '原件场景行与指定调用不符');
  return rows;
}

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { declarations } from '../../../src/behavior/clang.mjs';
import { tool } from '../../compile/cpp/host.mjs';

export const revision = 'cbc18af56eeef1a584e92fabc4081fe6d8af2423';
const project = resolve(fileURLToPath(new URL('../../../', import.meta.url)));
export const repository = resolve(process.env.SBS_REPO_ROOT ?? dirname(project), 'shadow');
export const workRoot = join(project, 'runs', 'retry', 'shadow');
export const src = 'apps/desktop/src';
const image = 'cpp/shadow-image/include';
export const files = {
  slot: src + '/edit_persistence_task_coordinator.cpp',
  slotHeader: src + '/edit_persistence_task_coordinator.hpp',
  state: src + '/edit_persistence_state.cpp',
  control: src + '/edit_persistence_coordinator.cpp',
  controller: src + '/edit_controller.cpp',
  runner: src + '/edit_task_runner.cpp',
  test: 'apps/desktop/tests/edit_persistence_task_coordinator_test.cpp',
};
export const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const elapsed = (since) => Math.round(Number(process.hrtime.bigint() - since) / 1000) / 1000;

function safePath(path) {
  assert(typeof path === 'string' && path.split('/').every((part) => part && part !== '.' && part !== '..'
    && /^[A-Za-z0-9_.-]+$/.test(part)), '源码路径须在固定 Git 树内');
  return path;
}

function git(repo, args) {
  assert(isAbsolute(repo), '需要 Shadow 的绝对仓路径');
  return execFileSync('git', ['--no-replace-objects', '--literal-pathspecs', '-C', repo, ...args], {
    cwd: project, timeout: 10_000, maxBuffer: 4 * 1024 * 1024,
    env: { PATH: process.env.PATH ?? '', GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1',
      GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' }, stdio: ['ignore', 'pipe', 'ignore'],
  });
}

function descriptor(repo, path) {
  const record = git(repo, ['ls-tree', '-z', '--full-tree', revision, '--', safePath(path)]).toString('utf8');
  if (!record) return null;
  const [head, bound] = record.slice(0, -1).split('\t');
  const [mode, kind, blob] = head.split(' ');
  assert(record.endsWith('\0') && bound === path && kind === 'blob' && /^100(?:644|755)$/.test(mode)
    && /^[a-f0-9]{40}$/.test(blob), '固定源文件不是普通 blob');
  return blob;
}

export function source(repo, file, blob = descriptor(repo, file)) {
  assert(blob, '固定源文件缺失 ' + file);
  const bytes = git(repo, ['cat-file', 'blob', blob]);
  assert(bytes.equals(Buffer.from(bytes.toString('utf8'))), '源码须为 UTF-8');
  return { file, blob, sha256: sha(bytes), bytes };
}

// Stage literal quoted includes. Semantic decisions use Clang's actual AST.
export async function stage(roots, { repo = repository, work = workRoot, prefix = 'stage-' } = {}) {
  await mkdir(work, { recursive: true });
  const directory = await mkdtemp(join(work, prefix));
  const records = new Map();
  const known = new Map();
  const edges = [];
  const binding = (path) => {
    if (!known.has(path)) known.set(path, descriptor(repo, path));
    return known.get(path);
  };
  async function copy(file, blob = binding(file)) {
    if (records.has(file)) return;
    assert(records.size < 128, '本地头文件闭包超过 128 份');
    const record = source(repo, file, blob);
    records.set(file, record);
    const output = join(directory, file);
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, record.bytes, { flag: 'wx' });
    for (const [, spelling] of record.bytes.toString('utf8').matchAll(/^\s*#\s*include\s*"([^"]+)"/gm)) {
      assert(!posix.isAbsolute(spelling), '不接受绝对 include');
      const options = [...new Set([posix.normalize(posix.join(posix.dirname(file), spelling)),
        posix.normalize(posix.join(src, spelling))])].map(safePath);
      const include = options.find(binding);
      assert(include, '声明的 include 根找不到 ' + spelling);
      edges.push({ from: file, to: include });
      await copy(include, binding(include));
    }
    for (const [, spelling] of record.bytes.toString('utf8').matchAll(/^\s*#\s*include\s*<(shadow\/[^>]+)>/gm)) {
      const include = safePath(posix.join(image, spelling));
      edges.push({ from: file, to: include });
      await copy(include);
    }
  }
  for (const file of roots) await copy(file);
  return { directory, records, edges };
}

const splitFlags = (s) => s.trim().split(/\s+/).filter(Boolean);

export async function environment(directory) {
  const modules = ['Qt6Core', 'Qt6Concurrent', 'Qt6Gui', 'Qt6Quick', 'Qt6Qml'];
  const { stdout: version } = await tool('clang++', ['--version'], directory);
  const { stdout: packageVersions } = await tool('pkg-config', ['--modversion', ...modules], directory);
  const { stdout: flags } = await tool('pkg-config', ['--cflags', ...modules], directory);
  const { stdout: libs } = await tool('pkg-config', ['--libs', 'Qt6Core', 'Qt6Concurrent', 'Qt6Gui'], directory);
  const cflags = splitFlags(flags);
  const ld = splitFlags(libs);
  assert(cflags.length && ld.length, '需要本地 Qt C++ 工具链');
  const identity = { compiler: version.split('\n')[0], qt: Object.fromEntries(modules.map((m, i) =>
    [m, packageVersions.trim().split('\n')[i]])), args: sha(flags), libs: sha(libs),
    node: process.versions.node, platform: process.platform, arch: process.arch, qtForceAsserts: true };
  return { identity, cflags, ld };
}

export function compilerArgs(directory, env) {
  return ['-std=c++20', '-O0', '-fPIC', '-DQT_FORCE_ASSERTS', '-I', join(directory, src),
    '-I', join(directory, image), ...env.cflags];
}

export async function ast(unit, env, file, filter) {
  assert(unit.records.has(file) && typeof filter === 'string', 'AST 需要已整理的固定源码');
  const { stdout } = await tool('clang++', [...compilerArgs(unit.directory, env), '-fsyntax-only', '-Xclang',
    '-ast-dump=json', '-Xclang', '-ast-dump-filter=' + filter, join(unit.directory, file)], unit.directory);
  return declarations(stdout);
}

export const kids = (node) => node?.inner ?? [];
export const type = (node) => node?.type?.qualType ?? '';
export const at = (node) => node?.range?.begin?.expansionLoc ?? node?.range?.begin ?? node?.loc;
export const end = (node) => node?.range?.end?.expansionLoc ?? node?.range?.end;

export function anchor(unit, file, node) {
  const offset = at(node)?.offset;
  const { bytes } = unit.records.get(file);
  assert(Number.isInteger(offset) && offset >= 0 && offset < bytes.length, 'AST 缺少固定文件的字节锚点');
  return { file, line: bytes.subarray(0, offset).toString('utf8').split('\n').length };
}

export function sourceRange(unit, file, first, last = first) {
  const start = at(first)?.offset;
  const finish = end(last)?.offset + end(last)?.tokLen;
  const { bytes } = unit.records.get(file);
  assert(Number.isInteger(start) && Number.isInteger(finish) && start >= 0 && finish > start && finish <= bytes.length,
    'AST 缺少直接原文范围');
  return { start, end: finish };
}

export function textRange(unit, file, first, last = first) {
  const { start, end } = sourceRange(unit, file, first, last);
  return unit.records.get(file).bytes.subarray(start, end).toString('utf8');
}

export function method(input, name, unit, file) {
  const result = input.filter((node) => node.name === name && ['CXXConstructorDecl', 'CXXMethodDecl', 'FunctionDecl'].includes(node.kind)
    && kids(node).some((inner) => inner.kind === 'CompoundStmt')
    && node.loc?.file && relative(unit.directory, node.loc.file) === file);
  assert.equal(result.length, 1, '固定文件没有唯一方法 ' + name);
  return result[0];
}

export { tool };

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, posix } from 'node:path';
import { promisify } from 'node:util';
import { declarations } from '../../../src/behavior/clang.mjs';

const exec = promisify(execFile);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const prefixes = {
  'apps/desktop/src/edit_work_scheduler.cpp': { filter: 'EditWork', owner: 'EditWorkScheduler', stateRecord: 'EditWorkAdmissionState' },
  'apps/desktop/src/edit_persistence_state.cpp': { filter: 'EditPersistenceState', owner: 'EditPersistenceState',
    stateRecord: 'EditPersistenceState' },
};
const cache = new Map();

function normalFile(path) {
  assert(typeof path === 'string' && path.split('/').every((part) => part && part !== '.' && part !== '..'
    && /^[A-Za-z0-9_.-]+$/.test(part)), '依赖路径必须是仓内相对源码路径');
  return path;
}

function readGit(repo, revision, path, work) {
  return execFileSync('git', ['--no-replace-objects', '-C', repo, 'show', revision + ':' + normalFile(path)], {
    cwd: work, env: { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1',
      GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' }, timeout: 10_000, maxBuffer: 8 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

async function inputs(options, directory) {
  const read = new Map();
  const edges = [];
  async function add(path) {
    if (read.has(path)) return;
    const data = readGit(options.repo, options.revision, path, directory);
    const text = data.toString('utf8');
    assert(data.equals(Buffer.from(text)), '要求 UTF-8 生产文件');
    read.set(path, { data, sha256: digest(data) });
    assert(read.size <= 24, '本地包含链超过切片预算');
    const output = join(directory, path);
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, data, { flag: 'wx' });
    // Resolve plain textual quoted includes to stage Git files. Semantic
    // extraction and compiler preprocessing below use Clang, not this scan.
    for (const found of text.matchAll(/^\s*#\s*include\s*"([^"]+)"/gm)) {
      const include = normalFile(posix.normalize(posix.join(posix.dirname(path), found[1])));
      edges.push({ including: path, included: include });
      await add(include);
    }
  }
  await add(options.file);
  return { read, edges };
}

export async function tool(command, args, cwd) {
  return exec('nice', ['-n', '12', command, ...args], {
    cwd, env: { PATH: process.env.PATH ?? '', TMPDIR: cwd, ...(process.env.SDKROOT ? { SDKROOT: process.env.SDKROOT } : {}) },
    timeout: 40_000, maxBuffer: 20 * 1024 * 1024,
  });
}

async function parse(options) {
  assert(isAbsolute(options.repo) && isAbsolute(options.work) && /^[a-f0-9]{40}$/.test(options.revision), '需要固定版本与绝对工作目录');
  const model = prefixes[options.file];
  assert(model, '此 Clang 适配器尚未声明该源文件的编译上下文');
  const directory = await mkdtemp(join(options.work, 'clang-ast-'));
  const { read, edges } = await inputs(options, directory);
  const { stdout: cflags } = await tool('pkg-config', ['--cflags', 'Qt6Core', 'Qt6Gui', 'Qt6Concurrent'], directory);
  const { stdout: ast } = await tool('clang++', ['-std=c++20', ...cflags.trim().split(/\s+/).filter(Boolean),
    '-fsyntax-only', '-Xclang', '-ast-dump=json', '-Xclang', '-ast-dump-filter=' + model.filter,
    join(directory, options.file)], directory);
  const { stdout: version } = await tool('clang++', ['--version'], directory);
  return { model, ast: declarations(ast), read, edges, version: version.split('\n')[0], directory, file: options.file };
}

export async function snapshot(options) {
  const key = JSON.stringify([options.repo, options.revision, options.file]);
  if (!cache.has(key)) cache.set(key, parse(options).catch((error) => {
    cache.delete(key);
    throw error;
  }));
  return await cache.get(key);
}

export async function batch(program, input, directory) {
  return await new Promise((resolve, reject) => {
    const child = spawn('nice', ['-n', '12', program], {
      cwd: directory, env: { PATH: process.env.PATH ?? '' }, stdio: ['pipe', 'pipe', 'pipe'],
    });
    const output = [];
    const timer = setTimeout(() => child.kill(), 20_000);
    child.stdout.on('data', (chunk) => output.push(chunk));
    child.stderr.resume();
    child.on('error', (error) => { clearTimeout(timer); reject(error); });
    child.stdin.on('error', reject);
    child.on('close', (status, signal) => {
      clearTimeout(timer);
      if (status === 0) resolve(Buffer.concat(output).toString());
      else reject(Error(`C++ 原件探针退出 ${status ?? signal}`));
    });
    child.stdin.end(input);
  });
}

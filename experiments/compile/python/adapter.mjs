import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./frontend.py', import.meta.url));
const gitEnv = { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1',
  GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };

function inspect({ repo, revision, file, entry, work, inputs }, operation) {
  if (!isAbsolute(repo) || !isAbsolute(work) || !/^[a-f0-9]{40}$/.test(revision)
      || !/^[A-Za-z0-9_.@/-]+\.py$/.test(file) || file.split('/').some(part => !part || part === '..' || part === '.')
      || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(entry)) throw Error('fixed-python-source-required');
  const raw = execFileSync('git', ['--no-replace-objects', '-C', repo, 'cat-file', 'blob', revision + ':' + file],
    { env: gitEnv, maxBuffer: 2_000_000, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] });
  const source = raw.toString('utf8');
  if (!raw.equals(Buffer.from(source))) throw Error('invalid-source-utf8');
  const sha256 = createHash('sha256').update(raw).digest('hex');
  const output = execFileSync('python3', ['-I', '-S', '-B', script], { cwd: work, encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '/usr/bin:/bin', LANG: 'C.UTF-8' },
    input: JSON.stringify({ source, entry, operation, inputs }), maxBuffer: 1_000_000, timeout: 5000,
    stdio: ['pipe', 'pipe', 'ignore'] });
  const { line, ...result } = JSON.parse(output);
  const sources = Number.isSafeInteger(line) ? [{ file, line, sha256 }] : [];
  return { ...result, sources };
}

export async function compile(options) {
  try { return inspect(options, 'compile'); }
  catch { return { ok: false, reason: 'python-source-or-toolchain-unavailable' }; }
}

function execute(options, operation) {
  const result = inspect(options, operation);
  if (!result.ok) throw Error(result.reason);
  writeFileSync(join(options.work, 'slice.py'), result.slice + '\n', { flag: 'wx' });
  return result.observations;
}

export async function run(options) {
  return execute(options, 'run');
}

export async function captureBoundary(options) {
  return execute(options, 'boundary');
}

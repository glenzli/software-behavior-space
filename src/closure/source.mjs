import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { join, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sources } from '../../experiments/recognition/judge/fixtures.mjs';
import { sha256 } from '../../experiments/recognition/judge/slices.mjs';

export function original(name) {
  assert(['book1', 'book2'].includes(name), 'UNREVIEWED_CASE');
  const pin = sources.find(s => s.id === name);
  const parent = process.env.SBS_REPO_ROOT ?? fileURLToPath(new URL('../../../', import.meta.url));
  assert(isAbsolute(parent), 'REPO_ROOT_MUST_BE_ABSOLUTE');
  const bytes = execFileSync('git', ['--no-replace-objects', '-C', join(parent, pin.repo),
    'cat-file', 'blob', pin.revision + ':' + pin.file], {
    env: { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
    maxBuffer: 100_000, timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'],
  });
  assert.equal(sha256(bytes), pin.sha256, 'SOURCE_PIN_CHANGED');
  return bytes;
}

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../recognition/judge/slices.mjs';
import { sources } from '../recognition/judge/fixtures.mjs';

const pins = JSON.parse(readFileSync(new URL('pins.json', import.meta.url)));
export function pin(version) {
  assert(['book1', 'book2'].includes(version), 'UNREVIEWED_CASE');
  const row = pins[version];
  const source = sources.find(s => s.id === version);
  assert(source.revision === row.revision, 'INCONSISTENT_VERSION');
  return { ...row, tsFile: source.file, sourceSHA: source.sha256 };
}

// A fixed, manually reviewed Rust boundary, not a general Rust frontend.
// Every supporting file and range is pinned. Source text stays local.
export function readBoundary(version) {
  const { revision, files } = pin(version);
  const root = process.env.SBS_REPO_ROOT ?? fileURLToPath(new URL('../../../', import.meta.url));
  assert(isAbsolute(root), 'INVALID_REPO_ROOT');
  const spans = {};
  for (const [role, file] of Object.entries(files)) {
    const bytes = execFileSync('git', ['--no-replace-objects', '-C', join(root, 'storybook-co-editor'),
      'cat-file', 'blob', revision + ':' + file.file], {
      timeout: 5000, maxBuffer: 500000, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
    });
    assert.equal(sha256(bytes), file.sha256, 'STALE_BOUNDARY_SOURCE');
    const lines = bytes.toString('utf8').split('\n');
    spans[role] = {};
    for (const [name, [from, to, digest]] of Object.entries(file.spans)) {
      const part = lines.slice(from - 1, to).join('\n');
      assert.equal(sha256(part), digest, 'STALE_BOUNDARY_ANCHOR');
      spans[role][name] = part;
    }
  }
  return spans;
}

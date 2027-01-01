import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archives, localLinks, validatePortable, verifyArchiveAt } from './check.mjs';

const root = new URL('./', import.meta.url);

test('the main bundle passes against the published plan anchor', async () => {
  const main = archives[0];
  const { verified } = await verifyArchiveAt(root, main.planSeal, 'evidence/');
  assert.equal(verified.stage, 'audit');
  assert.equal(verified.result.pairs.length, 4);
  assert.equal(verified.result.incomplete, true);
  await assert.rejects(verifyArchiveAt(root, '0'.repeat(64), 'evidence/'), /锚点/);
});

test('missing stages fail with relative paths and no silent partial success', async () => {
  await assert.rejects(verifyArchiveAt(root, archives[0].planSeal, '.missing-verification-fixture/'), error => {
    assert.equal(error.code, 'ARCHIVE_MISSING');
    assert.deepEqual(error.paths, ['freeze', 'plan', 'run', 'audit']
      .map(stage => '.missing-verification-fixture/' + stage + '.json'));
    assert.doesNotMatch(error.message, /\/(?:Users|home|private)\//);
    return true;
  });
});

test('the supplement verifies with the escaped regex literals preserved in its plan', async () => {
  const { planSeal } = archives[1];
  const { verified } = await verifyArchiveAt(root, planSeal, 'supplement/');
  assert.equal(verified.stage, 'audit');
  assert.equal(verified.result.incomplete, true);
});

test('private path shapes in archive keys and values are rejected without printing their contents', () => {
  const cases = [{ path: 'C:\\synthetic-private\\output.json' }, { '\\\\server\\share': true }, { path: '/mnt/synthetic-private/config.json' }];
  for (const value of cases) {
    assert.throws(() => validatePortable(value), { message: /敏感绝对路径形状/ });
  }
});

test('local link checking ignores remote URLs, fragment links and examples inside fenced code', () => {
  const text = [
    '[目录](../docs/prospective.md#example)', '[附件](<notes with spaces.md> "title")',
    '[外部](https://example.com/q)', '[当前锚点](#example)', '\u0060\u0060\u0060md',
    '[示例](placeholder.md)', '\u0060\u0060\u0060',
  ].join('\n');
  assert.deepEqual(localLinks(text), ['../docs/prospective.md', 'notes with spaces.md']);
});

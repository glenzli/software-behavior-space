import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { extractEffect } from '../../src/commitment/frontend.mjs';
import { original } from '../../src/closure/source.mjs';

const book1 = original('book1');
const book2 = original('book2');
const order = ['prePrepare', 'nativeInvoke', 'receiptCheck', 'postPrepare', 'apply'];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function anchorsMatch(bytes, anchors) {
  const text = bytes.toString('utf8');
  const lines = [0, ...[...text.matchAll(/\n/g)].map(match => match.index + 1)];
  for (const at of Object.values(anchors)) {
    assert.equal(at.file, 'app/src/components/studio/useIllustrationQueue.ts');
    const start = lines[at.line - 1] + at.column - 1;
    const end = lines[at.endLine - 1] + at.endColumn - 1;
    assert(end > start);
    assert.equal(at.sha256, sha(text.slice(start, end)));
  }
}

test('qualifies preparation, the one direct IPC, filename comparison, and local apply in both originals', () => {
  for (const [bytes, version, lines, retry] of [
    [book1, 'book1', [304, 305, 306, 307, 315], 'none'],
    [book2, 'book2', [565, 566, 571, 590, 590], 'stale-revision'],
  ]) {
    const result = extractEffect(bytes);
    assert.equal(result.format, 'sbs.commitment-effect/1');
    assert.equal(result.version, version);
    assert.equal(result.sourceSHA, sha(bytes));
    assert.equal(result.sourceReceipt.sourceSHA, result.sourceSHA);
    assert.equal(result.sourceReceipt.syntaxOnly, true);
    assert.equal(result.authority, 'SYNTAX_ONLY');
    assert.equal(result.localRetry, retry);
    assert.deepEqual(result.order, order);
    assert.deepEqual(order.map(name => result.anchors[name].line), lines);
    assert.deepEqual([result.receipt.command, result.receipt.directNativeSites, result.receipt.filename, result.receipt.mismatch],
      ['storyboard_promote', 1, 'equals-candidate', 'CODEX_IMAGE_VARIANT_INVALID']);
    anchorsMatch(bytes, result.anchors);
    assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
  }
});

test('the newer preparation loop and native rejection mapping have distinct anchors', () => {
  const old = extractEffect(book1);
  const next = extractEffect(book2);
  assert.deepEqual(old.preparation, { helper: 'verify', before: 'checked-revision', after: 'checked-revision', retry: null });
  assert.deepEqual([old.anchors.prepareCall.line, old.anchors.prepareFreshCheck.line], [298, 301]);
  assert.equal(old.receipt.rejectionMapping, null);
  assert.deepEqual(next.preparation.retry, {
    caughtError: 'STALE_PROJECT_STATE', repeatedUnchanged: 'rethrow', scope: ['prepareGeneration', 'freshTargetChecks', 'run'],
    outside: ['initialTargetRead', 'nativeInvoke', 'filenameCheck'], repeats: ['preparation', 'apply'], eventualCompletion: 'UNKNOWN',
  });
  assert.deepEqual(['retryLoop', 'prepareFirstCheck', 'prepareCall', 'localRun', 'staleFilter', 'repeatedStale', 'nativeRejection']
    .map(name => next.anchors[name].line), [532, 534, 538, 543, 545, 547, 566]);
  assert.equal(next.receipt.rejectionMapping, 'CandidateAssetError');
  assert.deepEqual(next.receipt.assetCodes, ['CODEX_IMAGE_SOURCE_MISSING', 'CODEX_IMAGE_VARIANT_INVALID', 'CODEX_IMAGE_INVALID',
    'CODEX_IMAGE_SIZE_INVALID', 'CODEX_IMAGE_DIMENSIONS_INVALID']);
});

test('rejects changes to invocation, name acceptance, retry guard, and terminal layout', () => {
  const text = book2.toString('utf8');
  for (const [from, to] of [
    ["'storyboard_promote', { workspaceId", "'storyboard_other', { workspaceId"],
    ['if (filename !== candidate)', 'if (filename === candidate)'],
    ['rejectedRevision === attemptedRevision', 'rejectedRevision !== attemptedRevision'],
  ]) {
    assert.equal(text.split(from).length, 2);
    assert.throws(() => extractEffect(Buffer.from(text.replace(from, to))), { code: 'COMMITMENT_UNREVIEWED_SOURCE' });
  }
  assert.throws(() => extractEffect(Buffer.concat([book1, Buffer.from('\n// Altered exact source.\n')])),
    { code: 'COMMITMENT_UNREVIEWED_SOURCE' });
  assert.throws(() => extractEffect('source path'), { code: 'COMMITMENT_SOURCE_BYTES' });
});

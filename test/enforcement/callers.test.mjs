import assert from 'node:assert/strict';
import test from 'node:test';
import { analyze } from '../../src/enforcement/callers.mjs';
import { original } from '../../src/closure/source.mjs';

let bytes;
let report;

function originalBytes() {
  return bytes ??= original('book2');
}

function analysis() {
  return report ??= analyze(originalBytes());
}

test('three fixed lexical awaits cross the applying update before the promotion boundary', () => {
  const { source, promote, callers, controls } = analysis();
  assert.equal(source.revision, '9e3353d39418f1577248dfe74d986099ebd4e16f');
  assert.equal(source.blob, '9d3ec6cd19b918790cc14124407c6bd29838075d');
  assert.equal(source.sha256, 'c9d93aa7c5fb32ca10fa59034d977f6964ad77ceee0ac772d58ddc5994fa1e50');
  assert.equal(source.compiler.version, '6.0.3');
  assert.deepEqual(callers.map(site => [
    site.id, site.applying.status, site.applying.line, site.await.line, site.currentCallback?.evidence ?? null,
  ]), [
    ['automatic', 'applying', 1170, 1171, null],
    ['accept', 'applying', 1331, 1333, 'PLAIN_SOME'],
    ['acceptRenderedAttempt', 'applying', 1364, 1366, 'OPEN'],
  ]);
  assert.deepEqual(['guard', 'add', 'tryAt', 'await', 'release'].map(name => promote[name].line), [918, 919, 920, 921, 925]);
  assert.equal(promote.capability, 'promoteStudioIllustration');
  assert.equal(promote.releaseWhen, 'protected-try-exits');
  assert.equal(promote.settlement, 'UNKNOWN');
  assert.equal(controls.updateJob.jobRefWrite.line, 647);
});

test('manual guards return false while the automatic key read precedes drawing', () => {
  const [automatic, accept, attempt] = analysis().callers;
  assert.equal(automatic.priorGuard, null);
  assert.equal(automatic.queueFilter.onPresent, 'skip-item');
  assert.equal(automatic.queueFilter.line, 1014);
  assert.equal(automatic.queueFilter.copiedAt.line, 1023);
  assert.equal(automatic.queueFilter.interveningAwait.line, 1158);
  assert.equal(automatic.queueFilter.phaseApplying.line, 1169);
  assert.equal(automatic.queueFilter.refreshAtPromote, true);
  for (const [site, line] of [[accept, 1323], [attempt, 1356]]) {
    assert.equal(site.queueFilter, null);
    assert.equal(site.priorGuard.line, line);
    assert.equal(site.priorGuard.onPresent, 'return-false');
    assert.deepEqual(site.priorGuard.fields, ['job.workspaceId', 'job.page.id', 'job.region?.id']);
    assert.equal(site.priorGuard.gap.kind, 'opaque');
    assert.ok(site.priorGuard.gap.blockers.some(item => item.line === site.applying.line && item.kind === 'call'));
  }
});

test('the baseline path occupies the same ref before entering its protected region', () => {
  const { storage } = analysis();
  assert.deepEqual(storage.reads.map(row => row.line), [918, 1014, 1228, 1323, 1356, 1424]);
  assert.deepEqual(storage.writes.map(row => [row.owner, row.op, row.line]), [
    ['promote', 'add', 919], ['promote', 'delete', 925],
    ['setIllustrationBaseline', 'add', 1456], ['setIllustrationBaseline', 'delete', 1482],
  ]);
  const baseline = storage.baseline;
  assert.ok(baseline.beforeAdd.some(item => item.kind === 'call' && item.line === 1425));
  assert.equal(baseline.protection.gap, 'opaque');
  assert.deepEqual(baseline.protection.blockers.map(item => [item.kind, item.line]), [['call', 1457]]);
  assert.equal(baseline.protection.tryAt.line, 1458);
  assert.deepEqual(baseline.awaits.map(item => item.line), [1461, 1463]);
  assert.equal(baseline.protection.finallyFirstDelete.candidate, true);
  assert.equal(baseline.release.line, 1482);
  assert.equal(baseline.guarantee, 'unknown');
});

test('the exposed stop action is guarded by drawing status and drawing phase', () => {
  const { stopJob } = analysis().controls;
  assert.deepEqual([
    stopJob.inflightPresence.line, stopJob.drawingStatus.line, stopJob.callsCancelDrawing.line,
    stopJob.drawingPhase.line, stopJob.markCancelled.line, stopJob.drawingCancelRequest.line,
  ], [1385, 1385, 1386, 878, 879, 881]);
  assert.equal(stopJob.applyingAbort, 'UNESTABLISHED');
});

test('a changed writer, busy exit, or source suffix requires a fresh qualification', () => {
  const source = originalBytes().toString('utf8');
  const changes = [
    source.replace('    promoting.current.add(key);\n    setBaselinePending',
      '    promoting.current.add(key);\n    promoting.current.add(key);\n    setBaselinePending'),
    source.replace('    if (promoting.current.has(key)) return false;', '    if (promoting.current.has(key)) return true;'),
    source + '\n// source suffix\n',
  ];
  for (const changed of changes) {
    assert.notEqual(changed, source);
    assert.throws(() => analyze(Buffer.from(changed)), /CALLER_SOURCE_PIN_CHANGED/);
  }
  assert.throws(() => analyze({ source }), /CALLER_SOURCE_PIN_CHANGED/);
});

test('the report carries relative sources and hashed locations', () => {
  const value = analysis();
  assert.equal(value.format, 'sbs.enforcement.callers/1');
  assert.equal(value.source.file, 'app/src/components/studio/useIllustrationQueue.ts');
  const anchors = [
    ...value.callers.map(site => site.await), ...value.storage.reads, ...value.storage.writes, value.controls.stopJob.drawingPhase,
  ];
  assert.ok(anchors.every(anchor => Number.isSafeInteger(anchor.line) && anchor.line > 0
    && Number.isSafeInteger(anchor.column) && anchor.column > 0 && /^[0-9a-f]{64}$/.test(anchor.sha256)));
  assert.doesNotMatch(JSON.stringify(value), /\/(?:Users|private|home)\/|const promote|setBaselinePending\(/);
});

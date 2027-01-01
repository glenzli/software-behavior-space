import assert from 'node:assert/strict';
import test from 'node:test';
import { compare } from './compare.mjs';
import { verify } from './judge/index.mjs';
import { defaults, inputs, issue, json } from './pipeline.mjs';

const { ts, records } = await inputs();
const contract = defaults();
const manual = json(new URL('./manual.json', import.meta.url));
const bundle = issue(records, contract);
const tsRecords = records.slice(0, ts.records.length);
const certificates = bundle.certificates.slice(0, ts.records.length);
const judge = verify();

test('all source candidates and source-predicted callback admissions match independent records', () => {
  const result = compare(tsRecords, certificates, judge, manual, contract);
  assert.deepEqual([result.manual.denominator, result.manual.scanned], [40, 40]);
  assert.deepEqual(result.manual.agreement, {
    selected: { QUALIFIED: 9, UNKNOWN: 0, BLOCKED: 0, missing: 0 },
    unselected: { QUALIFIED: 0, UNKNOWN: 29, BLOCKED: 2 },
  });
  assert(Object.values(result.manual.differences).every(rows => rows.length === 0));
  assert.deepEqual(result.manual.blocked.map(row => [row.record, row.line]), [['book0', 247], ['midi', 112]]);
  assert(result.manual.stopResults.some(row => row.record === 'midi' && row.line === 112 && row.verdict === 'BLOCKED'));
  assert.deepEqual(result.original.totals, { cases: 42, MATCH: 42, MISMATCH: 0, UNKNOWN: 0 });
  assert.deepEqual(result.original.roles.map(row => row.minimumRead.inferred),
    ['page', 'page', 'target', 'target', 'target', 'workspace-target']);
  assert(result.original.roles.every(row => row.minimumRead.verdict === 'MATCH'));
  assert.deepEqual([result.rhythm.splitStore.writesBeforeHeard, result.rhythm.splitStore.writesAfterHeard], [2, 2]);
});

test('two binary outcome probes suffice and the family plan is independent of actual outcomes', () => {
  const result = compare(tsRecords, certificates, judge, manual, contract);
  assert.equal(result.selection.minimum, 2);
  assert.deepEqual(result.selection.selected, ['same-page-different-region', 'same-page-same-region-cross-workspace']);
  assert(result.selection.predictions.every(row => new Set(Object.values(row.answers)).size < result.selection.candidates.length));
  const changed = structuredClone(judge);
  changed.storybook.book2.promote.find(row => row.id === 'same-page-same-region-cross-workspace').secondEntered = false;
  const checked = compare(tsRecords, certificates, changed, manual, contract);
  assert.deepEqual(checked.selection, result.selection);
  const last = checked.original.roles.at(-1);
  assert.equal(last.minimumRead.inferred, 'target');
  assert.equal(last.minimumRead.source, 'workspace-target');
  assert.equal(last.minimumRead.verdict, 'MISMATCH');
  assert.equal(checked.original.totals.MISMATCH, 1);
  assert.deepEqual(last.answers.map(row => row.predicted), result.original.roles.at(-1).answers.map(row => row.predicted));
});

test('stale bindings and absent exact identity stay separate from a negative admission prediction', () => {
  const corrupted = structuredClone(judge);
  corrupted.sources[0].sha256 = 'f'.repeat(64);
  assert.throws(() => compare(tsRecords, certificates, corrupted, manual, contract), /文件绑定不同/);
  const invalid = structuredClone(certificates);
  invalid[0].recordDigest = 'f'.repeat(64);
  assert.throws(() => compare(tsRecords, invalid, judge, manual, contract), /TS 证书记录绑定不同/);

  const unknown = structuredClone(certificates);
  unknown[0].sites.find(row => row.line === 296).identityDigest = null;
  const result = compare(tsRecords, unknown, judge, manual, contract);
  assert.equal(result.original.totals.UNKNOWN, 7);
  assert.equal(result.original.totals.MISMATCH, 0);
  assert(result.original.roles[0].answers.every(row => row.predicted === null && row.verdict === 'UNKNOWN'));
});

import assert from 'node:assert/strict';
import { captureNative, expectedTests, files, nativeIndexes, revisions } from './capture.mjs';
import { effectModel, expectedRows } from './model.mjs';
import { direct, hash } from './offline.mjs';

export const spec = {
  id: 'shadow',
  repo: 'shadow',
  language: 'Rust / SQLite / C++',
  revisions,
  question: '有旧的表面值却没有旧头序列时，批量操作可以安全提交吗？',
  observe: ['持久化决策头和两字段值', '确切账本序号及前驱', '已提交相册和成员数', '拒绝结果'],
  actions: ['append_photo_decision_event', 'apply_review_batch', 'undo_review_batch'],
  unknown: ['崩溃恢复与底层 I/O 故障', '任意调度公平性与 SQLite 配置变化', '未提取的客户端或后端调用'],
};

const originalLineage = [
  'f68869fa0c711fdca07d4ef8d7848a8f3a5e98762fd56dd3b12d012cbbfa298e',
  'a1b2edb081a44e5a9a0441ffeffb784a6e94cdf2cb0828f563a2060fe2bfff23',
  'a1b2edb081a44e5a9a0441ffeffb784a6e94cdf2cb0828f563a2060fe2bfff23',
  'c80eab3af5954caedf44820414699169e062e5c596c60465fc76a020622381c8',
  'c80eab3af5954caedf44820414699169e062e5c596c60465fc76a020622381c8',
];
const stages = ['single', 'batch', 'desktop-guard', 'undo', 'latest'];
const controls = Object.freeze({
  noFront: ['frontHead'],
  noHeads: ['frontHead', 'sqlHead'],
  earlyCommit: ['undoLateRejectBeforeCommit'],
});
const isHex = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const sourceDigest = '90f911d0a77ac780302e62781de5d4157b3e63707124c544078574c526d1b0cd';

function normalizeDetails(versions) {
  return versions.map(version => [
    version.revision,
    Object.entries(version.files).sort(([a], [b]) => a.localeCompare(b)),
    Object.entries(version.facts).sort(([a], [b]) => a.localeCompare(b))
      .map(([key, fact]) => [key, fact.value, fact.file, fact.line]),
  ]);
}

export function provenanceDigest(evidence) {
  return hash(JSON.stringify(normalizeDetails(evidence.versions)));
}

export async function capture(options) {
  return { format: 'sbs.shadow-maintenance/1', ...await captureNative(options) };
}

function policyRows(evidence) {
  const latest = evidence.native.at(-1);
  return ['single-clean', 'single-aba'].map(id => {
    const row = latest.rows.find(entry => entry.id === id);
    const [head, flag, rating] = row.before.second;
    // Both staged requests reference the first observed, pre-ABA seed event.
    const expectedHead = row.before.events[0][0];
    const headEqual = head === expectedHead;
    assert.equal(row.outcome === 'accepted', headEqual);
    return { id: latest.revision.slice(0, 8) + '/' + id, seen: { flag, rating },
      detail: { headEqual }, truth: headEqual };
  });
}

export function verify(evidence) {
  assert.equal(evidence.format, 'sbs.shadow-maintenance/1');
  assert.deepEqual(evidence.versions.map(version => version.revision), revisions);
  assert.deepEqual(evidence.dependencies, direct);
  assert.ok(isHex(evidence.inputLock));
  assert.equal(provenanceDigest(evidence), sourceDigest);
  for (const [index, version] of evidence.versions.entries()) {
    assert.equal(version.files[files.decision], originalLineage[index]);
    for (const fact of Object.values(version.facts)) {
      assert.deepEqual(Object.keys(fact).sort(), ['file', 'line', 'value']);
      assert.ok(isHex(version.files[fact.file]));
      assert.ok(Number.isInteger(fact.line) && fact.line > 0);
      assert.equal(typeof fact.value, 'boolean');
    }
  }
  const latest = evidence.versions.at(-1);
  for (const [control, toggles] of Object.entries(controls)) {
    const expected = structuredClone(latest.facts);
    for (const name of toggles) expected[name].value = false;
    assert.deepEqual(evidence.negativeFacts[control], expected);
  }
  assert.deepEqual(evidence.native.map(version => version.revision), nativeIndexes.map(index => revisions[index]));
  for (const [position, actual] of evidence.native.entries()) {
    const index = nativeIndexes[position];
    assert.match(actual.sqlite, /^[0-9]+\.[0-9]+\.[0-9]+$/);
    assert.deepEqual(actual.tests, expectedTests(index >= 1, index >= 3));
    assert.deepEqual(actual.rows, expectedRows(index));
    assert.ok(Object.values(actual.projections).every(isHex));
  }
  const [clean, aba] = policyRows(evidence);
  assert.deepEqual(clean.seen, aba.seen);
  assert.notEqual(clean.truth, aba.truth);
  const latestRows = evidence.native.at(-1).rows;
  const negative = latestRows.filter(record =>
    record.id.includes('no-front') || record.id.includes('no-both') || record.id.includes('early-commit'));
  return {
    summary: '同一星标和旗标可对应不同决策头。原件拒绝 ABA 的过期请求，并回滚批量前缀与相册；只保留 SQL 头守卫无法阻止空目标首写。',
    sourceVersions: revisions.length,
    nativeVersions: nativeIndexes.length,
    nativeSchedules: evidence.native.reduce((sum, version) => sum + version.rows.length, 0),
    originalTestRuns: evidence.native.reduce((sum, version) => sum + version.tests.length, 0),
    policyWitness: [clean, aba],
    controls: negative.map(record => ({ id: record.id, outcome: record.outcome, before: record.before, after: record.after })),
    unknown: spec.unknown,
  };
}

export function policyFacts(evidence) {
  verify(evidence);
  return policyRows(evidence);
}

export function models(evidence) {
  verify(evidence);
  const latest = evidence.versions.at(-1);
  return [
    ...evidence.versions.map((version, i) => effectModel('shadow-' + stages[i], version, 'real', version.facts)),
    ...Object.keys(controls).map(control => effectModel('shadow-' + control, latest, 'control',
      evidence.negativeFacts[control])),
  ];
}

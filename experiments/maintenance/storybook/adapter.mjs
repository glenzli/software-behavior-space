import assert from 'node:assert/strict';
import { captureNative } from './capture.mjs';
import { controlsFor, fixtures } from './fixtures.mjs';
import { replay, retryModel } from './model.mjs';
import { hash, revisions, sourceFile, testFile } from './source.mjs';
import { upstreamSelector } from './upstream.mjs';

export const spec = {
  id: 'storybook',
  repo: 'storybook-co-editor',
  language: 'TypeScript',
  revisions,
  question: '连续过期时，是否还应重试取决于已失败的版本和再读到的版本吗？',
  observe: ['每次准备携带的预期版本', '每次运行收到的版本', '再读版本', '结果与尝试次数'],
  actions: ['withPreparedArtwork'],
  unknown: ['真实模型与本地写入', '无限版本变化、外部取消与调度', '未抽取的队列、转移和后端入口'],
};
const stages = ['fixed-cap', 'revision-progress', 'outer-transfer', 'latest'];
const isHex = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const sourceDigest = 'ba16d5915bdb3bbb78c51a6ce7f04535131381a5f445168bd532f2e9208cead5';

export function provenanceDigest(evidence) {
  const normalized = [...evidence.versions, evidence.control].map(version => [
    version.revision, version.fileHash, version.helperHash,
    Object.entries(version.facts).sort(([a], [b]) => a.localeCompare(b)).map(([name, fact]) =>
      [name, fact.file, fact.line, fact.value, fact.scope]),
  ]);
  const { revision, path, sha256, tests, mode } = evidence.upstream;
  return hash(JSON.stringify([normalized, [revision, path, sha256, mode,
    tests.map(test => [test.title, test.status])]]));
}

export async function capture(options) {
  return { format: 'sbs.storybook-maintenance/1', ...await captureNative(options) };
}

export function verify(evidence) {
  assert.equal(evidence.format, 'sbs.storybook-maintenance/1');
  assert.match(evidence.typescript, /^[0-9]+\.[0-9]+\.[0-9]+$/);
  assert.deepEqual(evidence.fixtures, fixtures);
  assert.deepEqual(evidence.versions.map(version => version.revision), revisions);
  assert.equal(provenanceDigest(evidence), sourceDigest);
  for (const version of [...evidence.versions, evidence.control]) {
    for (const fact of Object.values(version.facts)) {
      assert.deepEqual(Object.keys(fact).sort(), ['file', 'line', 'scope', 'value']);
      assert.equal(fact.file, sourceFile);
      assert.equal(typeof fact.value, 'boolean');
      assert.ok(Number.isInteger(fact.line) && fact.line > 0);
      assert.ok(['helper', 'outer'].includes(fact.scope));
    }
  }
  for (const [index, version] of evidence.versions.entries()) {
    assert.ok(isHex(version.compiled));
    assert.deepEqual(version.outputs, fixtures.map(fixture =>
      replay(fixture, { fixedLimit: index === 0, reread: index !== 0 })));
    assert.equal(version.facts.clientTransferAdmissionGuard.value, index >= 2);
    assert.equal(version.facts.clientTransferAdmissionGuard.scope, 'outer');
  }
  const latest = evidence.versions.at(-1);
  assert.deepEqual(evidence.control.outputs, fixtures.filter(controlsFor)
    .map(fixture => replay(fixture, { fixedLimit: false, reread: false })));
  assert.ok(isHex(evidence.control.compiled));
  assert.equal(evidence.control.revision, latest.revision);
  assert.equal(evidence.control.facts.requiresSameReread.value, false);
  assert.equal(evidence.upstream.revision, latest.revision);
  assert.equal(evidence.upstream.path, testFile);
  assert.ok(isHex(evidence.upstream.sha256));
  assert.equal(evidence.upstream.mode, 'mocked-node');
  assert.equal(evidence.upstream.tests.length, 3);
  for (const test of evidence.upstream.tests) {
    assert.match(test.title, new RegExp(upstreamSelector));
    assert.equal(test.status, 'passed');
  }
  const byId = id => latest.outputs.find(row => row.id === id);
  const staircase = Array.from({ length: 7 }, (_, m) => ({ m, attempts: byId('staircase-' + m).prepares.length }));
  for (const { m, attempts } of staircase) assert.equal(attempts, 2 * m + 2);
  const progressing = byId('repeat-then-reread-moves');
  const negative = evidence.control.outputs.find(row => row.id === progressing.id);
  assert.equal(progressing.outcome.kind, 'return');
  assert.equal(negative.outcome.kind, 'throw');
  assert.equal(evidence.versions[0].outputs.find(row => row.id === 'more-than-three-run').prepares.length, 3);
  assert.equal(byId('more-than-three-run').prepares.length, 5);
  return {
    summary: '旧版第三次过期即停。新版在同一尝试版本连续失败且再读仍相同才停，重读看到进展时可以继续。',
    sourceVersions: revisions.length,
    nativeProbes: revisions.length * fixtures.length,
    upstreamTests: evidence.upstream.tests.length,
    staircase,
    rereadControl: { original: progressing.outcome, withoutReread: negative.outcome },
    unknown: spec.unknown,
  };
}

export function models(evidence) {
  verify(evidence);
  return [
    ...evidence.versions.map((version, index) =>
      retryModel('storybook-' + stages[index], version, 'real', sourceFile)),
    retryModel('storybook-remove-reread', evidence.control, 'control', sourceFile),
  ];
}

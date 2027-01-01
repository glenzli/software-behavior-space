import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { captureNative, paths } from './capture.mjs';
import { fixtures } from './fixtures.mjs';
import { infer, verifyCertificate } from './proof.mjs';

export const spec = {
  id: 'vox',
  repo: 'vox',
  peerRepo: 'wave',
  afterRepo: 'wave',
  language: 'Rust',
  before: 'f63f1a7c02ccee3af76c7d80e51dd7807ddec9b0',
  after: 'cf34e65de3b8ca73e1b163ba144320520d5403f5',
  question: 'Vox 和 Wave 的 Replace 预算何时等价，显示毫秒在哪些输入上需要细化到精确帧数？',
  observe: ['预算接受或拒绝', '取整后的显示毫秒', '取整替代的误接收'],
  actions: ['check replace frame budget'],
  unknown: ['协议身份校验与上下游完整执行', '合法数值域外的端点行为', '取整以外的显示和剪辑行为'],
};
const endpoints = {
  vox: { repo: spec.repo, revision: spec.before },
  wave: { repo: spec.peerRepo, revision: spec.after },
};
const sourceHashes = {
  vox: [
    '28c48112633ccf21167c9ac23c91f0046dc3dec9f8782dc07d3024e7af9d509a',
    '021c4492f854836aa9e888d9aea696db2cf0dda6b28f6592f16a466526b329c6',
    '50103fa062ddd4c4980423b2f34934dde6a70ea1b032685b2b821c5544023e19',
    '4ddeb09d4ebbbd043cfb897ad112071dd7d5a74391884fecb03c4036f492798e',
  ],
  wave: [
    'd26a40f2d9ee7fc8f2d27a79f8362eac703efc98168ba34ef1d2550e291ad18d',
    '839f7458ba752e7dee5c1356a77ad295477a8c5661e77c5fff93fbb6b497d142',
    'b3ed6c469de6c55c9bd217631ff51737ace7dd5378faf48b86b9feb84f03d975',
    '73a3ba467a92a42c63dc9992e407cd6d6f33e8be66849ff185a84c9d115e5355',
  ],
};
const reject = {
  vox: 'dubbing_over_budget',
  wave: 'Vox voice is longer than the replacement range; shorten or regenerate it',
};
const leanProof = {
  checkedWith: 'Lean 4.37.1',
  checkCommand: ['lean', '-j', '1', 'experiments/transfer/vox/Budget.lean'],
  sha256: '6c4995779b284d131f7c065f07056febe404ffd056f093a4f48b3ef15aea7197',
};
const pairs = [
  ['vox-exact', 'vox-upstream-over'],
  ['wave-exact', 'wave-upstream-over'],
  ['nondivisible-fit', 'nondivisible-over'],
];

export async function capture(options) {
  return { format: 'sbs.vox-wave-budget/1', ...await captureNative(spec, options), leanProof };
}

function challengeRows(evidence) {
  return Object.entries(endpoints).flatMap(([endpoint, { revision }]) => pairs.flat().map(id => {
    const input = evidence.fixtures.find(input => input.id === id);
    const row = evidence.records.find(record => record.id === id);
    const status = row[endpoint] === 'OK' ? 'observed' : 'rejected';
    const display = endpoint === 'vox' ? row.voxDisplay : row.waveDisplay;
    return {
      id: 'vox-wave/' + endpoint + '/' + id,
      scope: endpoint + '@' + revision + '/replace-budget',
      prefix: '构造 ' + input.frames + ' 帧、' + input.rate + ' Hz 的预算输入',
      coarse: { displayedMs: display, sampleRateHz: input.rate },
      facets: { frames: input.frames },
      continuation: 'Replace(' + input.start + ', ' + input.end + ')',
      status,
      answer: row[endpoint],
    };
  }));
}

export function challenges(evidence) {
  verify(evidence);
  return challengeRows(evidence);
}

export function verify(evidence) {
  assert.equal(evidence.format, 'sbs.vox-wave-budget/1');
  assert.deepEqual(evidence.endpoints, endpoints);
  assert.deepEqual(evidence.leanProof, leanProof);
  assert.equal(createHash('sha256').update(readFileSync(new URL('./Budget.lean', import.meta.url))).digest('hex'),
    leanProof.sha256, 'Lean proof file differs from its verified revision');
  for (const [endpoint, names] of Object.entries(paths)) {
    const expected = Object.fromEntries(names.map((name, index) => [name, sourceHashes[endpoint][index]]));
    assert.deepEqual(evidence.originals[endpoint], expected);
  }
  assert.deepEqual(evidence.command, ['rustc', '--edition=2021', '-C', 'overflow-checks=yes', '-C',
    'codegen-units=1', '--emit=link,mir', '--out-dir', '.', 'budget.rs']);
  assert.match(evidence.rustc, /^rustc [0-9]/);
  assert.match(evidence.projectedSource, /^[0-9a-f]{64}$/);
  assert.match(evidence.mir.sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(evidence.mir.checks, {
    vox: { checkedMultiply: true, checkedSubtract: true, saturatingSubtract: false, strictGreater: true },
    wave: { checkedMultiply: true, checkedSubtract: false, saturatingSubtract: true, strictGreater: true },
  });
  const bounds = verifyCertificate(evidence.certificate, evidence.normalizedForms);
  assert.deepEqual(evidence.fixtures, fixtures);
  const decisions = fixtures.map(infer);
  const expected = decisions.map(row => row.status === 'unknown' ? row : ({
    id: row.id,
    status: row.status,
    vox: row.accepted ? 'OK' : reject.vox,
    wave: row.accepted ? 'OK' : reject.wave,
    voxDisplay: row.display,
    waveDisplay: row.display,
    roundedAccepted: row.roundedAccepted,
  }));
  assert.deepEqual(evidence.records, expected);
  const rows = challengeRows(evidence);
  for (let index = 0; index < rows.length; index += 2) {
    const [first, second] = rows.slice(index, index + 2);
    assert.equal(first.scope, second.scope);
    assert.deepEqual(first.coarse, second.coarse);
    assert.equal(first.continuation, second.continuation);
    assert.equal(first.status, 'observed');
    assert.equal(second.status, 'rejected');
    assert.notEqual(first.answer, second.answer);
  }
  return {
    summary: '在证书限定的数值域内，Vox 与 Wave 的 Replace 预算同为精确帧数不等式。显示时长等于窗口时需要细化到帧数。',
    endpointJudgments: 2 * decisions.filter(row => row.status === 'observed').length,
    adaptive: Object.fromEntries(['budget-bypass', 'accept-from-display', 'reject-from-display', 'refine-frames']
      .map(decision => [decision, decisions.filter(row => row.decision === decision).length])),
    roundedFalseAccepts: decisions.filter(row => row.accepted === false && row.roundedAccepted).map(row => row.id),
    outsideDomain: decisions.filter(row => row.status === 'unknown'),
    challengePairs: rows.length / 2,
    bounds: { lhsMax: bounds.lhsMax, rhsMax: bounds.rhsMax, roundingNumeratorMax: bounds.roundingNumeratorMax },
    unknown: spec.unknown,
  };
}

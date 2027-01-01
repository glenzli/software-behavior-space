import assert from 'node:assert/strict';
import { canonicalJSON, jsonDigest } from '../transfer/challenge.mjs';

const methods = ['typescript', 'deck'];
const phases = ['freeze', 'plan', 'run', 'audit'];
const nonblank = (value) => typeof value === 'string' && value.trim().length > 0;
const hash = /^[a-f0-9]{64}$/;
const rev = /^[a-f0-9]{40}$/;
const record = (value) => value !== null && typeof value === 'object'
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));
export const sameJSON = (left, right) => canonicalJSON(left) === canonicalJSON(right);

function relative(path) {
  return nonblank(path) && !path.includes('\\') && !/^[A-Za-z]:/.test(path)
    && path.split('/').every((segment) => segment && segment !== '.' && segment !== '..');
}

export function checkContract(contract) {
  canonicalJSON(contract);
  assert.equal(contract?.id, 'same-return-and-effects/v1', '未支持的观察规格');
  assert.deepEqual(contract.observations, ['return', 'effects']);
  assert(Number.isSafeInteger(contract.maxSubjects) && contract.maxSubjects > 0);
  assert(Number.isSafeInteger(contract.maxInputs) && contract.maxInputs > 0);
  assert(typeof contract.controls === 'boolean');
}

export function checkPairs(pairs) {
  assert(Array.isArray(pairs) && pairs.length > 0, '需要固定的源码对');
  const ids = new Set();
  for (const pair of pairs) {
    canonicalJSON(pair);
    assert(typeof pair.id === 'string' && /^[A-Za-z0-9_-]+$/.test(pair.id) && !ids.has(pair.id),
      '案例 ID 必须唯一且可用于独立目录');
    ids.add(pair.id);
    assert(methods.includes(pair.adapter) && /^[A-Za-z0-9_-]+$/.test(pair.repo ?? '') && relative(pair.scope),
      '需声明适配器、仓库目录名和范围');
    assert(rev.test(pair.base) && rev.test(pair.target), '变更两侧须固定为完整 Git 修订号');
  }
}

function descriptor(value) {
  if (value === null) return;
  assert(record(value) && relative(value.file), '描述缺少仓内相对路径');
  assert(Number.isSafeInteger(value.line) && value.line > 0, '描述缺少正行号');
  assert(hash.test(value.source), '描述缺少文件或切片 SHA-256');
  assert(Object.hasOwn(value, 'definition'), '描述缺少规范定义；未知可显式给出 null');
  assert(['closed', 'external', 'unknown'].includes(value.effect) && typeof value.runnable === 'boolean'
    && nonblank(value.reason), '描述缺少效果覆盖、可执行性或理由');
}

export function checkPrepared(prepared, contract) {
  const { cases, inventory } = prepared;
  assert(record(inventory) && Array.isArray(inventory.changedFiles), '发现清单缺少变更文件列表');
  canonicalJSON(inventory);
  assert(Array.isArray(cases), '缺少固定候选清单');
  const ids = new Set();
  const inputs = new Set();
  const realUnits = new Map();
  for (const item of cases) {
    canonicalJSON(item);
    const { id, kind, unit, input, before, after } = item;
    assert(nonblank(id) && nonblank(unit) && !ids.has(id), '候选 ID 缺少、重复或未绑定发现单元');
    ids.add(id);
    assert(['real', 'control'].includes(kind) && (kind === 'real' || contract.controls), '候选缺少有效轨道');
    assert(before !== null || after !== null, '候选两侧均缺少描述');
    descriptor(before);
    descriptor(after);
    const identified = canonicalJSON([kind, unit, input]);
    assert(!inputs.has(identified), '同一轨道的单元与输入组合重复');
    inputs.add(identified);
    if (kind === 'real') realUnits.set(unit, (realUnits.get(unit) ?? 0) + 1);
  }
  assert(realUnits.size <= contract.maxSubjects && [...realUnits.values()].every((count) => count <= contract.maxInputs),
    '真实发现单元或各单元输入超过冻结上限');
}

export function runnableCases(prepared, side) {
  assert(['base', 'target'].includes(side), '需明确执行侧');
  return prepared.cases.filter((item) => item[side === 'base' ? 'before' : 'after']?.runnable)
    .map(({ id }) => id);
}

export function checkRows(ids, run) {
  assert(Array.isArray(ids) && new Set(ids).size === ids.length
    && Array.isArray(run?.rows) && Object.hasOwn(run, 'timing'), '运行批次缺少 ID、观察或计时记录');
  canonicalJSON(run.timing);
  assert(run.rows.length === ids.length, '运行缺失或增加了请求以外的候选 ID');
  const expected = new Set(ids);
  for (const row of run.rows) {
    assert(record(row) && expected.delete(row.id), '执行结果 ID 重复或未请求');
    const value = Object.hasOwn(row, 'value');
    const error = nonblank(row.error);
    assert(value !== error && (value ? !Object.hasOwn(row, 'error') : !Object.hasOwn(row, 'value')),
      '每个结果必须准确提供观察值或错误');
    canonicalJSON(row);
  }
  assert.equal(expected.size, 0, '漏掉预定执行项');
}

const okay = (row) => row && Object.hasOwn(row, 'value');
function matchingField(left, right, key) {
  return Object.hasOwn(left, key) && Object.hasOwn(right, key)
    && left[key] !== null && right[key] !== null && sameJSON(left[key], right[key]);
}

function oldPredictionAgrees(before, baseRow) {
  return !Object.hasOwn(before, 'predicted') || sameJSON(before.predicted, baseRow.value);
}

function compareFile(inventory, before, after) {
  if (!before || !after || before.file !== after.file) return 'changed';
  const paths = inventory.changedFiles.map((change) => typeof change === 'string' ? change : change?.path ?? change?.file);
  if (!paths.every(relative)) return 'unknown';
  return paths.includes(before.file) ? 'changed' : 'unchanged';
}

function classify(prepared, item, baseline) {
  const { id, unit, kind, before, after } = item;
  const base = { id, unit, kind, fileBaseline: compareFile(prepared.inventory, before, after) };
  if (!after) return { ...base, action: 'removed', reason: 'target-absent' };
  if (!after.runnable) return { ...base, action: 'unknown', reason: 'target-not-runnable' };
  if (after.effect !== 'closed') {
    return { ...base, action: 'evaluate', reason: after.effect === 'external' ? 'fresh-external' : 'unknown-effect',
      priority: after.effect === 'external' ? 0 : 1 };
  }
  if (!before || !okay(baseline) || before.effect !== 'closed') {
    return { ...base, action: 'evaluate', reason: before ? 'cannot-inherit-baseline' : 'new-unit-or-input', priority: 2 };
  }
  if (!oldPredictionAgrees(before, baseline)) {
    return { ...base, action: 'evaluate', reason: 'baseline-model-disagreement', priority: 2 };
  }
  const basis = matchingField(before, after, 'definition') ? 'definition'
    : matchingField(before, after, 'path') ? 'path' : null;
  if (!basis || (Object.hasOwn(after, 'predicted') && !sameJSON(after.predicted, baseline.value))) {
    return { ...base, action: 'evaluate', reason: 'changed-closed-or-projection', priority: 2 };
  }
  return { ...base, action: 'reuse', reason: basis === 'definition' ? 'equal-closed-definition' : 'equal-closed-path',
    certificate: {
      binding: basis, input: jsonDigest(item.input), premise: jsonDigest(after[basis]),
      baseline: jsonDigest(baseline.value), beforeSource: before.source, targetSource: after.source,
    } };
}

export function makeDecisions(preparedPairs, budget) {
  assert(Number.isSafeInteger(budget) && budget >= 0, '预算须为非负的新侧候选数');
  const pairDecisions = preparedPairs.map(({ pair, static: prepared, baseline }) => {
    const rows = new Map(baseline.rows.map((row) => [row.id, row]));
    return { id: pair.id, decisions: prepared.cases.map((item) => classify(prepared, item, rows.get(item.id))) };
  });
  const priority = [];
  for (const pair of pairDecisions) {
    for (const decision of pair.decisions) if (decision.action === 'evaluate') priority.push({ pair: pair.id, decision });
  }
  priority.sort((left, right) => Number(left.decision.kind === 'control') - Number(right.decision.kind === 'control')
    || left.decision.priority - right.decision.priority);
  const cancelled = priority.slice(budget);
  for (const { decision } of cancelled) {
    decision.action = 'deferred';
    decision.blocker = 'budget-exhausted';
  }
  const selected = priority.slice(0, budget);
  return {
    budget, selectedTotal: selected.length,
    schedule: preparedPairs.map(({ pair }) => ({ id: pair.id,
      ids: selected.filter((selection) => selection.pair === pair.id).map(({ decision }) => decision.id) })),
    pairs: pairDecisions.map(({ id, decisions }) => ({
      id, decisions,
      carry: decisions.filter(({ action }) => action === 'reuse').map(({ id }) => id),
      recompute: decisions.filter(({ action, reason }) => ['evaluate', 'deferred'].includes(action)
        && !['fresh-external', 'unknown-effect'].includes(reason)).map(({ id }) => id),
      freshOrUnknown: decisions.filter(({ action, reason }) =>
        ['unknown', 'deferred', 'removed'].includes(action)
        || ['fresh-external', 'unknown-effect', 'baseline-model-disagreement'].includes(reason)).map(({ id }) => id),
    })),
  };
}

export function sealArtifact(stage, data) {
  assert(phases.includes(stage), '未知实验阶段');
  const payload = { ...data, format: `sbs.prospective.${stage}/1` };
  return { ...payload, seal: jsonDigest(payload) };
}

export function checkSeal(value, stage, expected) {
  assert(record(value), '缺少阶段封存');
  const { seal, ...payload } = value;
  assert.equal(payload.format, `sbs.prospective.${stage}/1`, '跨阶段读取被拒绝');
  assert.equal(seal, jsonDigest(payload), '阶段内容与封存指纹不符');
  if (expected !== undefined) assert.equal(seal, expected, '阶段封存与另行给出的锚点不符');
  return value;
}

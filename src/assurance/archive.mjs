import assert from 'node:assert/strict';
import { canonicalJSON, jsonDigest } from '../transfer/challenge.mjs';
import { actualJudgments, assess, compareOutcome, dependence, named, prepareContract, sha256, signatures } from './model.mjs';
import { captureKey, select } from './select.mjs';

export const same = (a, b) => canonicalJSON(a) === canonicalJSON(b);

export function seal(phase, fields) {
  const data = { format: 'sbs.assurance.' + phase + '/1', ...fields };
  return { ...data, seal: jsonDigest(data) };
}

export function checkSeal(phase, value, expected) {
  const { seal: digest, ...body } = value;
  assert.equal(body.format, 'sbs.assurance.' + phase + '/1');
  assert.equal(digest, jsonDigest(body), '归档内容摘要不符 ' + phase);
  if (expected !== undefined) assert.equal(digest, expected, '独立公布的摘要不符 ' + phase);
}

export function milliseconds(value) {
  assert(typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1_800_000, '运行成本记录无效');
  return value;
}

export function makePlan({ track, budget, contract, contractBytes, program, execution, versions, timing }) {
  named(track, '轨道');
  assert(Number.isSafeInteger(budget) && budget >= 0 && budget <= 256, '原件预算无效');
  assert(sha256.test(contractBytes), '缺少契约原文件摘要');
  assert(Array.isArray(versions) && versions.length >= 1 && versions.length <= 16
    && new Set(versions.map(row => row.revision)).size === versions.length,
    '提交登记顺序无效');
  assert(Array.isArray(timing?.extractionMs) && timing.extractionMs.length === versions.length, '提取成本范围不同');
  timing.extractionMs.forEach(milliseconds);
  milliseconds(timing.staticMs);
  const types = signatures(versions);
  prepareContract(contract, types);
  const cache = new Map();
  const forecast = [];
  for (const edition of versions) {
    const result = assess(edition, contract, types, cache);
    const prior = forecast.at(-1)?.rows;
    const preview = select(result.rows, contract, prior, new Set(), budget);
    forecast.push({ revision: edition.revision, ...result, preview });
  }
  return seal('plan', { track, budget, contract, contractBytes, program, execution, versions, types, forecast, timing });
}

export function verifyPlan(plan, expected, registeredVersions) {
  checkSeal('plan', plan, expected);
  assert.deepEqual(plan, makePlan(plan), '源码、模型表或预选无法独立重算');
  if (registeredVersions) assert.deepEqual(plan.versions.map(row => row.revision), registeredVersions, '修订未按外部登记排列');
  return plan;
}

function bank(plan, completed, disturbed) {
  const byKey = new Map();
  if (!plan.execution.binding) return byKey;
  for (const stage of completed) {
    for (const row of stage.rows) {
      if (row.reading !== 'new' || row.observed === null || row.divergence
        || dependence(row).some(token => disturbed.has(token))) continue;
      const previous = byKey.get(row.captureKey);
      if (previous === null || previous && !same(previous.observed, row.observed)) byKey.set(row.captureKey, null);
      else if (!previous) byKey.set(row.captureKey, {
        revision: stage.revision, selection: stage.plan.seal, id: row.id, observed: row.observed,
      });
    }
  }
  return byKey;
}

export function makeSelection(plan, index, completed) {
  assert.equal(completed.length, index, '增量来源只能来自更早的归档位置');
  const edition = plan.versions[index];
  const disturbed = new Set(completed.flatMap(stage => stage.rows.flatMap(row => row.divergence ? dependence(row) : [])));
  const cache = bank(plan, completed, disturbed);
  const available = new Map();
  const affected = new Set();
  const keys = plan.forecast[index].rows.map(row => {
    const fingerprint = captureKey(edition, row, plan.execution);
    const previous = cache.get(fingerprint);
    if (dependence(row).some(token => disturbed.has(token))) affected.add(row.id);
    else if (previous) available.set(row.id, previous);
    return { id: row.id, key: fingerprint };
  });
  const selection = select(plan.forecast[index].rows, plan.contract, plan.forecast[index - 1]?.rows,
    new Set(available.keys()), plan.budget, affected);
  return seal('selection', { track: plan.track, plan: plan.seal, revision: edition.revision,
    previous: completed.map(stage => stage.seal), keys, reuse: Object.fromEntries(available), ...selection });
}

function validateCaptures(plan, stage, list, expected) {
  assert(Array.isArray(list) && list.length === expected.length, '原件记录缺少计划中的请求');
  for (const [index, row] of list.entries()) {
    assert.equal(row.id, expected[index], '原件记录顺序或身份不同');
    if (row.observed === null) assert(typeof row.reason === 'string' && row.reason.length > 0, '缺少未测原因');
    else {
      const input = stage.rows.find(source => source.id === row.id).input;
      actualJudgments(input, row.observed, plan.contract, plan.types);
      assert(!Object.hasOwn(row, 'reason'), '实测记录带有拒答原因');
    }
  }
}

function observation(plan, row, original, reused) {
  const observed = original?.observed ?? reused?.observed ?? null;
  const reading = observed === null ? 'unmeasured' : reused ? 'reused' : 'new';
  const divergence = compareOutcome(row.predicted, observed);
  return { observed, reading, status: divergence ? 'mismatch' : reading, divergence,
    ...(observed === null && { reason: original?.reason ?? '本版未安排此候选' }),
    observedJudgments: observed ? actualJudgments(row.input, observed, plan.contract, plan.types) : null,
  };
}

export function makeStage(plan, index, selection, captures, nativeMs) {
  const stage = plan.forecast[index];
  validateCaptures(plan, stage, captures, selection.selected);
  const received = new Map(captures.map(row => [row.id, row]));
  const keys = new Map(selection.keys.map(row => [row.id, row.key]));
  const reused = new Map(Object.entries(selection.reuse));
  const rows = stage.rows.map(row => ({
    ...row, captureKey: keys.get(row.id), ...observation(plan, row, received.get(row.id), reused.get(row.id)),
  }));
  return seal('stage', { revision: stage.revision, plan: selection, captures, rows, timing: { nativeMs: milliseconds(nativeMs) },
    requests: selection.selected.length });
}

export function feedback(stages, extra = []) {
  const deviations = stages.flatMap(stage => stage.rows.flatMap(row => row.divergence ? [{
    revision: stage.revision, id: row.id, difference: row.divergence, dependencies: dependence(row),
  }] : []));
  deviations.push(...extra);
  const order = new Map(stages.map(stage => [stage.revision, stages.findIndex(item => item.revision === stage.revision)]));
  deviations.sort((a, b) => order.get(a.revision) - order.get(b.revision));
  const affected = new Set(deviations.flatMap(row => row.dependencies));
  const withdrawnRows = stages.flatMap(stage => stage.rows.flatMap(row => dependence(row).some(dep => affected.has(dep)) ? [{
    revision: stage.revision, id: row.id, rules: row.judgments.map(item => item.id),
  }] : []));
  const withdrawn = [...new Map(withdrawnRows.map(row => [row.revision + ':' + row.id, row])).values()];
  return { earliest: deviations[0] ?? null, deviations, withdrawn,
    status: deviations.length ? 'model-diverges' : 'no-divergence-in-observed-rows' };
}

export function makeRun(plan, stages, validationMs) {
  return seal('run', { track: plan.track, plan: plan.seal, stages, feedback: feedback(stages),
    timing: { validationMs: milliseconds(validationMs) } });
}

export function verifyRun(plan, run, expected) {
  checkSeal('run', run, expected);
  assert.equal(run.stages.length, plan.versions.length, '增量修订分母不同');
  const completed = [];
  for (const [index, submitted] of run.stages.entries()) {
    const selection = makeSelection(plan, index, completed);
    assert.deepEqual(submitted.plan, selection, '原件预算、选测依据或来源重用不可复算');
    const stage = makeStage(plan, index, selection, submitted.captures, submitted.timing.nativeMs);
    assert.deepEqual(submitted, stage, '增量采集、判定或首次偏差不符');
    completed.push(stage);
  }
  assert.deepEqual(run, makeRun(plan, completed, run.timing.validationMs), '增量全批摘要不符');
  return run;
}

function withoutCache(rows) {
  return rows.map(row => ({ ...row, judgments: row.judgments.map(({ work, ...judgment }) => judgment) }));
}

export function makeColdStage(plan, index, extracted, captures, timing) {
  assert.deepEqual(extracted, plan.versions[index], '冷抽结果与封存来源及 IR 不同');
  const start = performance.now();
  const cold = assess(extracted, plan.contract, plan.types, null);
  assert.deepEqual(withoutCache(cold.rows), withoutCache(plan.forecast[index].rows), '冷算与增量行判定不同');
  const computationMs = timing.computationMs ?? Math.round((performance.now() - start) * 1000) / 1000;
  validateCaptures(plan, cold, captures, cold.rows.map(row => row.id));
  assert.equal(cold.work.reused, 0);
  const rows = cold.rows.map((row, position) => ({ ...row, ...observation(plan, row, captures[position]) }));
  return seal('cold-stage', { revision: extracted.revision, extraction: extracted, captures, rows,
    requests: captures.length, work: cold.work,
    timing: { extractionMs: milliseconds(timing.extractionMs), nativeMs: milliseconds(timing.nativeMs),
      computationMs: milliseconds(computationMs) } });
}

function violationRules(rows, ids) {
  return [...new Set(rows.filter(row => ids.includes(row.id)).flatMap(row => (row.observedJudgments ?? [])
    .filter(item => item.status === 'violation').map(item => item.id)))].sort();
}

function compareStage(incremental, cold) {
  const counts = { comparable: 0, agrees: 0, differs: 0, unmeasured: 0 };
  const differences = [];
  for (const [index, row] of incremental.rows.entries()) {
    const reference = cold.rows[index];
    assert.equal(row.id, reference.id);
    if (row.observed === null || reference.observed === null) { counts.unmeasured++; continue; }
    counts.comparable++;
    if (same(row.observed, reference.observed)) counts.agrees++;
    else {
      counts.differs++;
      differences.push({ id: row.id, difference: compareOutcome(row.observed, reference.observed) });
    }
  }
  const { selected, fixedOrder } = incremental.plan;
  return { revision: incremental.revision, counts, differences,
    selection: {
      cost: selected.length, selected, fixed: fixedOrder,
      selectedViolationRules: violationRules(incremental.rows, selected),
      fixedViolationRules: violationRules(cold.rows, fixedOrder),
      measuredSelected: incremental.rows.filter(row => selected.includes(row.id) && row.observed !== null).length,
      measuredFixed: cold.rows.filter(row => fixedOrder.includes(row.id) && row.observed !== null).length,
      coldViolatingCases: cold.rows.filter(row => row.observedJudgments?.some(rule => rule.status === 'violation')).length,
    } };
}

export function makeAudit(plan, run, stages) {
  const comparison = stages.map((stage, index) => compareStage(run.stages[index], stage));
  const extra = comparison.flatMap((stage, index) => stage.differences.map(item => ({
    ...item, revision: stage.revision, basis: 'cold-versus-incremental',
    dependencies: dependence(stages[index].rows.find(row => row.id === item.id)),
  })));
  return seal('audit', { track: plan.track, plan: plan.seal, run: run.seal, stages, comparison,
    feedback: feedback([...run.stages, ...stages], extra) });
}

export function verifyAudit(plan, run, audit, expected) {
  checkSeal('audit', audit, expected);
  assert.equal(audit.stages.length, plan.versions.length, '冷审计修订分母不同');
  const stages = audit.stages.map((stage, index) => {
    const cold = makeColdStage(plan, index, stage.extraction, stage.captures, stage.timing);
    assert.deepEqual(stage, cold, '独立冷算、对照原件或来源不符');
    return cold;
  });
  assert.deepEqual(audit, makeAudit(plan, run, stages), '冷审计结果、复用撤回或计数不符');
  return audit;
}

import assert from 'node:assert/strict';
import { canonicalJSON, jsonDigest } from '../transfer/challenge.mjs';
import { checkContract, checkPairs, checkPrepared, checkRows, checkSeal, makeDecisions, runnableCases,
  sameJSON, sealArtifact } from './plan.mjs';

const valueOf = (row) => row && Object.hasOwn(row, 'value');
const privatePath = /(?:file:\/\/|\/(?:Users\/[^/\s]+\/|private\/(?:tmp|var)\/|home\/[^/\s]+\/|tmp\/[^\s"]+))/;
const credential = /(?:\b(?:sk-[A-Za-z0-9_-]{24,}|gh[pousr]_[A-Za-z0-9]{25,}|AKIA[A-Z0-9]{16})\b|-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----)/;
const name = /^[\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D_]*(?:\.[\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D_]*)*$/u;
const hash = /^[a-f0-9]{64}$/;
const relativeFile = (file) => typeof file === 'string' && !file.includes('\\') && !/^[A-Za-z]:/.test(file)
  && file.split('/').every((part) => part && part !== '.' && part !== '..');
const validLine = (line) => Number.isSafeInteger(line) && line > 0;

export function checkPortable(data) {
  const text = canonicalJSON(data);
  assert(!privatePath.test(text) && !credential.test(text), '归档包含私有路径或凭据形状，须先按观察范围清理');
  return data;
}

function describe(side) {
  if (!side) return side;
  const { file, line, source, definition, effect, runnable, reason } = side;
  const binding = { file, line, source, definition: definition === null ? null : jsonDigest(definition), effect, runnable, reason };
  for (const key of ['path', 'localDefinition']) {
    if (Object.hasOwn(side, key)) binding[key] = side[key] === null ? null : jsonDigest(side[key]);
  }
  if (Object.hasOwn(side, 'predicted')) binding.predicted = side.predicted;
  if (Object.hasOwn(side, 'reads')) binding.reads = jsonDigest(side.reads);
  const names = (items) => Array.isArray(items) ? items.filter((item) => typeof item === 'string' && name.test(item)) : [];
  const guards = Array.isArray(side.guards) ? side.guards.filter((guard) => validLine(guard?.line)
    && typeof guard.kind === 'string' && name.test(guard.kind)).map(({ line, kind }) => ({ line, kind })) : [];
  const typedDependencies = Object.entries(definition?.dependencies ?? {}).filter(([key, info]) => name.test(key)
    && (info === null || (relativeFile(info?.file) && hash.test(info?.tokensHash)))).map(([key, info]) =>
    info ? { name: key, file: info.file, source: info.tokensHash, ...(validLine(info.line) ? { line: info.line } : {}) }
      : { name: key, unresolved: true });
  const localUnits = Object.entries(definition?.units ?? {}).filter(([key]) => name.test(key))
    .map(([key, declared]) => ({ name: key, file, definition: jsonDigest(declared) }));
  binding.metadata = { guards, calls: names(side.calls), identifiers: names(side.reads),
    dependencyLocations: typedDependencies, localUnits };
  return binding;
}

export function snapshot(prepared, contract) {
  checkPrepared(prepared, contract);
  const { inventory } = prepared;
  const cases = prepared.cases.map(({ id, unit, kind, input, before, after }) =>
    ({ id, unit, kind, input, before: describe(before), after: describe(after) }));
  return checkPortable({ inventory, cases });
}

function checkBatch(ids, data) {
  const { timerNs, result } = data;
  assert(Number.isSafeInteger(timerNs) && timerNs >= 0, '组耗时须是本地测量的非负纳秒值');
  checkRows(ids, result);
  const { originalCalls, controlCalls = 0, originalRuns } = result.timing ?? {};
  const calls = originalRuns ?? (originalCalls === undefined ? undefined : originalCalls + controlCalls);
  if (calls !== undefined) {
    assert(Number.isSafeInteger(calls) && calls >= result.rows.filter(valueOf).length && calls <= ids.length,
      '适配器报告的原件调用数超出请求范围或少于实际观察');
  }
  if (originalCalls !== undefined) assert(Number.isSafeInteger(originalCalls) && originalCalls >= 0
    && Number.isSafeInteger(controlCalls) && controlCalls >= 0, '原件与控制调用数必须分别非负');
  checkPortable(result);
}

function checkedScope(frozen, plan) {
  checkSeal(frozen, 'freeze');
  const { config } = frozen;
  checkPairs(config.pairs);
  checkContract(config.contract);
  assert(Number.isSafeInteger(config.budget) && config.budget >= 0);
  assert.equal(plan.freeze, frozen.seal, '计划引用了不同的预注册封存');
  assert(Number.isSafeInteger(plan.classifierNs) && plan.classifierNs >= 0, '缺少规划计算计时');
  assert.deepEqual(plan.pairs.map(({ pair }) => pair), config.pairs, '计划增删了预注册中的源码对');
  for (const { static: prepared, old, extraction } of plan.pairs) {
    checkPrepared(prepared, config.contract);
    checkPortable(prepared);
    assert(Number.isSafeInteger(extraction.timerNs) && extraction.timerNs >= 0, '缺少静态阶段耗时');
    checkBatch(runnableCases(prepared, 'base'), old);
  }
  const derived = makeDecisions(plan.pairs.map(({ pair, static: prepared, old }) =>
    ({ pair, static: prepared, baseline: old.result })), config.budget);
  assert.deepEqual(plan.decisions, derived, '计划的三张清单或执行预算与预注册和证据不一致');
  return derived;
}

export function makePlan(frozen, pairs, resources = null) {
  const start = process.hrtime.bigint();
  const decisions = makeDecisions(pairs.map(({ pair, static: prepared, old }) =>
    ({ pair, static: prepared, baseline: old.result })), frozen.config.budget);
  const plan = { freeze: frozen.seal, pairs, decisions, resources,
    classifierNs: Number(process.hrtime.bigint() - start) };
  checkedScope(frozen, plan);
  return sealArtifact('plan', plan);
}

export function verifyPlan(frozen, plan, expectedSeal) {
  checkSeal(plan, 'plan', expectedSeal);
  checkedScope(frozen, plan);
  return plan;
}

function pairTimings(data) {
  return data.result.timing;
}

function outcome(view, before, observed) {
  if (view.action === 'removed') return 'removed';
  if (!valueOf(observed)) return 'unknown';
  if (!valueOf(before)) return 'new-observation';
  return sameJSON(observed.value, before.value) ? 'same' : 'changed';
}

function redeclare(plan, batches) {
  return plan.pairs.map(({ pair, static: prepared, old }, pairIndex) => {
    const { id, target, extraction, static: rebuilt } = batches[pairIndex];
    assert.equal(id, pair.id, '执行批次引用了不同的样本组');
    assert(Number.isSafeInteger(extraction.timerNs) && extraction.timerNs >= 0, '缺少重建时间');
    assert.equal(rebuilt, jsonDigest(prepared), '执行进程读取的静态模型与旧版计划不同');
    const schedule = plan.decisions.schedule[pairIndex].ids;
    checkBatch(schedule, target);
    const base = new Map(old.result.rows.map((row) => [row.id, row]));
    const rows = new Map(target.result.rows.map((row) => [row.id, row]));
    const decisions = plan.decisions.pairs[pairIndex].decisions;
    return { id, rows: decisions.map((decision) => {
      const prior = base.get(decision.id);
      const observed = decision.action === 'reuse' ? prior : rows.get(decision.id);
      return {
        id: decision.id, action: decision.action,
        verdict: outcome(decision, prior, observed),
        source: decision.action === 'reuse' ? 'sealed-baseline' : rows.has(decision.id) ? 'selected-target' : 'unavailable',
      };
    }) };
  });
}

export function makeRun(frozen, plan, batches) {
  verifyPlan(frozen, plan);
  assert.equal(batches.length, plan.pairs.length, '执行组数与计划不一致');
  return sealArtifact('run', { plan: plan.seal, batches, outcome: redeclare(plan, batches) });
}

function verifyRun(plan, run) {
  checkSeal(run, 'run');
  assert.equal(run.plan, plan.seal, '执行引用了不同的计划');
  assert.equal(run.batches.length, plan.pairs.length, '执行组数与计划不一致');
  assert.deepEqual(run.outcome, redeclare(plan, run.batches), '执行结论未与已封存的选中结果一致');
}

function independentPair(planUnit, decisions, selected, fullBatch) {
  const { pair, static: prepared, old } = planUnit;
  assert.equal(fullBatch.id, pair.id);
  assert(Number.isSafeInteger(fullBatch.extraction.timerNs) && fullBatch.extraction.timerNs >= 0, '缺少独立重建时间');
  assert.equal(fullBatch.static, jsonDigest(prepared), '审计重新生成了与封存不同的静态模型');
  checkBatch(runnableCases(prepared, 'target'), fullBatch.target);
  const base = new Map(old.result.rows.map((row) => [row.id, row]));
  const incremental = new Map(selected.target.result.rows.map((row) => [row.id, row]));
  const target = new Map(fullBatch.target.result.rows.map((row) => [row.id, row]));
  const planRows = new Map(decisions.decisions.map((row) => [row.id, row]));
  const rows = prepared.cases.map((item) => {
    const prior = base.get(item.id);
    const later = target.get(item.id);
    const selection = incremental.get(item.id);
    const d = planRows.get(item.id);
    const comparable = valueOf(prior) && valueOf(later);
    let comparison = 'unavailable';
    if (comparable) comparison = sameJSON(prior.value, later.value) ? 'same' : 'changed';
    const selectedComparable = valueOf(selection) && valueOf(later);
    const selectedRepeat = selectedComparable ? (sameJSON(selection.value, later.value) ? 'same' : 'changed') : 'unavailable';
    const form = item.before && item.after && item.before.localDefinition && item.after.localDefinition
      ? (item.before.localDefinition === item.after.localDefinition ? 'same' : 'changed') : 'unavailable';
    const predicted = item.after && Object.hasOwn(item.after, 'predicted') && valueOf(later)
      ? (sameJSON(item.after.predicted, later.value) ? 'same' : 'changed') : 'unavailable';
    const closed = item.before?.effect === 'closed' && item.after?.effect === 'closed'
      && item.after.runnable && valueOf(prior);
    const fullDefinition = Boolean(closed && item.before.definition !== null && item.before.definition === item.after.definition);
    const fileBaseline = d.fileBaseline === 'unchanged' && !!closed;
    const localBaseline = form === 'same' && !!closed;
    const unknowns = [];
    if (!item.before) unknowns.push('no-old-input');
    else if (!valueOf(prior)) unknowns.push('old-evidence-unavailable');
    if (!item.after) unknowns.push('deleted-target');
    else if (!item.after.runnable) unknowns.push('target-not-runnable');
    else if (!valueOf(later)) unknowns.push('audit-execution-failed');
    if (d.action === 'deferred') unknowns.push('budget-deferred');
    if (d.action === 'evaluate' && !valueOf(selection)) unknowns.push('selected-execution-failed');
    if (selectedRepeat === 'changed') unknowns.push('selected-and-audit-disagree');
    if (item.after?.effect === 'unknown') unknowns.push('unresolved-effect');
    const invalidations = [];
    if (d.action === 'reuse' && comparison === 'changed') invalidations.push('carried-certificate-refuted');
    if (d.action === 'reuse' && comparison === 'unavailable') invalidations.push('carried-certificate-unverified');
    if (predicted === 'changed') invalidations.push('static-prediction-refuted');
    if (unknowns.includes('selected-execution-failed')) invalidations.push('selected-witness-missing');
    if (selectedRepeat === 'changed') invalidations.push('selected-witness-unreliable');
    return { id: item.id, kind: item.kind, unit: item.unit,
      action: d.action, reason: d.reason, file: d.fileBaseline, form, fileBaseline, localBaseline, fullDefinition,
      comparison, selectedRepeat, predicted, unknowns, invalidations,
      targetObserved: Boolean(valueOf(later)), baselineObserved: Boolean(valueOf(prior)) };
  });
  const gap = ([key]) => /unsupported|reject|refus|outsideBudget|omitted|excluded|unrun|unselected/i.test(key);
  const discovery = Object.fromEntries(Object.entries(prepared.inventory).filter(gap));
  if (prepared.inventory.counts) discovery.counts = Object.fromEntries(Object.entries(prepared.inventory.counts).filter(gap));
  return { id: pair.id, rows, real: summarizeRows(rows.filter(({ kind }) => kind === 'real')),
    controls: summarizeRows(rows.filter(({ kind }) => kind === 'control')),
    discovery,
    costs: {
      discovery: planUnit.extraction, base: { timerNs: old.timerNs, adapter: pairTimings(old) },
      selected: { reprepare: selected.extraction, timerNs: selected.target.timerNs, adapter: pairTimings(selected.target) },
      audit: { reprepare: fullBatch.extraction, timerNs: fullBatch.target.timerNs, adapter: pairTimings(fullBatch.target) },
    } };
}

function summarizeRows(rows) {
  const where = (predicate) => rows.filter(predicate).length;
  const carried = rows.filter(({ action }) => action === 'reuse');
  const same = ({ comparison }) => comparison === 'same';
  const changed = ({ comparison }) => comparison === 'changed';
  const unknownReasons = {};
  for (const { unknowns } of rows) {
    for (const reason of unknowns) unknownReasons[reason] = (unknownReasons[reason] ?? 0) + 1;
  }
  return {
    inputs: rows.length, units: new Set(rows.map(({ unit }) => unit)).size,
    baselineObserved: where(({ baselineObserved }) => baselineObserved), targetObserved: where(({ targetObserved }) => targetObserved),
    comparable: where((row) => same(row) || changed(row)), changed: where(changed),
    selected: where(({ action }) => action === 'evaluate'), carried: carried.length,
    safeCarryObserved: carried.filter(same).length, falseCarryObserved: carried.filter(changed).length,
    safeCarryOnChangedFile: carried.filter((row) => row.file === 'changed' && same(row)).length,
    safeCarryOnChangedBody: carried.filter((row) => row.form === 'changed' && same(row)).length,
    unverifiedCarry: carried.filter(({ comparison }) => comparison === 'unavailable').length,
    changedNotSelected: where((row) => changed(row) && row.action !== 'evaluate'),
    unavailableComparisons: where(({ comparison }) => comparison === 'unavailable'),
    deferred: where(({ action }) => action === 'deferred'),
    fileBaselineCarry: where(({ fileBaseline }) => fileBaseline),
    fileBaselineMissedChanges: where((row) => row.fileBaseline && changed(row)),
    localBodyOnlyCarry: where(({ localBaseline }) => localBaseline),
    localBodyOnlyMissedChanges: where((row) => row.localBaseline && changed(row)),
    definitionOnlyCarry: where(({ fullDefinition }) => fullDefinition),
    definitionOnlyMissedChanges: where((row) => row.fullDefinition && changed(row)),
    pathOnlyCarry: carried.filter(({ reason }) => reason === 'equal-closed-path').length,
    selectedDisagreesWithFull: where(({ selectedRepeat }) => selectedRepeat === 'changed'),
    selectedUnavailable: where(({ action, selectedRepeat }) => action === 'evaluate' && selectedRepeat === 'unavailable'),
    staticPredictionDisagreement: where(({ predicted }) => predicted === 'changed'),
    unknownReasons,
  };
}

function hasDiscoveryGaps(value) {
  if (typeof value === 'number') return value > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (value && typeof value === 'object') return Object.values(value).some(hasDiscoveryGaps);
  return value === true;
}

function resultDependencies(plan, verified) {
  const update = [];
  const affectedRules = new Set();
  for (const [index, pair] of verified.entries()) {
    const adapter = plan.pairs[index].pair.adapter;
    for (const row of pair.rows) {
      if (row.invalidations.includes('carried-certificate-refuted')) affectedRules.add(adapter + ':' + row.reason);
    }
  }
  for (const [index, pair] of verified.entries()) {
    const planUnit = plan.pairs[index];
    const byId = new Map(planUnit.static.cases.map((item) => [item.id, item]));
    for (const row of pair.rows) {
      const { input, before, after } = byId.get(row.id);
      const issues = [...new Set([...row.invalidations, ...row.unknowns])];
      const rule = planUnit.pair.adapter + ':' + row.reason;
      if (row.action === 'reuse' && affectedRules.has(rule) && !issues.includes('carried-certificate-refuted')) {
        issues.push('reuse-rule-needs-review');
      }
      const verdict = issues.some((issue) => issue.endsWith('-refuted') || issue === 'selected-witness-unreliable')
        ? 'revoked' : issues.length || row.comparison === 'unavailable' ? 'pending-reverification' : 'verified-in-sample';
      update.push({ pair: pair.id, id: row.id, verdict, issues, dependencies: {
        input: jsonDigest(input), before: before?.definition ?? null, after: after?.definition ?? null,
        path: after?.path ?? null, reads: after?.reads ?? null,
        ...(row.action === 'reuse' ? { rule } : {}),
      } });
    }
  }
  return { revokedRules: [...affectedRules].sort(), update };
}

function auditOutcomes(plan, run, batches) {
  assert.equal(batches.length, plan.pairs.length, '审计漏掉或增加案例组');
  const pairs = plan.pairs.map((pair, index) => independentPair(pair, plan.decisions.pairs[index], run.batches[index], batches[index]));
  const dependencies = resultDependencies(plan, pairs);
  return {
    pairs, dependencies,
    reuseRefuted: pairs.some(({ real, controls }) => real.falseCarryObserved + controls.falseCarryObserved > 0),
    incomplete: dependencies.update.some(({ verdict }) => verdict !== 'verified-in-sample')
      || pairs.some(({ discovery }) => hasDiscoveryGaps(discovery)),
  };
}

export function makeAudit(frozen, plan, run, batches) {
  verifyPlan(frozen, plan);
  verifyRun(plan, run);
  return sealArtifact('audit', { plan: plan.seal, run: run.seal, batches, result: auditOutcomes(plan, run, batches) });
}

export function verifyBundle({ frozen, plan, run, audit }, expectedSeal) {
  verifyPlan(frozen, plan, expectedSeal);
  if (run) verifyRun(plan, run);
  if (audit) {
    assert(run, '独立审计缺少其增量执行');
    checkSeal(audit, 'audit');
    assert.equal(audit.plan, plan.seal);
    assert.equal(audit.run, run.seal);
    assert.deepEqual(audit.result, auditOutcomes(plan, run, audit.batches), '审计导出的比较和计数不一致');
  }
  return { plan: plan.seal, run: run?.seal ?? null, audit: audit?.seal ?? null,
    stage: audit ? 'audit' : run ? 'run' : 'plan', result: audit?.result ?? null };
}

import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalJSON } from '../../src/transfer/challenge.mjs';
import { anchorsFor } from './check.mjs';
import { published, readContract, registration, verifyBundle } from './engine.mjs';

const equal = (a, b) => canonicalJSON(a) === canonicalJSON(b);
const sum = (rows, value) => rows.reduce((total, row) => total + value(row), 0);

function sampleHit(pool, draws, matches) {
  if (matches === 0 || draws === 0) return 0;
  if (draws > pool - matches) return 1;
  let miss = 1;
  for (let i = 0; i < draws; i++) miss *= (pool - matches - i) / (pool - i);
  return 1 - miss;
}

function indexRows(rows) {
  const index = new Map(rows.map(row => [row.id, row]));
  assert.equal(index.size, rows.length, '场景身份重复');
  return index;
}

function idSet(values, candidates) {
  assert(Array.isArray(values) && new Set(values).size === values.length && values.every(id => candidates.has(id)),
    '选测列表含重复或未登记场景');
  return new Set(values);
}

export function scoreVersion(stage, cold, ruleIDs) {
  assert.equal(stage.revision, cold.revision, '增量和冷对照的版本不同');
  const daily = indexRows(stage.rows);
  const truth = indexRows(cold.rows);
  assert(daily.size === truth.size && [...daily.keys()].every(id => truth.has(id)), '增量和冷对照的场景域不同');
  const { available, selected, fixedOrder } = stage.plan;
  const old = idSet(available, truth);
  const picked = idSet(selected, truth);
  const fixed = idSet(fixedOrder, truth);
  assert.equal(picked.size, stage.requests, '新选测数与请求数不同');
  assert.equal(picked.size, fixed.size, '固定顺序与风险选测的预算不同');
  assert([...picked, ...fixed].every(id => !old.has(id)), '新选测不能重复计入共同旧证据');

  const violating = new Set();
  const byRule = new Map(ruleIDs.map(id => [id, new Set()]));
  for (const [id, row] of truth) {
    assert(row.observed && Array.isArray(row.observedJudgments), '冷对照缺少实测 ' + id);
    const stated = new Set(row.observedJudgments.map(item => item.id));
    assert(stated.size === byRule.size && row.observedJudgments.length === stated.size, '冷对照缺少逐规则判定 ' + id);
    for (const { id: rule, status } of row.observedJudgments) {
      assert(byRule.has(rule) && ['pass', 'violation', 'not-applicable'].includes(status), '冷对照判定未封闭 ' + id);
      if (status === 'violation') {
        violating.add(id);
        byRule.get(rule).add(id);
      }
    }
    const original = daily.get(id);
    const measured = old.has(id) || picked.has(id);
    const reading = old.has(id) ? 'reused' : picked.has(id) ? 'new' : 'unmeasured';
    assert.equal(original.reading, reading, '沿用、选跑或缺测计数不同');
    assert(measured ? original.observed && equal(original.observed, row.observed)
      && equal(original.observedJudgments, row.observedJudgments) : original.observed === null,
    '缺少增量原件或与冷对照不符 ' + id);
  }
  assert.equal(cold.requests, truth.size, '冷对照请求没有覆盖完整声明域');

  const pool = truth.size - old.size;
  const chance = ids => [...ids].some(id => old.has(id)) ? 1 : sampleHit(pool, picked.size, ids.size);
  const risk = new Set([...old, ...picked]);
  const baseline = new Set([...old, ...fixed]);
  const categories = [...byRule.values()].filter(ids => ids.size);
  const score = groups => ({
    total: groups.length,
    risk: groups.filter(ids => [...ids].some(id => risk.has(id))).length,
    fixed: groups.filter(ids => [...ids].some(id => baseline.has(id))).length,
    uniformExpected: sum(groups, chance),
  });
  return {
    scenarios: score([...violating].map(id => new Set([id]))),
    versionRules: score(categories), new: picked.size, reused: old.size,
    unmeasured: truth.size - risk.size, cold: truth.size,
  };
}

export function metrics(bundles) {
  assert(Array.isArray(bundles) && bundles.length > 0
    && new Set(bundles.map(({ plan }) => plan.track)).size === bundles.length, '缺少独立轨道');
  const versions = [];
  for (const { plan, run, audit } of bundles) {
    assert(run && audit && run.plan === plan.seal && audit.plan === plan.seal && audit.run === run.seal,
      '缺少相互绑定的计划、增量采集或冷对照');
    assert(run.stages.length === plan.versions.length && audit.stages.length === plan.versions.length, '实测版本分母不同');
    const ruleIDs = plan.contract.rules.map(item => item.id);
    for (const [index, edition] of plan.versions.entries()) {
      const stage = run.stages[index];
      const cold = audit.stages[index];
      assert.equal(stage.revision, edition.revision, '阶段修订不在封存顺序中');
      assert.equal(cold.rows.length, edition.cases.length, '冷对照场景分母不同');
      versions.push({ track: plan.track, revision: edition.revision, ...scoreVersion(stage, cold, ruleIDs) });
    }
  }
  const totals = metric => Object.fromEntries(['total', 'risk', 'fixed', 'uniformExpected'].map(name => [
    name, sum(versions, row => row[metric][name]),
  ]));
  return {
    scenarios: totals('scenarios'), versionRules: totals('versionRules'),
    originals: {
      new: sum(versions, row => row.new), reused: sum(versions, row => row.reused),
      unmeasured: sum(versions, row => row.unmeasured), cold: sum(versions, row => row.cold),
      incrementalMs: sum(bundles, ({ run }) => sum(run.stages, row => row.timing.nativeMs)),
      coldMs: sum(bundles, ({ audit }) => sum(audit.stages, row => row.timing.nativeMs)),
    },
    model: {
      computed: sum(bundles, ({ plan }) => sum(plan.forecast, row => row.work.computed)),
      reused: sum(bundles, ({ plan }) => sum(plan.forecast, row => row.work.reused)),
      coldComputed: sum(bundles, ({ audit }) => sum(audit.stages, row => row.work.computed)),
      planningMs: sum(bundles, ({ plan }) => plan.timing.staticMs),
      coldComputationMs: sum(bundles, ({ audit }) => sum(audit.stages, row => row.timing.computationMs)),
      extractionMs: sum(bundles, ({ plan }) => sum(plan.timing.extractionMs, value => value)),
      coldExtractionMs: sum(bundles, ({ audit }) => sum(audit.stages, row => row.timing.extractionMs)),
    },
    versions,
  };
}

export function publishedMetrics() {
  return metrics(Object.keys(registration).map(track => {
    const directory = published(track);
    const bundle = verifyBundle(directory, track, anchorsFor(track, directory));
    assert.equal(readContract(track).contractBytes, bundle.plan.contractBytes, '默认验收契约字节与封存不同');
    return bundle;
  }));
}

function display({ scenarios, versionRules, originals, model }) {
  const comparison = (label, row) => label + '　风险 ' + row.risk + '/' + row.total + '，固定顺序 '
    + row.fixed + '/' + row.total + '，均匀期望 ' + row.uniformExpected.toFixed(2) + '/' + row.total;
  return [
    comparison('违反场景', scenarios),
    comparison('版本 × 违反要求', versionRules),
    '每版比较共用旧证据与等额新预算。均匀期望按剩余场景无放回抽样计算。',
    '原件　新采 ' + originals.new + '，沿用 ' + originals.reused + '，缺测 ' + originals.unmeasured
      + '，独立冷测 ' + originals.cold + '。阶段耗时 ' + originals.incrementalMs.toFixed(3) + ' / '
      + originals.coldMs.toFixed(3) + ' ms（增量 / 冷测）。',
    '模型　重算 ' + model.computed + '，沿用 ' + model.reused + '，冷算 ' + model.coldComputed
      + '。静态计划 ' + model.planningMs.toFixed(3) + ' ms，冷判定 ' + model.coldComputationMs.toFixed(3) + ' ms。',
    '提取　' + model.extractionMs.toFixed(3) + ' / ' + model.coldExtractionMs.toFixed(3) + ' ms（增量计划 / 冷对照）。',
  ].join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    assert(args.length === 0 || args.length === 1 && args[0] === '--json',
      'node experiments/assurance/metrics.mjs [--json]');
    const result = publishedMetrics();
    process.stdout.write((args.length ? JSON.stringify(result, null, 2) : display(result)) + '\n');
  } catch (error) {
    process.stderr.write('SBS assurance metrics: ' + error.message + '\n');
    process.exitCode = 1;
  }
}

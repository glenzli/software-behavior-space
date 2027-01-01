import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeDecisions, sameJSON } from '../../src/prospective/plan.mjs';
import { verifyBundle } from '../../src/prospective/records.mjs';

const archives = {
  main: { folder: 'evidence', plan: 'df043660434e4e691659a0b297461d56c07d4b363a10b7857e80fa2ec31ebe24' },
  supplement: { folder: 'supplement', plan: 'd8e360ef9a9a496cc984c4837f0bb44070b029a497eed82ff167039a925c0017' },
};

async function load(root, anchor) {
  assert(typeof anchor === 'string' && /^[a-f0-9]{64}$/.test(anchor), '必须提供独立公布的 plan seal');
  const read = async (stage) => {
    try {
      return JSON.parse(await readFile(new URL(stage + '.json', root), 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') throw Error('缺少 ' + stage + ' 阶段封存；完整计量需要独立审计');
      throw error;
    }
  };
  const [frozen, plan, run, audit] = await Promise.all(['freeze', 'plan', 'run', 'audit'].map(read));
  verifyBundle({ frozen, plan, run, audit }, anchor);
  return { frozen, plan, run, audit };
}

function count(rows, predicate) {
  return rows.filter(predicate).length;
}

function outcomes(group) {
  const strategy = (accept) => {
    const picked = group.filter(accept);
    return { carry: picked.length, units: new Set(picked.map(({ unit }) => unit)).size,
      auditedSame: count(picked, ({ comparison }) => comparison === 'same'),
      missedChanges: count(picked, ({ comparison }) => comparison === 'changed'),
      unverified: count(picked, ({ comparison }) => comparison === 'unavailable') };
  };
  return {
    units: new Set(group.map(({ unit }) => unit)).size, inputs: group.length,
    before: count(group, ({ baselineObserved }) => baselineObserved),
    selected: count(group, ({ action }) => action === 'evaluate'),
    audited: count(group, ({ targetObserved }) => targetObserved),
    comparable: count(group, ({ comparison }) => comparison !== 'unavailable'),
    comparableUnits: new Set(group.filter(({ comparison }) => comparison !== 'unavailable').map(({ unit }) => unit)).size,
    changed: count(group, ({ comparison }) => comparison === 'changed'),
    changedNotSelected: count(group, ({ action, comparison }) => action !== 'evaluate' && comparison === 'changed'),
    deferred: count(group, ({ action }) => action === 'deferred'),
    changesDespiteSameReturn: count(group, ({ effectsOnly }) => effectsOnly),
    strategies: {
      unchangedFile: strategy(({ fileBaseline }) => fileBaseline),
      unchangedBody: strategy(({ localBaseline }) => localBaseline),
      sameDefinition: strategy(({ fullDefinition }) => fullDefinition),
      pathAddition: strategy(({ action, reason }) => action === 'reuse' && reason === 'equal-closed-path'),
      issuedPlan: strategy(({ action }) => action === 'reuse'),
    },
    sameCarryOnChangedFile: count(group, ({ action, comparison, file }) =>
      action === 'reuse' && comparison === 'same' && file === 'changed'),
    sameCarryOnChangedBody: count(group, ({ action, comparison, form }) =>
      action === 'reuse' && comparison === 'same' && form === 'changed'),
  };
}

function execution(phase) {
  const { adapter } = phase;
  const compile = adapter.compileNs ?? 0;
  const exercise = adapter.executeNs ?? adapter.executionNs ?? 0;
  const preparation = adapter.preparationNs ?? 0;
  const calls = adapter.originalRuns ?? (adapter.originalCalls === undefined
    ? null : adapter.originalCalls + (adapter.controlCalls ?? 0));
  return { groupWallNs: phase.timerNs, adapterPreparationNs: preparation, adapterCompileNs: compile,
    adapterExerciseNs: exercise,
    residualGroupNs: phase.timerNs - preparation - compile - exercise,
    calls };
}

function extraction(phase) {
  return { staticExtractionNs: phase.timerNs, gitVerificationNs: phase.gitVerificationNs, bindingNs: phase.sealingNs };
}

function sum(rows, select) {
  const aggregate = {};
  for (const row of rows) {
    for (const [key, value] of Object.entries(select(row))) {
      if (value === null) aggregate[key] = null;
      else if (aggregate[key] !== null) aggregate[key] = (aggregate[key] ?? 0) + value;
    }
  }
  return aggregate;
}

function fromAudit({ frozen, plan, audit }) {
  const totals = { real: [], controls: [] };
  const groups = audit.result.pairs.map(({ id, rows, costs, discovery }, index) => {
    const base = new Map(plan.pairs[index].old.result.rows.map(({ id, value }) => [id, value]));
    const target = new Map(audit.batches[index].target.result.rows.map(({ id, value }) => [id, value]));
    const nativeRows = rows.map((row) => {
      const left = base.get(row.id);
      const right = target.get(row.id);
      const canSeparateEffects = row.comparison === 'changed' && left && right
        && Object.hasOwn(left, 'effects') && Object.hasOwn(right, 'effects');
      if (!canSeparateEffects) return row;
      const { effects: before, ...beforeReturn } = left;
      const { effects: after, ...afterReturn } = right;
      return { ...row, effectsOnly: sameJSON(beforeReturn, afterReturn) && !sameJSON(before, after) };
    });
    const real = nativeRows.filter(({ kind }) => kind === 'real');
    const controls = nativeRows.filter(({ kind }) => kind === 'control');
    totals.real.push(...real.map((row) => ({ ...row, unit: id + ':' + row.unit })));
    totals.controls.push(...controls.map((row) => ({ ...row, unit: id + ':' + row.unit })));
    return {
      id, real: outcomes(real), controls: outcomes(controls), discovery,
      time: {
        initial: extraction(costs.discovery), baseline: execution(costs.base),
        selectionPreparation: extraction(costs.selected.reprepare), selection: execution(costs.selected),
        auditPreparation: extraction(costs.audit.reprepare), audit: execution(costs.audit),
      },
    };
  });
  const domains = Object.fromEntries(Object.entries(totals).map(([label, rows]) => [label, outcomes(rows)]));
  return {
    plan: plan.seal, audit: audit.seal, budget: frozen.config.budget, selected: plan.decisions.selectedTotal,
    incomplete: audit.result.incomplete, domains, groups, classifierNs: plan.classifierNs,
    time: Object.fromEntries(Object.keys(groups[0].time).map((phase) => [phase, sum(groups, ({ time }) => time[phase])])),
  };
}

function warmPlan({ frozen, plan }, repetitions = 21) {
  const prepared = plan.pairs.map(({ pair, static: metadata, old }) => ({ pair, static: metadata, baseline: old.result }));
  const samples = [];
  let outcome;
  for (let i = -6; i < repetitions; i++) {
    const start = process.hrtime.bigint();
    outcome = makeDecisions(prepared, frozen.config.budget);
    const time = Number(process.hrtime.bigint() - start);
    if (i >= 0) samples.push(time);
  }
  assert.deepEqual(outcome, plan.decisions, '缓存输入上的独立重算偏离已冻结三表');
  const sorted = samples.toSorted((a, b) => a - b);
  const at = (index) => sorted[Math.round(index * (sorted.length - 1))];
  return {
    scope: '同一主计划的已提取模型和已取证旧观察，仅重推三张清单；不含读取归档、源提取、原件运行或封存',
    warmups: 6, samplesNs: samples, quartilesNs: { q1: at(.25), median: at(.5), q3: at(.75) },
  };
}

export async function measure({ warm = false, directory, seal } = {}) {
  const common = {
    format: 'sbs.prospective.measurements/1',
    boundaries: {
      coverage: '定量结论限于封存的独立输入和声明可见效果，真实与控制轨道分别报告',
      timing: '归档中的一次阶段测量使用纳秒。适配器执行包括 Deck 夹具进程时间或 TS 的 VM 调用。组剩余时间含调用与封装开销，非独立计量的进程专属开销。',
      warm: '可选计时只重复已提取模型和旧观察上的规划计算，未验证缓存或免除完整流程。',
    },
  };
  if (directory !== undefined) {
    const bundle = await load(pathToFileURL(resolve(directory) + '/'), seal);
    return { ...common, study: fromAudit(bundle), ...(warm ? { warm: warmPlan(bundle) } : {}) };
  }
  assert(seal === undefined, '给出独立 seal 时还需对应归档目录');
  const data = await Promise.all(Object.entries(archives).map(async ([key, spec]) =>
    [key, await load(new URL('./' + spec.folder + '/', import.meta.url), spec.plan)]));
  const loaded = Object.fromEntries(data);
  return { ...common, main: fromAudit(loaded.main), supplement: fromAudit(loaded.supplement),
    ...(warm ? { warm: warmPlan(loaded.main) } : {}) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    const sealIndex = args.indexOf('--seal');
    const seal = sealIndex >= 0 ? args[sealIndex + 1] : undefined;
    if (sealIndex >= 0) {
      assert(seal && !seal.startsWith('--'), '独立 seal 缺少值');
      args.splice(sealIndex, 2);
    }
    const directories = args.filter((arg) => !arg.startsWith('--'));
    assert(directories.length <= 1 && args.every((arg) => directories.includes(arg) || ['--warm', '--json'].includes(arg)),
      '用法 node experiments/prospective/measure.mjs [目录 --seal <sha>] [--warm] [--json]');
    const result = await measure({ directory: directories[0], seal, warm: args.includes('--warm') });
    if (args.includes('--json')) console.log(JSON.stringify(result, null, 2));
    else {
      const studies = result.study ? [['指定归档', result.study]] : [['主试验', result.main], ['补充', result.supplement]];
      for (const [name, study] of studies) {
        console.log(name, '预算', study.budget);
        for (const [track, totals] of Object.entries(study.domains)) {
          console.log(track, '输入/旧侧/选跑/审计/可比/变化/沿用/延期', totals.inputs, totals.before, totals.selected,
            totals.audited, totals.comparable, totals.changed, totals.strategies.issuedPlan.carry, totals.deferred);
        }
        console.log('适配器实际调用 + 阶段计时原始值', JSON.stringify(study.time));
      }
      if (result.warm) console.log('已提取模型仅重判清单，分位数（纳秒）', result.warm.quartilesNs);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

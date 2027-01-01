import assert from 'node:assert/strict';
import { canonicalJSON, jsonDigest } from '../../../src/transfer/challenge.mjs';
import { prepareContract } from '../../../src/compile/constraints.mjs';
import { exact, interval } from '../../../src/compile/ir.mjs';
import { evaluateObligation } from '../../../src/compile/obligations.mjs';

function grids(field, enumerated, starts) {
  if (field.values) return field.values.map(exact);
  if (field.type === 'bool') return [exact(false), exact(true)];
  if (enumerated) {
    return Array.from({ length: field.max - field.min + 1 }, (_, offset) => exact(field.min + offset));
  }
  const points = [...new Set([field.min, ...starts.filter(value => value >= field.min && value <= field.max)])]
    .sort((a, b) => a - b);
  return points.map((start, index) => interval(start, index + 1 < points.length ? points[index + 1] - 1 : field.max));
}

const weight = field => field.type === 'int' ? BigInt(field.max) - BigInt(field.min) + 1n : BigInt(field.values.length);

function* product(axes, index = 0, env = new Map(), extent = 1n) {
  if (index === axes.length) {
    yield { env, extent };
    return;
  }
  const [name, bands] = axes[index];
  for (const bounds of bands) {
    env.set(name, bounds);
    yield* product(axes, index + 1, env, extent * weight(bounds));
  }
}

const returns = trace => trace?.map(({ id, result }) => ({ id, result }));
const values = obligations => obligations?.map(({ id, step, value }) => ({ id, ...(step && { step }), value }));
const complete = (observations, index) => observations[index]?.every(row => row.value !== null && row.result !== null);

function observedPair(rows, pair, fields, metric) {
  if (!rows) return { status: 'unknown', reason: '未提供这一轮原件' };
  const readings = pair.map(({ input }) => {
    const row = rows.get(canonicalJSON(input));
    if (!row) return { status: 'unknown', reason: '输入不在这轮封存样本' };
    if (row.status !== 'observed') return { id: row.id, status: 'unknown', reason: row.reason };
    return { id: row.id, status: 'observed', observation: Object.fromEntries(fields.map(name => [name, row.verdict.observations.fine[name]])),
      outcome: metric === 'returns' ? returns(row.frames) : values(row.verdict.obligations) };
  });
  if (readings.some(row => row.status !== 'observed')) return { status: 'unknown', readings };
  return {
    status: canonicalJSON(readings[0].observation) === canonicalJSON(readings[1].observation)
      && canonicalJSON(readings[0].outcome) !== canonicalJSON(readings[1].outcome) ? 'confirms' : 'does-not-confirm',
    readings,
  };
}

function modelRows(contract, proof, budget) {
  const size = BigInt(proof.gridSize);
  if (size > BigInt(budget) || proof.omittedInputs !== '0') return { reason: '格预算不足' };
  const finite = proof.method === 'finite-enumeration';
  assert(finite || proof.method === 'integer-cuts-with-conservative-intervals', '未识别的模型格');
  const axes = [...contract.params, ...contract.state].map(([name, field]) => {
    const bands = grids(field, finite, proof.cutStarts[name] ?? []);
    assert.equal(bands.length, proof.axes[name], '格轴不符');
    return [name, bands];
  });
  const counts = { covered: 0n, outside: 0n, admitted: 0n, domainUnknown: 0n };
  const records = [];
  const obligationCount = contract.ensures.length + contract.steps.length * contract.invariants.length;
  let cells = 0;
  for (const { env, extent } of product(axes)) {
    cells++;
    counts.covered += extent;
    const { domain, model } = evaluateObligation(contract, env);
    if (domain === 'outside') {
      counts.outside += extent;
      continue;
    }
    if (domain === 'unknown') {
      counts.domainUnknown += extent;
      continue;
    }
    counts.admitted += extent;
    const input = Object.fromEntries([...env].map(([name, bound]) => [name, bound.type === 'int' ? bound.min : bound.values[0]]));
    records.push({
      input, extent, observation: model.observations?.fine,
      returns: model.trace?.length === contract.steps.length ? returns(model.trace) : undefined,
      verdicts: model.obligations?.length === obligationCount ? values(model.obligations) : undefined,
    });
  }
  assert.equal(BigInt(cells), size, '模型格数不符');
  for (const [name, value] of Object.entries(counts)) assert.equal(value.toString(), proof.counts[name], '格权重不符 ' + name);
  assert.equal(counts.covered.toString(), proof.domainSize, '完整输入域不符');
  if (counts.domainUnknown) return { reason: '有格无法判明前件' };
  if (!counts.admitted) return { reason: '前件排除所有格' };
  return { records, cells, admittedCells: records.length, admitted: counts.admitted.toString() };
}

function projection(records, fields, metric) {
  const groups = new Map();
  let pair;
  let unknown = 0n;
  for (const row of records) {
    if (!complete(row, metric) || fields.some(name => row.observation?.[name] == null)) {
      unknown += row.extent;
      continue;
    }
    const observe = Object.fromEntries(fields.map(name => [name, row.observation[name]]));
    const key = canonicalJSON(observe);
    const output = canonicalJSON(row[metric]);
    const prior = groups.get(key);
    if (prior && prior.output !== output && !pair) {
      pair = [prior.row, row].map(item => ({ input: item.input, observation: observe, outcome: item[metric] }));
    }
    if (!prior) groups.set(key, { output, row });
  }
  if (pair) return { status: 'model-counterexample', classes: groups.size, unknownInputs: unknown.toString(), pair };
  return { status: unknown ? 'unknown' : 'determines-in-model', classes: groups.size, unknownInputs: unknown.toString() };
}

function* combinations(fields, needed, from = 0, chosen = []) {
  if (needed === 0) {
    yield chosen;
    return;
  }
  for (let index = from; index <= fields.length - needed; index++) {
    yield* combinations(fields, needed - 1, index + 1, [...chosen, fields[index]]);
  }
}

function refinements(records, coarse, extra, metric, baseline, finer, limit) {
  if (baseline.status === 'determines-in-model') return { status: 'minimal', sets: [[]], checked: 1 };
  if (finer.status === 'model-counterexample') return { status: 'even-full-view-fails-in-model', sets: [] };
  let checked = 0;
  for (let width = 1; width <= extra.length; width++) {
    const sets = [];
    let uncertain = false;
    for (const subset of combinations(extra, width)) {
      if (checked >= limit) return { status: 'unknown', reason: '细化字段组合预算不足', checked };
      checked++;
      const { status } = projection(records, [...coarse, ...subset], metric);
      if (status === 'determines-in-model') sets.push(subset);
      if (status === 'unknown') uncertain = true;
    }
    if (uncertain || (width === 1 && baseline.status === 'unknown')) {
      return { status: 'unknown', reason: '至少一种可能更小的观测无法判定', checked, found: sets };
    }
    if (sets.length) return { status: 'minimal', sets, checked };
  }
  return { status: 'unknown', reason: '完整细观察含未确定值', checked };
}

function nativeIndex(revision) {
  return revision && new Map(revision.rows.map(row => [canonicalJSON(row.input), row]));
}

export function analyzeVersion(spec, version, run, cold, { cells = 4096, subsets = 1024 } = {}) {
  if (!version.extraction.ok) return { status: 'unknown', reason: version.extraction.reason };
  const { proof } = version.model;
  if (!proof) return { status: 'unknown', reason: version.model.reason ?? '缺少冻结模型域' };
  const contract = prepareContract(spec, version.extraction.ir);
  if (contract.program.effects.length) return { status: 'unknown', reason: '外部效果未封闭' };
  const domain = modelRows(contract, proof, cells);
  if (!domain.records) return { status: 'unknown', reason: domain.reason };
  const { records, ...coverage } = domain;
  const coarse = Object.keys(contract.observe.coarse).sort();
  const fine = Object.keys(contract.observe.fine).sort();
  const additions = fine.filter(name => !coarse.includes(name));
  const original = nativeIndex(run);
  const replay = nativeIndex(cold);
  function measured(fields, metric) {
    const view = projection(records, fields, metric);
    if (view.pair) {
      view.native = {
        first: observedPair(original, view.pair, fields, metric),
        cold: observedPair(replay, view.pair, fields, metric),
      };
    }
    return view;
  }
  const coarseReturns = measured(coarse, 'returns');
  const fineReturns = measured(fine, 'returns');
  const coarseVerdicts = measured(coarse, 'verdicts');
  const fineVerdicts = measured(fine, 'verdicts');
  return {
    status: 'evaluated', coverage, observe: { coarse, fine }, coarseReturns, fineReturns, coarseVerdicts, fineVerdicts,
    minimumAdditions: {
      returns: refinements(records, coarse, additions, 'returns', coarseReturns, fineReturns, subsets),
      verdicts: refinements(records, coarse, additions, 'verdicts', coarseVerdicts, fineVerdicts, subsets),
    },
  };
}

export function analyzeViews({ freeze, plan, run, audit }) {
  const cases = [];
  for (const [caseIndex, item] of plan.cases.entries()) {
    const view = item.contract.observe;
    if (!view || !Object.hasOwn(view, 'coarse') || !Object.hasOwn(view, 'fine')) continue;
    const revisions = item.revisions.map((version, index) => ({
      revision: version.revision,
      ...analyzeVersion(item.contract, version, run?.cases[caseIndex].revisions[index],
        audit?.replay.cases[caseIndex].revisions[index], { cells: freeze.config.budget.cells }),
    }));
    cases.push({ id: item.id, revisions });
  }
  const result = { format: 'sbs.compile-views/1', plan: plan.seal, run: run?.seal ?? null, audit: audit?.seal ?? null, cases };
  return { ...result, seal: jsonDigest(result) };
}

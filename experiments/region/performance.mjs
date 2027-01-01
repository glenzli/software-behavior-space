import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { parseArgs } from 'node:util';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { check, solve } from '../../src/region/solve.mjs';
import { build, readRequest } from './workflow.mjs';

const format = 'sbs.region-performance/1';
const evidenceFile = new URL('./performance.json', import.meta.url);
const horizonCount = 100;
const exhaustiveHorizon = 4;
const repeats = 3;
const bad = 1;
const unknown = 2;

function timed(run) {
  const start = performance.now();
  const value = run();
  return { value, ms: performance.now() - start };
}

function sweepDistances(rows) {
  return Array.from({ length: horizonCount }, (_, offset) => Uint8Array.from(rows, row => {
    const horizon = offset + 1;
    return (row.bad !== null && row.bad <= horizon ? bad : 0)
      | (row.unknown !== null && row.unknown <= horizon ? unknown : 0);
  }));
}

function prepareBaseline(graph) {
  const indices = new Map(graph.states.map(({ id }, index) => [id, index]));
  return graph.states.map(({ edges }) => graph.actions.map(action => {
    const edge = edges.find(candidate => candidate.action === action);
    if (edge?.kind === 'pass') return indices.get(edge.to);
    return edge?.kind === 'bad' ? -bad : -unknown;
  }));
}

// Each new horizon reads only the complete outcome table at the preceding horizon.
function sweepBaseline(edges) {
  let previous = new Uint8Array(edges.length);
  const tables = [];
  for (let horizon = 1; horizon <= horizonCount; horizon++) {
    const next = Uint8Array.from(edges, outgoing => {
      let terminals = 0;
      for (const target of outgoing) terminals |= target >= 0 ? previous[target] : -target;
      return terminals;
    });
    tables.push(next);
    previous = next;
  }
  return tables;
}

// With the short horizons, expand action words straight from the finite source table.
function shortWords(graph, expected) {
  const states = new Map(graph.states.map(state => [state.id, state]));
  let inspectedEdges = 0;
  function expand(id, remaining) {
    if (remaining === 0) return 0;
    const { edges } = states.get(id);
    let terminal = 0;
    for (const action of graph.actions) {
      inspectedEdges++;
      const edge = edges.find(item => item.action === action);
      if (edge?.kind === 'pass') terminal |= expand(edge.to, remaining - 1);
      else terminal |= edge?.kind === 'bad' ? bad : unknown;
    }
    return terminal;
  }
  for (let depth = 1; depth <= exhaustiveHorizon; depth++) {
    for (const [index, state] of graph.states.entries()) {
      assert.equal(expand(state.id, depth), expected[depth - 1][index], '短动作词穷举与全图距离不同');
    }
  }
  return inspectedEdges;
}

function checkpoints(tables) {
  return [1, 2, 4, 20, 49, 50, 100].map(horizon => {
    const counts = { safe: 0, bad: 0, unknown: 0 };
    for (const flag of tables[horizon - 1]) counts[flag & bad ? 'bad' : flag & unknown ? 'unknown' : 'safe']++;
    return { horizon, ...counts };
  });
}

function median(times) {
  return [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)];
}

export async function measureRegion() {
  const read = timed(() => readRequest('buttons'));
  const beforeBuild = performance.now();
  const { graph, query } = await build(read.value);
  const buildMs = performance.now() - beforeBuild;
  assert(graph, '按钮要求没有获得可计时的细图');
  const firstSolve = timed(() => solve(graph, query));
  const certificate = firstSolve.value;
  const firstCheck = timed(() => check(graph, query, certificate));
  assert(firstCheck.value);
  const warmCheckMs = Array.from({ length: repeats }, () => timed(() => check(graph, query, certificate)).ms);
  const distanceByState = new Map(certificate.distances.map(row => [row.id, row]));
  const rows = graph.states.map(({ id }) => distanceByState.get(id));
  const baselinePreparation = timed(() => prepareBaseline(graph));
  const distanceRunMs = [];
  const baselineRunMs = [];
  let tables;
  // Alternate which sweep starts first without mixing their measured intervals.
  for (let repeat = 0; repeat < repeats; repeat++) {
    const operations = {
      distance: () => timed(() => sweepDistances(rows)),
      baseline: () => timed(() => sweepBaseline(baselinePreparation.value)),
    };
    const order = repeat % 2 === 0 ? ['distance', 'baseline'] : ['baseline', 'distance'];
    const runs = Object.fromEntries(order.map(key => [key, operations[key]()]));
    assert.deepEqual(runs.distance.value, runs.baseline.value, '每个起点的两种终结边可达性与逐层 DP 不同');
    distanceRunMs.push(runs.distance.ms);
    baselineRunMs.push(runs.baseline.ms);
    tables = runs.distance.value;
  }
  const literal = timed(() => shortWords(graph, tables));
  return {
    format,
    scope: '固定封存来源、合同和增强后细图。只重判每个起点的终结边可达性。',
    excluded: ['Node 启动及模块加载', '原件运行与环境变化', '源码或合同重抽', '随时限重新生成观察字段', '重求投影、局部条件和选测计划'],
    runtime: { node: process.versions.node, platform: process.platform, architecture: process.arch },
    exact: { graph: certificate.graph, request: jsonDigest(read.value), certificate: jsonDigest(certificate),
      states: graph.states.length, actions: graph.actions.length, solveHorizon: query.horizon,
      subsets: 2 ** certificate.counts.fields, localConditions: certificate.local.conditions.length,
      comparedThrough: horizonCount, comparedStateHorizons: horizonCount * rows.length,
      dpEdgeReads: horizonCount * rows.length * graph.actions.length,
      exhaustedThrough: exhaustiveHorizon, exhaustedStateHorizons: exhaustiveHorizon * rows.length,
      expandedShortEdges: literal.value, tableDigest: jsonDigest(tables.map(table => [...table])), checkpoints: checkpoints(tables) },
    ms: { request: read.ms, firstBuild: buildMs, firstSolve: firstSolve.ms, firstCheck: firstCheck.ms,
      warmCheck: warmCheckMs, warmCheckMedian: median(warmCheckMs),
      distanceRuns: distanceRunMs, distanceMedian: median(distanceRunMs),
      dpPreparation: baselinePreparation.ms, dpRuns: baselineRunMs, dpMedian: median(baselineRunMs), exhaustive: literal.ms },
  };
}

function verifyRecorded(record, freshlyMeasured) {
  assert.equal(record.format, format, '计时证据格式不同');
  assert.deepEqual(record.exact, freshlyMeasured.exact, '独立重算的图、查询或全域对照不同');
  assert.deepEqual(record.excluded, freshlyMeasured.excluded, '计时排除范围不同');
  assert.equal(record.scope, freshlyMeasured.scope, '计时范围不同');
  for (const name of Object.keys(freshlyMeasured.ms)) {
    const sample = record.ms[name];
    const expected = freshlyMeasured.ms[name];
    if (Array.isArray(expected)) {
      assert(Array.isArray(sample) && sample.length === repeats && sample.every(ms => Number.isFinite(ms) && ms >= 0), '计时样本不完整');
    } else assert(Number.isFinite(sample) && sample >= 0, '计时数据不完整');
  }
  for (const [series, reported] of [['warmCheck', 'warmCheckMedian'], ['distanceRuns', 'distanceMedian'], ['dpRuns', 'dpMedian']]) {
    assert.equal(record.ms[reported], median(record.ms[series]), '中位数与已记录样本不同');
  }
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: { check: { type: 'boolean' }, json: { type: 'boolean' } } });
    const measured = await measureRegion();
    const recorded = values.check ? JSON.parse(readFileSync(evidenceFile, 'utf8')) : measured;
    if (values.check) verifyRecorded(recorded, measured);
    if (values.json) console.log(JSON.stringify(recorded, null, 2));
    else {
      const { exact, ms } = recorded;
      console.log(`${exact.states} 态，重判 1–${exact.comparedThrough} 步共 ${exact.comparedStateHorizons} 条，` +
        `逐层核对一致。另逐词穷举至 ${exact.exhaustedThrough} 步。`);
      console.log(`首建图／求解／验算 ${ms.firstBuild.toFixed(2)}／${ms.firstSolve.toFixed(2)}／${ms.firstCheck.toFixed(2)} ms。`);
      console.log(`温复验 ${ms.warmCheckMedian.toFixed(2)} ms。距离重判 ${ms.distanceMedian.toFixed(2)} ms，` +
        `逐层重算 ${ms.dpMedian.toFixed(2)} ms。`);
    }
  } catch (error) {
    process.stderr.write('SBS region performance: ' + error.message.replace(/\/(?:Users|home|tmp|private|Volumes)\/\S+/g, '<work>') + '\n');
    process.exitCode = 1;
  }
}

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { createVerifier } from '../../src/attest/index.mjs';
import { check } from '../../src/region/check.mjs';
import { solve } from '../../src/region/solve.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { inspectReading } from '../region/readings.mjs';
import { build } from '../region/workflow.mjs';
import { names, series } from '../renew/series.mjs';

const format = 'sbs.qualification.review/1';
const root = new URL('../../', import.meta.url);
const files = [
  'experiments/qualification/review.mjs', 'experiments/renew/series.mjs',
  'experiments/region/workflow.mjs', 'experiments/region/readings.mjs',
  'experiments/region/history/index.mjs', 'experiments/region/history/model.mjs',
  'experiments/region/compiled/index.mjs', 'experiments/region/compiled/model.mjs', 'experiments/region/compiled/grid.mjs',
  'experiments/refinement/history.mjs', 'experiments/compile/verify.mjs',
  'experiments/assurance/check.mjs', 'experiments/assurance/engine.mjs', 'experiments/assurance/history/adapter.mjs',
  'experiments/compile/projection/archives.mjs', 'experiments/retry/storybook/source.mjs',
  'src/attest/equation.mjs', 'src/attest/index.mjs',
  'src/region/compile.mjs', 'src/region/input.mjs', 'src/region/check.mjs', 'src/region/solve.mjs',
  'src/compile/constraints.mjs', 'src/compile/incremental.mjs', 'src/compile/ir.mjs', 'src/compile/obligations.mjs',
  'src/assurance/archive.mjs', 'src/assurance/model.mjs', 'src/assurance/select.mjs', 'src/transfer/challenge.mjs',
];
const orders = [['full', 'child'], ['child', 'full'], ['child', 'full'], ['full', 'child']];
const axes = ['source', 'requirement', 'observations', 'assumptions', 'domain'];
const stages = ['build', 'solve', 'bind', 'verify', 'read', 'total'];
const method = {
  warmup: '每组先离线走一次双重独立判定，预热封存档案。配对中的每个会话从空验证器开始。',
  stages: '两边逐步冷建图、冷求解，再绑定这次输入。仅验证器有差别。总时长从建图到确认本次读数。',
  refusal: '无资格图时清空子证书状态，记录拒答。拒答没有距离、读数或现场保证。',
  excluded: ['Node 启动和模块加载', '预热和账目比较', '原件调用或重抽', '证据日志的编码和写出'],
};

function program() {
  return Object.fromEntries(files.map(path => [path, createHash('sha256').update(readFileSync(new URL(path, root))).digest('hex')]));
}

function bindings(item, ctx) {
  const { request, source, graph } = ctx;
  return {
    source: jsonDigest(source),
    requirement: jsonDigest({ requested: request.requirement ?? request.input.contract ?? null,
      effectiveContract: source?.contractHash ?? source?.archivedContractHash ?? null }),
    observations: jsonDigest({ query: ctx.query, requestedBasis: request.basis ?? null,
      basis: ctx.basis ?? [], skipped: ctx.skipped ?? [], at: item.at ?? null }),
    assumptions: jsonDigest({ environments: request.input.environments ?? null, qualification: ctx.qualification,
      sourceScope: source?.scope ?? null, sourceDomain: source?.domain ?? null }),
    domain: jsonDigest({ moves: request.input.moves ?? null, actions: graph?.actions ?? null,
      starts: graph?.states.map(({ id, fields }) => request.source === 'history' ? id : [id, fields]) ?? null,
      admittedInputs: ctx.proof?.admittedInputs ?? null }),
  };
}

const rounded = time => (Math.round(time * 1000) + 0) / 1000;

function evidenceOf(item, ctx, scope, certificate, reading) {
  const at = item.at ?? null;
  const readingClaim = reading === null ? null : { at, compatible: reading.compatible, decision: reading.decision,
    counts: reading.counts, through: reading.guaranteedThrough, first: reading.first };
  return { id: item.id, request: jsonDigest(item), source: ctx.source, scope, at, horizon: ctx.query.horizon,
    qualification: ctx.qualification, model: certificate ? { graph: certificate.graph, certificate: jsonDigest(certificate),
      counts: certificate.counts } : null,
    exclusion: certificate ? null : ctx.reason, reading: readingClaim };
}

async function runSequence(steps, lane, timed = false) {
  let verify = createVerifier();
  const records = [];
  const times = [];
  for (const item of steps) {
    const marks = Object.fromEntries(stages.map(stage => [stage, 0]));
    const started = timed ? performance.now() : 0;
    const ctx = await build(item.request);
    if (timed) marks.build = rounded(performance.now() - started);
    let certificate = null;
    let reading = null;
    let work = null;
    const stage = (name, operation) => {
      if (!timed) return operation();
      const start = performance.now();
      const result = operation();
      marks[name] = rounded(performance.now() - start);
      return result;
    };
    if (ctx.graph) certificate = stage('solve', () => solve(ctx.graph, ctx.query));
    const scope = stage('bind', () => bindings(item, ctx));
    if (certificate) {
      work = stage('verify', () => {
        if (lane !== 'child') assert(check(ctx.graph, ctx.query, certificate));
        return lane === 'full' ? null : verify(ctx.graph, ctx.query, certificate, scope);
      });
      if (item.at !== undefined) reading = stage('read', () => inspectReading(ctx, certificate, item.at));
    } else verify = createVerifier();
    if (timed) {
      marks.total = rounded(performance.now() - started);
      times.push(marks);
    }
    records.push({ evidence: evidenceOf(item, ctx, scope, certificate, reading), work });
  }
  return { records, times };
}

function median(values) {
  const ordered = [...values].sort((a, b) => a - b);
  return rounded((ordered[Math.floor((ordered.length - 1) / 2)] + ordered[Math.floor(ordered.length / 2)]) / 2);
}

function compareTime(pairs, stage, indices) {
  const sum = samples => indices.reduce((total, index) => total + samples[index][stage], 0);
  const full = pairs.map(pair => sum(pair.full));
  const child = pairs.map(pair => sum(pair.child));
  return { full: median(full), child: median(child), saved: median(full.map((time, index) => time - child[index])) };
}

function statistics(pairs, records) {
  const all = records.map((_, index) => index);
  const first = records.findIndex(row => row.evidence.model);
  assert(first !== -1, '序列未建立任何有资格的模型');
  const byStages = indices => Object.fromEntries(stages.map(stage => [stage, compareTime(pairs, stage, indices)]));
  return { firstRequest: { id: records[0].evidence.id, ms: byStages([0]) },
    firstCertificate: { id: records[first].evidence.id, index: first, ms: byStages([first]) },
    updates: { count: records.length - first - 1, ms: byStages(all.slice(first + 1)) },
    wholeSequence: byStages(all) };
}

function checkSamples(pairs, records, statisticsReported) {
  assert(Array.isArray(pairs) && pairs.length === orders.length, '配对轮次缺失');
  for (const [index, pair] of pairs.entries()) {
    assert.deepEqual(Object.keys(pair).sort(), ['child', 'full', 'order']);
    assert.deepEqual(pair.order, orders[index], '配对顺序不符');
    for (const lane of pair.order) {
      assert(Array.isArray(pair[lane]) && pair[lane].length === records.length, '计时步骤缺失');
      for (const [position, sample] of pair[lane].entries()) {
        assert.deepEqual(Object.keys(sample), stages, '计时阶段缺失');
        assert(stages.every(name => Number.isFinite(sample[name]) && sample[name] >= 0), '计时超出范围');
        const sum = stages.slice(0, -1).reduce((total, name) => total + sample[name], 0);
        assert(sample.total + 0.004 >= sum, '总时长小于分项之和');
        if (!records[position].evidence.model) assert.equal(sample.solve + sample.verify + sample.read, 0, '拒答没有待检证书');
        if (records[position].evidence.reading === null) assert.equal(sample.read, 0, '没有受限读数');
      }
    }
  }
  assert.deepEqual(statistics(pairs, records), statisticsReported, '计时统计不能由样本复算');
}

function tally(trials) {
  const totals = { sequences: 0, steps: 0, graphs: 0, declined: 0, conditioned: 0, pairs: 0,
    distances: { bad: { checked: 0, reused: 0, rebound: 0 }, unknown: { checked: 0, reused: 0, rebound: 0 } },
    projection: { checked: 0, reused: 0, masksChecked: 0 }, bindings: Object.fromEntries(axes.map(name => [name, 0])) };
  for (const trial of Object.values(trials)) {
    totals.sequences++;
    totals.pairs += trial.pairs.length;
    let qualifiedPrevious = false;
    for (const { evidence, work } of trial.records) {
      totals.steps++;
      if (!evidence.model) {
        assert(evidence.exclusion && !evidence.reading && !work, '拒答后不能留下可用的子证书或受限答案');
        qualifiedPrevious = false;
        totals.declined++;
        continue;
      }
      assert(work, '有资格模型缺独立验证工作记录');
      if (!qualifiedPrevious) assert.equal(work.reason, 'initial', '首建或撤回后不得承接旧验证');
      qualifiedPrevious = true;
      totals.graphs++;
      totals.conditioned += Number(evidence.reading !== null);
      assert.equal(work.states, evidence.model.counts.states);
      for (const [terminal, stats] of Object.entries(totals.distances)) {
        assert.equal(work.distances[terminal].checked + work.distances[terminal].reused, work.states);
        for (const field of Object.keys(stats)) stats[field] += work.distances[terminal][field];
      }
      totals.projection[work.projection.reused ? 'reused' : 'checked']++;
      totals.projection.masksChecked += work.projection.masksChecked;
      for (const scope of work.binding.changed) totals.bindings[scope]++;
    }
  }
  assert.equal(totals.sequences, 7, '固定的七组对照已改变');
  assert.equal(totals.steps, 37, '固定的 37 项请求已改变');
  return totals;
}

export async function measure() {
  const tools = program();
  const trials = {};
  for (const name of names) {
    const steps = series(name);
    const { records } = await runSequence(steps, 'audit');
    const pairs = [];
    for (const order of orders) {
      const pair = { order };
      for (const lane of order) {
        const sampled = await runSequence(steps, lane, true);
        if (lane === 'child') assert.deepEqual(sampled.records, records, '局部复验的记录与独立双验不同 ' + name);
        else assert.deepEqual(sampled.records.map(row => row.evidence), records.map(row => row.evidence),
          '全验的输入或完整证书与双验不同 ' + name);
        pair[lane] = sampled.times;
      }
      pairs.push(pair);
    }
    const summary = statistics(pairs, records);
    checkSamples(pairs, records, summary);
    trials[name] = { records, pairs, summary };
  }
  assert.deepEqual(program(), tools, '计量期间有程序变动');
  const body = { format, method, program: tools, runtime: { node: process.versions.node, platform: process.platform,
    architecture: process.arch }, trials, totals: tally(trials) };
  return { ...body, seal: jsonDigest(body) };
}

export async function verifyReview(review) {
  const { seal, ...body } = review;
  assert.equal(body.format, format);
  assert.equal(jsonDigest(body), seal, '子证书复验记录的摘要不同');
  assert.deepEqual(body.method, method);
  assert.deepEqual(body.program, program(), '子证书复验所需的程序字节已变');
  assert(typeof body.runtime?.node === 'string' && typeof body.runtime.platform === 'string'
    && typeof body.runtime.architecture === 'string', '缺少计时运行环境');
  assert.deepEqual(Object.keys(body.trials), names, '复验序列不同');
  const timing = {};
  for (const name of names) {
    const steps = series(name);
    const { records } = await runSequence(steps, 'audit');
    const trial = body.trials[name];
    assert.deepEqual(trial.records, records, '封存输入、证书、复用范围或初态判断不同 ' + name);
    checkSamples(trial.pairs, records, trial.summary);
    const { firstCertificate, updates } = trial.summary;
    timing[name] = { firstId: firstCertificate.id, firstVerifyMs: firstCertificate.ms.verify,
      updates: updates.count, updateVerifyMs: updates.ms.verify, updateTotalMs: updates.ms.total };
  }
  const totals = tally(body.trials);
  assert.deepEqual(totals, body.totals, '子证书复验合计不符');
  return { seal, ...totals, timing };
}

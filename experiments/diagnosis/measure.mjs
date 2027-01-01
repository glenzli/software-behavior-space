import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseContract } from '../../src/compile/constraints.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { step, summarize } from '../../src/diagnose/index.mjs';
import { issue, loadData } from './workflow.mjs';
import { presets } from './questions.mjs';

const names = Object.keys(presets);
const phases = ['contract', 'graph', 'kernel', 'certificate', 'check', 'total'];
const trials = 5;
const format = 'sbs.diagnosis-study/1';
const entry = new URL('./evidence/study.json', import.meta.url);
const base = new URL('../../', import.meta.url);
function tools() {
  const paths = ['scripts/diagnose.mjs', 'src/compile/ir.mjs', 'src/compile/constraints.mjs', 'src/transfer/challenge.mjs',
    'experiments/diagnosis/protocol.md', 'experiments/assurance/history/syntax.mjs', 'experiments/assurance/history/adapter.mjs',
    'experiments/retry/storybook/source.mjs', 'experiments/assurance/check.mjs', 'experiments/assurance/engine.mjs',
    'src/assurance/archive.mjs', 'experiments/compile/verify.mjs'];
  for (const [where, files] of Object.entries({
    'src/diagnose': ['arena', 'input', 'index', 'solve', 'check'],
    'experiments/diagnosis': ['measure', 'workflow', 'questions', 'history/index', 'history/native',
      'history/fixtures', 'history/model', 'shadow/index', 'double/index', 'double/native'],
  })) for (const file of files) paths.push(where + '/' + file + '.mjs');
  return Object.fromEntries(paths.sort().map(path =>
    [path, createHash('sha256').update(readFileSync(new URL(path, base))).digest('hex')]));
}

// Exercise the strategy against each initial world. Diagnostic steps query
// frozen rows, never the application. Count worst steps per world, not frequency.
function histogram(problem, certificate, bound) {
  if (bound === null) return null;
  const nodes = new Map(certificate.beliefs.map(b => [b.id, b]));
  const moves = new Map(problem.states.map(s => [s.id, s.moves]));
  const counts = Array(bound + 1).fill(0);
  let work = 0;
  function walk(position, state, answer, depth) {
    assert(++work < 100_000 && depth <= bound, '策略回放超出声明范围');
    const current = nodes.get(position);
    if (current.depth === 0) {
      assert.deepEqual(current.labels, [answer], '策略与原始世界答案不一致');
      return depth;
    }
    const outcomes = moves.get(state).filter(edge => edge.probe === current.first);
    assert(outcomes.length, '策略在此世界不可执行');
    return Math.max(...outcomes.map(edge =>
      walk(step(certificate, position, edge.probe, edge.seen), edge.to, answer, depth + 1)));
  }
  for (const world of problem.worlds) counts[walk(certificate.start, world.start, world.label, 0)]++;
  assert(counts.at(-1) > 0);
  return counts;
}

function buildRecord(name, data, times = {}) {
  const { envelope, problem } = issue(presets[name], data, times);
  const summary = summarize(envelope.certificate);
  const counts = histogram(problem, envelope.certificate, summary.depth);
  return { request: envelope.request, binding: envelope.binding, digest: jsonDigest(envelope),
    states: problem.states.length, worlds: problem.worlds.length,
    labels: new Set(problem.worlds.map(w => w.label)).size, summary, counts };
}

function order(round) {
  const shift = (round * 7) % names.length;
  const rotated = [...names.slice(shift), ...names.slice(0, shift)];
  return round % 2 ? rotated.reverse() : rotated;
}

function timing(rows) {
  assert(rows.length === trials + 1);
  for (const [round, table] of rows.entries()) {
    assert.deepEqual(Object.keys(table), order(round));
    for (const times of Object.values(table)) {
      assert.deepEqual(Object.keys(times), phases);
      assert(Object.values(times).every(time => time >= 0 && Number.isFinite(time)));
      assert(times.total + 0.00001 >= phases.slice(0, -1).reduce((s, p) => s + times[p], 0));
    }
  }
  const median = values => values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)];
  function series(ids) {
    return Object.fromEntries(phases.map(p => [p,
      median(rows.slice(1).map(table => ids.reduce((sum, name) => sum + table[name][p], 0)))]));
  }
  return { perQuestion: Object.fromEntries(names.map(name => [name, series([name])])), aggregate: series(names) };
}

export async function measure() {
  const program = tools();
  const start = performance.now();
  const data = await loadData();
  const offlineLoadMs = performance.now() - start;
  const records = {}, times = [];
  for (let round = 0; round <= trials; round++) {
    const table = {};
    for (const name of order(round)) {
      table[name] = {};
      const record = buildRecord(name, data, table[name]);
      if (!round) records[name] = record;
      else assert.deepEqual(record, records[name], '同一问题产生不同的证书');
    }
    times.push(table);
  }
  assert.deepEqual(program, tools());
  const body = { format, program, sources: data.bindings, runtime: { node: process.version, arch: process.arch,
    platform: process.platform }, offlineLoadMs, records, times, medians: timing(times) };
  return { ...body, seal: jsonDigest(body) };
}

export async function verify() {
  const anchor = readFileSync(new URL('./evidence/anchor.txt', import.meta.url), 'utf8').trim();
  const { seal, ...body } = parseContract(readFileSync(entry, 'utf8'), 4_000_000);
  assert.equal(body.format, format);
  assert.equal(jsonDigest(body), seal, '诊断证据或计量已变');
  assert.equal(seal, anchor, '不是公布的轮次');
  assert.deepEqual(body.program, tools(), '诊断工具或协议已变');
  const data = await loadData();
  assert.deepEqual(body.sources, data.bindings);
  assert.deepEqual(Object.keys(body.records), names);
  assert.deepEqual(body.medians, timing(body.times));
  const outcomes = {};
  for (const name of names) {
    const record = buildRecord(name, data);
    assert.deepEqual(record, body.records[name], '问题或策略发生偏移 ' + name);
    const { depth, fixed, first } = record.summary;
    outcomes[name] = { depth, fixed, first, counts: record.counts };
  }
  return { seal, sources: body.sources, cases: names.length, outcomes, medianBatchMs: body.medians.aggregate };
}

export async function replay() {
  const checked = await verify();
  const history = await import('./history/index.mjs');
  const expected = history.verify();
  const actual = history.capture();
  for (const key of ['revision', 'plan', 'sources', 'ir', 'inputs', 'original']) {
    assert.deepEqual(actual[key], expected[key], '固定源码重放结果不同 ' + key);
  }
  assert.deepEqual(actual.runtime.typescript, expected.runtime.typescript);
  for (const lane of ['first', 'warmFull']) {
    assert.deepEqual(actual.timing[lane].calls, expected.timing[lane].calls);
    assert.equal(actual.timing[lane].observations, expected.timing[lane].observations);
  }
  const double = await import('./double/index.mjs');
  const negative = await double.capture();
  const stored = parseContract(readFileSync(new URL('./double/evidence.json', import.meta.url), 'utf8'));
  for (const key of ['revision', 'baseline', 'sources', 'irSha256', 'input', 'original', 'calls']) {
    assert.deepEqual(negative[key], stored[key], '受控重试的归档与实际回放不同 ' + key);
  }
  return { verified: checked.cases, history: { observations: actual.timing.first.observations, timing: actual.timing },
    negative: { timing: negative.timing, calls: negative.calls },
    shadow: { source: 'frozen-receipts', nativeRunMs: null } };
}

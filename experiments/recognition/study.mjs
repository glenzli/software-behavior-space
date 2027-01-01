import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { bindInputs, defaults, inputs, issue, json, meter, program, summary } from './pipeline.mjs';
import { compare } from './compare.mjs';
import * as judge from './judge/index.mjs';
import * as frontend from './ts/index.mjs';
import * as cross from './cross/index.mjs';
import { confront } from './confront.mjs';

const format = 'sbs.recognition-study/1';
const manual = new URL('./manual.json', import.meta.url);
const path = new URL('./evidence/study.json', import.meta.url);
const anchor = new URL('./evidence/anchor.txt', import.meta.url);

async function load() {
  const start = performance.now();
  const sources = await inputs();
  const ms = { sourceRecovery: performance.now() - start };
  const contract = defaults();
  // The rule issuer has no judge results or hand-labeled rows as inputs.
  const prediction = issue(sources.records, contract, ms);
  const before = performance.now();
  const actual = await judge.verify();
  const extra = cross.verify();
  const baseline = json(manual);
  ms.judgeRecovery = performance.now() - before;
  return { ...sources, contract, baseline, prediction, actual, extra, ms };
}

function assess({ ts, qt, records, contract, actual, baseline, extra }, bundle, ms) {
  const overview = meter(ms, 'review', () => summary(records, bundle));
  const tsCerts = bundle.certificates.slice(0, ts.records.length);
  const audit = meter(ms, 'comparison', () => compare(records.slice(0, ts.records.length), tsCerts, actual, baseline, contract));
  const sharedStore = meter(ms, 'cross', () => confront(records, bundle, extra));
  const families = Object.fromEntries(bundle.certificates.map(certificate => {
    const counts = { QUALIFIED: 0, UNKNOWN: 0, BLOCKED: 0 };
    for (const row of certificate.sites) {
      assert(Object.hasOwn(counts, row.verdict));
      counts[row.verdict]++;
    }
    return [certificate.id, counts];
  }));
  return { overview, families, audit, sharedStore, directions: bundle.directions, evidence: { typescript: jsonDigest(ts),
    shadow: jsonDigest(qt), judge: jsonDigest(actual), manual: jsonDigest(baseline) } };
}

const phases = ['binding', 'qualification', 'sharing', 'envelope', 'check', 'challenge', 'review', 'comparison', 'cross', 'total'];
function aggregate(rows) {
  assert.equal(rows.length, 5);
  for (const row of rows) {
    assert.deepEqual(Object.keys(row).sort(), [...phases].sort());
    assert(Object.values(row).every(x => Number.isFinite(x) && x >= 0));
    assert(row.total >= phases.slice(0, -1).reduce((sum, name) => sum + row[name], 0));
  }
  return Object.fromEntries(phases.map(key => [key, rows.map(row => row[key]).sort((a, b) => a - b)[2]]));
}

export async function measure() {
  const pins = program(true);
  const data = await load();
  const result = assess(data, data.prediction, data.ms);
  const rounds = [];
  for (let i = 0; i < 5; i++) {
    const start = performance.now(), ms = {};
    const bundle = issue(data.records, data.contract, ms);
    const repeated = assess(data, bundle, ms);
    ms.total = performance.now() - start;
    assert.deepEqual(repeated, result);
    rounds.push(ms);
  }
  assert.deepEqual(pins, program(true));
  const body = { format, pins, result, runtime: { node: process.version, arch: process.arch, platform: process.platform },
    first: data.ms, rounds, median: aggregate(rounds) };
  return { ...body, seal: jsonDigest(body) };
}

export async function verify() {
  const { seal, ...body } = json(path);
  assert.equal(body.format, format);
  assert.equal(jsonDigest(body), seal, '档案内容发生变化');
  assert.equal(readFileSync(anchor, 'utf8').trim(), seal, '档案与公布轮次不同');
  assert.deepEqual(body.pins, program(true), '规则、程序或协议已变');
  assert.deepEqual(body.median, aggregate(body.rounds));
  const data = await load();
  const current = assess(data, data.prediction, data.ms);
  assert.deepEqual(current, body.result);
  return { seal, families: current.families, directions: current.directions, changes: current.overview.changes, audit: current.audit,
    sharedStore: current.sharedStore, median: body.median };
}

export async function replay() {
  const { seal } = await verify();
  const ts = await frontend.capture();
  const expected = await inputs();
  assert.deepEqual(ts.records, expected.ts.records, '语法提取与封存不一致');
  const records = bindInputs(ts, expected.qt);
  const contract = defaults();
  const ms = {};
  const prediction = issue(records, contract, ms);
  const actual = await judge.capture();
  const old = await judge.verify();
  for (const key of ['sources', 'compiler', 'fixtures', 'storybook', 'rhythm', 'calls']) {
    assert(Object.hasOwn(actual, key) && Object.hasOwn(old, key), '原件回执缺少字段 ' + key);
    assert.deepEqual(actual[key], old[key], '原件与已发表结果不同 ' + key);
  }
  const fresh = await cross.capture();
  const extra = cross.verify();
  for (const key of ['source', 'compiler', 'fixture', 'probes', 'scope', 'program']) {
    assert.deepEqual(fresh[key], extra[key], '跨入口原件与已发表结果不同 ' + key);
  }
  const result = assess({ ...expected, ts, records, contract, actual, extra, baseline: json(manual) }, prediction, ms);
  const stored = json(path).result;
  for (const key of ['overview', 'families', 'audit', 'sharedStore']) assert.deepEqual(result[key], stored[key], '复算偏离 ' + key);
  return { seal, extraction: ts.timing, ms, actual: actual.ms, calls: actual.calls, cross: fresh.timing,
    shadow: { source: 'archived-clang-and-qt', liveMs: null }, families: result.families };
}

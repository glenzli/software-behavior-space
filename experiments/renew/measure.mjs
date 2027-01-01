import assert from 'node:assert/strict';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { names, series } from './series.mjs';
import { createSession } from './session.mjs';

const directions = [['full', 'renew'], ['renew', 'full'], ['renew', 'full'], ['full', 'renew']];
const ms = value => (Math.round(value * 1000) + 0) / 1000; // JSON has no signed zero.
const sum = samples => ms(samples.reduce((total, value) => total + value, 0));

export function median(samples) {
  const values = [...samples].sort((a, b) => a - b);
  const half = Math.floor(values.length / 2);
  return ms(values.length % 2 ? values[half] : (values[half] + values[half - 1]) / 2);
}

// Retain every input and answer commitment. Timing is excluded from the equality test.
export function digestRow(row) {
  const { work, ...answer } = row;
  return { id: row.id, answer: jsonDigest(answer), work: jsonDigest(work) };
}

async function run(steps, mode) {
  const step = createSession({ cold: mode === 'full' });
  const stamps = [], records = [];
  for (const item of steps) {
    const started = performance.now();
    const row = await step(item);
    stamps.push(ms(performance.now() - started));
    records.push(digestRow(row));
  }
  return { stamps, records };
}

export function stats(samples, take) {
  const full = [], renew = [];
  for (const pair of samples) {
    full.push(take(pair.full));
    renew.push(take(pair.renew));
  }
  return { full: median(full), renew: median(renew),
    saved: median(full.map((elapsed, i) => ms(elapsed - renew[i]))) };
}

export function summarize(samples) {
  return {
    build: stats(samples, list => list[0]),
    updates: stats(samples, list => sum(list.slice(1))),
    all: stats(samples, list => sum(list)),
    step: samples[0].full.map((_, index) => stats(samples, list => list[index])),
  };
}

export function checkSamples({ first, samples, summary }, length) {
  function valid(list) {
    assert(Array.isArray(list) && list.length === length && list.every(x => Number.isFinite(x) && x >= 0), '计时样本缺失');
  }
  valid(first);
  assert.equal(samples.length, directions.length);
  for (const [i, pair] of samples.entries()) {
    assert.deepEqual(pair.order, directions[i], '配对顺序不符');
    for (const mode of pair.order) valid(pair[mode]);
  }
  assert.deepEqual(summary, summarize(samples), '计时统计不符');
}

// A fresh in-memory session for every complete sequence. The first sweep includes
// process-first archive loads. Both timed methods then share read-only input archives.
export async function measureSeries() {
  const trials = {};
  for (const name of names) {
    const steps = series(name);
    const { records, stamps: first } = await run(steps, 'renew');
    const samples = [];
    for (const order of directions) {
      const sample = { order };
      for (const mode of order) {
        const round = await run(steps, mode);
        if (mode === 'renew') assert.deepEqual(round.records, records, '增量依赖或答案不稳定 ' + name);
        else assert.deepEqual(round.records.map(row => row.answer), records.map(row => row.answer),
          '同一串输入的全量与增量答案不同 ' + name);
        sample[mode] = round.stamps;
      }
      samples.push(sample);
    }
    trials[name] = { records, first, samples, summary: summarize(samples) };
    checkSamples(trials[name], steps.length);
  }
  return trials;
}

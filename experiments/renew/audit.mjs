import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { parseContract } from '../../src/compile/constraints.mjs';
import { checkHistoryWitnesses } from './history/witness.mjs';
import { createSession } from './session.mjs';
import { names, series } from './series.mjs';
import { checkSamples, digestRow, measureSeries } from './measure.mjs';

const base = new URL('../../', import.meta.url);
const format = 'sbs.renew/1';
const sha = file => createHash('sha256').update(readFileSync(new URL(file, base))).digest('hex');

function files() {
  const paths = ['scripts/renew.mjs', 'experiments/renew/protocol.md', 'experiments/refinement/history.mjs',
    'experiments/region/history/model.mjs', 'experiments/region/history/index.mjs',
    'experiments/region/compiled/model.mjs', 'experiments/region/compiled/grid.mjs',
    'experiments/region/workflow.mjs', 'experiments/region/readings.mjs', 'src/transfer/challenge.mjs'];
  for (const dir of ['src/region', 'experiments/renew', 'experiments/renew/history', 'experiments/renew/compiled']) {
    for (const entry of readdirSync(new URL(dir, base))) {
      if (entry.endsWith('.mjs')) paths.push(dir + '/' + entry);
    }
  }
  return Object.fromEntries(paths.sort().map(name => [name, sha(name)]));
}

export async function measure() {
  const program = files();
  const trials = await measureSeries();
  const witnesses = checkHistoryWitnesses();
  assert.deepEqual(files(), program, '测量期间工具发生变化');
  const body = { format, program, runtime: { node: process.versions.node, platform: process.platform, arch: process.arch },
    trials, witnesses };
  return { ...body, seal: jsonDigest(body) };
}

// Verification never requires rerunning a timer or loading caller-supplied cache state.
export async function verify() {
  const anchor = readFileSync(new URL('./evidence/anchor.txt', import.meta.url), 'utf8').trim();
  const file = new URL('./evidence/paired.json', import.meta.url);
  const { seal, ...body } = parseContract(readFileSync(file, 'utf8'));
  assert.equal(body.format, format);
  assert.equal(seal, anchor, '不是已发布的对照轮次');
  assert.equal(jsonDigest(body), anchor, '计量或来源记录损坏');
  assert.deepEqual(body.program, files(), '工具或实验协议已变化，需要新一轮计量');
  assert.deepEqual(body.witnesses, checkHistoryWitnesses(), '历史原件锚点或观测发生变化');
  assert.deepEqual(Object.keys(body.trials).sort(), [...names].sort());
  const totals = { steps: 0, graphs: 0, declined: 0, pairs: 0 };
  for (const name of names) {
    const advance = createSession({ audit: true });
    const steps = series(name);
    const trial = body.trials[name];
    checkSamples(trial, steps.length);
    totals.pairs += trial.samples.length;
    assert.equal(trial.records.length, steps.length);
    for (const [index, item] of steps.entries()) {
      const row = await advance(item);
      assert.deepEqual(digestRow(row), trial.records[index], name + ' 的 ' + item.id + ' 与封存判断或复用范围不同');
      totals.steps++;
      if (row.receipt.certificate) totals.graphs++;
      else totals.declined++;
    }
    const { full, renew, saved } = trial.summary.updates;
    console.log(name, steps.length + ' 步对照一致，存档中后续全算 / 增量 / 配对节省（ms）', full, renew, saved);
  }
  console.log(JSON.stringify({ seal, ...totals, historyObservations: body.witnesses.rows }));
}

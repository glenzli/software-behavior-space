import assert from 'node:assert/strict';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { bind, targets } from './manifest.mjs';
import { checkRun, native, pull, verifySeal } from './seal.mjs';
import { resolve } from './plan.mjs';

function inputs(data, stage, name) {
  assert(['online', 'judge'].includes(stage));
  if (stage === 'judge') return data.spec.rows;
  const byId = new Map(data.spec.rows.map(row => [row.id, row]));
  return data.estimates[name].decision.selected.map(id => byId.get(id));
}

export function collect(data, anchor, stage) {
  const start = performance.now();
  const started = new Date().toISOString();
  verifySeal(data, anchor);
  const { text, cuts } = pull(data.spec.seed);
  assert.deepEqual(cuts, data.cuts, '本地重抽与封存源事实不同');
  const validateMs = performance.now() - start;
  const trials = {};
  for (const name of targets) {
    const records = inputs(data, stage, name);
    const binding = bind(data.spec, cuts[name].pin);
    // One worker, one version. Even during a replay the full worker has no predictions.
    const run = native(text[name], records);
    trials[name] = { binding, run };
    if (stage === 'online') {
      const before = performance.now();
      trials[name].output = resolve(data.estimates[name].decision, data.old.run.observations, run.observations);
      trials[name].resolveMs = performance.now() - before;
    }
  }
  return { stage, anchor, started, finished: new Date().toISOString(), node: process.version, validateMs, trials };
}

export function validate(data, anchor, part, stage) {
  assert.equal(part.stage, stage);
  assert.equal(part.anchor, anchor);
  assert.deepEqual(Object.keys(part.trials).sort(), [...targets].sort());
  for (const name of targets) {
    const { binding, run } = part.trials[name];
    assert.deepEqual(binding, data.estimates[name].binding, '原件绑定范围不一致');
    checkRun(run, inputs(data, stage, name), data.cuts[name].pin);
  }
}

export function compare(data, anchor, online, judge) {
  verifySeal(data, anchor);
  validate(data, anchor, online, 'online');
  validate(data, anchor, judge, 'judge');
  const score = {};
  for (const name of targets) {
    const previous = data.old.run.observations;
    const { decision } = data.estimates[name];
    const selected = online.trials[name];
    const full = judge.trials[name].run;
    assert.deepEqual(selected.run.slices, full.slices, '复采与裁判使用不同片段');
    const output = resolve(decision, previous, selected.run.observations);
    assert.deepEqual(output, selected.output, '线上答案不能由旧证据与复采观察重建');
    const c = { total: full.calls, transfer: 0, rebound: 0, native: 0, class: 0, unknown: 0, changed: 0,
      staleEntryOnly: 0, wrongTransfer: [], wrongClass: [], nativeDisagreement: [], missed: [],
      unassessedChanges: [], violations: [], unknownViolations: [], modelDisagreement: output.failed,
      predictedViolations: decision.decisions.filter(item => item.satisfies === false).map(item => item.id),
      onlineViolations: output.rows.filter(item => item.satisfies === false).map(item => item.id) };
    const entrySame = data.cuts[name].pin.entryText === data.cuts.old.pin.entryText;
    for (const [i, row] of data.spec.rows.entries()) {
      const { via, value } = output.rows[i];
      const actual = full.observations[i].value;
      const changed = previous[i].value !== actual;
      c[via]++;
      if (changed) c.changed++;
      if (entrySame && changed) c.staleEntryOnly++;
      if (via === 'transfer' && decision.decisions[i].rebound) c.rebound++;
      if (changed && via === 'unknown') c.unassessedChanges.push(row.id);
      if (changed && via === 'transfer') c.missed.push(row.id);
      if (via !== 'unknown' && value !== actual) {
        c[{ transfer: 'wrongTransfer', native: 'nativeDisagreement', class: 'wrongClass' }[via]].push(row.id);
      }
      if (row.expect !== actual) {
        c.violations.push(row.id);
        if (via === 'unknown') c.unknownViolations.push(row.id);
      }
    }
    assert.equal(c.total, c.transfer + c.native + c.class + c.unknown);
    c.confirmedSavings = c.transfer + c.class - c.wrongTransfer.length - c.wrongClass.length;
    c.transportValid = output.eligible && !c.wrongTransfer.length && !c.wrongClass.length && !c.nativeDisagreement.length;
    if (!c.transportValid) c.confirmedSavings = 0;
    score[name] = c;
  }
  return score;
}

export function anchorReport(data, online, judge, review) {
  return { sealed: jsonDigest(data), online: jsonDigest(online), judge: jsonDigest(judge), review: jsonDigest(review) };
}

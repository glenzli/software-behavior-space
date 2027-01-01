import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { jsonDigest } from '../src/transfer/challenge.mjs';
import { validate, compare } from '../experiments/qualification/audit.mjs';
import { resolve } from '../experiments/qualification/plan.mjs';
import { inspect } from '../experiments/qualification/region.mjs';
import { verifySeal } from '../experiments/qualification/seal.mjs';
import { gaps, verifyFill } from '../experiments/qualification/fill.mjs';

const load = file => JSON.parse(readFileSync(new URL('../experiments/qualification/evidence/' + file + '.json', import.meta.url)));
const data = load('sealed'), online = load('online'), judge = load('judge');
const anchor = '62baea93da8c4b1e075294d3bddc25f0a6c14696707ee0fd40b79bbca02ea28d';

test('registration binds the old witness, source, requirement, observers and qualification policy', () => {
  assert.equal(verifySeal(data, anchor), anchor);
  const drift = structuredClone(data);
  drift.spec.observations.push('external write');
  assert.throws(() => verifySeal(drift, anchor), /封存摘要/);
  assert.throws(() => verifySeal(drift, jsonDigest(drift)), /协议/);
  const wrong = structuredClone(data);
  wrong.old.run.observations[0].value = !wrong.old.run.observations[0].value;
  assert.throws(() => verifySeal(wrong, jsonDigest(wrong)), /旧版原件/);
  for (const axis of ['source', 'requirement', 'observations', 'domain', 'assumptions']) {
    const rebound = structuredClone(online);
    rebound.trials.history.binding[axis] = '0'.repeat(64);
    assert.throws(() => validate(data, anchor, rebound, 'online'), /绑定/);
  }
});

test('a representative is required in every changed class and never credited twice', () => {
  for (const { decision } of Object.values(data.estimates)) {
    const changed = decision.decisions.filter(d => d.action === 'reacquire');
    assert.equal(new Set(changed.map(d => d.group)).size, decision.selected.length);
    for (const group of new Set(changed.map(d => d.group))) {
      const members = changed.filter(d => d.group === group);
      assert.deepEqual(members.filter(d => decision.selected.includes(d.id)), [members[0]]);
    }
  }
  const omitted = structuredClone(online);
  omitted.trials.controlled.run.observations.pop();
  assert.throws(() => validate(data, anchor, omitted, 'online'), /清单/);
  assert.throws(() => validate(data, anchor, judge, 'online'));
});

test('a contradiction in a new representative revokes the target and blocks region claims', () => {
  const wrong = structuredClone(online);
  const trial = wrong.trials.history;
  trial.run.observations[0].value = !trial.run.observations[0].value;
  trial.output = resolve(data.estimates.history.decision, data.old.run.observations, trial.run.observations);
  assert.equal(trial.output.eligible, false);
  assert.throws(() => inspect(data, anchor, wrong), /复采与模型冲突/);
  const scored = compare(data, anchor, wrong, judge);
  assert.equal(scored.history.confirmedSavings, 0);
  assert.equal(scored.history.nativeDisagreement.length, 1);
  assert(scored.history.wrongClass.length > 0);
});

test('audit detects an unseen error in a transferred row and a lifted row', () => {
  const changed = structuredClone(judge);
  for (const via of ['transfer', 'class']) {
    const i = online.trials.history.output.rows.findIndex(row => row.via === via);
    const row = changed.trials.history.run.observations[i];
    row.value = !row.value;
  }
  const { history } = compare(data, anchor, online, changed);
  assert.equal(history.missed.length, 1);
  assert.deepEqual(history.missed, history.wrongTransfer);
  assert.equal(history.wrongClass.length, 1);
  assert.equal(history.confirmedSavings, 0);
});

test('fixed held-out scores count abstention, mistakes and invocation savings separately', () => {
  const scores = compare(data, anchor, online, judge);
  assert.deepEqual(Object.values(scores).map(s => [s.transfer, s.native, s.class, s.unknown, s.confirmedSavings]),
    [[126, 1, 11, 0, 137], [118, 3, 17, 0, 135], [96, 3, 17, 22, 113]]);
  for (const score of Object.values(scores)) {
    assert(score.transportValid);
    assert.equal(score.changed, score.staleEntryOnly);
    assert.equal(score.changed, score.native + score.class + score.unassessedChanges.length);
    assert.deepEqual(score.predictedViolations, score.onlineViolations);
    assert.deepEqual([...score.onlineViolations, ...score.unknownViolations].sort(), [...score.violations].sort());
  }
  assert.deepEqual(scores.partial.unknownViolations, ['r86', 'r87', 'r92', 'r93']);
  assert.equal(scores.partial.violations.length, 20);
});

test('a new prefix bit resolves the observed collision without suppressing unknowns', () => {
  const regions = inspect(data, anchor, online);
  assert.deepEqual(regions, load('prejudge-region'));
  assert.deepEqual(regions.history.refined.minimal, [[]]);
  for (const name of ['controlled', 'partial']) {
    const { coarse, refined } = regions[name];
    assert.equal(coarse.coverage.mixed, 24);
    assert.equal(refined.coverage.mixed, 0);
    assert.equal(refined.coverage.unknown, coarse.coverage.unknown);
    assert.deepEqual(refined.minimal, [['category', 'prefix', 'printOnly', 'role']]);
  }
  assert.equal(regions.partial.refined.coverage.unknown, 22);
});

test('a carried Boolean is not an assurance of compliance', () => {
  const unchanged = online.trials.controlled.output.rows.filter(r => r.via === 'transfer' && !r.satisfies);
  assert.deepEqual(unchanged.map(r => r.id), ['r50', 'r51', 'r56', 'r57']);
  for (const row of unchanged) {
    const i = data.spec.rows.findIndex(r => r.id === row.id);
    assert.equal(row.value, data.old.run.observations[i].value);
    assert.equal(row.value, judge.trials.controlled.run.observations[i].value);
    assert.notEqual(row.value, data.spec.rows[i].expect);
  }
});

test('follow-up consumes only abstentions, and partial budgets cannot clear the rest', () => {
  const result = load('fill');
  assert.equal(result.digest, '613a38ea6289364591bbed23bd66041ed0ae784ccb4b2089dda593878a4f0ade');
  assert.deepEqual(verifyFill(result), { selected: 7, extra: 22, unanswered: 0,
    violations: ['r86', 'r87', 'r92', 'r93'].map(id => ['partial', id]) });
  for (const budget of [0, 1, 11, 21, 22, 30]) {
    const selected = gaps(data, online, budget);
    const { inputs, remaining } = selected.partial;
    assert.equal(inputs.length, Math.min(budget, 22));
    assert.equal(inputs.length + remaining.length, 22);
    assert.deepEqual([...inputs.map(row => row.id), ...remaining], result.trials.partial.run.observations.map(r => r.id));
    assert.equal(selected.history.inputs.length + selected.controlled.inputs.length, 0);
  }
  const { digest, ...forged } = structuredClone(result);
  forged.trials.partial.run.observations[0].value = !forged.trials.partial.run.observations[0].value;
  assert.throws(() => verifyFill({ ...forged, digest: jsonDigest(forged) }));
});

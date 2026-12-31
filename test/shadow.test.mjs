import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { analysis, archive, load, json, unpack, checkDisk } from '../experiments/shadow/study.mjs';
import { cases, path, ids, diskIds } from '../experiments/shadow/cases.mjs';
import { choose } from '../experiments/shadow/policies.mjs';
import { contract, project, fit, audit } from '../experiments/shadow/model.mjs';
import { pairs, pickPairs } from '../experiments/shadow/pairs.mjs';
import { followUp } from '../experiments/shadow/diagnosis.mjs';
import { hash, root } from '../experiments/shadow/native.mjs';

const d = load(archive),
  [old, cur, control] = d.data.map((r) => r.rows);
const baseline = json(join(archive, 'summary.json'));
const desktop = unpack(archive, 'bridge', baseline.desktop);
const summary = analysis(d, desktop);

test('Shadow has unique equal-length inputs and frozen plans recompute exactly', () => {
  assert.equal(ids.length, 2592);
  assert.equal(diskIds.length, 36);
  assert.deepEqual(new Set(cases.map((c) => path(c).length)), new Set([8]));
  assert.equal(new Set(cases.map((c) => JSON.stringify(path(c)))).size, ids.length);
  assert.deepEqual(summary, baseline.results);
  assert.equal(summary.paired, '1b47dde67c5cc825150b1627ad00cfbd1d817f6ea0e3c234057a368a3937d9e6');
  assert.throws(() => unpack(archive, 'frozen', hash('wrong digest')));
});

test('Two tied explanations disagree before adding one paid observation', () => {
  const [a, b] = summary.tieBreak;
  for (const r of [a, b]) {
    assert.equal(r.split, 72);
    assert.notEqual(...r.expected);
    assert.equal(r.alternatives.length, 1);
    assert.deepEqual(r.audit, { queries: 845, known: 845, wrong: 0, unknown: 0 });
  }
  assert.deepEqual(a.alternatives[0], ['target']);
  assert.deepEqual(b.alternatives[0], ['retryable', 'target']);
  const check = summary.versions['4e0d9225'].separation;
  assert.equal(check.noFlag.unresolved, true);
  assert.equal(check.conflict.target.split, 20736);
  assert.equal(check.conflict['target+retryable'].split, 0);
});

test('Transfer checks all old cells and includes the stable revision as a negative control', () => {
  assert.equal(summary.transfer.valid, 8);
  assert.deepEqual(cur, control);
  assert.equal(audit(fit(cur), control).valid, 14);
  const altered = structuredClone(control);
  altered[0].accepted = !altered[0].accepted;
  assert.equal(audit(fit(cur), altered).result['retry.admit'].wrong, 1);
  assert.deepEqual(project(altered).inputs, project(cur).inputs);
});

test('Reopening a ledger must preserve decisions and sibling receipts', () => {
  const broken = structuredClone(d.data[1]);
  broken.disk[0].receipts = false;
  assert.throws(() => checkDisk(broken));
  const example = summary.scores.example;
  const rows = structuredClone(cur);
  rows[example.soft].untouched = false;
  rows[example.hard].noWrite = false;
  rows[example.hard].receipts = false;
  assert.deepEqual(contract(rows).violations, {
    sibling: [example.soft],
    admission: [example.hard],
    receipts: [example.hard],
  });
});

test('Feedback pays for each observation once and never reads an unselected answer', () => {
  const plan = d.frozen.plans[0];
  for (const hybrid of [false, true]) {
    const paid = [];
    const answer = choose(plan, d.frozen.keys, hybrid, (i) => {
      paid.push(i);
      return paid.length === 2;
    });
    assert.deepEqual(paid, answer);
    assert.equal(new Set(paid).size, 32);
    assert.deepEqual(answer.slice(0, 2), choose(plan, d.frozen.keys, hybrid, () => false).slice(0, 2));
  }
  const seen = [];
  const ablation = followUp(
    plan.retryQuads,
    (i) => {
      seen.push(i);
      return true;
    },
    8,
  );
  assert.deepEqual(seen, ablation);
});

test('Supplemental pairs change one action and one candidate, preserving the old reply', () => {
  const groups = pairs(old),
    { inputs } = project(old);
  const selection = pickPairs(groups, 732911, 12);
  const variants = new Set();
  for (let n = 0; n < selection.length; n += 2) {
    const i = selection[n],
      j = selection[n + 1];
    const a = inputs[i],
      b = inputs[j];
    assert.equal(old[i].accepted, old[j].accepted);
    assert.equal(a.path.filter((v, k) => v !== b.path[k]).length, 1);
    const diff = Object.keys(a.features).filter((k) => a.features[k] !== b.features[k]);
    assert.equal(diff.length, 1);
    variants.add(diff[0]);
  }
  assert.equal(variants.size, 6);
});

test('A dangling directory entry defeats exists(), and a changed source defeats a claimed retry', () => {
  const layer = summary.bridge;
  assert.equal(layer.listCheck.wrong, 0);
  assert.equal(layer.withoutEntry.audit.wrong, 20);
  assert.equal(layer.noSource.unresolved, true);
  assert.equal(layer.renderRule.audit.wrong, 0);
  const dangling = desktop.rows.filter((r) => r.destination === 'dangling' && r.outcome === 'occupied');
  assert.equal(dangling.length, 20);
  assert(dangling.every((r) => r.entry && !r.exists && r.attempt === 1));
  assert.equal(desktop.rows.filter((r) => !r.matches && r.outcome === 'claimed' && !r.rendered).length, 10);
});

test('SBS routes Paint and Shadow independently', () => {
  const run = (...args) =>
    execFileSync(process.execPath, ['scripts/sbs.mjs', ...args], { cwd: root, encoding: 'utf8' });
  assert.match(run('--help'), /Software Behavior Space/);
  assert.match(run('mask'), /SBS · Paint/);
  assert.match(run('shadow', '192'), /SBS · Shadow[\s\S]+第2次/);
  assert.match(run('shadow', 'bridge'), /悬空符号链接 不存在 目录项占位.*未领取/);
});

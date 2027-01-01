import assert from 'node:assert/strict';
import test from 'node:test';
import { actualJudgments, prepareContract, signatures } from '../src/assurance/model.mjs';
import { makeAudit, makeColdStage, makePlan, makeRun, makeSelection, makeStage, seal, verifyAudit, verifyPlan, verifyRun }
  from '../src/assurance/archive.mjs';
import { report } from '../experiments/assurance/report.mjs';
import { publishedMetrics, scoreVersion } from '../experiments/assurance/metrics.mjs';

const literal = value => ['lit', value];
const variable = name => ['var', name];
const output = (ok, visible = 'same') => ({ facts: { ok, visible }, events: [] });
const fixture = (id, ok, deps = { operation: 'same-implementation' }) =>
  ({ id, input: { key: id }, predicted: output(ok), deps });
const contract = { format: 'sbs.assurance/1', observe: ['fact.visible'],
  rules: [{ id: 'guarantee', when: literal(true), require: variable('fact.ok'), weight: 100 }] };
const versions = ['a'.repeat(40), 'b'.repeat(40)].map(revision => ({
  revision, sources: [{ file: 'entry.ts', blob: 'e'.repeat(40), sha256: 'd'.repeat(64) }],
  ir: { fixture: true }, cases: [fixture('allowed', true), fixture('bad', false)],
}));
const plan = (budget = 2, fields = {}) => makePlan({
  track: 'synthetic', budget, contract, contractBytes: 'c'.repeat(64), program: { fixture: true },
  execution: { binding: { environment: 'fixed' } }, versions, timing: { extractionMs: [0, 0], staticMs: 0 }, ...fields,
});

test('budget protects both sides of the observation witness and zero records no native request', () => {
  const one = makeSelection(plan(1), 0, []);
  const two = makeSelection(plan(2), 0, []);
  const zero = makeSelection(plan(0), 0, []);
  assert(!one.chosen.some(task => task.kind === 'pair'));
  assert.deepEqual(two.chosen[0].newIDs, ['allowed', 'bad']);
  assert(two.tasks.some(task => task.kind === 'pair' && task.status === 'covered-by-plan'));
  assert.deepEqual(zero.selected, []);
});

test('the same complete source, native binding and input really reuse readings and model judgments', () => {
  const p = plan();
  const s = makeSelection(p, 0, []);
  const recorded = makeStage(p, 0, s, s.selected.map(id => ({ id, observed: output(id === 'allowed') })), 1);
  const next = makeSelection(p, 1, [recorded]);
  assert.deepEqual(next.selected, []);
  assert.equal(next.available.length, 2);
  assert.deepEqual(p.forecast[1].work, { computed: 0, reused: 2 });
  const reused = makeStage(p, 1, next, [], 0);
  assert(reused.rows.every(row => row.reading === 'reused' && row.observed !== null));
  const run = makeRun(p, [recorded, reused], 1);
  assert.equal(verifyRun(p, run, run.seal).seal, run.seal);
  const changed = plan(2, { versions: [versions[0], { ...versions[1], sources: [{ ...versions[1].sources[0], sha256: 'f'.repeat(64) }] }] });
  assert.deepEqual(makeSelection(changed, 1, [recorded]).available, []);
});

test('an observed divergence quarantines the shared dependency from the next version', () => {
  const p = plan();
  const selected = makeSelection(p, 0, []);
  const stage = makeStage(p, 0, selected, selected.selected.map(id => ({ id, observed: output(false) })), 1);
  assert.equal(stage.rows[0].status, 'mismatch');
  const next = makeSelection(p, 1, [stage]);
  assert.deepEqual(next.available, []);
  assert.equal(next.chosen[0].kind, 'feedback');
  const end = makeStage(p, 1, next, next.selected.map(id => ({ id, observed: output(id === 'allowed') })), 1);
  const run = makeRun(p, [stage, end], 0);
  assert.equal(run.feedback.earliest.id, 'allowed');
  assert.equal(run.feedback.withdrawn.length, 4);
});

test('a forged self-seal cannot change the recorded decision or the independent frozen source order', () => {
  const p = plan();
  const { format, seal: ignored, ...fields } = p;
  const fake = seal('plan', { ...fields, forecast: [...p.forecast].reverse() });
  assert.throws(() => verifyPlan(fake, p.seal), /独立公布/);
  assert.throws(() => verifyPlan(fake), /重算/);
  assert.throws(() => verifyPlan(p, p.seal, versions.map(row => row.revision).reverse()), /外部登记/);
});

test('unknown, invalid schema and false preconditions remain separate', () => {
  const edited = { ...versions[0], cases: [
    { ...fixture('allowed', true), predicted: null, reason: 'unsupported-call' }, fixture('bad', false),
  ] };
  const rule = { ...contract, rules: [{ ...contract.rules[0],
    when: ['eq', variable('input.key'), literal('allowed')] }] };
  const p = plan(0, { versions: [edited, versions[1]], contract: rule });
  assert.deepEqual(p.forecast[0].rows.map(row => row.judgments[0].status), ['unknown', 'not-applicable']);
  assert.throws(() => prepareContract({ ...rule, observe: ['fact.typo'] }, signatures(versions)), /观察字段/);
  assert.throws(() => actualJudgments({ key: 'allowed' }, { facts: { ok: true }, events: [] }, rule, p.types), /字段或类型/);
});

test('cold verification covers separate full inputs and separates fixed-order and selected violation counts', () => {
  const p = plan(1);
  const incremental = [];
  for (const [index, edition] of p.versions.entries()) {
    const part = makeSelection(p, index, incremental);
    const captures = part.selected.map(id => ({ id, observed: edition.cases.find(row => row.id === id).predicted }));
    incremental.push(makeStage(p, index, part, captures, 1));
  }
  const run = makeRun(p, incremental, 0);
  const cold = p.versions.map((edition, index) => makeColdStage(p, index, edition,
    edition.cases.map(row => ({ id: row.id, observed: row.predicted })), { nativeMs: 1, extractionMs: 1 }));
  const verified = makeAudit(p, run, cold);
  assert.equal(verifyAudit(p, run, verified, verified.seal).seal, verified.seal);
  assert.deepEqual(verified.comparison[0].selection.selectedViolationRules, ['guarantee']);
  assert.deepEqual(verified.comparison[0].selection.fixedViolationRules, []);
  assert.equal(verified.comparison[0].selection.coldViolatingCases, 1);
});

test('changing an acceptance condition retains the exact prior readings and avoids vacuous success', () => {
  const p = plan(2);
  const stages = [];
  for (const [index] of p.versions.entries()) {
    const selection = makeSelection(p, index, stages);
    const captures = selection.selected.map(id => ({ id, observed: output(id === 'allowed') }));
    stages.push(makeStage(p, index, selection, captures, 1));
  }
  const run = makeRun(p, stages, 0);
  const change = { ...contract, observe: ['fact.ok'], rules: [{ ...contract.rules[0], when: literal(false) }] };
  const next = report({ plan: p, run }, { contract: change, contractBytes: 'e'.repeat(64) });
  assert.equal(next.run, run.seal);
  assert.equal(next.additionalOriginalRequests, 0);
  assert(next.versions.every(stage => stage.verdict === 'unexercised-rule' && stage.model.rules[0].status === 'not-applicable'));
  assert.deepEqual(next.versions.map(stage => stage.original.distribution), [
    { new: 2, reused: 0, unmeasured: 0 }, { new: 0, reused: 2, unmeasured: 0 },
  ]);
});

test('both policies start with the same old row and uniform sampling counts distinct rule hits', () => {
  const rules = ['one', 'two', 'three'];
  const cases = [['a', 'one'], ['b', 'two'], ['c', 'three'], ['d', 'two'], ['e', null]];
  const rows = cases.map(([id, violated]) => ({
    id, observed: { facts: { answer: id }, events: [] },
    observedJudgments: rules.map(rule => ({ id: rule, status: rule === violated ? 'violation' : 'pass' })),
  }));
  const cold = { revision: 'fixture', requests: 5, rows };
  const stage = {
    revision: 'fixture', requests: 2,
    plan: { available: ['a'], selected: ['b', 'c'], fixedOrder: ['d', 'e'] },
    rows: rows.map((row, index) => ({
      ...row, reading: ['reused', 'new', 'new', 'unmeasured', 'unmeasured'][index],
      ...(index > 2 && { observed: null, observedJudgments: null }),
    })),
  };
  const { scenarios, versionRules } = scoreVersion(stage, cold, rules);
  assert.deepEqual(scenarios, { total: 4, risk: 3, fixed: 2, uniformExpected: 2.5 });
  assert.deepEqual([versionRules.total, versionRules.risk, versionRules.fixed], [3, 3, 2]);
  assert(Math.abs(versionRules.uniformExpected - 7 / 3) < 1e-12);
  const missing = structuredClone(cold);
  missing.rows[3].observed = null;
  assert.throws(() => scoreVersion(stage, missing, rules), /缺少实测/);
  const unknown = structuredClone(cold);
  unknown.rows[3].observedJudgments[1].status = 'unknown';
  assert.throws(() => scoreVersion(stage, unknown, rules), /判定未封闭/);
  const missingOriginal = structuredClone(stage);
  missingOriginal.rows[1].observed = null;
  assert.throws(() => scoreVersion(missingOriginal, cold, rules), /缺少增量原件/);
});

test('the published metrics are recomputed from the six anchored revision records', () => {
  const result = publishedMetrics();
  assert.equal(result.versions.length, 6);
  assert.deepEqual([result.scenarios.risk, result.scenarios.fixed, result.scenarios.total], [14, 8, 41]);
  assert.deepEqual([result.versionRules.risk, result.versionRules.fixed, result.versionRules.total], [11, 7, 11]);
  const { new: gathered, reused, unmeasured, cold } = result.originals;
  assert.deepEqual([gathered, reused, unmeasured, cold], [21, 4, 89, 114]);
});

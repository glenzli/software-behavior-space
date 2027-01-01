import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { check, solve } from '../src/region/solve.mjs';
import { compiled, fresh } from '../experiments/region/compiled/index.mjs';

function preset(name) {
  return JSON.parse(readFileSync(new URL('../experiments/region/requests/' + name + '.json', import.meta.url), 'utf8'));
}

test('the two independent Shadow clauses produce nine local refusal guards and one admissible point', async () => {
  const blocked = preset('blocked'), allowed = preset('allowed');
  const refusal = await compiled(blocked.input), admission = await compiled(allowed.input);
  assert.notEqual(refusal.graph.identity, admission.graph.identity);
  assert.equal(refusal.source.irDigest, admission.source.irDigest);
  assert.deepEqual([admission.proof.counts.pass, refusal.proof.counts.pass], [1, 511]);
  assert.equal(refusal.proof.pointObservations.paired, 512);
  assert.equal(admission.proof.pointObservations.paired, 512);
  const one = admission.graph.states.find(row => row.edges[0].kind === 'pass');
  assert.equal(Object.keys(one.fields).length, 9);
  assert(Object.entries(one.fields).every(([name, value]) => value === (name === 'active')));
  assert.deepEqual(one.edges, [{ action: 'check', kind: 'pass', to: one.id }]);
  assert.equal(refusal.cells.find(cell => cell.id === one.id).points[0].verdict.kind, 'refuted');

  const certificate = solve(refusal.graph, blocked.query);
  assert(check(refusal.graph, blocked.query, certificate));
  assert.equal(certificate.local.conditions.length, 9);
  assert(certificate.local.conditions.every(item => item.terms.length === 1 && item.covered === 256));
  const optimistic = solve(admission.graph, allowed.query);
  assert(check(admission.graph, allowed.query, optimistic));
  assert.equal(optimistic.local.conditions.length, 1);
  assert.equal(optimistic.local.conditions[0].terms.length, 9);
});

test('the TS and Python graphs retain raw inputs and judge every declared clause', async () => {
  const paint = await compiled(preset('paint').input);
  const broken = paint.graph.states.filter(state => state.edges[0].kind === 'bad');
  assert.deepEqual(broken.map(state => state.fields.tool).sort(), ['range', 'wand']);
  assert.equal(paint.proof.counts.pass, 17);
  assert(broken.every(state => paint.cells.find(cell => cell.id === state.id).points[0].frames[0].result === true));
  const orientation = await compiled(preset('orientation').input);
  assert.deepEqual(orientation.graph.states.map(state => state.fields.libraw_orientation), [0, 3, 5, 6]);
  assert.deepEqual(orientation.cells.map(cell => cell.points[0].frames[0].result), [1, 3, 8, 6]);
  assert(orientation.cells.every(cell => cell.obligations.length === 4 && cell.obligations.every(row => row.value)));
});

test('an archived Rust interval stays one cell even when concrete endpoints disagree with a new requirement', async () => {
  const request = preset('dynamics').input;
  const dynamics = await compiled(request);
  assert.equal(dynamics.proof.counts.pass, 27);
  assert.equal(dynamics.proof.admittedInputs, '281474976710656');
  assert.equal(dynamics.proof.pointObservations.paired, 54);
  assert(dynamics.proof.fields.every(field => field.representation === 'closed-interval-label'));
  assert.deepEqual(dynamics.graph.states[0].fields,
    { threshold: '[-32768,-6001]', attack: '[0,0]', release: '[0,19]' });

  const original = JSON.parse(readFileSync(new URL('../experiments/compile/contracts/dynamics.json', import.meta.url), 'utf8'));
  const guard = ['lt', ['var', 'threshold'], ['lit', -7000]];
  const revised = await compiled({ ...request, contract: { ...original, ensures: [{ id: 'left', expr: guard }] } });
  assert.equal(revised.graph.states.length, 27);
  assert.equal(revised.graph.states[0].edges[0].kind, 'unknown');
  assert.deepEqual(revised.cells[0].points.map(point => point.verdict.kind), ['holds', 'refuted']);
  const qualified = await compiled({ ...request, contract: { ...original, requires: guard } });
  assert.equal(qualified.graph, null);
  assert.equal(qualified.status, 'unknown-domain');
  assert.equal(qualified.proof.counts.domainUnknown, 9);
});

test('missing entry, external effects, contract conflict and empty domain stay distinguishable', async () => {
  const timer = await compiled(preset('timer').input);
  assert.equal(timer.graph, null);
  assert.equal(timer.status, 'unsupported');
  assert.match(timer.reason, /QTimer\.start/);
  const missing = await compiled({ case: 'wave_dynamics', revision: '1d6b02d29d1cfff947f31f27033982409da79c60' });
  assert.equal(missing.graph, null);
  assert.match(missing.reason, /入口.*缺失/);
  const conflict = await compiled({ case: 'rhythm_contradiction' });
  assert.equal(conflict.status, 'contract-conflict-present');
  assert.equal(conflict.proof.counts.contractConflicts, 1);
  const cell = conflict.cells.find(cell => cell.status === 'contract-conflict');
  assert(cell.specification.choices.every(choice => choice.verdict === 'refuted'));
  assert.equal((await compiled({ case: 'rhythm_empty' })).status, 'empty-precondition');
});

test('the two-call autosave contract stays atomic and keeps every step invariant', async () => {
  const { graph, proof, cells } = await compiled({ case: 'shadow_request' });
  assert.deepEqual(proof.requirements.steps, ['first', 'again']);
  assert.equal(proof.counts.pass, 8);
  assert(graph.states.every(state => state.edges.length === 1 && state.edges[0].to === state.id));
  assert(cells.every(cell => cell.obligations.length === 9 && cell.modeledTrace.length === 2
    && cell.points[0].frames.length === 2));
  await assert.rejects(compiled({ case: 'shadow_request', horizon: 2 }), /horizon 必须为 1/);
  await assert.rejects(compiled({ case: 'shadow_request', horizon: 0 }), /horizon 必须为 1/);
});

test('fresh admission refuses out-of-scope ids and empty probes before any original launch', async () => {
  const request = preset('blocked').input;
  await assert.rejects(fresh(request, ['not-a-state']), /不在已核合格初始域/);
  await assert.rejects(fresh(request, ['cell_1', 'cell_1']), /ID 或预算无效/);
  assert.equal((await fresh(request, [])).status, 'unknown');
  assert.equal((await fresh(preset('dynamics').input, ['cell_1'])).status, 'unknown');
  await assert.rejects(compiled({ ...request, revision: '1'.repeat(40) }), /修订不在该用例/);
  await assert.rejects(compiled({ ...request, contract: { ...request.contract,
    steps: [{ id: 'renamed', args: {} }] } }), /沿用封存/);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { build, readRequest } from '../experiments/region/workflow.mjs';
import { createCompiled } from '../experiments/renew/compiled/index.mjs';

const shadow = [
  '39ff9258913f4d67db7fa48a7c3e7d1fa96a7f20',
  '72df1d44d365c20650662dee24ca1808c1812960',
  'cbc18af56eeef1a584e92fabc4081fe6d8af2423',
];
const paint = [
  'ddbf9b51413aa562acc8ea641924c58222533c31',
  '06ae83d1283433fae8de13225d15435922063dde',
  '6f740969ae0c6188e6845a9d62995f7890981669',
];
const wave = [
  '1d6b02d29d1cfff947f31f27033982409da79c60',
  '7470c95013554eaf202593146d7ecd137afd751f',
  'dc8ce2d21b9d07ee9fd3201e2408cf1530971442',
];
const orientation = [
  '6232c171f9ee9dab50e516818dd6dc29cb443d4e',
  'c33fab2e1f13284a61bf7a33a447cb48bd8b94ed',
];

function request(id, revision, observe = []) {
  return { format: 'sbs.region-request/1', source: 'compiled', input: { case: id, revision },
    query: { horizon: 1, observe } };
}

async function compared(renew, query) {
  const result = await renew(query);
  assert.deepEqual(result.ctx, await build(query));
  assert.deepEqual(JSON.parse(JSON.stringify(result.work)), result.work);
  assert.equal(result.work.native.executed, 0);
  return result;
}

test('all fixed compiled requests reconstruct the full prior workflow context', async () => {
  const renew = createCompiled();
  for (const name of ['allowed', 'blocked', 'paint', 'orientation', 'dynamics', 'timer']) {
    await compared(renew, readRequest(name));
  }
});

test('Shadow rebinds equal IR after source edits and carries only eligible same-source traces', async () => {
  const renew = createCompiled();
  const results = [];
  for (const version of shadow) results.push(await compared(renew, request('shadow_request', version)));
  const [old, edited, stable] = results;
  assert.deepEqual(old.ctx.proof.requirements.steps, ['first', 'again']);
  assert.equal(old.work.model.computedJudgments, 8);
  assert.equal(edited.work.model.reusedJudgments, 8);
  assert.equal(edited.work.model.computedJudgments, 0);
  assert.equal(edited.work.source.sameIR, true);
  assert.equal(edited.work.source.samePins, false);
  assert.equal(edited.work.source.changes.length, 2);
  assert.equal(edited.work.native.targetPaired, 8);
  assert.equal(edited.work.native.priorEligible, 0);
  assert.equal(edited.work.native.equalAcrossDifferentPins, 8);
  assert(edited.work.native.withheld.every(row => row.reason === 'changed-source-pins'));
  assert.equal(stable.work.model.reusedJudgments, 8);
  assert.equal(stable.work.source.samePins, true);
  assert.equal(stable.work.native.priorEligible, 8);
  assert.equal(stable.work.native.priorRejected, 0);
  assert.equal(new Set([old, edited, stable].map(row => row.ctx.graph.identity)).size, 3);
});

test('Paint reevaluates changed IR despite identical witnessed answers', async () => {
  const renew = createCompiled();
  const results = [];
  for (const version of paint) results.push(await compared(renew, request('paint_common', version, ['tool'])));
  assert.equal(new Set(results.map(({ ctx }) => ctx.source.irDigest)).size, 3);
  for (const row of results.slice(1)) {
    assert.equal(row.work.model.reason, 'model-binding-changed');
    assert.equal(row.work.model.computedCells, 14);
    assert.equal(row.work.model.reusedCells, 0);
    assert.equal(row.work.native.equalAcrossDifferentPins, 14);
    assert.equal(row.work.native.priorEligible, 0);
  }
});

test('same Python pins and the admitted Rust interval grid support distinct reuse counts', async () => {
  const renew = createCompiled();
  await compared(renew, request('shadow_orientation', orientation[0]));
  const python = await compared(renew, request('shadow_orientation', orientation[1]));
  assert.deepEqual([python.work.model.reusedCells, python.work.native.priorEligible], [4, 4]);
  const missing = await compared(renew, request('wave_dynamics', wave[0]));
  assert.equal(missing.ctx.graph, null);
  assert.equal(missing.work.qualification.status, 'unsupported');
  const firstWave = await compared(renew, request('wave_dynamics', wave[1]));
  assert.equal(firstWave.work.model.computedCells, 27);
  const sameWave = await compared(renew, request('wave_dynamics', wave[2]));
  assert(sameWave.work.source.pins.some(({ status, file }) => status === 'absent' && file.endsWith('adjustment/mod.rs')));
  assert.deepEqual([sameWave.work.model.reusedCells, sameWave.work.native.priorEligible], [27, 54]);
  assert.equal(sameWave.work.native.withoutPairedPointObservation, '281474976710602');
});

test('new observations reuse the cut while a new contract renews every judgment', async () => {
  const renew = createCompiled();
  const blocked = readRequest('blocked');
  const first = await compared(renew, blocked);
  const view = await compared(renew, { ...blocked, query: { horizon: 1, observe: ['active'], costs: { active: 2 } } });
  assert.equal(first.ctx.graph.identity, view.ctx.graph.identity);
  assert.equal(view.work.model.reusedCells, 512);
  assert.equal(view.work.model.reusedJudgments, 1024);
  assert.equal(view.work.bindings.archivedPointRowsRead, 0);
  const allowed = await compared(renew, readRequest('allowed'));
  assert.notEqual(first.ctx.graph.identity, allowed.ctx.graph.identity);
  assert.equal(allowed.work.model.reason, 'contract-changed');
  assert.equal(allowed.work.model.computedJudgments, 1024);
  assert.equal(allowed.work.native.priorEligible, 512);
  assert.deepEqual([first.ctx.proof.counts.pass, allowed.ctx.proof.counts.pass], [511, 1]);
});

test('invalid inputs and caller mutations cannot preserve a stale qualification', async () => {
  const renew = createCompiled();
  const input = request('shadow_request', shadow[2]);
  const first = await compared(renew, input);
  first.ctx.graph.states[0].edges[0].kind = 'bad';
  first.ctx.proof.counts.pass = 0;
  first.work.source.pins.length = 0;
  assert.equal((await compared(renew, input)).work.model.reusedCells, 8);
  assert.throws(() => renew({ ...input, query: { ...input.query, horizon: 2 } }), /只允许一次检查/);
  assert.throws(() => renew({ ...input, query: { ...input.query, observe: ['nonexistent'] } }), /未出现在当前图/);
  assert.throws(() => renew({ ...input, input: { ...input.input, revision: 'c'.repeat(40) } }), /不在该用例/);
  const timer = await compared(renew, readRequest('timer'));
  assert.equal(timer.ctx.graph, null);
  assert.equal(timer.work.model.action, 'unavailable');
  assert.equal(timer.work.native.priorEligible, 0);
  const rebound = await compared(renew, input);
  assert.equal(rebound.work.model.computedCells, 8);
  assert.equal(rebound.work.model.reusedCells, 0);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { build, readRequest } from '../experiments/region/workflow.mjs';
import { createHistory } from '../experiments/renew/history/index.mjs';
import { checkHistoryWitnesses } from '../experiments/renew/history/witness.mjs';

const revisions = [
  'b33ed49913b36f2af67cdf0ce611ba2c88e62645',
  'ab8371de04373479200c63fc0f8afbe9b9dcc34c',
  '9e3353d39418f1577248dfe74d986099ebd4e16f',
];
const guard = { id: 'keep_buttons_on_failure_or_keys', ensure: ['or',
  ['and', ['ne', ['var', 'action'], ['lit', 'keys.normal']], ['ne', ['var', 'fact.exit'], ['lit', 'throw']]],
  ['and', ['eq', ['var', 'pre.canUndo'], ['var', 'post.canUndo']], ['eq', ['var', 'pre.canRedo'], ['var', 'post.canRedo']]],
] };
const any = { id: 'allow_transition', ensure: ['lit', true] };
const frozen = readRequest('buttons');
const requestFor = (revision, moves = ['undo', 'redo', 'keys'], environments = ['normal', 'fail']) => ({
  ...frozen, input: { revision, moves, environments }, requirement: guard, basis: [],
});
const renewWork = work => [work.computed, work.reused, work.withdrawn];

async function againstCold(renew, request) {
  const result = renew(request);
  assert.deepEqual(result.ctx, await build(request));
  for (const layer of ['monitor', 'transitions']) {
    assert.equal(result.work[layer].computed + result.work[layer].reused, result.ctx.graph.states.length * result.ctx.graph.actions.length);
  }
  return result;
}

function edge(ctx, id, action) {
  return ctx.graph.states.find(row => row.id === id).edges.find(item => item.action === action);
}

test('three admitted History revisions rebind sources and renew only comparator-dependent columns', async () => {
  const renew = createHistory();
  const results = [];
  for (const revision of revisions) results.push(await againstCold(renew, requestFor(revision)));
  const [old, next, final] = results;
  assert.notDeepEqual(old.ctx.source.files, next.ctx.source.files);
  assert.deepEqual(next.ctx.source.files, final.ctx.source.files);
  assert.notEqual(next.ctx.graph.identity, final.ctx.graph.identity);
  assert.deepEqual(final.work.binding.changes, ['revision']);
  for (const name of ['transitions', 'monitor']) assert.deepEqual(results.map(({ work }) => renewWork(work[name])),
    [[7650, 0, 0], [2550, 5100, 2550], [0, 7650, 0]]);
  assert.deepEqual(next.work.transitions.actions.filter(item => item.status === 'computed').map(item => [item.action, item.changed]),
    [['keys.normal', ['comparison']], ['keys.fail', ['comparison']]]);
  assert.equal(edge(old.ctx, 'n3i1', 'keys.normal').kind, 'bad');
  assert.deepEqual(edge(next.ctx, 'n3i1', 'keys.normal'), { action: 'keys.normal', kind: 'pass', to: 'n3i1' });
});

test('distinct push actions reuse when every representative takes the same branch', async () => {
  const renew = createHistory();
  const moves = ['undo', 'redo', 'edit', 'metadata', 'keys'];
  await againstCold(renew, requestFor(revisions[0], moves, ['normal']));
  const { work } = await againstCold(renew, requestFor(revisions[1], moves, ['normal']));
  assert.deepEqual(work.transitions.actions.map(({ action, status }) => [action, status]), [
    ['undo.normal', 'reused'], ['redo.normal', 'reused'], ['edit.normal', 'reused'],
    ['metadata.normal', 'reused'], ['keys.normal', 'computed'],
  ]);
});

test('requirements and environments change only affected layers and preserve failure post-state', async () => {
  const renew = createHistory();
  const request = requestFor(revisions[2], ['undo', 'redo']);
  const initial = await againstCold(renew, request);
  assert.equal(edge(initial.ctx, 'n2i1', 'undo.fail').kind, 'bad');
  const changed = await againstCold(renew, { ...request, requirement: any });
  assert.deepEqual(edge(changed.ctx, 'n2i1', 'undo.fail'), { action: 'undo.fail', kind: 'pass', to: 'n2i0' });
  assert.deepEqual([changed.work.transitions.computed, changed.work.monitor.computed], [0, 5100]);
  const extended = { ...request, requirement: any, input: { ...request.input, environments: ['normal', 'fail', 'notifyFail', 'opaque'] } };
  const wide = await againstCold(renew, extended);
  assert.deepEqual(renewWork(wide.work.transitions), [5100, 5100, 0]);
  assert.deepEqual(renewWork(wide.work.monitor), [5100, 5100, 0]);
  assert.equal(edge(wide.ctx, 'n2i1', 'undo.opaque').kind, 'unknown');
  assert.equal(edge(wide.ctx, 'n1i0', 'undo.opaque').kind, 'pass');
  const reordered = await againstCold(renew, { ...request, requirement: any,
    input: { ...request.input, moves: ['redo', 'undo'], environments: ['fail', 'normal'] } });
  assert.deepEqual(renewWork(reordered.work.transitions), [0, 5100, 5100]);
  assert.deepEqual(renewWork(reordered.work.monitor), [0, 5100, 5100]);
});

test('changing observe or horizon retains earlier layers and keeps augmented identity exact', async () => {
  const renew = createHistory();
  const request = { ...frozen, input: { ...frozen.input, revision: revisions[1] } };
  const first = await againstCold(renew, request);
  assert.equal(first.work.augmentation.computed, 2550);
  const rebound = await againstCold(renew, { ...request, input: { ...request.input, revision: revisions[2] } });
  assert.equal(rebound.work.augmentation.reused, 2550);
  assert.notEqual(first.ctx.graph.identity, rebound.ctx.graph.identity);
  const horizon = await againstCold(renew, { ...frozen, query: { ...frozen.query, horizon: 7 } });
  assert.deepEqual([horizon.work.transitions.computed, horizon.work.monitor.computed, horizon.work.augmentation.computed],
    [0, 0, 2550]);
  const observed = await againstCold(renew, { ...frozen, query: { ...frozen.query, horizon: 7, observe: ['canUndo'] } });
  assert.deepEqual([observed.work.transitions.computed, observed.work.monitor.computed, observed.work.augmentation.computed],
    [0, 0, 2550]);
});

test('rejections and mutations of returned contexts cannot displace the last admitted columns', async () => {
  const renew = createHistory();
  const request = requestFor(revisions[2]);
  const admitted = await againstCold(renew, request);
  admitted.ctx.graph.states[0].edges[0].kind = 'bad';
  admitted.ctx.source.revision = 'changed';
  assert.throws(() => renew({ ...request, input: { ...request.input, moves: ['undo', 'undo'] } }), /未知或重复值/);
  assert.throws(() => renew({ ...request, requirement: { id: 'invalid', ensure: ['var', 'fact.calls'] } }), /返回布尔/);
  assert.throws(() => renew({ ...request, basis: ['undo.opaque'] }), /动作未知/);
  assert.throws(() => renew({ ...request, input: { ...request.input, moves: ['edit'], environments: ['opaque'] } }), /未声明变量/);
  const unknownOnly = await againstCold(createHistory(), { ...request, requirement: any,
    input: { ...request.input, moves: ['edit'], environments: ['opaque'] } });
  assert.equal(unknownOnly.ctx.graph.states[0].edges[0].kind, 'unknown');
  const after = await againstCold(renew, request);
  assert.equal(after.work.binding.from, revisions[2]);
  assert.deepEqual([after.work.transitions.computed, after.work.monitor.computed], [0, 0]);
});

test('archived History witnesses are checked only on their shared observations', () => {
  const result = checkHistoryWitnesses();
  assert.equal(result.status, 'verified');
  assert.equal(result.rows, 27);
  assert.deepEqual(result.versions.map(({ keysNormal }) => [keysNormal.i, keysNormal.canRedo]), [[2, false], [1, true], [1, true]]);
  assert(result.unverified.length > 0);
});

const outsideCapacity = ['ne', ['var', 'pre.n'], ['lit', 50]];
function stricter(request, condition, alternate = readRequest('cursor').requirement.ensure) {
  return { ...request, requirement: { id: 'guarded_addition', ensure: ['and', request.requirement.ensure, ['or', condition, alternate]] } };
}

test('pure before-state guards restrict strengthening and relaxation to the affected cells', async () => {
  const renew = createHistory();
  await againstCold(renew, frozen);
  const tightened = await againstCold(renew, stricter(frozen, outsideCapacity));
  const relaxed = await againstCold(renew, frozen);
  assert.deepEqual([tightened.work.monitor.guard.direction, relaxed.work.monitor.guard.direction], ['tighten', 'relax']);
  for (const { work } of [tightened, relaxed]) {
    assert.deepEqual(renewWork(work.transitions), [0, 5100, 0]);
    assert.deepEqual(renewWork(work.monitor), [200, 4900, 200]);
    assert.deepEqual([work.monitor.guard.evaluated, work.monitor.guard.true, work.monitor.guard.false, work.monitor.guard.unknown],
      [1275, 1225, 50, 0]);
  }
  assert.equal(edge(tightened.ctx, 'n3i1', 'undo.fail').reason, '不满足 guarded_addition');
  assert.equal(edge(relaxed.ctx, 'n3i1', 'undo.fail').reason, '不满足 ' + frozen.requirement.id);
});

test('guard proof falls back for after-state reads, undefined arithmetic and changed raw columns', async () => {
  const after = ['ne', ['var', 'post.n'], ['lit', 50]];
  const undefinedArithmetic = ['eq', ['add', ['lit', Number.MAX_SAFE_INTEGER], ['var', 'pre.n']], ['lit', 1]];
  for (const [condition, evaluated] of [[after, 0], [undefinedArithmetic, 1275]]) {
    const renew = createHistory();
    await againstCold(renew, frozen);
    const { work } = await againstCold(renew, stricter(frozen, condition));
    assert.deepEqual(renewWork(work.monitor), [5100, 0, 5100]);
    assert.equal(work.monitor.guard.evaluated, evaluated);
    assert.equal(work.monitor.guard.unknown, evaluated);
  }
  const renew = createHistory();
  await againstCold(renew, requestFor(revisions[0]));
  const { work } = await againstCold(renew, stricter(requestFor(revisions[1]), outsideCapacity));
  assert.deepEqual(renewWork(work.transitions), [2550, 5100, 2550]);
  assert.deepEqual(renewWork(work.monitor), [2750, 4900, 2750]);
  assert.deepEqual(work.monitor.guard.eligibleActions, ['undo.normal', 'undo.fail', 'redo.normal', 'redo.fail']);
});

test('an unchanged guard cannot promote the unqualified source edge it did not inspect', async () => {
  const renew = createHistory();
  const request = requestFor(revisions[2], ['undo', 'redo'], ['normal', 'fail', 'opaque']);
  await againstCold(renew, request);
  const { ctx, work } = await againstCold(renew, stricter(request, outsideCapacity));
  assert.deepEqual(renewWork(work.monitor), [2652, 4998, 2652]);
  assert.equal(edge(ctx, 'n3i1', 'redo.opaque').kind, 'unknown');
  assert.equal(edge(ctx, 'n1i0', 'redo.opaque').kind, 'pass');
});

test('matching opaque outcomes cannot stand in for unchanged source dependencies', async () => {
  const renew = createHistory();
  await againstCold(renew, requestFor(revisions[0], ['undo', 'keys'], ['normal', 'opaque']));
  const request = stricter(requestFor(revisions[1], ['undo', 'keys'], ['normal', 'opaque']), outsideCapacity);
  const { work } = await againstCold(renew, request);
  assert.deepEqual(work.monitor.guard.eligibleActions, ['undo.normal', 'undo.opaque']);
  assert.deepEqual(work.transitions.actions.filter(item => item.status === 'computed').map(item => item.action),
    ['keys.normal', 'keys.opaque']);
});

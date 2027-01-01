import assert from 'node:assert/strict';
import test from 'node:test';
import { basisFor, fresh, history } from '../experiments/region/history/index.mjs';

const revision = '9e3353d39418f1577248dfe74d986099ebd4e16f';
const full = { revision, moves: ['undo', 'redo', 'edit', 'metadata', 'keys'],
  environments: ['normal', 'fail', 'notifyFail', 'opaque'] };

test('History retains the full state domain and an explicit boundary for opaque clones', () => {
  const { graph, source } = history(full);
  assert.equal(graph.states.length, 1275);
  assert.equal(graph.actions.length, 20);
  assert.equal(graph.states.flatMap(state => state.edges).filter(edge => edge.kind === 'unknown').length, 6275);
  assert.deepEqual(graph.states[0].fields, { n: 1, i: 0, canUndo: false, canRedo: false });
  assert.deepEqual(graph.states[0].edges.find(edge => edge.action === 'undo.opaque'), {
    action: 'undo.opaque', to: 'n1i0', facts: { exit: 'blocked', calls: 0, notices: 0, evicted: false },
  });
  assert.equal(graph.states.at(-1).id, 'n50i49');
  assert.equal(source.revision, revision);
  assert.match(source.files[0].sha256, /^[a-f0-9]{64}$/);
  assert.match(source.irSha256, /^[a-f0-9]{64}$/);
});

test('key refresh and capacity edges differ at the fixed source boundaries', () => {
  const request = { revision, moves: ['keys', 'edit'], environments: ['normal'] };
  const old = history({ ...request, revision: 'b33ed49913b36f2af67cdf0ce611ba2c88e62645' }).graph;
  const newer = history(request).graph;
  assert.equal(old.states[0].edges[0].to, 'n2i1');
  assert.equal(newer.states[0].edges[0].to, 'n1i0');
  assert.equal(newer.states.find(state => state.id === 'n49i48').edges[1].facts.evicted, false);
  assert.equal(newer.states.at(-1).edges[1].facts.evicted, true);
});

test('automatic basis uses whole finite action relations independently of names', () => {
  const { graph } = history({ ...full, moves: ['undo', 'redo'] });
  assert.deepEqual(basisFor(graph), ['undo.normal', 'redo.normal']);
  const base = { action: 'strange', to: 'x', facts: { exit: 'ok', calls: 1, notices: 0, evicted: false } };
  const fake = { actions: ['strange', 'scope.normal', 'unclosed'], states: [{ id: 'x', edges: [base,
    { ...base, action: 'scope.normal', facts: { ...base.facts, other: true } },
    { ...base, action: 'unclosed' },
  ] }, { id: 'y', edges: [base, { ...base, action: 'scope.normal' }] }] };
  assert.deepEqual(basisFor(fake), ['strange']);
});

test('probe limits and unknown environments are rejected before a native run', async () => {
  const state = 'n1i0';
  await assert.rejects(fresh(full, [{ id: state, word: ['undo.opaque'] }]), /已知环境/);
  await assert.rejects(fresh(full, [{ id: 'n51i0', word: [] }]), /起点/);
  await assert.rejects(fresh(full, [{ id: state, word: Array(101).fill('undo.normal') }]), /100/);
  await assert.rejects(fresh(full, Array(21).fill({ id: state, word: [] })), /20/);
  const empty = await fresh(full, []);
  assert.equal(empty.status, 'no-probes');
  assert.deepEqual(empty.timing, { preparationMs: 0, compileMs: 0, originalMs: 0 });
});

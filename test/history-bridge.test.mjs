import assert from 'node:assert/strict';
import test from 'node:test';
import { published, verifyBundle } from '../experiments/assurance/engine.mjs';
import { historyMachine } from '../experiments/refinement/history.mjs';

const { plan, audit } = verifyBundle(published('history'), 'history', {
  plan: '766943751b13d2f346a33dd06ab5d4be565083b871d9a37bb6175d0e7eac2eea',
  run: 'f4c5d7a8bd49eadf205b4f63c63a6e147749b6118a3fb93b85d9230692e8a6be',
  audit: 'ba5fe69c0acc04c9a2047079c079c1bead0fd782c2fd52e63b6e9b963dffcffd',
});
const machines = plan.versions.map(({ ir }) => historyMachine(ir));
const environments = ['normal', 'fail', 'notifyFail'];

test('reset establishes the initial state and all admitted fine transitions stay inside the finite graph', () => {
  for (const machine of machines) {
    assert.equal(machine.capacity, 50);
    assert.deepEqual(machine.initial, { n: 1, i: 0 });
    assert.deepEqual(machine.observe(machine.initial), { canUndo: false, canRedo: false });
    assert.deepEqual(machine.moves.map(({ name, action }) => [name, action]), [
      ['undo', 'undo'], ['redo', 'redo'], ['edit', 'edit'], ['metadata', 'refresh'], ['keys', 'refresh'],
    ]);
    assert.equal(machine.states.length, 1275);
    const key = state => state.n + ':' + state.i;
    const states = new Set(machine.states.map(key));
    assert.equal(states.size, machine.states.length);
    for (const from of machine.states) {
      for (const { name } of machine.moves) {
        for (const environment of environments) {
          const out = machine.step(from, name, environment);
          assert(states.has(key(out.state)));
          if (out.exit === 'blocked') {
            assert.deepEqual(out, { state: from, exit: 'blocked', events: [], calls: 0, evicted: false });
            assert(['undo', 'redo'].includes(name));
          } else {
            assert.equal(out.calls, 1);
            assert.equal(out.exit, environment === 'normal' ? 'ok' : 'throw');
            assert.deepEqual(out.events, environment === 'notifyFail' ? ['clone-notice'] : []);
          }
        }
      }
    }
  }
});

test('copy exceptions observe earlier writes but do not reach the capacity trim', () => {
  const machine = machines[0];
  assert.deepEqual(machine.step({ n: 2, i: 1 }, 'undo', 'fail'),
    { state: { n: 2, i: 0 }, exit: 'throw', events: [], calls: 1, evicted: false });
  assert.deepEqual(machine.step({ n: 2, i: 0 }, 'redo', 'notifyFail'),
    { state: { n: 2, i: 1 }, exit: 'throw', events: ['clone-notice'], calls: 1, evicted: false });
  assert.deepEqual(machine.step({ n: 3, i: 1 }, 'edit', 'fail'),
    { state: { n: 2, i: 1 }, exit: 'throw', events: [], calls: 1, evicted: false });
  assert.equal(machine.step({ n: 50, i: 49 }, 'edit', 'normal').evicted, true);
  assert.equal(machine.step({ n: 50, i: 49 }, 'edit', 'fail').evicted, false);
  assert.equal(machine.step({ n: 50, i: 48 }, 'edit', 'normal').evicted, false);
});

test('key order and projected metadata are separate comparator checks', () => {
  const state = { n: 3, i: 1 };
  assert.equal(plan.versions[0].ir.comparator.strategy, 'serialization');
  assert(machines.slice(1).every((_, index) => plan.versions[index + 1].ir.comparator.strategy === 'recursive-json'));
  assert(machines.every(machine => machine.step(state, 'metadata', 'normal').state.i === 1));
  assert.deepEqual(machines.map(machine => machine.step(state, 'keys', 'normal').state.i), [2, 1, 1]);
  assert.deepEqual(machines.map(machine => machine.step({ n: 50, i: 49 }, 'keys', 'normal').evicted),
    [true, false, false]);
});

test('54 comparable cold original rows agree on the measured projection of the push', () => {
  const environmentByClone = { ok: 'normal', before: 'fail', after: 'notifyFail' };
  let count = 0;
  for (const [index, { cases, revision }] of plan.versions.entries()) {
    const machine = machines[index];
    const stage = audit.stages[index];
    assert.equal(stage.revision, revision);
    const captures = new Map(stage.captures.map(({ id, observed }) => [id, observed]));
    for (const { id, input: { prefix, draft, clone } } of cases) {
      if (!['edit', 'metadata', 'keys'].includes(draft)) continue;
      const start = { n: 3, i: prefix === 'rewound' ? 1 : 2 };
      const out = machine.step(start, draft, environmentByClone[clone]);
      const { facts, events } = captures.get(id);
      // The earlier key-order probe reversed several keys. Both fixtures swap
      // ordinary keys, so only the shared navigation/effect projection is compared.
      assert.deepEqual({
        beforeCanRedo: machine.observe(start).canRedo,
        state: out.state,
        after: machine.observe(out.state),
        exit: out.exit,
        calls: out.calls,
        events: out.events,
        nextIndex: machine.step(out.state, 'redo', 'normal').state.i,
      }, {
        beforeCanRedo: facts.beforeCanRedo,
        state: { n: facts.lengthAfterPush, i: facts.cursorAfterPush },
        after: { canUndo: facts.canUndoAfterPush, canRedo: facts.canRedoAfterPush },
        exit: facts.push,
        calls: facts.pushCloneCalls,
        events,
        nextIndex: facts.cursorAfterRedo,
      }, revision + ':' + id);
      count++;
    }
  }
  assert.equal(count, 54);
});

test('tampering with statement order, comparator closure or observations is refused', () => {
  const ir = plan.versions[0].ir;
  for (const change of [
    copy => copy.actions.push.body.reverse(),
    copy => { copy.actions.undo.body[1].op = 'opaque'; },
    copy => { copy.comparator.strategy = 'recursive-json'; },
    copy => copy.comparator.ignoresTopLevel.pop(),
    copy => { copy.observations.canUndo.fingerprint = '1'.repeat(64); },
  ]) {
    const copy = structuredClone(ir);
    change(copy);
    assert.throws(() => historyMachine(copy), /封存摘要未获支持/);
  }
  assert.throws(() => machines[0].step({ n: 0, i: -1 }, 'undo', 'normal'), /越界/);
  assert.throws(() => machines[0].step({ n: 1, i: 0 }, 'refresh', 'normal'), /未知历史动作/);
  assert.throws(() => machines[0].step({ n: 1, i: 0 }, 'undo', 'opaque'), /未知复制环境/);
});

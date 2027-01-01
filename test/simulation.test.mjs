import assert from 'node:assert/strict';
import test from 'node:test';
import { checkSimulation, prepareDesign } from '../src/refinement/simulation.mjs';

function design() {
  return {
    format: 'sbs.coarse-history/1', initial: 'front',
    states: { front: { canUndo: false }, back: { canUndo: true } },
    actions: {
      undo: { front: ['blocked', 'front'], back: ['ok', 'front'] },
      edit: { front: ['ok', 'back'], back: ['ok', 'back'] },
    },
    environment: {
      normal: { onEnabled: 'normal', events: [] },
      fail: { onEnabled: 'throw-preserve', events: [] },
      notifyFail: { onEnabled: 'throw-preserve', events: [] },
    },
    progress: { action: 'undo', while: 'canUndo', environment: 'normal' },
  };
}

function machine(options = {}) {
  function step(state, move, env) {
    if (move === 'undo' && state === 0) return { state, exit: 'blocked', calls: 0, events: [] };
    if (env !== 'normal') return { state, exit: 'throw', calls: 1, events: [] };
    return { state: Number(move !== 'undo'), exit: 'ok', calls: 1, events: [] };
  }
  const moves = ['undo', 'edit'].map(name => ({ name, action: name }));
  return { initial: 0, states: [0, 1], moves, observe: state => ({ canUndo: state === 1 }), rank: state => state,
    step: options.replace ? (state, move, env) => options.replace(step(state, move, env), state, move, env) : step,
    ...options.machine };
}

function environment(result, name) {
  return result.environments.find(env => env.name === name);
}

test('closed finite simulation checks action aliases and every fault environment', () => {
  const model = machine();
  model.moves.push({ name: 'editAlias', action: 'edit' });
  const result = checkSimulation(design(), model);
  assert.equal(result.status, 'safe');
  assert.deepEqual(result.reach, { states: 2, complete: true, missing: 0 });
  assert.deepEqual(result.environments.map(row => row.declared.edges), [6, 6, 6]);
  assert.deepEqual(result.environments.map(row => row.reachable.faultCalls), [0, 5, 5]);
  assert.equal(result.progress.rankCertificate, 'established');
  assert.equal(result.progress.maxSteps, 1);
});

test('failed writes and emitted events give separate shortest witnesses from one shared prefix', () => {
  const model = machine({ replace(call, state, move, env) {
    if (state === 1 && move === 'undo' && env === 'notifyFail') {
      return { ...call, state: 0, events: ['clone-notice'] };
    }
    return call;
  } });
  const result = checkSimulation(design(), model);
  assert.equal(environment(result, 'normal').reachable.status, 'safe');
  const { reachable, counterexamples } = environment(result, 'notifyFail');
  assert.equal(reachable.violation, 1);
  assert.deepEqual(reachable.deviations, { observation: 1, exit: 0, effects: 1, disabledCall: 0 });
  for (const kind of ['observation', 'effects']) {
    assert.equal(counterexamples[kind].support, 'shortest-normal-prefix');
    assert.deepEqual(counterexamples[kind].prefix, [{ move: 'edit', status: 'safe' }]);
    assert.equal(counterexamples[kind].move, 'undo');
    assert.equal(counterexamples[kind].steps, 2);
  }
  assert.equal(result.progress.status, 'safe');
});

test('absent state edges, missing required variants and absent fault injection stay unknown', () => {
  const model = machine({ replace(call, state, move, env) {
    if (state === 1 && move === 'undo' && env === 'normal') return { ...call, state: 2 };
    if (state === 1 && move === 'undo' && env === 'fail') return { ...call, calls: 0 };
    return call;
  } });
  const result = checkSimulation(design(), model, { requiredMoves: [{ name: 'editAlias', action: 'edit' }] });
  assert.equal(result.status, 'unknown');
  assert.deepEqual(result.reach, { states: 2, complete: false, missing: 3 });
  assert.equal(result.progress.rankCertificate, 'unknown');
  const fail = environment(result, 'fail');
  assert.equal(fail.reachable.faultUnverified, 3);
  assert.equal(fail.reachable.violation, 0);
  assert.equal(fail.actions.find(action => action.name === 'editAlias').supported, false);
  assert.match(fail.actions[0].unknownExample.reason, /没有核实/);
});

test('coarse disabled moves have no calls, side effects or successful exit', () => {
  const model = machine({ replace(call, state, move, env) {
    return state === 0 && move === 'undo' && env === 'normal'
      ? { ...call, exit: 'ok', calls: 1, events: ['clone-notice'] } : call;
  } });
  const result = checkSimulation(design(), model);
  const { reachable } = environment(result, 'normal');
  assert.deepEqual(reachable.deviations, { observation: 0, exit: 1, effects: 1, disabledCall: 1 });
});

test('failure to establish a particular rank leaves liveness unknown with safety intact', () => {
  const result = checkSimulation(design(), machine({ machine: { rank: () => 0 } }));
  assert.equal(result.status, 'safe');
  assert.equal(result.progress.status, 'unknown');
  assert.equal(result.progress.rankCertificate, 'rejected');
  assert.equal(result.progress.maxSteps, null);
  assert.deepEqual(result.progress.witness.ranks, [0, 0]);
});

test('replacing the design changes the verdict and incomplete designs are rejected', () => {
  const alternate = design();
  alternate.actions.edit.front = ['ok', 'front'];
  const result = checkSimulation(alternate, machine());
  assert.equal(result.initial.status, 'safe');
  assert.equal(result.status, 'violation');
  assert.equal(environment(result, 'normal').counterexamples.observation.steps, 1);
  delete alternate.actions.undo.back;
  assert.throws(() => prepareDesign(alternate), /缺少明确后态/);
  const unavailable = checkSimulation(design(), undefined);
  assert.equal(unavailable.status, 'unknown');
  const unmapped = checkSimulation(design(), machine({ machine: { observe: () => ({}) } }));
  assert.equal(unmapped.initial.status, 'unknown');
  assert.equal(unmapped.status, 'unknown');
});

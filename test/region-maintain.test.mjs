import assert from 'node:assert/strict';
import test from 'node:test';
import { createMaintainer } from '../src/region/maintain.mjs';
import { check, replay, solve } from '../src/region/solve.mjs';

const pass = (action, to) => ({ action, kind: 'pass', to });
const stop = (action, kind, reason) => ({ action, kind, ...(reason === undefined ? {} : { reason }) });
const here = (id, edges, values = { flag: id === 'a' }) => ({ id, fields: values, edges });
const graphOf = (states, actions = ['go', 'escape']) => ({ identity: 'local-maintenance', states, actions });
const query = { horizon: 4, observe: ['flag'] };

function exact(maintain, graph, request = query) {
  const result = maintain(graph, request);
  assert.deepEqual(result.certificate, solve(graph, request));
  assert(check(graph, request, result.certificate));
  assert.deepEqual(JSON.parse(JSON.stringify(result.work)), result.work);
  return result;
}

function distances(certificate, field) {
  return Object.fromEntries(certificate.distances.map(row => [row.id, row[field]]));
}

test('deleting the final exit of a cycle invalidates its directed callers and can be repaired back', () => {
  const model = graphOf([
    here('a', [pass('go', 'b'), pass('escape', 'a')]),
    here('b', [pass('go', 'a'), stop('escape', 'bad')]),
    here('caller', [pass('go', 'a'), pass('escape', 'caller')]),
    here('other', [pass('go', 'other'), stop('escape', 'unknown')]),
  ]);
  const maintain = createMaintainer();
  const initial = exact(maintain, model);
  assert.equal(initial.work.mode, 'initial');
  assert.deepEqual(distances(initial.certificate, 'bad'), { a: 2, b: 1, caller: 3, other: null });

  model.states[1].edges[1] = pass('escape', 'b');
  const removed = exact(maintain, model);
  assert.equal(removed.work.edges.changed, 1);
  assert.equal(removed.work.distances.bad.seeds, 1);
  assert.equal(removed.work.distances.bad.invalidated, 3);
  assert.equal(removed.work.distances.bad.reused, 1);
  assert.equal(removed.work.distances.unknown.changed, 0);
  assert.deepEqual(distances(removed.certificate, 'bad'), { a: null, b: null, caller: null, other: null });
  assert.deepEqual(distances(removed.certificate, 'unknown'), { a: null, b: null, caller: null, other: 1 });

  model.states[1].edges[1] = stop('escape', 'bad');
  const restored = exact(maintain, model);
  assert.equal(restored.work.distances.bad.propagated, 3);
  assert.deepEqual(restored.certificate, initial.certificate);
  assert.deepEqual(replay(model, restored.certificate, 'caller', 'bad'), ['go', 'go', 'escape']);
});

test('equal output after retargeting still rebinds support for the next revision', () => {
  const model = graphOf([
    here('a', [pass('go', 'left')]),
    here('left', [stop('go', 'bad')]),
    here('right', [stop('go', 'bad')]),
    here('unrelated', [pass('go', 'unrelated')]),
  ], ['go']);
  const maintain = createMaintainer();
  const old = exact(maintain, model);
  model.states[0].edges[0] = pass('go', 'right');
  const rebound = exact(maintain, model);
  assert.notEqual(old.certificate.graph.sha256, rebound.certificate.graph.sha256);
  assert.equal(rebound.work.edges.changed, 1);
  assert.equal(rebound.work.distances.bad.changed, 0);
  assert.equal(rebound.work.distances.bad.invalidated, 0);
  assert.equal(rebound.work.projection.reused, true);
  assert.deepEqual(rebound.certificate.distances, old.certificate.distances);

  model.states[1].edges[0] = pass('go', 'left');
  const removeObsolete = exact(maintain, model);
  assert.equal(distances(removeObsolete.certificate, 'bad').a, 2);
  assert.equal(removeObsolete.work.distances.bad.invalidated, 1);
  model.states[2].edges[0] = pass('go', 'right');
  const removeCurrent = exact(maintain, model);
  assert.equal(distances(removeCurrent.certificate, 'bad').a, null);
  assert.equal(removeCurrent.work.distances.bad.invalidated, 2);
});

test('a second shortest support survives a deletion and first actions follow declared order', () => {
  const model = graphOf([
    here('a', [pass('go', 'b'), pass('escape', 'c')]),
    here('b', [stop('go', 'bad'), pass('escape', 'b')]),
    here('c', [stop('go', 'bad'), pass('escape', 'c')]),
    here('caller', [pass('go', 'a'), pass('escape', 'caller')]),
  ]);
  const maintain = createMaintainer();
  exact(maintain, model);

  model.actions.reverse();
  const reordered = exact(maintain, model);
  assert.equal(reordered.work.edges.orderChanged, true);
  assert.equal(reordered.work.edges.changed, 0);
  assert.equal(reordered.work.edges.indexed, 0);
  assert.equal(distances(reordered.certificate, 'badFirst').a, 'escape');
  assert.equal(reordered.work.distances.bad.propagated, 0);
  assert.equal(reordered.work.projection.reused, true);

  model.states[2].edges[0] = pass('go', 'c');
  const switched = exact(maintain, model);
  assert.equal(switched.work.distances.bad.invalidated, 1);
  assert.equal(distances(switched.certificate, 'badFirst').a, 'go');
  assert.equal(distances(switched.certificate, 'bad').caller, 3);
  assert.deepEqual(replay(model, switched.certificate, 'caller', 'bad'), ['go', 'go', 'go']);
});

test('state and action additions and removals use stable IDs, with independent unknown traces', () => {
  const model = graphOf([
    here('a', [pass('go', 'b'), pass('escape', 'x')]),
    here('b', [stop('go', 'bad'), pass('escape', 'b')]),
    here('x', [pass('go', 'x')]),
    here('z', [pass('go', 'z'), pass('escape', 'z')]),
  ]);
  const maintain = createMaintainer();
  exact(maintain, model);

  model.states.reverse();
  const reordered = exact(maintain, model);
  assert.equal(reordered.work.distances.bad.rowsScanned, 0);
  assert.equal(reordered.work.distances.unknown.rowsScanned, 0);
  assert.equal(reordered.work.projection.reused, false);

  model.states = model.states.filter(row => row.id !== 'b');
  model.states.find(row => row.id === 'a').edges[0] = pass('go', 'p');
  model.states.push(here('p', [pass('go', 'x'), pass('escape', 'p')]));
  const replaced = exact(maintain, model);
  assert.deepEqual(replaced.work.states, { before: 4, after: 4, added: 1, removed: 1 });
  assert.equal(distances(replaced.certificate, 'bad').a, null);
  assert.equal(distances(replaced.certificate, 'unknown').a, 2);

  model.actions.pop();
  for (const row of model.states) row.edges = row.edges.filter(edge => edge.action === 'go');
  const removedUnknown = exact(maintain, model);
  assert.equal(removedUnknown.work.distances.unknown.invalidated, 3);
  assert.equal(removedUnknown.work.distances.unknown.changed, 3);
  assert.equal(distances(removedUnknown.certificate, 'unknown').a, null);

  model.actions.push('inspect');
  const addedUnknown = exact(maintain, model);
  assert.equal(addedUnknown.work.edges.added, 4);
  assert.equal(addedUnknown.work.distances.bad.mode, 'reuse');
  assert.equal(addedUnknown.work.distances.bad.rowsScanned, 0);
  assert.deepEqual(distances(addedUnknown.certificate, 'unknown'), { z: 1, x: 1, a: 1, p: 1 });
  assert.deepEqual(replay(model, addedUnknown.certificate, 'a', 'unknown'), ['inspect']);
});

test('when a short exit is removed, intact boundary labels reconnect the directed invalidated region', () => {
  const model = graphOf([
    here('a', [stop('go', 'bad'), pass('escape', 'b')]),
    here('b', [pass('go', 'c'), pass('escape', 'b')]),
    here('c', [stop('go', 'bad'), pass('escape', 'c')]),
    here('caller', [pass('go', 'a'), pass('escape', 'caller')]),
    here('sink', [pass('go', 'sink'), pass('escape', 'sink')]),
  ]);
  const maintain = createMaintainer();
  exact(maintain, model);
  model.states[0].edges[0] = pass('go', 'a');
  const longer = exact(maintain, model);
  assert.deepEqual(distances(longer.certificate, 'bad'), { a: 3, b: 2, c: 1, caller: 4, sink: null });
  assert.equal(longer.work.distances.bad.invalidated, 2);
  assert.equal(longer.work.distances.bad.propagated, 2);
  assert.equal(longer.work.distances.bad.reused, 3);
  assert.deepEqual(replay(model, longer.certificate, 'caller', 'bad'), ['go', 'escape', 'go', 'go']);
});

test('losing only the unknown branch keeps existing bad witnesses and verdict regions', () => {
  const model = graphOf([
    here('a', [stop('go', 'bad'), stop('escape', 'unknown')]),
    here('b', [pass('go', 'a'), pass('escape', 'b')]),
  ]);
  const maintain = createMaintainer();
  exact(maintain, model);
  model.states[0].edges[1] = pass('escape', 'a');
  const result = exact(maintain, model);
  assert.equal(result.work.edges.changed, 1);
  assert.equal(result.work.distances.bad.rowsScanned, 0);
  assert.equal(result.work.distances.bad.reused, 2);
  assert.equal(result.work.distances.unknown.invalidated, 2);
  assert.equal(result.work.projection.reused, true);
  assert.deepEqual(distances(result.certificate, 'unknown'), { a: null, b: null });
  assert.deepEqual(distances(result.certificate, 'bad'), { a: 1, b: 2 });
});

test('the projection cache keys fields, verdicts, costs, observations and witness order separately from edges', () => {
  const model = graphOf([
    here('a', [pass('go', 'z'), stop('escape', 'unknown', 'outside-scope')]),
    here('z', [stop('go', 'bad'), pass('escape', 'z')]),
  ]);
  const maintain = createMaintainer();
  const one = { horizon: 1, observe: ['flag'] };
  const two = { horizon: 2, observe: ['flag'] };
  const initial = exact(maintain, model, one);
  model.identity = 'metadata-changed';
  model.states[0].edges[1].reason = 'reporting-only';
  const metadata = exact(maintain, model, one);
  assert.notEqual(metadata.certificate.graph.sha256, initial.certificate.graph.sha256);
  assert.equal(metadata.work.edges.changed, 0);
  assert.equal(metadata.work.edges.indexed, 0);
  assert.deepEqual(metadata.work.projection, { reused: true, masksEvaluated: 0 });
  assert(Object.values(metadata.work.distances).every(entry => entry.mode === 'reuse' && entry.reused === 2));

  const later = exact(maintain, model, two);
  assert.equal(later.work.projection.reused, false);
  assert.equal(later.work.distances.bad.rowsScanned, 0);
  const sameOutcome = exact(maintain, model, { ...two, horizon: 3 });
  assert.equal(sameOutcome.work.projection.reused, true);

  const changedCost = { ...two, horizon: 3, costs: { flag: 2 } };
  assert.equal(exact(maintain, model, changedCost).work.projection.masksEvaluated, 2);
  const changedObserve = { ...changedCost, observe: [] };
  assert.equal(exact(maintain, model, changedObserve).work.projection.reused, false);
  model.states[0].fields.flag = false;
  assert.equal(exact(maintain, model, changedObserve).work.projection.reused, false);
});

test('external mutation and a failed call cannot overwrite the last successful private snapshot', () => {
  const model = graphOf([here('a', [pass('go', 'a')])], ['go']);
  const maintain = createMaintainer();
  const pending = { horizon: 1, observe: ['flag'], costs: { flag: 5 } };
  const originalGraph = structuredClone(model);
  const originalQuery = structuredClone(pending);
  const initial = exact(maintain, model, pending);
  initial.certificate.local.conditions[0].terms.push(['external', true]);
  initial.certificate.distances[0].bad = 1;
  initial.certificate.query.costs.flag = 10;
  initial.work.projection.reused = true;
  model.states[0].fields.flag = false;
  model.states[0].edges[0].to = 'absent';
  pending.costs.flag = 12;
  assert.throws(() => maintain(model, pending), /登记细态/);
  assert.throws(() => maintain(originalGraph, { ...originalQuery, observe: ['absent'] }), /字段未知或重复/);
  const same = exact(maintain, originalGraph, originalQuery);
  assert.deepEqual(same.work.states, { before: 1, after: 1, added: 0, removed: 0 });
  assert.equal(same.work.projection.reused, true);
  assert.equal(same.certificate.query.costs.flag, 5);
  assert.deepEqual(same.certificate.local.conditions[0].terms, []);
  assert.equal(same.certificate.distances[0].bad, null);
  assert.equal(exact(createMaintainer(), graphOf([here('a', [])], ['go']), originalQuery).work.mode, 'initial');
});

test('seeded sequences of small graph revisions agree with a separate cold solve at each step', () => {
  for (let seed = 1; seed <= 20; seed++) {
    let random = seed;
    const next = limit => {
      random = (random * 48271) % 2147483647;
      return random % limit;
    };
    const model = graphOf([]);
    const maintain = createMaintainer();
    let serial = 0;
    function addState() {
      const id = String(serial++);
      model.states.push(here(id, [], { flag: Boolean(next(2)), level: next(3) }));
    }
    function editEdge(row, action) {
      row.edges = row.edges.filter(edge => edge.action !== action);
      const kind = next(5);
      if (kind < 2) row.edges.push(pass(action, model.states[next(model.states.length)].id));
      else if (kind === 2) row.edges.push(stop(action, 'bad'));
      else if (kind === 3) row.edges.push(stop(action, 'unknown', 'fixture'));
    }
    for (let i = 0; i < 6; i++) addState();
    for (const row of model.states) for (const action of model.actions) editEdge(row, action);
    for (let step = 0; step < 36; step++) {
      const row = model.states[next(model.states.length)];
      switch (next(8)) {
        case 0: model.states.reverse(); break;
        case 1: model.actions.reverse(); break;
        case 2:
          if (model.states.length < 8) {
            addState();
            for (const action of model.actions) editEdge(model.states.at(-1), action);
          }
          break;
        case 3:
          if (model.states.length > 2) {
            model.states = model.states.filter(state => state !== row);
            for (const state of model.states) state.edges = state.edges.filter(edge => edge.to !== row.id);
          }
          break;
        case 4:
          if (!model.actions.includes('other')) model.actions.push('other');
          else {
            model.actions = model.actions.filter(action => action !== 'other');
            for (const state of model.states) state.edges = state.edges.filter(edge => edge.action !== 'other');
          }
          break;
        case 5: row.fields.flag = !row.fields.flag; break;
        default: {
          const changes = 1 + next(3);
          for (let change = 0; change < changes; change++) {
            editEdge(model.states[next(model.states.length)], model.actions[next(model.actions.length)]);
          }
          break;
        }
      }
      const request = { horizon: next(7), observe: next(2) ? ['flag'] : ['level'], costs: { flag: 1 + next(3) } };
      exact(maintain, model, request);
    }
  }
});

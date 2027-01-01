import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reachStudy } from '../experiments/maintenance/reach.mjs';
import { coldReach, startReach, verifyReach } from '../src/maintenance/reach.mjs';

const edge = (id, from, to) => ({ id, from, to, action: id });
const entrance = edge('enter', 0, 1);
const outward = edge('outward', 1, 2);
const inward = edge('inward', 2, 1);
const connected = { size: 3, roots: [0], edges: [entrance, outward, inward] };
const isolated = { ...connected, edges: [outward, inward] };

test('an isolated cyclic subtree is removed and can be restored with the same entrance', () => {
  const incremental = startReach(connected);
  const remove = incremental.update({ remove: [entrance.id] });
  assert.deepEqual(remove.netRetired, [1, 2]);
  assert.deepEqual(verifyReach(isolated, incremental.snapshot()).states, coldReach(isolated).states);
  const restore = incremental.update({ add: [entrance] });
  assert.deepEqual(restore.netAdded, [1, 2]);
  assert.deepEqual(verifyReach(connected, incremental.snapshot()).states, coldReach(connected).states);
});

test('ordered reachability proof rejects a cycle, a missing root, and omitted edges', () => {
  const engine = startReach(connected);
  const old = engine.snapshot();
  assert.throws(() => verifyReach(isolated, old), /前驱/);
  const permuted = { ...old, rows: old.rows.toReversed() };
  assert.throws(() => verifyReach(connected, permuted), /前驱|顺序/);
  engine.update({ remove: [entrance.id] });
  assert.throws(() => verifyReach(connected, engine.snapshot()), /漏掉/);
  assert.throws(() => verifyReach(isolated, { ...old, rows: [] }), /初态/);
});

test('an invalid patch changes neither the graph nor its accepted support', () => {
  const engine = startReach(connected);
  const old = engine.snapshot();
  assert.throws(() => engine.update({ remove: [entrance.id], add: [outward] }), /重复/);
  assert.deepEqual(engine.snapshot(), old);
  verifyReach(connected, engine.snapshot());
});

test('Store selective fixes agree with cold reachability on the real fixed graph', () => {
  const result = reachStudy();
  assert.deepEqual([result.source.states, result.source.edges], [240, 4416]);
  assert.equal(result.removeOutsideTree.update.touchedRows, 0);
  assert.equal(result.removeTreeWithDetour.update.recovered, 120);
  assert.equal(result.closeAction.reaches, 192);
  assert.equal(result.reopenAction.reaches, 240);
  assert.equal(result.actionSweep.length, 20);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { executeStep } from '../../../src/retry/ir.mjs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { verifyShadow } from './cli.mjs';
import { predictController, retryProjection } from './fixtures.mjs';
import { buildModels } from './model.mjs';
import { verifyCross } from './cross/cli.mjs';
import { verifyWorker } from './worker/cli.mjs';

const read = (file) => JSON.parse(readFileSync(new URL('./' + file, import.meta.url), 'utf8'));
const expected = 'ad5d7e3a28c3409a22c7f66a76e192a1ef7908e34c839ee3bafe9875b6d2ebd6';
const plan = read('plan.json');
const evidence = read('evidence.json');

test('offline Qt and controller records are bound to the announced plan', () => {
  const verified = verifyShadow(plan, evidence, expected);
  assert.equal(verified.qt.scenarios, 4);
  assert.equal(verified.qt.observations, 24);
  assert.equal(verified.controller.matched, 142);
  assert.deepEqual(verified.controller.retryDomain.classes, { queue: 2, stopAndQueue: 3 });
  assert.equal(verified.repoTest.exit, 0);
});

test('rejects a resealed bogus exception release or reordered control effects', () => {
  const unchecked = structuredClone(evidence);
  delete unchecked.seal;
  unchecked.qt.find(({ event }) => event === 'caught-injected').running = false;
  assert.throws(() => verifyShadow(plan, { ...unchecked, seal: jsonDigest(unchecked) }, expected));
  unchecked.qt = structuredClone(evidence.qt);
  unchecked.controller.find(({ id }) => id === 'error_newer_deferred').effects.reverse();
  assert.throws(() => verifyShadow(plan, { ...unchecked, seal: jsonDigest(unchecked) }, expected));
});

test('removing the reservation guard changes the finite launch relation', () => {
  const mutated = structuredClone(plan.static);
  function removeReserved(expr) {
    if (Array.isArray(expr) && expr[0] === 'ref' && expr[1] === 'this.adjustment_transfer_reserved_') return ['literal', false];
    return Array.isArray(expr) ? expr.map(removeReserved) : expr;
  }
  const start = mutated.syntax.startAutosave.body.find(({ op }) => op === 'if');
  start.test = removeReserved(start.test);
  const altered = buildModels(mutated).controller;
  const rows = predictController(altered, plan.controller);
  assert.throws(() => retryProjection(plan.controller, rows));
  const row = rows.find(({ id }) => id === 'retry_23');
  assert(row.effects.includes('QtConcurrent.run'));
  assert(!evidence.controller.find(({ id }) => id === row.id).effects.includes('QtConcurrent.run'));
});

test('Qt future exceptions leave both slot fields and the pending obligation', () => {
  const invocation = { op: 'complete', input: { futureFinished: true, resultKind: 'Autosave', resultGeneration: 42,
    resultError: false }, calls: { 'watcher.result': 'fail' } };
  const actual = executeStep(plan.models.slot.model, { running: true, kind: 'Autosave' }, ['watcher.slot'], invocation);
  assert.equal(actual.exit.kind, 'throw');
  assert.deepEqual(actual.state, { running: true, kind: 'Autosave' });
  assert.deepEqual(actual.pending, ['watcher.slot']);
  assert(!actual.journal.some(({ op }) => op === 'write' || op === 'settle'));
});

test('worker exception text and initialized state are independent observations', async () => {
  const worker = read('worker/plan.json');
  const captured = read('worker/evidence.json');
  const verified = await verifyWorker(worker, captured, 'd59bd7b6b4080ea82d26f85df924f339f5b5bc716dc2bfb30f88cda2371c2f13');
  const empty = verified.rows.find(({ id }) => id === 'std-empty');
  const ok = verified.rows.find(({ id }) => id === 'normal');
  assert.equal(empty.errorEmpty, ok.errorEmpty);
  assert.notEqual(empty.stateMarker, ok.stateMarker);
});

test('a success message and no follow-up admit opposite acceptance states', async () => {
  const cross = read('cross/plan.json');
  const captured = read('cross/evidence.json');
  const anchor = '855c8053ecd2df9d44c726231eabfb62151c9f86eee578881b4f2bd631feb801';
  const verified = await verifyCross(cross, captured, anchor);
  assert.deepEqual(verified.violations, ['std-empty', 'wrong-photo', 'wrong-path']);
  const [left, right] = verified.acceptanceWitness;
  assert.equal(left.statuses.at(-1), right.statuses.at(-1));
  assert.equal(left.needsFollowUp, right.needsFollowUp);
  assert.notEqual(left.accepted, right.accepted);
  delete captured.seal;
  captured.rows.find(({ id }) => id === left.id).accepted = true;
  await assert.rejects(verifyCross(cross, { ...captured, seal: jsonDigest(captured) }, anchor));
});

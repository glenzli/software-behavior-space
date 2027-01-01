import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { adaptiveBudget, bounds, minimumAdaptive, minimumFixed } from './solve.mjs';

const { publication, conditional } = JSON.parse(await readFile(new URL('./fixtures.json', import.meta.url), 'utf8'));

function costOfAllSubsets(instance) {
  let best = Infinity;
  for (let bits = 0; bits < (1 << instance.tests.length); bits++) {
    const tests = instance.tests.filter((_, index) => (bits & (1 << index)) !== 0);
    const seen = new Map();
    let valid = true;
    for (const world of instance.worlds) {
      const record = JSON.stringify(tests.map(({ id }) => world.observations[id]));
      if (seen.has(record) && seen.get(record) !== world.answer) valid = false;
      seen.set(record, world.answer);
    }
    if (valid) best = Math.min(best, tests.reduce((sum, check) => sum + check.cost, 0));
  }
  return best;
}

test('documented publication case needs both checks, or one after success', () => {
  const fixed = minimumFixed(publication);
  assert.deepEqual(fixed.checks, ['code', 'staging']);
  assert.equal(fixed.cost, 2);
  const adaptive = minimumAdaptive(publication);
  assert.equal(adaptive.worstCost, 2);
  assert.equal(adaptive.tree.test, 'code');
  assert.equal(adaptive.tree.branches.find(row => row.observed === 'error').next.kind, 'answer');
  const success = { ...publication, worlds: publication.worlds.filter(row => row.observations.code === 'ok') };
  assert.deepEqual(minimumFixed(success).checks, ['staging']);
  const failedDoesNotLeaveResidue = { ...publication, worlds: publication.worlds.map(w => ({ ...w, answer: true })) };
  assert.deepEqual(minimumFixed(failedDoesNotLeaveResidue).checks, []);
});

test('equal complete observations can have different target answers', () => {
  const missing = { tests: publication.tests.slice(0, 1), worlds: publication.worlds.map(world => ({
    ...world, observations: { code: world.observations.code },
  })) };
  assert.deepEqual(minimumFixed(missing), { status: 'indistinguishable', witness: {
    worlds: ['published-clean', 'published-residual'], answers: [true, false], commonObservations: { code: 'ok' },
  } });
  assert.equal(adaptiveBudget(missing, 50).canDecide, false);
});

test('an adaptive plan can lower worst-case cost from three to two', () => {
  assert.equal(minimumFixed(conditional).cost, 3);
  const result = adaptiveBudget(conditional, 2);
  assert.equal(result.canDecide, true);
  assert.equal(result.worstCost, 2);
  assert.equal(result.tree.test, 'group');
  assert.deepEqual(result.tree.branches.map(branch => branch.next.test), ['check-a', 'check-b']);
  assert.equal(adaptiveBudget(conditional, 1).canDecide, false);
  assert.equal(adaptiveBudget(conditional, 2, { maxStates: 1 }).canDecide, null);
});

test('fixed search matches an independent bounded exhaustive enumeration', () => {
  let state = 37;
  const next = span => ((state = (state * 48271) % 2147483647) % span);
  for (let sample = 0; sample < 44; sample++) {
    const tests = Array.from({ length: 5 }, (_, i) => ({ id: 't' + i, cost: next(8) + 1 }));
    const worlds = Array.from({ length: 5 }, (_, i) => ({ id: 'w' + i, answer: next(3),
      observations: Object.fromEntries(tests.map(({ id }) => [id, next(3)])) }));
    const instance = { tests, worlds };
    const optimum = costOfAllSubsets(instance);
    const result = minimumFixed(instance);
    if (optimum === Infinity) assert.equal(result.status, 'indistinguishable');
    else assert.equal(result.cost, optimum);
  }
});

test('uses JSON object equality and refuses incomparable or oversized tables', () => {
  const worlds = [
    { id: 'a', answer: 0, observations: { t: { left: 0, right: 1 } } },
    { id: 'b', answer: 1, observations: { t: { right: 1, left: 0 } } },
  ];
  const tests = [{ id: 't', cost: 1 }];
  assert.equal(minimumFixed({ worlds, tests }).status, 'indistinguishable');
  assert.throws(() => minimumFixed({ worlds, tests: [] }));
  assert.equal(minimumFixed({ worlds: Array(bounds.worlds + 1).fill(worlds[0]), tests }).status, 'bound-exceeded');
});

test('archived publication and pagination projections replay as post-audit samples', async () => {
  const { buildActual } = await import('./actual.mjs');
  const saved = JSON.parse(await readFile(new URL('./actual.json', import.meta.url), 'utf8'));
  assert.deepEqual(await buildActual(), saved);
  assert.equal(saved.phase, 'post-audit');
  const { samePublication, returnOnly, scriptedConflict, pageCases } = saved.samples;
  assert.deepEqual(samePublication.fixed.checks, ['staging-directory']);
  assert.equal(returnOnly.fixed.status, 'indistinguishable');
  assert.deepEqual(scriptedConflict.fixed.checks, ['result-code', 'staging-directory']);
  assert.deepEqual(pageCases.fixed.checks, ['local-select-outcome']);
  const upperOnly = { tests: pageCases.instance.tests.slice(0, 1),
    worlds: pageCases.instance.worlds.map(world => ({ ...world,
      observations: { 'compound-cap-outcome': world.observations['compound-cap-outcome'] } })) };
  assert.equal(minimumFixed(upperOnly).status, 'indistinguishable');
});

import assert from 'node:assert/strict';

export const bounds = Object.freeze({ worlds: 20, tests: 16, adaptiveStates: 25000 });
const lexical = (a, b) => a < b ? -1 : a > b ? 1 : 0;

function plain(value) {
  return value !== null && typeof value === 'object'
    && [null, Object.prototype].includes(Object.getPrototypeOf(value));
}

function canonical(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean'
    || (typeof value === 'number' && Number.isFinite(value))) return JSON.stringify(value);
  if (Array.isArray(value)) {
    assert.equal(Object.keys(value).length, value.length, 'arrays must be dense JSON arrays');
    const items = Array.from({ length: value.length }, (_, index) => {
      assert.ok(Object.hasOwn(value, index), 'arrays must be dense JSON arrays');
      return canonical(value[index]);
    });
    return '[' + items.join(',') + ']';
  }
  assert.ok(plain(value), 'answer and observation values must be JSON');
  return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key]))
    .join(',') + '}';
}

function indexed(rows, type) {
  assert.ok(Array.isArray(rows));
  const map = new Map();
  for (const row of rows) {
    assert.ok(plain(row) && typeof row.id === 'string' && row.id.length > 0, 'invalid ' + type);
    assert.ok(!map.has(row.id), 'duplicate ' + type + ': ' + row.id);
    map.set(row.id, row);
  }
  return [...map.values()].sort((a, b) => lexical(a.id, b.id));
}

function compile(instance) {
  assert.ok(plain(instance));
  const { worlds, tests } = instance;
  assert.ok(Array.isArray(worlds) && worlds.length > 0, 'candidate worlds must be nonempty');
  assert.ok(Array.isArray(tests));
  if (worlds.length > bounds.worlds || tests.length > bounds.tests) {
    return { status: 'bound-exceeded', limit: 'input-size', bounds };
  }
  const orderedTests = indexed(tests, 'test');
  const orderedWorlds = indexed(worlds, 'world');
  let totalCost = 0;
  for (const test of orderedTests) {
    assert.ok(Number.isSafeInteger(test.cost) && test.cost > 0, 'test cost must be a positive safe integer');
    totalCost += test.cost;
    assert.ok(Number.isSafeInteger(totalCost), 'sum of costs must be safe');
  }
  const expectedKeys = orderedTests.map(test => test.id);
  const targets = orderedWorlds.map(world => {
    assert.ok(plain(world.observations), 'world needs complete observations');
    assert.deepEqual(Object.keys(world.observations).sort(), expectedKeys,
      'all worlds must share the full test set');
    return canonical(world.answer);
  });
  const observations = orderedWorlds.map(world =>
    expectedKeys.map(id => canonical(world.observations[id])));
  const coverage = orderedTests.map(() => 0n);
  const pairs = [];
  for (let left = 0; left < orderedWorlds.length; left++) {
    for (let right = left + 1; right < orderedWorlds.length; right++) {
      if (targets[left] === targets[right]) continue;
      const separating = orderedTests.flatMap((_, index) =>
        observations[left][index] === observations[right][index] ? [] : [index]);
      const first = orderedWorlds[left];
      const second = orderedWorlds[right];
      if (separating.length === 0) {
        return {
          status: 'indistinguishable',
          witness: { worlds: [first.id, second.id], answers: [first.answer, second.answer],
            commonObservations: first.observations },
        };
      }
      const bit = 1n << BigInt(pairs.length);
      pairs.push({ worlds: [first.id, second.id], separating });
      for (const index of separating) coverage[index] |= bit;
    }
  }
  return { worlds: orderedWorlds, tests: orderedTests, targets, observations, pairs, coverage, totalCost };
}

export function minimumFixed(instance) {
  const data = compile(instance);
  if (data.status) return data;
  const { tests, pairs, coverage, totalCost } = data;
  const allPairs = (1n << BigInt(pairs.length)) - 1n;
  const suffix = new Array(tests.length + 1).fill(0n);
  for (let i = tests.length - 1; i >= 0; i--) suffix[i] = suffix[i + 1] | coverage[i];

  let best = tests.map((_, index) => index);
  let bestCost = totalCost;
  let visited = 0;
  const key = selection => JSON.stringify(selection.map(index => tests[index].id));

  function search(index, uncovered, cost, selection) {
    visited++;
    if (uncovered === 0n) {
      if (cost < bestCost || (cost === bestCost && lexical(key(selection), key(best)) < 0)) {
        bestCost = cost;
        best = selection;
      }
      return;
    }
    if (cost >= bestCost || (uncovered & ~suffix[index]) !== 0n) return;
    const gained = uncovered & coverage[index];
    if (gained !== 0n) {
      search(index + 1, uncovered & ~coverage[index], cost + tests[index].cost, [...selection, index]);
    }
    search(index + 1, uncovered, cost, selection);
  }
  search(0, allPairs, 0, []);

  return {
    status: 'optimal',
    checks: best.map(index => tests[index].id),
    cost: bestCost,
    comparedPairs: pairs.length,
    coverage: pairs.map(({ worlds, separating }) => ({
      worlds, by: tests[best.find(index => separating.includes(index))].id,
    })),
    visited,
  };
}

export function minimumAdaptive(instance, { maxStates = bounds.adaptiveStates } = {}) {
  assert.ok(Number.isInteger(maxStates) && maxStates > 0 && maxStates <= bounds.adaptiveStates);
  const data = compile(instance);
  if (data.status) return data;
  const { worlds, tests, targets, observations } = data;
  const partitions = tests.map((test, index) => {
    const blocks = new Map();
    for (const [w, world] of worlds.entries()) {
      const key = observations[w][index];
      const previous = blocks.get(key);
      blocks.set(key, { mask: (previous?.mask ?? 0) | (1 << w), observed: world.observations[test.id] });
    }
    return [...blocks.entries()].sort(([a], [b]) => lexical(a, b)).map(([, block]) => block);
  });
  const memo = new Map();
  const exhausted = Symbol('search-state limit');
  let visited = 0;

  function solve(mask) {
    if (memo.has(mask)) return memo.get(mask);
    if (visited >= maxStates) throw exhausted;
    visited++;
    const active = worlds.map((_, index) => index).filter(index => (mask & (1 << index)) !== 0);
    const first = active[0];
    if (active.every(index => targets[index] === targets[first])) {
      const leaf = { kind: 'answer', cost: 0, answer: worlds[first].answer, worlds: active.map(i => worlds[i].id) };
      memo.set(mask, leaf);
      return leaf;
    }

    let best;
    for (const [i, test] of tests.entries()) {
      if (best && test.cost >= best.cost) continue;
      const present = partitions[i].map(block => ({ mask: block.mask & mask, observed: block.observed }))
        .filter(block => block.mask !== 0);
      if (present.length < 2) continue;
      const branches = present.map(block => ({ observed: block.observed, next: solve(block.mask) }));
      const cost = test.cost + Math.max(...branches.map(branch => branch.next.cost));
      if (!best || cost < best.cost) best = { kind: 'test', test: test.id, testCost: test.cost, cost, branches };
    }
    assert.ok(best, 'a separable nonterminal set has a splitting test');
    memo.set(mask, best);
    return best;
  }

  try {
    const tree = solve((1 << worlds.length) - 1);
    return { status: 'optimal', worstCost: tree.cost, tree, visited };
  } catch (error) {
    if (error !== exhausted) throw error;
    return { status: 'bound-exceeded', limit: 'adaptive-states', maxStates, visited };
  }
}

export function adaptiveBudget(instance, budget, options) {
  assert.ok(Number.isSafeInteger(budget) && budget >= 0, 'budget must be a nonnegative safe integer');
  const result = minimumAdaptive(instance, options);
  if (result.status === 'indistinguishable') return { ...result, budget, canDecide: false };
  if (result.status !== 'optimal') return { ...result, budget, canDecide: null };
  return { ...result, budget, canDecide: result.worstCost <= budget };
}

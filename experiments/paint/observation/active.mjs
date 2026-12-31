import { cover, positionalTokens, shuffle } from '../../../src/observation/selection.mjs';
import { footprint, context, fitWindow } from './local.mjs';
import assert from 'node:assert/strict';

function layout(bits, side) {
  return Array.from({ length: side * side }, (_, i) => {
    const x = Math.floor(((i % side) * 3) / side),
      y = Math.floor(((i / side) * 3) / side);
    return bits & (1 << (3 * y + x)) ? 255 : 0;
  });
}
const ids = Array.from({ length: 512 }, (_, i) => i);
const budget = 8;
const cuts = [0, 1, 2, 4, 8];
const seed = 732911;

// Generate rankings without looking at ANY grid output, including the unfeathered pass.
export function plan(side, radius, initial, rounds) {
  const w = footprint(side, radius);
  const stripeInputs = Array.from({ length: 8 }, (_, k) => [
    k + (k << 3) + (k << 6),
    (k & 1 ? 7 : 0) + (k & 2 ? 56 : 0) + (k & 4 ? 448 : 0),
  ]).flat();
  const local = ids.map((id) => {
    const cells = layout(id, side);
    return [...new Set(cells.map((_, i) => context(cells, w, i).join('/')))];
  });
  const positions = [3, 4].map((k) => ids.map((id) => positionalTokens(id, 9, k)));
  const unseen = ids.filter((id) => !stripeInputs.includes(id));
  assert.equal(unseen.length, 498);
  return Array.from({ length: rounds }, (_, n) => {
    const order = shuffle(unseen, seed + n * 104729);
    const pool = order.slice(0, 249);
    const strategies = { random: pool.slice(0, budget), local: cover(pool, local, initial, budget) };
    for (const [i, sets] of positions.entries())
      strategies['spatial' + (3 + i)] = cover(
        pool,
        sets,
        stripeInputs.flatMap((k) => sets[k]),
        budget,
      );
    return { strategies, audit: order.slice(249) };
  });
}

export function acquire(examples, side, setting, radius, rounds = 32) {
  const w = footprint(side, radius);
  const train = examples.filter((r) => r.layout !== 'grid');
  const initial = fitWindow(train, w, setting);
  const schedules = plan(side, radius, [...initial.keys()], rounds);
  const grid = new Map(examples.filter((r) => r.layout === 'grid').map((r) => [r.bits, r]));
  const results = [];
  for (const { strategies, audit } of schedules) {
    // Compress repeated test questions only after the training schedules have been frozen.
    const counts = new Map();
    for (const id of audit) {
      const inputs = layout(id, side),
        output = grid.get(id).samples[setting];
      for (const [i, a] of output.entries()) {
        const key = context(inputs, w, i).join('/');
        if (!counts.has(key)) counts.set(key, new Map());
        const hist = counts.get(key);
        hist.set(a, (hist.get(a) ?? 0) + 1);
      }
    }
    const row = {};
    for (const [method, selected] of Object.entries(strategies)) {
      assert.equal(new Set(selected).size, budget);
      assert.ok(!selected.some((id) => audit.includes(id)));
      row[method] = cuts.map((k) => {
        const table = fitWindow([...train, ...selected.slice(0, k).map((id) => grid.get(id))], w, setting);
        if (!table) throw Error('the proposed neighborhood contains contradictory examples');
        let unknown = 0,
          wrong = 0;
        for (const [key, hist] of counts)
          for (const [a, count] of hist) {
            if (!table.has(key)) unknown += count;
            else if (table.get(key) !== a) wrong += count;
          }
        return { k, unknown, wrong };
      });
    }
    results.push(row);
  }
  const summary = {};
  for (const name of Object.keys(results[0]))
    summary[name] = cuts.map((k, i) => {
      const xs = results.map((r) => r[name][i]);
      return {
        k,
        unknown: xs.reduce((n, x) => n + x.unknown, 0) / rounds,
        maxUnknown: Math.max(...xs.map((x) => x.unknown)),
        wrong: xs.reduce((n, x) => n + x.wrong, 0),
        complete: xs.filter((x) => x.unknown + x.wrong === 0).length,
      };
    });
  return {
    rounds,
    seed,
    setting,
    radius,
    perTest: 249 * side * side,
    first: schedules[0].strategies,
    summary,
  };
}

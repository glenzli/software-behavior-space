import assert from 'node:assert/strict';
import { indexCoverage, choosePaths, triplesIn } from '../../../src/refinement/greedy.mjs';
import { sampleActions } from '../../../src/sequences.mjs';
import { learn, partition, predict } from '../../../src/refinement/learn.mjs';
import { factor, checkFactors } from '../../../src/refinement/table.mjs';
import { actions } from '../model-report.mjs';
import { normalRow } from './normal.mjs';
import { querySchedule } from './probes.mjs';

const sum = (v) => v.reduce((a, b) => a + b, 0);
function distribution(values) {
  return { min: Math.min(...values), mean: sum(values) / values.length, max: Math.max(...values) };
}

export function compactNormal(plan, observations) {
  const budget = actions(plan.triples);
  const index = indexCoverage(plan.pool, [], triplesIn);
  const test = plan.test.map((p) => normalRow(p, observations));
  const allowed = new Set([...plan.base, ...plan.extra].map((p) => p.join(' ')));
  const extra = [...plan.base, ...plan.extra].filter((p) => p.length <= 6);
  const lexical = extra.slice().sort((a, b) => a.length - b.length || (a.join(' ') < b.join(' ') ? -1 : 1));
  function evaluate(paths) {
    const seen = new Map();
    for (const path of paths)
      for (let i = 1; i <= path.length; i++)
        if (path[i - 1] === 'ok') {
          const p = path.slice(0, i),
            k = p.join(' ');
          assert.ok(allowed.has(k));
          seen.set(k, normalRow(p, observations));
        }
    const train = [...seen.values()];
    const fit = learn(train, Object.keys(train[0].features));
    const { known, unknown, wrong } = predict(train, test, fit.selected);
    const projected = (r) => ({ ...r, state: null });
    const reduced = predict(train.map(projected), test.map(projected), fit.selected);
    const factored = partition(train.map(projected), fit.selected).conflicts
      ? null
      : checkFactors(factor(train, fit.selected), test);
    return {
      paths: paths.length,
      cost: actions(paths),
      completions: train.length,
      selected: fit.selected,
      ties: fit.alternatives.length,
      factored,
      conflicts: partition(test, fit.selected).conflicts,
      known,
      unknown,
      wrong,
      historyOnly: { known: reduced.known, wrong: reduced.wrong },
    };
  }
  // Pool of legal length-six paths plus the few longer original witnesses.
  // Once triple coverage is complete, fill with the same order without replacement.
  const runs = [];
  for (let seed = 0; seed <= 16; seed++) {
    const all = plan.pool.map((_, i) => [i]);
    const order = seed ? sampleActions(all, all.length, Math.imul(seed, 0x9e3779b1)).flat() : all.flat();
    const { ids, gains } = choosePaths(index, order, plan.pool.length, { stopAtZero: true });
    assert.equal(sum(gains), plan.feasible);
    const paths = ids.map((i) => plan.pool[i]);
    const only = evaluate(paths);
    let left = budget - only.cost;
    assert.ok(left >= 0);
    const rest = {};
    const random = seed ? sampleActions(extra, actions(extra), Math.imul(seed, 0x85ebca6b)) : extra.slice();
    const shuffled = random.slice().sort((a, b) => a.length - b.length);
    for (const [name, method, pool] of [
      ['shortest', 'shortest', lexical],
      ['local', 'local', lexical],
      ['randomCompletion', 'shortest', random],
      ['shortestShuffled', 'shortest', shuffled],
      ['localShuffled', 'local', shuffled],
    ]) {
      const { queries } = querySchedule(
        { triples: paths, extra: pool },
        (p) => normalRow(p, observations),
        method,
        left,
        false,
      );
      rest[name] = evaluate([...paths, ...queries.map((q) => q.path)]);
    }
    for (const i of order)
      if (!ids.includes(i) && left > 0) {
        const path = plan.pool[i].slice(0, left);
        paths.push(path);
        left -= path.length;
      }
    assert.equal(left, 0);
    runs.push({ only, filled: evaluate(paths), ...rest });
  }
  const summary = {};
  for (const name of Object.keys(runs[0])) {
    const items = runs.slice(1).map((r) => r[name]);
    summary[name] = {
      zeroConflict: items.filter((q) => q.conflicts === 0).length,
      unambiguousAndClean: items.filter((q) => q.conflicts === 0 && q.ties === 1 && q.wrong === 0).length,
      historyOnlyPerfect: items.filter(
        (q) => q.historyOnly.known === test.length && q.historyOnly.wrong === 0,
      ).length,
      factoredPerfect: items.filter((q) => q.factored?.known === test.length && q.factored.wrong === 0)
        .length,
      ...Object.fromEntries(
        ['cost', 'completions', 'conflicts', 'known', 'wrong'].map((k) => [
          k,
          distribution(items.map((t) => t[k])),
        ]),
      ),
    };
  }
  return { budget, pool: plan.pool.length, runs, summary };
}

export function compactRecovery(tree, selection, masks, catalog) {
  const missed = tree.map((path) => {
    let hit = 0;
    for (let i = 1; i <= path.length; i++) hit |= masks[path.slice(0, i).join(' ')] ?? 0;
    return hit;
  });
  const index = tree.map(catalog.hits);
  function evaluate(suites) {
    const runs = suites.map((ids) => {
      const controls = ids
        .reduce((mask, i) => mask | missed[i], 0)
        .toString(2)
        .replaceAll('0', '').length;
      const cases = new Set(ids.flatMap((i) => index[i])).size;
      return { cost: ids.length * 8, controls, cases };
    });
    const rest = runs.slice(1);
    return {
      runs,
      summary: {
        cost: distribution(rest.map((r) => r.cost)),
        controls: distribution(rest.map((r) => r.controls)),
        allNine: rest.filter((r) => r.controls === 9).length,
        cases: distribution(rest.map((r) => r.cases)),
      },
    };
  }
  return {
    triples: evaluate(selection.packed),
    ...Object.fromEntries(Object.entries(selection.methods).map(([name, m]) => [name, evaluate(m.filled)])),
  };
}

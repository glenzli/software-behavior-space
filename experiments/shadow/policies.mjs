import { indexCoverage, choosePaths, triplesIn } from '../../src/refinement/greedy.mjs';
import { shuffle } from '../../src/observation/selection.mjs';
import { cases, path, ids, target } from './cases.mjs';
import { fit, project } from './model.mjs';

export const rounds = 64;
export const cuts = [1, 2, 4, 6, 8, 12, 16, 32];
const budget = cuts.at(-1);
function quadsIn(p) {
  const out = [];
  for (let l = 3; l < p.length; l++)
    for (let k = 2; k < l; k++)
      for (let j = 1; j < k; j++)
        for (let i = 0; i < j; i++) out.push(JSON.stringify([p[i], p[j], p[k], p[l]]));
  return out;
}

function ranking(pool, tokens) {
  const idx = indexCoverage(pool, [], tokens);
  const position = new Map(pool.map((id, i) => [id, i]));
  return (order) =>
    choosePaths(
      idx,
      order.map((id) => position.get(id)),
      budget,
    ).ids.map((i) => pool[i]);
}

// Only the archived old program, the proposed inputs and the API change hint are available here.
export function freeze(old) {
  const rules = fit(old);
  const { inputs } = project(old);
  const names = rules['retry.admit'].features;
  const retry = ids.filter((id) => cases[id].query === 'retry');
  const oldCell = (i) => names.map((k) => inputs[i].features[k]);
  const keys = ids.map((i) => JSON.stringify([...oldCell(i), old[i].before.retryable]));
  const triples = (i) => triplesIn(path(cases[i])),
    quads = (i) => quadsIn(path(cases[i]));
  const all = { triples: ranking(ids, triples), quads: ranking(ids, quads) };
  const focused = {
    retryTriples: ranking(retry, triples),
    retryQuads: ranking(retry, quads),
    frozen: ranking(retry, (i) => [JSON.stringify(oldCell(i))]),
    input: ranking(retry, (i) => [target(cases[i]), target(cases[i]) + '/' + cases[i].gap]),
    local: ranking(retry, (i) => [keys[i], keys[i] + '/' + cases[i].gap]),
  };
  const plans = Array.from({ length: rounds }, (_, j) => {
    const order = shuffle(ids, 732911 + 104729 * j);
    const focus = order.filter((i) => cases[i].query === 'retry');
    const plan = { random: order.slice(0, budget), retryRandom: focus.slice(0, budget) };
    for (const [k, f] of Object.entries(all)) plan[k] = f(order);
    for (const [k, f] of Object.entries(focused)) plan[k] = f(focus);
    return plan;
  });
  return { rules, keys, plans };
}

// Each call receives feedback only after paying for the selected trace.
// When a retry differs, explore the same local key in untried intervening contexts.
export function choose(plan, keys, hybrid, read) {
  const seen = new Set(),
    contexts = new Set(),
    changed = new Set();
  for (let j = 0; j < budget; j++) {
    let i;
    if (hybrid && j % 2) i = plan.quads.find((k) => !seen.has(k));
    else {
      i = plan.local.find(
        (k) => !seen.has(k) && changed.has(keys[k]) && !contexts.has(keys[k] + '/' + cases[k].gap),
      );
      i ??= plan.local.find((k) => !seen.has(k));
    }
    if (i === undefined || seen.has(i)) throw Error('bad schedule');
    seen.add(i);
    if (cases[i].query === 'retry') contexts.add(keys[i] + '/' + cases[i].gap);
    if (read(i)) changed.add(keys[i]);
  }
  return [...seen];
}

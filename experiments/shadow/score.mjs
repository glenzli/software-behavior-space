import assert from 'node:assert/strict';
import { ids, cases, target } from './cases.mjs';
import { choose, cuts, rounds } from './policies.mjs';
import { pairs, pickPairs } from './pairs.mjs';

const context = (i) => target(cases[i]) + '/' + cases[i].gap;
const pairKey = (c) => JSON.stringify([c.slot, c.outcomes[1 - c.slot], c.from, c.to, c.gap]);
export function score(old, current, frozen) {
  const claim = (i) => old[i].accepted !== current[i].accepted;
  const offer = (i) => old[i].before.listed !== current[i].before.listed;
  const changed = ids.filter(claim);
  const contexts = [...new Set(changed.map(context))].sort();
  const siblings = new Map();
  for (const i of ids) {
    const c = cases[i];
    if (c.query !== 'retry' || !['soft', 'hard'].includes(target(c))) continue;
    const key = pairKey(c);
    if (!siblings.has(key)) siblings.set(key, {});
    siblings.get(key)[target(c)] = i;
  }
  const witnesses = [...siblings.values()].filter(
    ({ soft, hard }) =>
      old[soft].accepted === old[hard].accepted && current[soft].accepted !== current[hard].accepted,
  );
  const groups = pairs(old);
  const stats = {},
    orders = [];
  for (const [seed, plan] of frozen.plans.entries()) {
    const suites = {
      ...plan,
      feedback: choose(plan, frozen.keys, false, claim),
      hybrid: choose(plan, frozen.keys, true, claim),
      paired: pickPairs(groups, 732911 + 104729 * seed, cuts.at(-1)),
    };
    orders.push(suites);
    for (const [method, order] of Object.entries(suites)) {
      assert.equal(order.length, cuts.at(-1));
      assert.equal(new Set(order).size, order.length);
      assert(order.every((i) => ids[i] === i));
      const counts = (stats[method] ??= {});
      for (const n of cuts) {
        const set = new Set(order.slice(0, n));
        const seen = new Set([...set].filter(claim).map(context));
        const row = (counts[n] ??= { any: 0, admission: 0, allContexts: 0, pair: 0 });
        row.any += Number([...set].some((i) => claim(i) || offer(i)));
        row.admission += Number(seen.size > 0);
        row.allContexts += Number(contexts.length > 0 && seen.size === contexts.length);
        row.pair += Number(witnesses.some(({ soft, hard }) => set.has(soft) && set.has(hard)));
      }
    }
  }
  assert.equal(orders.length, rounds);
  const changes = ids.filter((i) => JSON.stringify(old[i]) !== JSON.stringify(current[i]));
  return {
    orders,
    summary: {
      totalChanged: changes.length,
      admission: changed.length,
      offerOnRetry: ids.filter((i) => cases[i].query === 'retry' && offer(i)).length,
      contexts,
      controlledPairs: witnesses.length,
      example:
        witnesses.find(({ soft }) => cases[soft].from !== cases[soft].to && cases[soft].gap === 'cancel') ??
        null,
      pairCounts: Object.fromEntries([...groups].map(([k, v]) => [k, v.length])),
      rounds,
      cuts,
      stats,
    },
  };
}

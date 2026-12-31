import assert from 'node:assert/strict';
import { full } from '../model.mjs';
import { budgets } from './suites.mjs';

// A control changes the observed result at the first satisfying prefix only.
// Enumerate supports without consulting any chosen path or learned feature.
export function catalog(g, masks, oldCount) {
  const symbols = Object.keys(g.model.rules);
  const raw = new Map(),
    prefixes = [],
    active = new Set(),
    old = Array.from({ length: oldCount }, () => []);
  function walk(node, path) {
    if (path.length === g.depth) return;
    const { dirty, redo } = full.state(node.state);
    const counts = {};
    for (const a of path) counts[a] = (counts[a] ?? 0) + 1;
    for (const [a, edge] of node.edges) {
      const p = [...path, a],
        index = prefixes.push(p.join(' ')) - 1;
      const mask = masks[prefixes[index]] ?? 0;
      old.forEach((v, i) => {
        if (mask & (1 << i)) v.push(index);
      });
      const fresh = [];
      function trigger(family, x, y) {
        const name = [family, a, Number(dirty), Number(redo), x, y].join('/');
        if (active.has(name)) return;
        if (!raw.has(name)) raw.set(name, []);
        raw.get(name).push(index);
        fresh.push(name);
        active.add(name);
      }
      for (const b of symbols)
        for (let t = 1; t <= Math.min(3, counts[b] ?? 0); t++) trigger('count', b, t);
      if (path.length >= 2) trigger('adjacent', path.at(-2), path.at(-1));
      walk(edge.to, p);
      fresh.forEach((name) => active.delete(name));
    }
  }
  walk(g.root, []);
  const prior = new Set(old.map((list) => list.join(',')));
  const classes = new Map();
  let excluded = 0;
  const reached = { count: 0, adjacent: 0 };
  for (const [name, indices] of raw) {
    const k = indices.join(',');
    reached[name.split('/')[0]]++;
    if (prior.has(k)) {
      excluded++;
      continue;
    }
    if (!classes.has(k)) classes.set(k, { indices, names: [] });
    classes.get(k).names.push(name);
  }
  const lookup = new Map();
  const cases = [...classes.values()].map(({ names, indices }, i) => {
    const kinds = new Set(names.map((n) => n.split('/')[0]));
    for (const id of indices) {
      const p = prefixes[id];
      if (!lookup.has(p)) lookup.set(p, []);
      lookup.get(p).push(i);
    }
    return {
      family: kinds.size > 1 ? 'both' : [...kinds][0],
      names,
      support: indices.length,
      first: prefixes[indices[0]],
    };
  });
  const hits = (path) => {
    const set = new Set();
    for (let j = 1; j <= path.length; j++)
      for (const i of lookup.get(path.slice(0, j).join(' ')) ?? []) set.add(i);
    return [...set];
  };
  return {
    cases,
    hits,
    stats: {
      prefixes: prefixes.length,
      possible: { count: symbols.length ** 2 * 4 * 3, adjacent: symbols.length ** 3 * 4 },
      reached,
      excluded,
      distinct: cases.length,
    },
  };
}

const count = (cases, set) => {
  const v = { total: 0, count: 0, adjacent: 0, both: 0 };
  for (const i of set) {
    v.total++;
    v[cases[i].family]++;
  }
  return v;
};

function stats(rows) {
  return Object.fromEntries(
    Object.keys(rows[0]).map((k) => {
      const values = rows.map((r) => r[k]);
      return [
        k,
        {
          min: Math.min(...values),
          max: Math.max(...values),
          mean: values.reduce((a, b) => a + b, 0) / values.length,
        },
      ];
    }),
  );
}

export function scoreCatalog(g, tree, triples, suites, selection, catalog) {
  const { cases, hits } = catalog;
  const tally = (set) => count(cases, set);
  const all = new Set(cases.keys());
  const base = new Set(triples.flatMap(hits));
  const index = tree.map(hits);
  assert.deepEqual(new Set(index.flat()), all);
  const strategies = {};
  for (const [key, paths] of Object.entries(suites)) strategies[key] = tally(new Set(paths.flatMap(hits)));
  const results = {};
  for (const budget of budgets) {
    const n = budget / g.depth;
    function score(ids) {
      const sample = ids.slice(0, n);
      assert.equal(new Set(sample).size, n);
      assert.ok(sample.every((i) => index[i]));
      return new Set([...base, ...sample.flatMap((i) => index[i])]);
    }
    const random = selection.random.map(score).map(tally);
    const methods = {},
      sets = {};
    for (const [name, { runs }] of Object.entries(selection.methods)) {
      const [main, ...rest] = runs.map((r) => score(r.ids));
      sets[name] = { main, rest };
      const covered = runs[0].gains.slice(0, n);
      methods[name] = {
        canonical: tally(main),
        additional: tally(main.difference(base)),
        permuted: stats(rest.map(tally)),
        novelTokens: covered.reduce((a, b) => a + b, 0),
        zeroGain: covered.filter((v) => !v).length,
      };
    }
    const paired = {};
    for (const [name, { main, rest }] of Object.entries(sets))
      if (name !== 'learned') {
        const target = sets.learned.main;
        const deltas = sets.learned.rest.map((s, i) => s.size - rest[i].size);
        paired[name] = {
          won: tally(target.difference(main)),
          lost: tally(main.difference(target)),
          delta: deltas,
          mean: deltas.reduce((a, b) => a + b, 0) / deltas.length,
          wins: deltas.filter((d) => d > 0).length,
          ties: deltas.filter((d) => d === 0).length,
          losses: deltas.filter((d) => d < 0).length,
        };
      }
    const examples = {};
    for (const [which, against] of [
      ['learned', 'visible'],
      ['visible', 'learned'],
    ]) {
      const diff = sets[which].main.difference(sets[against].main);
      const paths = selection.methods[which].runs[0].ids.slice(0, n);
      examples[which] = [...diff].slice(0, 3).map((id) => {
        const path = tree[paths.find((i) => index[i].includes(id))];
        let size = 1;
        while (size <= path.length && !hits(path.slice(0, size)).includes(id)) size++;
        assert.ok(size <= path.length);
        return { id, path: path.slice(0, size), condition: cases[id].names[0] };
      });
    }
    results[budget] = {
      methods,
      paired,
      examples,
      random: stats(random),
      randomTotals: random.map((v) => v.total),
    };
  }
  return {
    stats: catalog.stats,
    total: tally(all),
    triples: tally(base),
    missed: tally(all.difference(base)),
    strategies,
    results,
  };
}

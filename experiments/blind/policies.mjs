import { train } from '../../src/versions/transfer.mjs';
import { indexCoverage, choosePaths, triplesIn } from '../../src/refinement/greedy.mjs';
import { shuffle } from '../../src/observation/selection.mjs';
import { specs, unpack, queries } from './cases.mjs';
import assert from 'node:assert/strict';

export const methods = ['sbs', 'triples', 'quads', 'cells', 'answers', 'random'];
export const rounds = 16;
export const cuts = [4, 8, 16, 32, 64];
export function fit(module, paths, archive) {
  const seen = new Map();
  for (const [i, p] of paths.entries()) {
    for (const { q, features, after } of unpack(module, p, archive[i])) {
      const key = JSON.stringify([q, features]);
      if (seen.has(key)) assert.deepEqual(after, seen.get(key).after);
      else seen.set(key, { q, path: [q], features, after });
    }
  }
  const rows = Array.from(seen.values(), (r, k) => ({ ...r, k }));
  const { rules, decisions } = train(
    rows,
    rows.map((r) => r.after),
    queries(module),
  );
  assert.ok(Object.values(decisions).every((d) => d === 'trained'));
  return rules;
}
export function quadsIn(p) {
  const out = [];
  for (let l = 3; l < p.length; l++)
    for (let k = 2; k < l; k++)
      for (let j = 1; j < k; j++)
        for (let i = 0; i < j; i++) out.push(JSON.stringify([p[i], p[j], p[k], p[l]]));
  return out;
}

// Each feature of a minimum key has two observed cells with identical
// remaining coordinates and different answers. Pick the best supported
// such pair, without a ranking over categorical values or any new labels.
export function contrasts(module, paths, old, rules) {
  const counts = Object.fromEntries(Object.keys(rules).map((id) => [id, new Map()]));
  for (const [i, path] of paths.entries()) {
    for (const { q, features } of unpack(module, path, old[i]))
      for (const f of specs[module].fields) {
        const id = q + '.' + f,
          key = JSON.stringify(rules[id].features.map((k) => features[k]));
        counts[id].set(key, (counts[id].get(key) ?? 0) + 1);
      }
  }
  const selected = {};
  for (const [id, { features, entries }] of Object.entries(rules)) {
    const keep = (selected[id] = new Set());
    if (!features.length) keep.add('[]');
    for (let i = 0; i < features.length; i++) {
      const groups = new Map();
      let best = 0,
        pair;
      for (const [key, value] of Object.entries(entries)) {
        const rest = JSON.parse(key);
        rest.splice(i, 1);
        const tag = JSON.stringify(rest);
        if (!groups.has(tag)) groups.set(tag, []);
        for (const other of groups.get(tag)) {
          if (entries[other] === value) continue;
          const support = Math.min(counts[id].get(key), counts[id].get(other));
          if (support > best) {
            best = support;
            pair = [key, other];
          }
        }
        groups.get(tag).push(key);
      }
      assert.ok(pair, 'not a minimal key: ' + id);
      for (const k of pair) keep.add(k);
    }
  }
  return selected;
}

// Answers uses the old traces without learning preconditions.
export function obligations(module, steps, rules, method, selected) {
  const tokens = [];
  for (const { q, features, after } of steps)
    for (const f of specs[module].fields) {
      const id = q + '.' + f,
        value = after[f],
        rule = rules[id];
      if (method === 'answers') {
        tokens.push(JSON.stringify([id, value]));
        continue;
      }
      const key = JSON.stringify(rule.features.map((n) => features[n]));
      assert.equal(rule.entries[key], value);
      if (method === 'cells' || selected[id].has(key)) tokens.push(id + key);
    }
  return tokens;
}

// Delete redundant paths in reverse order for every covering policy.
export function minimize(index, order) {
  const { ids } = choosePaths(index, order, order.length, { stopAtZero: true });
  const counts = new Uint32Array(index.owners.length);
  for (const i of ids) for (const t of index.items[i]) counts[t]++;
  const keep = [];
  for (const i of ids.reverse()) {
    if (index.items[i].some((t) => counts[t] === 1)) keep.push(i);
    else for (const t of index.items[i]) counts[t]--;
  }
  assert.ok(counts.every((n) => n > 0));
  return keep.reverse();
}
export function schedule(module, paths, old, rules, repeat = rounds) {
  const ids = paths.map((_, i) => i);
  const orders = Array.from({ length: repeat }, (_, i) => shuffle(ids, 31091 + 7919 * i));
  const plans = orders.map(() => ({})),
    sizes = {},
    ms = {};
  for (const method of methods) {
    const t = performance.now();
    const selected = method === 'sbs' ? contrasts(module, paths, old, rules) : null;
    if (method === 'random') {
      for (const [i, order] of orders.entries()) plans[i][method] = order.slice(0, plans[i].sbs.length);
    } else {
      const tokens =
        method === 'triples'
          ? (i) => triplesIn(paths[i])
          : method === 'quads'
            ? (i) => quadsIn(paths[i])
            : (i) => obligations(module, unpack(module, paths[i], old[i]), rules, method, selected);
      const index = indexCoverage(ids, [], tokens);
      sizes[method] = index.owners.length;
      for (const [i, order] of orders.entries()) {
        plans[i][method] = minimize(index, order);
        if (!i) ms[method] = performance.now() - t;
      }
    }
  }
  return { plans, sizes, ms };
}

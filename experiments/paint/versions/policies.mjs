import assert from 'node:assert/strict';
import { allPaths } from '../../../src/quotient.mjs';
import { orderedCover } from '../../../src/sequences.mjs';
import { indexCoverage, choosePaths } from '../../../src/refinement/greedy.mjs';
import { train, output } from '../../../src/versions/transfer.mjs';
import { fields, scope, queriesFor } from './queries.mjs';
import { key, maximal } from './schedule.mjs';

export const methods = ['triples', 'quads', 'packed3', 'packed4', 'pairs', 'cold', 'carry', 'incremental'];
export const cost = (paths) => ({
  paths: paths.length,
  actions: paths.reduce((n, p) => n + p.length, 0),
  extraEdits: paths.filter((p) => p.at(-1) === 'race').length,
});

function subsequences(k) {
  return (path) => {
    const out = [];
    function walk(start, remaining, prefix) {
      if (!remaining) {
        out.push(prefix);
        return;
      }
      for (let i = start; i <= path.length - remaining; i++)
        walk(i + 1, remaining - 1, prefix + ' ' + path[i]);
    }
    walk(0, k, '');
    return out;
  };
}

// Compare the original tuple generator and a compact covering suite.
// Every feasible tuple has a maximal legal extension, including short terminals.
export function orderedSuites(graph) {
  const pool = allPaths(graph).sort((a, b) => a.length - b.length);
  const out = {};
  for (const k of [3, 4]) {
    const standard = orderedCover(graph, k);
    const tokens = subsequences(k);
    const idx = indexCoverage(pool, [], tokens);
    assert.equal(idx.owners.length, standard.feasible);
    const { ids, gains } = choosePaths(
      idx,
      pool.map((_, i) => i),
      pool.length,
      { stopAtZero: true },
    );
    assert.equal(
      gains.reduce((n, g) => n + g, 0),
      standard.feasible,
    );
    out[k === 3 ? 'triples' : 'quads'] = { paths: standard.added, tuples: standard.feasible };
    out['packed' + k] = { paths: ids.map((i) => pool[i]), tuples: standard.feasible };
  }
  return out;
}

// Input-side compression only. No target outputs can be consulted at this point.
export function prepare(rows) {
  const index = new Map(rows.map((r) => [r.k, r]));
  const signatures = new Map();
  for (const r of rows) {
    const k = r.q + '|' + JSON.stringify(r.features);
    if (!signatures.has(k)) signatures.set(k, r);
  }
  const representatives = [...signatures.values()];
  const pairs = (r) => {
    const entries = Object.entries(r.features).map(([n, v]) => n + '=' + v);
    const result = [];
    for (let i = 0; i < entries.length; i++)
      for (let j = 0; j < i; j++) result.push(r.q + '/' + entries[j] + '/' + entries[i]);
    return result;
  };
  const interactions = new Map(representatives.map((r) => [r.k, pairs(r)]));
  const inventory = new Set([...interactions.values()].flat());
  const pairPlan = (prior = new Set()) => {
    const tokens = (r) => interactions.get(r.k).filter((t) => !prior.has(t));
    const idx = indexCoverage(representatives, [], tokens);
    const { ids } = choosePaths(
      idx,
      representatives.map((_, i) => i),
      representatives.length,
      { stopAtZero: true },
    );
    return maximal(ids.map((i) => representatives[i].path));
  };
  return { index, representatives, inventory, pairPlan };
}

// One shortest legal path per old answer cell, coalescing shared prefixes.
function representativesFor(rules, rows) {
  const selected = [],
    seen = new Set();
  for (const r of rows)
    for (const f of fields[r.q]) {
      const name = scope(r.q, f),
        rule = rules[name];
      if (!rule) continue;
      const k = JSON.stringify(rule.features.map((n) => r.features[n]));
      if (!Object.hasOwn(rule.entries, k) || seen.has(name + k)) continue;
      seen.add(name + k);
      selected.push(r.path);
    }
  return maximal(selected);
}

function affected(rules, data, observed) {
  const sites = new Set();
  for (const r of data)
    for (const f of fields[r.q]) {
      const prediction = output(rules[scope(r.q, f)], r.features);
      if (!prediction.known || prediction.value !== observed[r.k][f]) sites.add(r.q);
    }
  return sites;
}

export function runPolicy(method, prepared, ordered, previous, rules, read) {
  const { index, representatives, pairPlan } = prepared;
  const reuse = method === 'incremental' || method === 'carry';
  let initial;
  if (ordered[method]) initial = ordered[method].paths;
  else if (method === 'pairs') initial = pairPlan();
  else if (!reuse || !rules) initial = maximal(representatives.map((r) => r.path));
  else
    initial = maximal([
      ...representativesFor(rules, representatives),
      ...(method === 'incremental' ? pairPlan(previous.inventory) : []),
    ]);
  // The read callback only discloses answers for a paid-for suite. If a site is
  // contradicted, query the other input signatures there, retaining sunk cost.
  const seen = queriesFor(initial, index);
  const exposed = read(seen);
  const impacted = reuse && rules ? affected(rules, seen, exposed) : new Set();
  const extra =
    method === 'incremental'
      ? maximal(
          representatives
            .filter((r) => impacted.has(r.q) && !Object.hasOwn(exposed, r.k))
            .map((r) => r.path),
        )
      : [];
  const paths = [...initial, ...extra];
  const data = queriesFor(paths, index);
  const labels = { ...exposed, ...read(queriesFor(extra, index)) };
  const fit = train(data, labels, fields, reuse ? rules : null);
  const planned = cost(paths);
  return {
    fit,
    paths,
    seen: data,
    summary: {
      ...planned,
      queries: data.length,
      first: cost(initial),
      extra: cost(extra),
      impacted: [...impacted],
      tuples: ordered[method]?.tuples ?? null,
    },
  };
}

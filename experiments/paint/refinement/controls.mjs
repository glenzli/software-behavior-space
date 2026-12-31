import assert from 'node:assert/strict';
import { explore, follow } from '../../../src/graph.mjs';
import { plan, signatures } from '../../../src/quotient.mjs';
import { counters, counted } from '../../../src/refinement/features.mjs';
import { learn, partition, predict } from '../../../src/refinement/learn.mjs';
import { product } from '../../../src/refinement/product.mjs';
import { actions } from '../model-report.mjs';
import { full } from '../model.mjs';

const key = (p) => p.join(' ');
const word = (s) => s.split(' ');
const vocabulary = (g) => counters(Object.keys(g.model.rules), 3);

// The driver alone knows which implementation is being tested. Log a binary
// divergence per step until the first difference. No injection metadata is used.
export async function trainTraces(g, triples, run) {
  const labels = new Map(),
    logs = [];
  async function query(path) {
    const { mismatch, log } = await run(path);
    const end = mismatch?.path ?? path;
    assert.equal(log.length, end.length);
    for (let i = 1; i <= end.length; i++) {
      const k = key(end.slice(0, i)),
        value = !!mismatch && i === end.length;
      if (labels.has(k)) assert.equal(labels.get(k), value);
      labels.set(k, value);
    }
    logs.push({ path: key(path), first: mismatch ? key(end) : null });
  }
  for (const path of triples) await query(path);
  for (const [s, failed] of [...labels])
    if (failed) {
      const p = word(s),
        ref = [...follow(g.root, p.slice(0, -1)).path, p.at(-1)];
      if (!labels.has(key(ref))) await query(ref);
    }
  return logs;
}

function fromLogs(logs) {
  const labels = new Map();
  for (const { path, first } of logs) {
    const end = word(first ?? path);
    assert.deepEqual(word(path).slice(0, end.length), end);
    for (let i = 1; i <= end.length; i++) {
      const k = key(end.slice(0, i)),
        v = !!first && i === end.length;
      if (labels.has(k)) assert.equal(labels.get(k), v);
      labels.set(k, v);
    }
  }
  return labels;
}

function row(g, vocab, path, value) {
  const history = path.slice(0, -1);
  return { path, state: follow(g.root, history).state, value, features: counted(history, vocab) };
}

export function infer(g, triples, batches) {
  const vocab = vocabulary(g),
    names = vocab.map((c) => c.name);
  const sites = {},
    used = new Map();
  const groups = batches.map((logs, i) => {
    assert.deepEqual(
      logs.slice(0, triples.length).map((q) => q.path),
      triples.map(key),
    );
    const base = fromLogs(logs.slice(0, triples.length)),
      all = fromLogs(logs);
    const extra = logs.slice(triples.length);
    const rows = [...all].map(([k, v]) => row(g, vocab, word(k), v));
    const executed = (items) => actions(items.map((q) => word(q.first ?? q.path)));
    const costs = {
      executed: executed(logs),
      extra: extra.length,
      extraActions: actions(extra.map((q) => word(q.path))),
      extraExecuted: executed(extra),
      observed: all.size,
      divergent: rows.filter((r) => r.value).length,
    };
    const fits = {};
    for (const a of new Set(rows.filter((r) => r.value).map((r) => r.path.at(-1)))) {
      const data = rows.filter((r) => r.path.at(-1) === a);
      const first = learn(
        data.filter((r) => base.has(key(r.path))),
        names,
      );
      const fit = learn(data, names);
      fits[a] = { first, fit, before: partition(data, []), after: partition(data, fit.selected) };
      if (!fit.unresolved && fit.selected.length) {
        const set = used.get(a) ?? new Set();
        fit.selected.forEach((n) => set.add(n));
        used.set(a, set);
      }
    }
    sites[i] = { costs, fits };
    return { all, rows };
  });
  const guards = Object.fromEntries([...used].map(([a, set]) => [a, vocab.filter((c) => set.has(c.name))]));
  return { sites, groups, guards };
}

export function repair(g, guards) {
  const extended = product(g.model, full, guards);
  const graph = explore(extended.model, g.depth);
  const result = plan(graph, extended.observation);
  return {
    graph,
    observation: extended.observation,
    paths: result.paths,
    summary: {
      caps: extended.caps,
      states: graph.nodes.length,
      edges: graph.edges,
      expanded: result.expanded,
      paths: result.paths.length,
      actions: actions(result.paths),
    },
  };
}

export function contrasts(sites, prior) {
  const observed = new Set(prior.flatMap((p) => p.map((_, i) => key(p.slice(0, i + 1)))));
  const pairs = Object.values(sites).flatMap((s) =>
    Object.values(s.fits).flatMap((q) => (q.fit.steps.length ? [q.fit.steps[0].pair] : [])),
  );
  const paths = new Map(pairs.flat().map((r) => [key(r.path), r.path]));
  return {
    pairs,
    paths: [...paths.values()],
    supplement: [...paths.values()].filter((p) => !observed.has(key(p))),
  };
}

export function hitTable(suites, masks, names) {
  return Object.fromEntries(
    Object.entries(suites).map(([method, paths]) => {
      const hits = {};
      for (const path of paths)
        for (let i = 1; i <= path.length; i++) {
          const p = path.slice(0, i),
            mask = masks[key(p)] ?? 0;
          if (mask)
            names.forEach((n, j) => {
              if (mask & (1 << j)) hits[n] ??= p;
            });
        }
      return [
        method,
        { paths: paths.length, actions: actions(paths), hits, total: Object.keys(hits).length },
      ];
    }),
  );
}

// A path after an earlier failure has no valid observation. Traverse the prefix
// tree until the first discrepancy, exactly once per distinct query.
export function audit(g, inferred, masks, names, repaired) {
  const vocab = vocabulary(g);
  const summary = {};
  function project(graph, observation) {
    const id = signatures(graph, observation);
    return (r) => ({ ...r, state: id(follow(graph.root, r.path.slice(0, -1)), 1) });
  }
  const before = project(g, full),
    after = project(repaired.graph, repaired.observation);
  for (const [i, { all, rows }] of inferred.groups.entries()) {
    const { fits } = inferred.sites[i];
    const test = Object.fromEntries(Object.keys(fits).map((a) => [a, []]));
    let n = 0,
      checked = 0,
      positive = 0;
    function visit(node, path) {
      if (path.length === g.depth) return;
      for (const [a, e] of node.edges) {
        const p = [...path, a],
          k = key(p);
        const v = !!(masks[k] & (1 << i));
        n++;
        if (all.has(k)) {
          assert.equal(v, all.get(k), k);
          checked++;
        } else {
          if (v) positive++;
          if (test[a]) test[a].push(row(g, vocab, p, v));
        }
        if (!v) visit(e.to, p);
      }
    }
    visit(g.root, []);
    assert.equal(checked, all.size);
    const results = {};
    for (const [a, config] of Object.entries(fits)) {
      const holdout = test[a],
        train = rows.filter((r) => r.path.at(-1) === a),
        selected = config.fit.selected;
      results[a] = {
        positive: holdout.filter((r) => r.value).length,
        before: partition(holdout, []),
        after: partition(holdout, selected),
        quotientBefore: partition(holdout.map(before), []),
        quotientAfter: partition(holdout.map(after), []),
        allBefore: partition([...train, ...holdout], []),
        allAfter: partition([...train, ...holdout], selected),
        known: predict(train, holdout, selected),
      };
    }
    summary[names[i]] = { total: n, heldOut: n - checked, heldOutPositive: positive, results };
  }
  return summary;
}

import assert from 'node:assert/strict';
import { output, certify } from '../../../src/versions/transfer.mjs';
import { fields, kind, scope } from './queries.mjs';

const zero = () => ({ n: 0, wrong: 0, unknown: 0 });
const categories = () => ({ product: zero(), protocol: zero() });
const empty = () => ({
  rules: 0,
  retained: 0,
  conditional: 0,
  conditionalKept: 0,
  cells: 0,
  unchanged: 0,
  changed: 0,
  absent: 0,
  ...zero(),
});

export function auditRules(rows, log, old) {
  const checks = certify(rows, log, fields, old);
  const totals = { product: empty(), protocol: empty() };
  for (const [name, c] of Object.entries(checks)) {
    const t = totals[kind(name.split('.')[1])];
    t.rules++;
    t.retained += Number(c.valid);
    t.conditional += Number(old[name].features.length > 0);
    t.conditionalKept += Number(c.valid && old[name].features.length > 0);
    t.cells += c.priorCells;
    t.unchanged += c.reusedCells;
    t.changed += c.changedCells;
    t.absent += c.absentCells;
    for (const k of ['n', 'unknown', 'wrong']) t[k] += c[k];
  }
  return { checks, totals };
}

// Build the reference only after all policies have selected paths. Count changes
// on shared paths by exact replay, and failed extensions of the previously
// learned function separately. An unsupported combination is not a contradiction.
export function changes(rows, log, previous) {
  const events = {},
    hits = new Map(),
    domains = { common: 0, extension: 0, removed: 0 };
  const keys = new Set(rows.map((r) => r.k));
  for (const k of Object.keys(previous.log)) if (!keys.has(k)) domains.removed++;
  const coverage = { common: categories(), extension: categories() };
  let firstAdded = null;
  for (const r of rows) {
    const prior = previous.log[r.k];
    const group = prior ? 'common' : 'extension';
    if (!prior) firstAdded ??= r.k;
    domains[group]++;
    for (const f of fields[r.q]) {
      const name = scope(r.q, f),
        category = kind(f),
        actual = log[r.k][f];
      const predicted = output(previous.rules[name], r.features);
      const bucket = coverage[group][category];
      bucket.n++;
      if (prior) {
        assert.ok(predicted.known);
        assert.equal(prior[f], predicted.value);
      }
      if (!predicted.known) {
        bucket.unknown++;
        continue;
      }
      if (actual === predicted.value) continue;
      bucket.wrong++;
      const id = group + '/' + name;
      const event = (events[id] ??= {
        group,
        category,
        name,
        support: 0,
        train: 0,
        test: 0,
        witness: { path: r.k, old: predicted.value, current: actual },
      });
      event.support++;
      event[r.path.length === 8 ? 'test' : 'train']++;
      if (!hits.has(r.k)) hits.set(r.k, []);
      hits.get(r.k).push({ id, name, expected: predicted.value });
    }
  }
  return { events, hits, domains, coverage, firstAdded };
}

export function detect(selected, diff, old, log) {
  const reached = new Set(),
    alarm = new Set(),
    falseAlarms = new Set(),
    direct = new Set();
  const witnesses = {};
  for (const r of selected) {
    const row = diff.hits.get(r.k) ?? [];
    for (const change of row) {
      reached.add(change.id);
      if (old?.labels[r.k]) direct.add(change.id);
    }
    for (const f of fields[r.q]) {
      const name = scope(r.q, f);
      const prior = output(old?.rules[name], r.features);
      const actual = log[r.k][f];
      if (!prior.known || prior.value === actual) continue;
      const hit = row.find((e) => e.name === name && e.expected === prior.value);
      if (!hit) falseAlarms.add(name);
      else {
        alarm.add(hit.id);
        if (!witnesses[hit.id] || r.path.length < witnesses[hit.id].length) witnesses[hit.id] = r.path;
      }
    }
  }
  return {
    reached: [...reached].sort(),
    direct: [...direct].sort(),
    detected: [...alarm].sort(),
    falseAlarms: [...falseAlarms].sort(),
    witnesses,
  };
}

// A compressed histogram is used for scoring only, never as a sampling oracle.
export function histogram(rows, log) {
  const hist = new Map();
  for (const r of rows) {
    const key = JSON.stringify([r.q, r.features, log[r.k]]);
    if (!hist.has(key)) hist.set(key, { ...r, labels: log[r.k], n: 0 });
    hist.get(key).n++;
  }
  return [...hist.values()];
}

export function score(hist, rules) {
  const byKind = categories(),
    byField = {},
    example = {};
  let total = 0,
    miss = 0,
    productMiss = 0;
  for (const r of hist) {
    let bad = false,
      productBad = false;
    total += r.n;
    for (const f of fields[r.q]) {
      const name = scope(r.q, f);
      const a = byKind[kind(f)],
        b = (byField[name] ??= zero());
      const answer = output(rules[name], r.features);
      a.n += r.n;
      b.n += r.n;
      if (answer.known && answer.value === r.labels[f]) continue;
      const reason = answer.known ? 'wrong' : 'unknown';
      a[reason] += r.n;
      b[reason] += r.n;
      bad = true;
      if (kind(f) === 'product') productBad = true;
      example[name] ??= { path: r.k, expected: answer, actual: r.labels[f] };
    }
    if (bad) miss += r.n;
    if (productBad) productMiss += r.n;
  }
  return { total, miss, productMiss, byKind, byField, example };
}

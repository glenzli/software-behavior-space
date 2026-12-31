import { learn, partition } from '../refinement/learn.mjs';
import { compileTable, lookup } from '../refinement/table.mjs';

// Fit one observable at a time. Missing keys and contradictory bins stay unknown.
export function score(table, rows) {
  const out = { total: rows.length, correct: 0, wrong: 0, unknown: 0, first: null };
  for (const row of rows) {
    const answer =
      table && table.features.every((k) => Object.hasOwn(row.features, k))
        ? lookup(table, row.features)
        : { known: false };
    if (!answer.known) out.unknown++;
    else if (answer.value === row.value) out.correct++;
    else {
      out.wrong++;
      out.first ??= { path: row.path, expected: answer.value, actual: row.value };
    }
  }
  return out;
}
export function fit(train, test) {
  if (!train.length) throw Error('empty training set');
  const hist = new Map(),
    cols = new Map();
  for (const r of train) hist.set(r.value, (hist.get(r.value) ?? 0) + 1);
  const majority = [...hist].sort((a, b) => b[1] - a[1])[0][0];
  const baseline = score({ features: [], entries: { '[]': majority } }, test);
  for (const name of Object.keys(train[0].features).sort()) {
    const values = train.map((r) => r.features[name]);
    if (new Set(values).size < 2) continue;
    const key = JSON.stringify(values);
    if (!cols.has(key)) cols.set(key, []);
    cols.get(key).push(name);
  }
  const columns = [...cols.values()],
    names = columns.map((c) => c[0]);
  const result = learn(train, names);
  const table = result.unresolved ? null : compileTable(train, result.selected);
  const all = score(result.unresolved ? null : compileTable(train, names), test);
  return {
    samples: train.length,
    columns: names.length,
    labels: Object.fromEntries(hist),
    baseline,
    all,
    compact: score(table, test),
    table,
    unresolved: result.unresolved,
    alternatives: result.alternatives.length,
    aliases: columns.filter((c) => c.length > 1 && result.selected.includes(c[0])),
    steps: result.steps,
    groups: table ? Object.keys(table.entries).length : null,
    conflicts: partition(train, []).conflicts,
  };
}
export function totals(items) {
  return Object.fromEntries(
    ['baseline', 'all', 'compact'].map((method) => [
      method,
      Object.fromEntries(
        ['total', 'correct', 'wrong', 'unknown'].map((key) => [
          key,
          items.reduce((n, x) => n + x[method][key], 0),
        ]),
      ),
    ]),
  );
}

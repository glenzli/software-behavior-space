import { learn } from '../refinement/learn.mjs';
import { compileTable, lookup } from '../refinement/table.mjs';

// Freeze each answer separately. An update sees only selected target traces.
// Missing keys are never filled from unrelated rows or future versions.
export function train(rows, observed, fields, prior = null) {
  const rules = {};
  const decisions = {};
  const groups = Object.groupBy(rows, (r) => r.q);
  for (const [q, outputs] of Object.entries(fields)) {
    const data = groups[q] ?? [];
    for (const f of outputs) {
      const id = q + '.' + f;
      const old = prior?.[id];
      if (!data.length) {
        decisions[id] = 'untested';
        continue;
      }
      const labels = data.map(({ k, path, features }) => ({
        state: null,
        path,
        features,
        value: observed[k][f],
      }));
      if (
        old &&
        labels.every((r) => {
          const v = lookup(old, r.features);
          return v.known && v.value === r.value;
        })
      ) {
        rules[id] = old;
        decisions[id] = 'retained';
        continue;
      }
      const fit = learn(labels, Object.keys(labels[0].features));
      if (fit.unresolved) {
        decisions[id] = 'unresolved';
        continue;
      }
      rules[id] = compileTable(labels, fit.selected);
      decisions[id] = old ? 'refit' : 'trained';
    }
  }
  return { rules, decisions };
}

export function output(rule, features) {
  if (!rule) return { known: false };
  return lookup(rule, features);
}

// Compare an old rule on the entire new schedule. Count an old cell as
// transferable only if all its new observations agree, regardless of frequency.
export function certify(rows, observed, fields, rules) {
  const results = {};
  for (const [q, names] of Object.entries(fields)) {
    for (const f of names) {
      const id = q + '.' + f,
        rule = rules[id];
      if (!rule) throw new Error('not trained: ' + id);
      const seen = new Set(),
        broken = new Set();
      let n = 0,
        wrong = 0,
        unknown = 0,
        witness = null;
      for (const r of rows)
        if (r.q === q) {
          const k = JSON.stringify(rule.features.map((name) => r.features[name]));
          n++;
          if (!Object.hasOwn(rule.entries, k)) {
            unknown++;
            continue;
          }
          seen.add(k);
          if (rule.entries[k] !== observed[r.k][f]) {
            wrong++;
            broken.add(k);
            witness ??= { path: r.k, expected: rule.entries[k], actual: observed[r.k][f] };
          }
        }
      results[id] = {
        n,
        wrong,
        unknown,
        witness,
        valid: n > 0 && !wrong && !unknown,
        priorCells: Object.keys(rule.entries).length,
        reusedCells: seen.size - broken.size,
        changedCells: broken.size,
        absentCells: Object.keys(rule.entries).length - seen.size,
      };
    }
  }
  return results;
}

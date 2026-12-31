import { depth, specs } from './cases.mjs';
import { get } from './ledger.mjs';
import { methods } from './policies.mjs';

// Exploratory after opening the audit. An uninterrupted identical observed
// prefix is evidence about timing of a change, not about its root cause.
export function firstDifferences(module, paths, old, rows) {
  const { fields, actions, fixture } = specs[module],
    width = fields.length + fixture.length;
  return rows.map((row, k) => {
    for (let j = 0; j <= depth; j++) {
      const changed = fields.filter((_, i) => row[j * width + i] !== old[k][j * width + i]);
      if (changed.length) {
        const action = j === 0 ? 'init' : actions[paths[k][j - 1]];
        return { step: j, ids: changed.map((f) => action + '.' + f) };
      }
    }
    return { step: null, ids: [] };
  });
}
export function breakdown(study, targets) {
  const cache = new Map(),
    byTarget = [];
  for (const t of targets) {
    if (!cache.has(t.a.traces)) {
      const rows = get(study.dir, t.a.traces, t.a.traces);
      cache.set(t.a.traces, firstDifferences(t.module, study.frozen.paths, t.group.old, rows));
    }
    const first = cache.get(t.a.traces);
    const direct = [...new Set(first.flatMap((h) => h.ids))].sort();
    const downstream = t.a.summary.broken.filter((id) => !direct.includes(id));
    const samples = {};
    for (const method of methods) {
      const paths = t.group.plans[0][method];
      samples[method] = [...new Set(paths.flatMap((k) => first[k].ids))].sort();
    }
    byTarget.push({ i: t.i, direct, downstream, samples });
  }
  return byTarget;
}

// Low-cost comparator: on the same selected paths, label every changed
// action/output pair. This requires only the corresponding old snapshots.
// A real snapshot difference need not refute a local conditional rule.
export function snapshotLabels(study, targets) {
  const totals = {};
  for (const t of targets) {
    const rows = get(study.dir, t.a.traces, t.a.traces);
    const { fields, actions, fixture } = specs[t.module],
      width = fields.length + fixture.length;
    const byPath = rows.map((row, k) => {
      const tags = new Set();
      for (let j = 1; j <= depth; j++) {
        for (const [i, field] of fields.entries()) {
          const offset = j * width + i;
          if (row[offset] !== t.group.old[k][offset])
            tags.add(actions[study.frozen.paths[k][j - 1]] + '.' + field);
        }
      }
      return [...tags];
    });
    for (const method of methods) {
      const ids = t.group.plans[0][method];
      const tags = new Set(ids.flatMap((k) => byPath[k]));
      const w = t.p.tests[method].result.witnesses;
      const a = (totals[method] ??= { alerts: 0, labels: 0, alsoInvalid: 0, alsoReported: 0 });
      a.alerts += +(tags.size > 0);
      a.labels += tags.size;
      a.alsoInvalid += t.a.summary.broken.filter((id) => tags.has(id)).length;
      a.alsoReported += Object.keys(w).filter((id) => tags.has(id)).length;
    }
  }
  return totals;
}

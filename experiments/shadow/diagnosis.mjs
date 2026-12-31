import { ids, cases, target } from './cases.mjs';
import { project } from './model.mjs';
import { learn } from '../../src/refinement/learn.mjs';
import { compileTable, lookup, checkTable } from '../../src/refinement/table.mjs';

// Supplemental test after the main experiment. Choose the tie-breaker by
// disagreement between fitted models, using ONLY old prefix data for candidates.
export function breakTie(old, data) {
  const prior = project(old);
  const current = project(data);
  const retry = ids.filter((i) => cases[i].query === 'retry');
  const train = retry.filter(
    (i) =>
      cases[i].slot === 0 && cases[i].from === 80 && cases[i].to === 92 && cases[i].outcomes[1] === 'ok',
  );
  const record = (i) => ({ ...current.inputs[i], state: null, value: current.outputs[i].admit });
  const names = Object.keys(prior.inputs[0].features);
  const start = train.map(record);
  const fits = learn(start, names).alternatives.map((fields) => compileTable(start, fields));
  const pool = retry.filter((i) => !train.includes(i));
  const predictions = (i) => fits.map((table) => lookup(table, prior.inputs[i].features));
  const split = pool.find((i) => {
    const p = predictions(i);
    return p.every((r) => r.known) && new Set(p.map((r) => r.value)).size > 1;
  });
  if (split === undefined) return { ambiguous: fits.length > 1 };
  const revised = [...start, record(split)];
  const final = learn(revised, names);
  if (final.unresolved) return { unresolved: true };
  const table = compileTable(revised, final.selected);
  return {
    split,
    expected: predictions(split).map((r) => r.value),
    observed: data[split].accepted,
    alternatives: final.alternatives,
    audit: checkTable(table, pool.filter((i) => i !== split).map(record)),
  };
}

// Same adaptive follow-up for a domain-aware input rule and tuple baselines.
// Changes the order after the first changed admission; no extra labels.
export function followUp(order, read, budget) {
  const seen = new Set(),
    queried = new Set(),
    changed = new Set();
  while (seen.size < budget) {
    const i =
      order.find(
        (k) =>
          !seen.has(k) &&
          changed.has(target(cases[k])) &&
          !queried.has(target(cases[k]) + '/' + cases[k].gap),
      ) ?? order.find((k) => !seen.has(k));
    if (i === undefined) throw Error('incomplete plan');
    seen.add(i);
    queried.add(target(cases[i]) + '/' + cases[i].gap);
    if (read(i)) changed.add(target(cases[i]));
  }
  return [...seen];
}

export function ablations(old, data, frozen) {
  const stats = {};
  const different = (i) => old[i].accepted !== data[i].accepted;
  const context = (i) => target(cases[i]) + '/' + cases[i].gap;
  const all = new Set(ids.filter(different).map(context));
  for (const plan of frozen.plans) {
    for (const method of ['input', 'retryTriples', 'retryQuads']) {
      const row = (stats[method] ??= {});
      // Expand each old ordering with the remaining retry IDs so all contexts can be followed.
      const full = [...new Set([...plan[method], ...ids.filter((i) => cases[i].query === 'retry')])];
      const ranking = followUp(full, different, 16);
      for (const n of [4, 6, 8, 12, 16]) {
        const hits = new Set(ranking.slice(0, n).filter(different).map(context));
        row[n] = (row[n] ?? 0) + Number(all.size > 0 && hits.size === all.size);
      }
    }
  }
  return stats;
}

// Strong domain-aware control: an engineer already knows the worker failure flag.
// Reuse a previously paid twin, or spend one additional call after the first observed change.
export function manualContrast(old, data, frozen) {
  const lookup = new Map(cases.map((c, i) => [JSON.stringify(c), i]));
  const totals = {};
  for (const plan of frozen.plans)
    for (const method of ['triples', 'quads', 'retryTriples', 'retryQuads', 'input', 'local']) {
      const paid = new Set();
      totals[method] ??= 0;
      for (const i of plan[method]) {
        if (paid.size >= 8) break;
        paid.add(i);
        if (data[i].accepted === old[i].accepted) continue;
        const c = cases[i];
        if (!['soft', 'hard'].includes(target(c))) continue;
        const twin = lookup.get(
          JSON.stringify({
            ...c,
            outcomes: c.outcomes.with(c.slot, target(c) === 'soft' ? 'hard' : 'soft'),
          }),
        );
        if (!paid.has(twin) && paid.size >= 8) break;
        paid.add(twin);
        if (data[i].accepted !== data[twin].accepted) {
          totals[method]++;
          break;
        }
      }
    }
  return totals;
}

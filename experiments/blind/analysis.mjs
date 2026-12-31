import { rounds, methods } from './policies.mjs';
import { totals, cohorts, contrast } from './study.mjs';
import { choosePaths, indexCoverage } from '../../src/refinement/greedy.mjs';

// Offline sensitivity only. Each order is already sealed. No new observations
// are credited to online reports. Never top up a finished coverage suite.
export function rescore(rows, method, round, matched = false) {
  let paths = 0,
    hit = 0,
    alerted = 0,
    complete = 0;
  for (const t of rows) {
    const plan = t.group.plans[round];
    const ids = matched ? plan[method].slice(0, plan.sbs.length) : plan[method];
    const found = new Set(ids.flatMap((k) => t.hits[k]));
    paths += ids.length;
    hit += found.size;
    alerted += +(found.size > 0);
    complete += +(found.size > 0 && found.size === t.a.summary.broken.length);
  }
  return { paths, hit, alerted, complete };
}
export function sensitivity(rows) {
  const result = {};
  for (const method of methods) {
    const stats = {};
    for (const matched of [false, true]) {
      const orders = Array.from({ length: rounds }, (_, i) => rescore(rows, method, i, matched));
      const distribution = (key) => {
        const values = orders.map((o) => o[key]);
        return {
          min: Math.min(...values),
          mean: values.reduce((a, b) => a + b, 0) / rounds,
          max: Math.max(...values),
        };
      };
      stats[matched ? 'matched' : 'full'] = {
        primary: orders[0],
        paths: distribution('paths'),
        hit: distribution('hit'),
        alerts: distribution('alerted'),
      };
    }
    result[method] = stats;
  }
  return result;
}
export function followup(rows, base = 'sbs', extra = 'triples') {
  let paths = 0,
    hit = 0,
    expanded = 0,
    alerts = 0;
  for (const t of rows) {
    const plan = t.group.plans[0],
      r = t.p.tests[base].result;
    const more = !!(r.unknown || r.wrong);
    const ids = new Set([...plan[base], ...(more ? plan[extra] : [])]);
    const found = new Set([...ids].flatMap((k) => t.hits[k]));
    paths += ids.size;
    hit += found.size;
    expanded += +more;
    alerts += +(found.size > 0);
  }
  return { paths, hit, expanded, alerts };
}

// Additional review workload proxy, using the same greedy packing rule
// on the intersection of two methods' findings. No missed rule saves work.
export function bundle(t, method, shared) {
  const wanted = new Set(shared);
  if (!wanted.size) return [];
  const paths = t.group.plans[0][method];
  const index = indexCoverage(paths, [], (k) => t.hits[k].filter((id) => wanted.has(id)));
  if (index.owners.length !== wanted.size) throw Error('unwitnessed item');
  const order = paths.map((_, i) => i);
  return choosePaths(index, order, order.length, { stopAtZero: true }).ids.map((i) => paths[i]);
}
export function workload(rows, method) {
  const diff = contrast(rows, method);
  let sbs = 0,
    other = 0;
  for (const t of rows) {
    const shared = diff.shared.filter(([i]) => i === t.i).map(([, id]) => id);
    sbs += bundle(t, 'sbs', shared).length;
    other += bundle(t, method, shared).length;
  }
  return {
    shared: diff.shared.length,
    onlySbs: diff.sbsOnly.length,
    onlyOther: diff.otherOnly.length,
    neither: diff.missed.length,
    sbsPaths: sbs,
    otherPaths: other,
  };
}
export function analysis(study) {
  const out = {};
  for (const [name, rows] of Object.entries(cohorts(study.cases))) {
    const result = (out[name] = totals(rows));
    if (['control', 'terminal'].includes(name)) continue;
    result.orders = sensitivity(rows);
    result.followup = followup(rows);
    result.paired = Object.fromEntries(
      ['triples', 'quads', 'answers', 'cells', 'random'].map((m) => [m, workload(rows, m)]),
    );
  }
  return out;
}

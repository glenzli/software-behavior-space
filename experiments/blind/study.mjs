import { join } from 'node:path';
import { here } from './native.mjs';
import { get, openFreeze } from './ledger.mjs';
import { methods } from './policies.mjs';

export const archive = join(here, 'evidence');
export function readStudy(dir, auditId) {
  const audit = get(dir, 'audit', auditId);
  const reports = get(dir, 'predictions', audit.prediction);
  const draw = get(dir, 'draw', reports.draw);
  const frozen = openFreeze(dir, draw.freezeId);
  const cases = draw.targets.map((t, i) => {
    const a = audit.audits[i],
      p = reports.predictions[i];
    const failure = p.failure ?? a.failure ?? (a.unstable.length ? { stage: 'inconsistent' } : null);
    return { ...t, i, p, a, failure, group: frozen.groups[t.module] };
  });
  return { dir, audit, reports, draw, frozen, cases };
}
export function cohorts(cases) {
  const valid = cases.filter((t) => !t.failure);
  const history = valid.filter((t) => t.kind === 'history').sort((a, b) => a.ordinal - b.ordinal);
  const seen = new Set();
  const distinct = history.filter((t) => {
    const tag = t.module + t.a.traces;
    if (seen.has(tag)) return false;
    seen.add(tag);
    return true;
  });
  return {
    history,
    distinct,
    filter: history.filter((t) => t.module === 'filter'),
    layout: history.filter((t) => t.module === 'layout'),
    mutation: valid.filter((t) => t.kind === 'mutation'),
    control: valid.filter((t) => t.kind === 'control'),
    terminal: valid.filter((t) => t.kind === 'terminal'),
  };
}
export const sum = (rows, fn) => rows.reduce((n, t) => n + fn(t), 0);
export function compare(t, method) {
  const { summary } = t.a,
    { result, ms, totalMs } = t.p.tests[method];
  const failed = new Set(summary.broken);
  const reported = Object.keys(result.witnesses);
  const miss = summary.broken.filter((id) => !reported.includes(id));
  const extra = reported.filter((id) => !failed.has(id));
  const paths = t.group.plans[0][method].length;
  return {
    paths,
    ms,
    totalMs,
    first: result.first ?? paths,
    hit: failed.size - miss.length,
    fp: extra.length,
    miss,
    extra,
    alerted: +!!reported.length,
    complete: +(failed.size > 0 && !miss.length && !extra.length),
    review: reported.length,
    badPaths: result.badPaths,
    rawPaths: result.rawPaths,
    rawAlerts: +!!result.rawPaths,
    cells: result.cells,
    unknown: result.unknown,
  };
}
export function totals(rows) {
  const scores = {};
  for (const method of methods) {
    const counts = rows.map((t) => compare(t, method));
    const keys = [
      'paths',
      'ms',
      'totalMs',
      'first',
      'hit',
      'fp',
      'alerted',
      'complete',
      'review',
      'badPaths',
      'rawPaths',
      'rawAlerts',
      'cells',
      'unknown',
    ];
    scores[method] = Object.fromEntries(keys.map((k) => [k, sum(counts, (x) => x[k])]));
  }
  return {
    n: rows.length,
    positive: sum(rows, (t) => +(t.a.summary.broken.length > 0)),
    failures: sum(rows, (t) => t.a.summary.broken.length),
    cells: sum(rows, (t) => t.a.summary.cells),
    unknown: sum(rows, (t) => t.a.summary.unknown),
    rawAlerts: sum(rows, (t) => +!!t.a.summary.rawPaths),
    buildMs: sum(rows, (t) => t.p.buildMs),
    auditMs: sum(rows, (t) => t.a.ms),
    scores,
  };
}
export function contrast(rows, method) {
  const shared = [],
    sbsOnly = [],
    otherOnly = [],
    missed = [];
  for (const t of rows) {
    const a = t.p.tests.sbs.result.witnesses,
      b = t.p.tests[method].result.witnesses;
    for (const id of t.a.summary.broken) {
      const to = a[id] ? (b[id] ? shared : sbsOnly) : b[id] ? otherOnly : missed;
      to.push([t.i, id]);
    }
  }
  return { shared, sbsOnly, otherOnly, missed };
}

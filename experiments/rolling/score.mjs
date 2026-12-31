import { main } from './run.mjs';
const sum = (xs, f) => xs.reduce((n, x) => n + f(x), 0);
const totals = (rows, names) => Object.fromEntries(names.map((k) => [k, sum(rows, (x) => x[k])]));
const length = (rows, name) => sum(rows, (x) => x[name].length);

export function score(ticks) {
  const rows = ticks.filter((x) => !x.failure && !x.gap);
  if (!rows.length) return null;
  const all = {
    n: rows.length,
    excluded: ticks.length - rows.length,
    changes: sum(rows, (x) => +x.different),
    edited: sum(rows, (x) => +!x.identical),
    events: sum(rows, (x) => x.actual.invalid.length),
    ...totals(
      rows.map((x) => x.actual),
      ['fresh', 'altered', 'newCells', 'retired'],
    ),
    methods: {},
  };
  for (const name of Object.keys(rows[0].methods)) {
    const tests = rows.map((r) => r.methods[name]);
    const cost = totals(tests, [
      'paths',
      'seed',
      'frontier',
      'recheck',
      'batches',
      'added',
      'altered',
      'retired',
      'freshCovered',
      'unknownSolved',
      'missingEdges',
      'wrongEdges',
      'unknownPaths',
      'wrongPaths',
      'failedRules',
    ]);
    const r = (all.methods[name] = {
      ...cost,
      hits: length(tests, 'hits'),
      missed: length(tests, 'missed'),
      extra: length(tests, 'stale'),
      skipped: sum(tests, (x) => +x.skip),
      alarms: sum(tests, (x) => +(x.hits.length + x.stale.length > 0)),
      cleanGraph: sum(tests, (x) => +!(x.wrongPaths + x.unknownPaths)),
      cleanRules: sum(tests, (x) => +!x.failedRules),
      touchedVersions: sum(rows, (x) => +(x.different && x.methods[name].hits.length > 0)),
      finalBadPaths: sum(
        rows.filter((x) => x.t === rows.at(-1).t),
        (x) => x.methods[name].wrongPaths + x.methods[name].unknownPaths,
      ),
    });
    if (main.includes(name)) Object.assign(r, totals(tests, ['nativeMs', 'snapshotMs', 'totalMs']));
    if (name !== 'sbs' && main.includes(name)) {
      r.rawChanged = sum(tests, (x) => +(x.raw > 0));
      r.simpleMs = r.nativeMs + r.snapshotMs;
    }
  }
  return all;
}

// Path counts, with only a single initial snapshot of the tuple suite.
// Report the last loss too: a positive prefix need not stay positive.
export function cumulative(frozen, ticks, method, gated) {
  const a = gated ? 'skip-sbs' : 'sbs',
    b = gated ? 'skip-' + method : method;
  let ours = frozen.paths.length * 2,
    other = sum(Object.values(frozen.groups), (g) => g.plan[method].length);
  let firstAhead = null,
    lastNotAhead = 0;
  const points = [];
  for (let t = 1; t < frozen.refs.length; t++) {
    const pair = ticks.filter((x) => x.t === t);
    if (pair.length !== 2 || pair.some((x) => x.failure || x.gap)) return null;
    ours += sum(pair, (x) => x.methods[a].paths);
    other += sum(pair, (x) => x.methods[b].paths);
    if (ours < other) firstAhead ??= t;
    else lastNotAhead = t;
    if ([1, 5, 10, 20, 25, 49, 50, 75, 100].includes(t)) points.push({ t, ours, other });
  }
  return {
    firstAhead,
    stayedAheadFrom: lastNotAhead === frozen.refs.length - 1 ? null : lastNotAhead + 1,
    ours,
    other,
    points,
  };
}
export function metrics(study, ticks) {
  const { frozen, entries, audit } = study;
  const costs = Object.values(frozen.groups).map((g) => g.costs);
  return {
    all: score(ticks),
    known: score(ticks.filter((t) => t.t <= 49)),
    later: score(ticks.filter((t) => t.t > 49)),
    filter: score(ticks.filter((t) => t.module === 'filter')),
    layout: score(ticks.filter((t) => t.module === 'layout')),
    changed: score(ticks.filter((x) => x.different)),
    stable: score(ticks.filter((x) => !x.different)),
    expenses: {
      initial: totals(costs, ['buildMs', 'collectMs', 'graphMs']),
      selection: Object.fromEntries(main.map((m) => [m, sum(costs, (x) => x.selectMs[m])])),
      builds: entries.filter((x) => x.buildMs).length,
      buildMs: sum(entries, (x) => x.buildMs ?? 0),
      warmMs: sum(entries, (x) => x.warmMs ?? 0),
      auditMs: sum(audit.checks, (x) => x.ms ?? 0),
    },
    cold: Object.fromEntries(
      ['triples', 'quads'].map((m) => [
        m,
        { all: cumulative(frozen, ticks, m, false), gated: cumulative(frozen, ticks, m, true) },
      ]),
    ),
  };
}

import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { allPaths } from '../../../src/quotient.mjs';
import { train, output } from '../../../src/versions/transfer.mjs';
import { revisions } from './revisions.mjs';
import { loadData, read, here, checkSnapshot } from './storage.mjs';
import { schedule, key, maximal } from './schedule.mjs';
import { fields, describe, observations, queriesFor } from './queries.mjs';
import { prepare, orderedSuites, runPolicy, methods, cost } from './policies.mjs';
import { auditRules, changes, score, histogram, detect } from './score.mjs';
import { equalBudget } from './budget.mjs';

function backward(rows, log, frozen) {
  const result = { shared: { n: 0, wrong: 0, unknown: 0 }, withStyle: { n: 0, wrong: 0, unknown: 0 } };
  for (const r of rows) {
    if (!['ok', 'afterUndo'].includes(r.q) || r.path.includes('fail')) continue;
    const bucket = r.path.includes('style') ? result.withStyle : result.shared;
    for (const f of r.q === 'ok' ? ['layer', 'checked', 'dirty'] : ['dirty']) {
      const rule = r.q === 'ok' ? frozen.one.factors[f].table : frozen.two.factors.afterUndo.table;
      const predicted = output(rule, r.features);
      bucket.n++;
      if (!predicted.known) bucket.unknown++;
      else if (predicted.value !== log[r.k][f]) bucket.wrong++;
    }
  }
  return result;
}

export function study(dir) {
  const snapshot = checkSnapshot(dir);
  const frozen = read(resolve(here, '../refinement/evidence/horizon.json'));
  const data = [],
    suites = {},
    timeline = {},
    previousPolicies = {};
  let previous = null;
  const cache = new Map();
  for (const rev of revisions) {
    const id = rev.slice(0, 7);
    const record = loadData(dir, id),
      caps = record.caps;
    assert.equal(rev, record.evidence.head);
    const config = JSON.stringify(caps);
    if (!cache.has(config)) {
      const s = schedule(caps);
      const domain = s.queries.map(describe);
      const prepared = prepare(domain);
      cache.set(config, { prepared, ordered: orderedSuites(s.graph), pool: allPaths(s.graph) });
    }
    const { prepared, ordered, pool } = cache.get(config);
    const expose = (rows) => Object.fromEntries(rows.map((r) => [r.k, record.log[r.k]]));
    const runs = {};
    for (const method of methods) {
      runs[method] = runPolicy(
        method,
        prepared,
        ordered,
        previous?.prepared,
        previousPolicies[method]?.rules,
        expose,
      );
    }
    // No reference labels or commands from later versions are passed to policies.
    const rows = schedule(caps, 8).queries.map(describe);
    const log = observations(record, rows);
    assert.equal(rows.length, Object.keys(log).length);
    const trainRows = rows.filter((r) => r.path.length <= 7);
    const testRows = rows.filter((r) => r.path.length === 8);
    assert.equal(trainRows.length, prepared.index.size);
    const trainHist = histogram(trainRows, log),
      testHist = histogram(testRows, log);
    const reference = train(trainRows, log, fields).rules;
    assert.equal(score(trainHist, reference).miss, 0);
    assert.equal(score(testHist, reference).miss, 0);
    const diff = previous ? changes(rows, log, previous) : null;
    const audit = previous ? auditRules(rows, log, previous.rules) : null;
    const budget = runs.incremental.summary.actions;
    const matched = previous ? equalBudget(ordered, pool, prepared.index, diff, budget) : null;
    const strategies = {};
    suites[id] = {};
    for (const [name, run] of Object.entries(runs)) {
      const prior = previousPolicies[name];
      const selected = run.seen;
      const initial = queriesFor(run.paths.slice(0, run.summary.first.paths), prepared.index);
      assert.ok(selected.every((r) => r.path.length <= 7));
      strategies[name] = {
        cost: run.summary,
        detection: diff ? detect(selected, diff, prior, log) : null,
        initial: diff ? detect(initial, diff, prior, log) : null,
        training: score(trainHist, run.fit.rules),
        holdout: score(testHist, run.fit.rules),
        ...run.fit,
      };
      previousPolicies[name] = { rules: run.fit.rules, labels: expose(selected) };
      suites[id][name] = run.paths.map(key);
    }
    const { hits, ...events } = diff ?? {};
    const meta = {
      ...record.meta,
      lockMatches: record.meta.lock === record.evidence.sources['package-lock.json'],
    };
    data.push({
      id,
      caps,
      meta,
      reference,
      queries: { train: trainRows.length, test: testRows.length },
      referenceCost: cost(maximal(trainRows.map((r) => r.path))),
      census: { paths: record.paths, actions: record.actions, races: record.races },
      changes: diff ? events : null,
      audit,
      strategies,
      matched,
      backward: backward(rows, log, frozen),
    });
    timeline[id] = loadData(dir, 'read-' + id);
    previous = { rules: reference, log, prepared };
  }
  return { snapshot, data, suites, timeline };
}

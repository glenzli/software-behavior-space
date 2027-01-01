import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { history } from '../replay.mjs';
import { evidence, read, get } from '../archive.mjs';
import { contracts, expand, suite } from '../external.mjs';
import { project, materialize, evaluateDesign } from '../bridge.mjs';
import { blocked } from '../challenge.mjs';
import { check, design } from '../contract.mjs';
import { examine } from '../public.mjs';
import { records } from '../mixed.mjs';
import { explain } from '../logic.mjs';
import { predict } from '../../../src/contracts/continuations.mjs';
import assert from 'node:assert/strict';

function scheduleEvidence() {
  const result = {};
  for (const { n, fits, counts } of read(evidence, 'mixed')) {
    const b = read(evidence, 'mixed-runs').batches.find((t) => t.n === n && t.depth === 3);
    const groups = {};
    const spec = design();
    for (const { word, observations } of records(3, get(evidence, 'mixed-' + n + '-3', b.hash))) {
      if (!/^[aAbBxX]{3}!$/.test(word)) continue;
      const script = word.toUpperCase();
      const samples = observations.map(([busy, results, query]) => ({ busy, results, query }));
      const trace = check(spec, { script, samples });
      const strong = explain('latest', script, samples).observed.kind === 'sat';
      const weak =
        explain(
          'latest',
          script,
          samples.map(({ busy, results }) => ({ busy, results })),
        ).observed.kind === 'sat';
      assert.equal(strong, trace.verdict === 'pass');
      assert.deepEqual(predict(fits.active.model, word), observations);
      const group = (groups[script] ??= { goal: trace.steps.at(-1).expected.query, rows: [] });
      group.rows.push({
        schedule: [...word.slice(0, -1)].map((a) => Number(a === a.toLowerCase())),
        out: samples.at(-1).query,
        strong,
        weak,
      });
    }
    result[n] = {
      groups,
      train: fits.active.train,
      states: fits.active.model.rows.length,
      hidden: counts.at(-1).onlyMixed.length,
    };
  }
  return result;
}

export function generate() {
  const frames = [],
    keys = new Map();
  const scripts = contracts.map((t) => t.script).filter((_, i) => i % 2 === 0);
  const sequences = contracts.map((c) => expand(c).steps);
  const profiles = {},
    versions = {};
  for (const policy of ['latest', 'first', 'both', 'missing']) {
    const d = design(policy);
    profiles[policy] = {
      states: d.states.length,
      edges: d.transitions.length,
      issues: d.issues.length,
      expected: d.ok
        ? scripts.map((script) => check(d, { script, samples: [] }).steps.map((s) => s.state))
        : [],
    };
  }
  for (const { actual, v, result } of history(evidence)) {
    const { model } = result,
      summary = evaluateDesign(actual);
    const traces = materialize(actual);
    function compact(f) {
      const row = {
        q: f.ui.query,
        b: f.ui.busy,
        r: f.ui.results,
        state: project(f),
        phase: f.task.running ? 'running' : f.task.returned ? 'returned' : 'idle',
        worker: f.task.input,
        pending: f.cp.pending_query_ ?? '',
        drop: !!f.cp.discard_result_,
        events: f.events,
        blocked: blocked(f, model.rule),
      };
      const key = JSON.stringify(row);
      if (!keys.has(key)) {
        keys.set(key, frames.length);
        frames.push(row);
      }
      return keys.get(key);
    }
    const routes = actual.mapped.map((steps) => steps.map(compact));
    const policies = {};
    for (const p of ['latest', 'first']) {
      const d = design(p);
      const { hidden, timing } = examine(traces, p);
      const abbr = (s) => [s.counts.pass, s.counts.fail];
      policies[p] = {
        stats: [abbr(summary[p]), abbr(summary[p].schedules.held), abbr(summary[p].schedules.returned)],
        timing: timing.length,
        hidden: hidden.map((t) => [t.script, t.schedule, t.probe]),
        first: traces.map((t) => check(d, t).first ?? -1),
      };
    }
    versions[v.n] = { sha: v.sha.slice(0, 8), routes, policies, rule: model.rule };
  }
  const cases = suite(5);
  const five = { scripts: cases.filter((c) => c.schedule === 'held').map((c) => c.script), rows: {} };
  for (const version of read(evidence, 'native-cost').versions) {
    const results = get(evidence, 'cost-' + version.n + '-5', version.times.at(-1).trace);
    const stats = read(evidence, 'benchmark').find((v) => v.n === version.n);
    five.rows[version.n] = {
      results,
      groups: stats.groups,
      types: stats.types,
      stats: [stats.training, stats.depths.at(-1).tableMs, stats.depths.at(-1).nativeMs],
    };
  }
  return { frames, versions, sequences, scripts, profiles, five, orders: scheduleEvidence() };
}

export function bundle() {
  return 'window.SBS_DATA=' + JSON.stringify(generate()).replaceAll('<', '\\u003c') + ';\n';
}
export const file = join(import.meta.dirname, 'data.js');
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const content = bundle();
  if (process.argv.includes('--check')) {
    if (readFileSync(file, 'utf8') !== content) throw Error('viewer evidence out of date');
  } else writeFileSync(file, content);
}

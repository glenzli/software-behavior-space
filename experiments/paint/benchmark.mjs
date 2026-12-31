import assert from 'node:assert/strict';
import { explore } from '../../src/graph.mjs';
import { allPaths, plan } from '../../src/quotient.mjs';
import { orderedCover } from '../../src/sequences.mjs';
import { passedPrefixes, selectReruns } from '../../src/evolution.mjs';
import { actions } from './model-report.mjs';
import { full, flag } from './model.mjs';

const round = (n) => Number(n.toFixed(3));
const median = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
function measureOnce(fn) {
  const t = performance.now();
  const result = fn();
  return { ms: performance.now() - t, result };
}

export function describe(paths) {
  const byAction = {};
  for (const path of paths) for (const a of path) byAction[a] = (byAction[a] ?? 0) + 1;
  return { paths: paths.length, actions: actions(paths), byAction };
}

// Driver load, disk logging, negative controls and cold-graph equality audits are separate.
// The planning timer includes graph construction, sequence selection and evidence lookup.
export function buildSuites(graph, previous, identity) {
  const make = {
    tree: (g) => allPaths(g),
    exact: (g) => plan(g).paths,
    full: (g) => plan(g, full).paths,
    flag: (g) => plan(g, flag).paths,
  };
  if (graph.model.name === 'recovery') {
    make.triples = (g) => orderedCover(g, 3).added;
    make.hybrid = (g) => {
      const paths = plan(g, full).paths;
      return [...paths, ...orderedCover(g, 3, paths).added];
    };
  }
  if (previous) {
    for (const [method, source, obs] of [
      ['exactIncremental', 'exact', null],
      ['incremental', 'full', full],
    ]) {
      make[method] = (g) => {
        const cache = passedPrefixes(previous.graph, previous.suites[source], full, previous.identity);
        return selectReruns(g, plan(g, obs).paths, full, identity, cache).run;
      };
    }
  }
  const suites = {},
    planning = {};
  for (const [name, fn] of Object.entries(make)) {
    const durations = [];
    for (let i = 0; i < 6; i++) {
      const { ms, result } = measureOnce(() => {
        const g = explore(
          graph.model,
          graph.depth,
          name.toLowerCase().endsWith('incremental') ? previous.graph : null,
        );
        return fn(g);
      });
      if (i) durations.push(round(ms));
      suites[name] = result;
    }
    planning[name] = { samples: durations, median: median(durations) };
  }
  let evidence = null;
  if (previous) {
    const old = passedPrefixes(previous.graph, previous.suites.full, full, previous.identity);
    const { reuse, run } = selectReruns(graph, suites.full, full, identity, old);
    assert.deepEqual(run, suites.incremental);
    const invalid = selectReruns(graph, suites.full, full, identity + '/drift', old);
    assert.equal(invalid.reuse.length, 0);
    const exact = passedPrefixes(previous.graph, previous.suites.exact, full, previous.identity);
    const contrast = selectReruns(graph, suites.exact, full, identity, exact);
    assert.deepEqual(contrast.run, suites.exactIncremental);
    evidence = {
      reusable: describe(reuse),
      rerun: describe(run),
      reusedAfterSourceChange: invalid.reuse.length,
      exactReusable: describe(contrast.reuse),
    };
  }
  return { suites, planning, evidence };
}

export function graphCosts(before, after) {
  const cold = [],
    incremental = [];
  for (let i = 0; i < 26; i++) {
    for (const inc of i % 2 ? [true, false] : [false, true]) {
      const { ms } = measureOnce(() => explore(after.model, after.depth, inc ? before : null));
      if (i) (inc ? incremental : cold).push(round(ms));
    }
  }
  return { cold: median(cold), incremental: median(incremental), repetitions: cold.length };
}

export async function measureRuns(graph, plans, replay) {
  async function check(paths) {
    for (const path of paths) {
      const { mismatch } = await replay(graph, path);
      if (mismatch) throw new Error('Paint mismatch: ' + JSON.stringify(mismatch));
    }
  }
  const { suites, planning, evidence } = plans;
  const names = Object.keys(suites);
  const timings = Object.fromEntries(names.map((n) => [n, []]));
  for (const name of names) await check(suites[name].slice(0, 50));
  const order = Array.from({ length: 5 }, (_, i) => {
    const offset = i % names.length;
    const rotated = [...names.slice(offset), ...names.slice(0, offset)];
    return i % 2 ? rotated.toReversed() : rotated;
  });
  for (const roundNames of order) {
    for (const name of roundNames) {
      const t = performance.now();
      await check(suites[name]);
      timings[name].push(round(performance.now() - t));
    }
  }
  const results = {};
  for (const name of names) {
    const replayMs = median(timings[name]);
    results[name] = {
      ...describe(suites[name]),
      replayMs,
      samples: timings[name],
      planningMs: planning[name],
      sumOfMediansMs: round(planning[name].median + replayMs),
    };
  }
  return { design: graph.model.name, order, results, evidence };
}

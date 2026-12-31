import assert from 'node:assert/strict';
import { digest } from '../blind/ledger.mjs';
import { main, secondary, initialize, seeds, update } from './run.mjs';
import { advance } from '../../src/versions/advance.mjs';
import { changes, truth, assess, witnesses } from './judge.mjs';
import { begin, patch, restore } from './history.mjs';
import { same } from '../../src/versions/space.mjs';

const count = (report, kind) =>
  report.batches.filter((b) => b.kind === kind).reduce((n, b) => n + b.ids.length, 0);
const skipped = {
  batches: [],
  paid: 0,
  invalid: {},
  unknown: {},
  firstFrontier: 0,
  added: 0,
  altered: 0,
  retired: 0,
};
// Post-capture diagnostic: repeat each base policy with a full recheck of
// affected actions. This branch is never loaded by the frozen native sampler.
const extended = main.map((m) => 'finish-' + m);
const modes = [...main, ...secondary, ...extended, ...[...main, ...extended].map((m) => 'skip-' + m)];

export function finish(frozen, module, t, method, agent, read) {
  const { paths, groups } = frozen;
  const seed = seeds(method, t, groups[module].plan, agent.order, agent.space);
  const { space, report } = advance(agent.c, paths, agent.space, seed, read, {
    frontierLimit: paths.length,
    reviewLimit: paths.length,
  });
  if (space.rules !== agent.space.rules || !agent.hash)
    agent.hash = digest({ start: space.start, edges: [...space.edges.values()], rules: space.rules });
  agent.space = space;
  return report;
}

function play(frozen, agent, rec, mode, skip, probing) {
  const { module, t, data } = rec;
  const method = mode.replace('skip-', '');
  if (skip) return skipped;
  if (method.startsWith('finish-')) {
    return finish(frozen, module, t, method.slice(7), agent, (ids) => ids.map((k) => data[k]));
  }
  const primary = main.includes(mode);
  const stored = rec.tests[method];
  let j = 0;
  // Reconstruct paid observations only after confirming the requested path
  // IDs match the recorded native batch. Counterfactual arms pay separately.
  const report = update(frozen, module, t, method, agent, (ids) => {
    if (primary) assert.deepEqual(ids, stored.report.batches[j++].ids);
    return ids.map((k) => data[k]);
  });
  if (primary) {
    assert.deepEqual(report, stored.report);
    if (mode !== 'sbs') {
      const ids = frozen.groups[module].plan[mode];
      const previous = probing;
      assert.equal(stored.delta, ids.filter((k) => !same(previous[k], data[k])).length);
    }
  }
  return report;
}
function evaluateOne(frozen, rec, mode, agent, ref, cache, history) {
  const { before, after, delta, identical, oldHash, targetHash } = ref;
  const { module, t, tests } = rec;
  const old = agent.space;
  const skip = mode.startsWith('skip-') && identical;
  const report = play(frozen, agent, rec, mode, skip, before.rows);
  const { valid, stale } = witnesses(agent.c, before, after, report);
  const tag = [oldHash, targetHash, agent.hash ?? 'initial'].join('/');
  if (!cache.has(tag)) cache.set(tag, assess(agent.c, agent.space, frozen.paths, after, delta));
  const grade = cache.get(tag);
  const seed = count(report, 'seed');
  const base = {
    skip,
    paths: report.paid,
    seed,
    frontier: count(report, 'frontier'),
    recheck: count(report, 'recheck'),
    batches: report.batches.length,
    firstFrontier: report.firstFrontier,
    added: report.added,
    altered: report.altered,
    retired: report.retired,
    hits: valid,
    stale,
    missed: delta.invalid.filter((id) => !valid.includes(id)),
    unseenRules: Object.keys(report.unknown).length,
    freshCovered: grade.checkedFresh,
    unknownSolved: delta.unknown.size - grade.failedCells,
    edgeCount: agent.space.edges.size,
    wrongEdges: grade.wrongEdges,
    missingEdges: grade.missingEdges,
    wrongPaths: grade.wrongPaths,
    unknownPaths: grade.unknownPaths,
    failedRules: grade.failedRules,
  };
  if (main.includes(mode)) {
    const { delta: raw, nativeMs, totalMs, snapshotMs } = tests[mode];
    Object.assign(base, { raw, nativeMs, totalMs, snapshotMs });
  }
  if (mode === 'sbs') {
    const ids = report.batches.flatMap((b) => b.ids);
    const seen = agent.c.read(
      frozen.paths,
      ids,
      ids.map((k) => after.rows[k]),
    ).edges;
    patch(history, t, old, agent.space, report, seen);
    const p = history.patches.at(-1);
    base.revised = Object.keys(p.rules);
    base.frontierRemaining = report.unvisited;
    base.verified = seen.size;
    // The archived graph must reproduce every paid path exactly.
    for (const [key, e] of seen) assert.deepEqual(agent.space.edges.get(key).values, e.values);
  }
  return base;
}

export function replay(study) {
  const { frozen, entries } = study;
  const ticks = [],
    history = {};
  for (const [module, g] of Object.entries(frozen.groups)) {
    const init = initialize(module, frozen.paths, g.old);
    const agents = Object.fromEntries(modes.map((m) => [m, { ...init }]));
    const log = (history[module] = begin(init.space));
    const refs = new Map(),
      cache = new Map();
    let before = truth(module, frozen.paths, g.old, init.c);
    let source = g.source,
      oldHash = digest(g.old);
    refs.set(oldHash, before);
    let gap = false;
    for (const rec of entries.filter((x) => x.module === module)) {
      const { t, ref, check, data } = rec;
      if (rec.failure) {
        gap = true;
        ticks.push({ t, ref, module, failure: rec.failure });
        continue;
      }
      const targetHash = check.traces;
      if (!refs.has(targetHash)) refs.set(targetHash, truth(module, frozen.paths, data, init.c));
      const after = refs.get(targetHash);
      const delta = changes(init.c, before, after);
      const identical = source === rec.source;
      if (identical) assert.equal(targetHash, oldHash, 'identical sources, differing observations');
      const reference = { before, after, delta, identical, oldHash, targetHash };
      const tick = {
        t,
        ref,
        module,
        gap,
        identical,
        different: targetHash !== oldHash,
        source: rec.source,
        actual: {
          edges: after.edges.size,
          invalid: delta.invalid,
          newCells: delta.unknown.size,
          fresh: delta.fresh.size,
          altered: delta.altered,
          retired: delta.retired,
        },
        methods: {},
      };
      for (const [mode, agent] of Object.entries(agents)) {
        tick.methods[mode] = evaluateOne(frozen, rec, mode, agent, reference, cache, log);
      }
      const restored = restore(log, t);
      assert.deepEqual(restored.rules, agents.sbs.space.rules);
      assert.deepEqual(restored.edges, agents.sbs.space.edges);
      before = after;
      oldHash = targetHash;
      source = rec.source;
      gap = false;
      ticks.push(tick);
    }
  }
  return { ticks: ticks.sort((a, b) => a.t - b.t || a.module.localeCompare(b.module)), history };
}

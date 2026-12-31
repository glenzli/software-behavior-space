import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { shuffle } from '../../src/observation/selection.mjs';
import { same } from '../../src/versions/space.mjs';
import { digest, put, storeTraces } from '../blind/ledger.mjs';
import { environment } from '../blind/native.mjs';
import { initialize, main, update } from './run.mjs';
import { loadBase } from './record.mjs';
import { prepare, first } from './shadow.mjs';

function execute(frozen, module, t, method, agent, bin) {
  const { paths } = frozen;
  let nativeMs = 0,
    snapshotMs = 0,
    delta = null;
  const batches = [];
  const start = performance.now();
  const report = update(frozen, module, t, method, agent, (ids) => {
    const begin = performance.now();
    const { rows } = bin.run(ids.map((k) => paths[k]));
    const time = performance.now() - begin;
    nativeMs += time;
    if (method !== 'sbs') {
      const compare = performance.now();
      delta = rows.reduce((n, r, i) => n + Number(!same(r, agent.previous[i])), 0);
      agent.previous = rows;
      snapshotMs = performance.now() - compare;
    }
    batches.push(rows);
    return rows;
  });
  const totalMs = performance.now() - start;
  return { report, delta, nativeMs, totalMs, snapshotMs, hashes: batches.map(digest) };
}

// Each policy has a distinct carried model. Source identity is used only for
// building binaries and later for the separate skip-if-unchanged analysis.
export function capture(dir, baseId) {
  const frozen = loadBase(dir, baseId);
  assert.ok(!existsSync(join(dir, 'online.json.gz')), 'online stage exists');
  const { paths, groups, refs } = frozen,
    logs = [],
    cache = new Map(),
    agents = {};
  for (const [m, g] of Object.entries(groups)) {
    const init = initialize(m, paths, g.old);
    agents[m] = Object.fromEntries(
      main.map((method) => [method, { ...init, previous: g.plan[method].map((k) => g.old[k]) }]),
    );
  }
  try {
    for (let t = 1; t < refs.length; t++) {
      for (const module of Object.keys(groups)) {
        const entry = { t, module, ref: refs[t] };
        logs.push(entry);
        const prepared = prepare(module, refs[t]);
        entry.source = prepared.source;
        if (!cache.has(entry.source)) {
          try {
            const bin = prepared.build();
            entry.buildMs = bin.buildMs;
            entry.warmMs = bin.run([paths[0]]).ms;
            cache.set(entry.source, bin);
          } catch (e) {
            cache.set(entry.source, {
              failure:
                String(e.stderr ?? e.message)
                  .match(/(?:fatal )?error: (.*)/)?.[1]
                  ?.slice(0, 140) ?? 'build failure',
            });
          }
        }
        const binary = cache.get(entry.source);
        if (binary.failure) {
          entry.failure = binary.failure;
          continue;
        }
        entry.tests = {};
        for (const method of shuffle(main, 82921 + t * 7919 + (module === 'layout' ? 317 : 0))) {
          entry.tests[method] = execute(frozen, module, t, method, agents[module][method], binary);
        }
      }
      if (t % 10 === 0) console.log('Online through', first + t);
    }
    const online = put(dir, 'online', {
      baseId,
      logs,
      environment: environment(),
      completedAt: new Date().toISOString(),
    });
    console.log('Online', online);
    // No full target trace, score, or audit verdict exists during selection.
    const checks = [];
    for (const entry of logs) {
      const { module, t, source, tests } = entry;
      if (entry.failure) {
        checks.push({ t, module, skipped: true });
        continue;
      }
      const { rows, ms } = cache.get(source).run(paths);
      const traces = storeTraces(dir, rows);
      const unstable = main.filter((m) =>
        tests[m].report.batches.some((b, j) => digest(b.ids.map((k) => rows[k])) !== tests[m].hashes[j]),
      );
      checks.push({ t, module, traces, ms, unstable });
      if (checks.length % 40 === 0) console.log('Audit through', first + t);
    }
    const audit = put(dir, 'audit', { online, checks, completedAt: new Date().toISOString() });
    console.log('Audit', audit);
    return audit;
  } finally {
    for (const bin of cache.values()) bin.close?.();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  capture(process.argv[2], process.argv[3]);

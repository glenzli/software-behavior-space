import assert from 'node:assert/strict';
import { base, end, modules } from './native.mjs';
import { get, digest } from './ledger.mjs';
import { fit, methods, schedule, rounds } from './policies.mjs';
import { detect } from './detect.mjs';
import { population, specs } from './cases.mjs';
import { indexOld } from './oracle.mjs';
import { select, materialize } from './targets.mjs';
import { shuffle } from '../../src/observation/selection.mjs';

export function verifySources(study) {
  const { draw, frozen, cases } = study;
  assert.deepEqual(select(draw.seed), draw.targets);
  for (const module of Object.keys(modules)) {
    assert.equal(materialize({ module, ref: base }).sha, frozen.groups[module].source);
  }
  for (const t of cases) {
    if (t.p.source) assert.equal(materialize(t).sha, t.p.source);
  }
}
export function replay(study) {
  const { cases, dir, frozen, draw, reports, audit } = study;
  assert.equal(frozen.base, base);
  assert.equal(frozen.end, end);
  assert.deepEqual(frozen.specs, specs);
  assert.deepEqual(frozen.paths, population());
  const clocks = [frozen.sealedAt, draw.drawnAt, reports.completedAt, audit.completedAt].map(Date.parse);
  assert.ok(clocks.every((n, i) => Number.isFinite(n) && (!i || clocks[i - 1] <= n)));
  assert.equal(cases.length, reports.predictions.length);
  assert.equal(cases.length, audit.audits.length);
  const inspect = {};
  for (const [module, group] of Object.entries(frozen.groups)) {
    const { rules, old, plans, sizes } = group;
    assert.equal(old.length, frozen.paths.length);
    assert.deepEqual(fit(module, frozen.paths, old), rules);
    const rebuilt = schedule(module, frozen.paths, old, rules);
    assert.deepEqual(rebuilt.plans, plans);
    assert.deepEqual(rebuilt.sizes, sizes);
    assert.equal(plans.length, rounds);
    inspect[module] = indexOld(module, frozen.paths, group);
    const cohort = cases.filter((x) => x.module === module).sort((a, b) => a.ordinal - b.ordinal);
    assert.deepEqual(
      cohort.map((t) => t.ordinal),
      cohort.map((_, i) => i),
    );
    assert.equal(cohort[0].kind, 'control');
    assert.equal(cohort[0].ref, base);
    assert.equal(cohort.at(-13).ref, end);
    assert.equal(cohort.at(-13).kind, 'terminal');
    assert.ok(cohort.slice(1, -13).every((t) => t.kind === 'history' && !t.edit));
    assert.ok(cohort.slice(-12).every((t) => t.kind === 'mutation' && t.edit && t.ref === base));
  }
  const cache = new Map();
  for (const t of cases) {
    const { a, p, i, group, module } = t;
    assert.equal(a.i, i);
    assert.equal(p.i, i);
    if (p.failure) {
      assert.ok(a.skipped && !p.tests);
      continue;
    }
    assert.deepEqual(Object.keys(p.tests), shuffle(methods, draw.seed + 7919 * (i + 1)));
    if (a.failure) continue;
    const key = module + a.traces;
    if (!cache.has(key)) {
      const rows = get(dir, a.traces, a.traces);
      const { summary, hits } = inspect[module](rows);
      const tests = {};
      for (const method of methods) {
        const ids = group.plans[0][method],
          subset = ids.map((k) => rows[k]);
        tests[method] = {
          digest: digest(subset),
          result: detect(module, frozen.paths, ids, subset, group.rules, group.old),
        };
        const reported = Object.keys(tests[method].result.witnesses).sort();
        assert.deepEqual(reported, [...new Set(ids.flatMap((k) => hits[k]))].sort());
      }
      cache.set(key, { summary, hits, tests });
    }
    const { summary, hits, tests } = cache.get(key);
    assert.deepEqual(summary, a.summary);
    assert.deepEqual(
      a.unstable,
      methods.filter((m) => p.tests[m].digest !== tests[m].digest),
    );
    if (t.failure) continue;
    for (const method of methods) {
      const { result, ms, totalMs } = p.tests[method];
      assert.deepEqual(result, tests[method].result);
      assert.ok(totalMs >= ms && ms > 0);
    }
    if (t.kind === 'control') {
      assert.equal(a.traces, digest(group.old));
      assert.equal(summary.broken.length + summary.unknown, 0);
    }
    t.hits = hits;
  }
  return study;
}

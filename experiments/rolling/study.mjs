import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { get, digest } from '../blind/ledger.mjs';
import { modules } from '../blind/native.mjs';
import { archive, loadBase } from './record.mjs';
import { prepare, timeline } from './shadow.mjs';
import { population } from '../blind/cases.mjs';
import { schedule } from '../blind/policies.mjs';
import { main, initialize } from './run.mjs';

export function load(dir, root) {
  const audit = get(dir, 'audit', root);
  const online = get(dir, 'online', audit.online);
  const frozen = loadBase(dir, online.baseId);
  const n = (frozen.refs.length - 1) * Object.keys(modules).length;
  assert.equal(audit.checks.length, n);
  assert.equal(online.logs.length, n);
  assert.ok(frozen.sealedAt <= online.completedAt && online.completedAt <= audit.completedAt);
  const rows = new Map();
  const entries = online.logs.map((rec, i) => {
    const check = audit.checks[i];
    assert.equal(rec.module, Object.keys(modules)[i % 2]);
    assert.equal(rec.t, Math.floor(i / 2) + 1);
    assert.equal(rec.ref, frozen.refs[rec.t]);
    assert.equal(check.t, rec.t);
    assert.equal(check.module, rec.module);
    if (rec.failure) {
      assert.ok(check.skipped);
      return { ...rec, check };
    }
    assert.deepEqual(check.unstable, [], 'inconsistent sampled observations at ' + rec.ref);
    if (!rows.has(check.traces)) rows.set(check.traces, get(dir, check.traces, check.traces));
    const data = rows.get(check.traces);
    assert.equal(data.length, frozen.paths.length);
    for (const m of main) {
      const run = rec.tests[m];
      assert.equal(run.hashes.length, run.report.batches.length);
      for (const [j, b] of run.report.batches.entries())
        assert.equal(run.hashes[j], digest(b.ids.map((k) => data[k])));
    }
    return { ...rec, check, data };
  });
  return { dir, root, frozen, audit, online, entries };
}
export function saved() {
  const manifest = JSON.parse(readFileSync(join(archive, 'manifest.json')));
  const study = load(archive, manifest.audit);
  assert.equal(study.online.baseId, manifest.initial);
  assert.equal(study.audit.online, manifest.online);
  return { ...study, manifest };
}
export function sources(study) {
  const { frozen, entries } = study;
  assert.deepEqual(timeline(), frozen.refs);
  for (const [m, g] of Object.entries(frozen.groups))
    assert.equal(prepare(m, frozen.refs[0]).source, g.source);
  for (const x of entries) assert.equal(prepare(x.module, x.ref).source, x.source);
}
export function plans(study) {
  const { frozen } = study;
  assert.deepEqual(population(), frozen.paths);
  for (const [m, g] of Object.entries(frozen.groups)) {
    const { space } = initialize(m, frozen.paths, g.old);
    const recomputed = schedule(m, frozen.paths, g.old, space.rules, 1);
    for (const method of main) assert.deepEqual(recomputed.plans[0][method], g.plan[method]);
    assert.deepEqual(g.sizes, recomputed.sizes);
  }
}

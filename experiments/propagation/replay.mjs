import assert from 'node:assert/strict';
import { design, read, get, digest } from './archive.mjs';
import { advance, nodes, policies } from './online.mjs';
import { unpack } from './audit.mjs';
import { revisions, sources, catalog } from './source.mjs';

export function ledger(dir, source = false) {
  const fixed = read(dir, 'protocol'),
    online = read(dir, 'online'),
    manifest = read(dir, 'manifest');
  assert.equal(online.protocol, digest(fixed));
  assert.equal(manifest.online, digest(online));
  assert.deepEqual(design(), { code: fixed.code, workload: fixed.workload }, 'frozen dependencies');
  if (source) assert.deepEqual(revisions(), fixed.versions);
  const ids = fixed.versions.map((v) => String(v.n));
  assert.deepEqual(Object.keys(online.receipts), ids);
  assert.deepEqual(Object.keys(manifest.audits), ids);
  return { ...fixed, ...online, ...manifest };
}

export async function replay(record, previous) {
  const { version, initial, catalog, pool, runs } = record;
  assert.deepEqual(Object.keys(initial), catalog.fields);
  assert.deepEqual(Object.keys(runs), previous ? policies : ['full']);
  const models = {},
    seen = new Set();
  for (const [policy, run] of Object.entries(runs)) {
    let cursor = 0;
    const { model, queries, checks } = await advance(
      policy,
      previous?.[policy],
      catalog,
      initial,
      version,
      async (jobs) =>
        jobs.map((job) => {
          assert.equal(job.id, run.checks[cursor], 'unpaid job');
          const ref = run.receipts[cursor++];
          assert.ok(pool[ref], 'missing receipt');
          seen.add(ref);
          return pool[ref];
        }),
    );
    assert.equal(cursor, run.receipts.length);
    assert.equal(queries, run.queries, 'wrong checkpoint or order');
    assert.deepEqual(checks, run.checks);
    models[policy] = model;
  }
  assert.equal(seen.size, pool.length);
  if (!previous) for (const p of policies) models[p] = models.full;
  return models;
}

export async function* history(dir, { source = false, until } = {}) {
  const sealed = ledger(dir, source);
  let prior;
  for (const v of sealed.versions) {
    const record = get(dir, 'run-' + v.n, sealed.receipts[v.n]);
    assert.equal(v.n, record.version);
    if (source) assert.deepEqual(catalog(sources(v)), record.catalog);
    const models = await replay(record, prior?.models);
    const audit = get(dir, 'audit-' + v.n, sealed.audits[v.n]);
    assert.equal(v.n, audit.version);
    const truth = unpack(audit);
    assert.deepEqual(truth.states[0], record.initial);
    const current = { ...v, models, truth, runs: record.runs, auditMs: audit.ms };
    assert.equal(record.runs.full.checks.length, nodes.length - 1);
    yield { prior, current };
    if (v.n === until) return;
    prior = current;
  }
}

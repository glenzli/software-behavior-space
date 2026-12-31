import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { hash } from '../load.mjs';
import { revisions } from './revisions.mjs';
import { here, root, loadData, read, checkSnapshot } from './storage.mjs';
import { study } from './study.mjs';
import { summarize } from './summary.mjs';

function fingerprint() {
  const files = [
    'src/sequences.mjs',
    'src/quotient.mjs',
    'src/refinement/learn.mjs',
    'src/refinement/table.mjs',
    'src/refinement/greedy.mjs',
    'experiments/paint/refinement/evidence/horizon.json',
    'scripts/verify-versions.mjs',
  ];
  for (const dir of ['src/versions', 'experiments/paint/versions']) {
    for (const f of readdirSync(resolve(root, dir))) if (f.endsWith('.mjs')) files.push(dir + '/' + f);
  }
  return Object.fromEntries(files.sort().map((f) => [f, hash(readFileSync(resolve(root, f)))]));
}

export function verifyLive(dir, data) {
  const result = [];
  for (const [i, id] of revisions.entries()) {
    const output = execFileSync(
      process.execPath,
      [
        '--experimental-transform-types',
        '--disable-warning=ExperimentalWarning',
        resolve(here, 'live.mjs'),
        dir,
        id,
      ],
      { encoding: 'utf8' },
    );
    const recorded = JSON.parse(output);
    assert.equal(recorded.id, data[i].id);
    for (const [name, cost] of Object.entries(recorded.methods)) {
      const { paths, actions, extraEdits } = data[i].strategies[name].cost;
      assert.deepEqual([cost.paths, cost.actions, cost.extraEdits], [paths, actions, extraEdits]);
    }
    result.push(recorded);
    console.log('replayed', recorded.id, Object.keys(recorded.methods).length, 'suites');
  }
  return result;
}

function reports(result) {
  const { data, timeline, suites } = result;
  const rules = data.map((r) => ({
    id: r.id,
    caps: r.caps,
    reference: r.reference,
    incremental: { rules: r.strategies.incremental.rules, decisions: r.strategies.incremental.decisions },
  }));
  const changes = data.map((r) => ({
    id: r.id,
    meta: r.meta,
    queries: r.queries,
    census: r.census,
    changes: r.changes,
    audit: r.audit,
    backward: r.backward,
  }));
  return { summary: summarize(result), rules, changes, timeline, suites, metrics: data };
}

export function archive(dir) {
  const harness = fingerprint();
  const result = study(dir);
  const values = reports(result);
  const files = {};
  function save(name, value) {
    const file = resolve(dir, name);
    writeFileSync(
      file,
      name.endsWith('.gz') ? gzipSync(JSON.stringify(value)) : JSON.stringify(value, null, 2) + '\n',
      { flag: 'wx' },
    );
    files[name] = hash(readFileSync(file));
  }
  for (const [name, data] of Object.entries(values))
    save(name + (['metrics', 'suites'].includes(name) ? '.json.gz' : '.json'), data);
  save('live.json', verifyLive(dir, result.data));
  assert.deepEqual(harness, fingerprint());
  const snapshot = checkSnapshot(dir);
  const identity = hash(JSON.stringify({ snapshot, harness, files }));
  writeFileSync(
    resolve(dir, 'manifest.json'),
    JSON.stringify({ completed: new Date().toISOString(), snapshot, harness, files, identity }, null, 2) +
      '\n',
    { flag: 'wx' },
  );
  console.log('verified archive', dir, identity);
}

export function verify(dir, live) {
  const { snapshot, harness, identity, files } = read(resolve(dir, 'manifest.json'));
  assert.equal(identity, hash(JSON.stringify({ snapshot, harness, files })));
  assert.equal(snapshot, checkSnapshot(dir));
  assert.deepEqual(harness, fingerprint());
  for (const [name, digest] of Object.entries(files))
    assert.equal(hash(readFileSync(resolve(dir, name))), digest, name);
  const result = study(dir);
  const values = reports(result);
  for (const [name, data] of Object.entries(values)) {
    const record = files[name + '.json.gz'] ? loadData(dir, name) : read(resolve(dir, name + '.json'));
    assert.deepEqual(data, record, name);
  }
  const expected = read(resolve(dir, 'live.json'));
  if (live) assert.deepEqual(verifyLive(dir, result.data), expected);
  for (const [i, row] of result.data.entries()) {
    const label = row.id;
    assert.equal(expected[i].id, label);
    const rec = loadData(dir, label);
    assert.equal(rec.meta.id, revisions[i]);
    for (const [k, v] of Object.entries(row.strategies)) {
      assert.equal(v.cost.actions, v.cost.first.actions + v.cost.extra.actions);
      assert.equal(v.cost.actions, expected[i].methods[k].actions);
    }
    if (i) {
      const { common, extension, removed } = row.changes.domains;
      assert.equal(common + extension, row.queries.train + row.queries.test);
      assert.equal(common + removed, result.data[i - 1].queries.train + result.data[i - 1].queries.test);
      const oldLog = loadData(dir, result.data[i - 1].id).log;
      for (const [name, change] of Object.entries(row.changes.events)) {
        const { path, current, old } = change.witness;
        const field = change.name.split('.')[1];
        assert.equal(rec.log[path][field], current, name);
        const prior = oldLog[path];
        if (change.group === 'common') assert.equal(prior[field], old);
        else assert.equal(prior, undefined);
        assert.notEqual(old, current);
      }
    }
  }
  console.log(
    'Verified seven historical snapshots, rule transfer, compatibility, suite costs and holdouts',
    identity,
  );
}

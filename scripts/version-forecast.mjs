// Independent post-freeze check on the working tree. Never changes or
// retrains the seven committed-snapshot models.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { loadPaint, hash } from '../experiments/paint/load.mjs';
import { controlledIO } from '../experiments/paint/port.mjs';
import { runTrace, capabilities } from '../experiments/paint/versions/replay.mjs';
import { schedule, maximal } from '../experiments/paint/versions/schedule.mjs';
import { describe, fields } from '../experiments/paint/versions/queries.mjs';
import { auditRules, changes, score, histogram } from '../experiments/paint/versions/score.mjs';
import { prepare, runPolicy, cost } from '../experiments/paint/versions/policies.mjs';
import {
  evidence,
  checkSnapshot,
  read,
  loadData,
  here,
  root,
} from '../experiments/paint/versions/storage.mjs';
const manifest = read(resolve(evidence, 'manifest.json'));
assert.equal(checkSnapshot(evidence), manifest.snapshot);
for (const [file, digest] of Object.entries(manifest.harness))
  assert.equal(hash(readFileSync(resolve(root, file))), digest, file);
const filename = resolve(evidence, 'rules.json');
assert.equal(hash(readFileSync(filename)), manifest.files['rules.json']);
const old = read(filename).at(-1);
const rules = old.incremental.rules;
const prior = loadData(evidence, old.id);
const prep = prepare(schedule(old.caps).queries.map(describe));
const control = runPolicy('carry', prep, {}, null, rules, (rows) =>
  Object.fromEntries(rows.map((r) => [r.k, prior.log[r.k]])),
);
const domain = schedule(old.caps, 8).queries;
const rows = domain.map(describe);
const audit = maximal(domain);
const script = hash(readFileSync(fileURLToPath(import.meta.url)));
const base = read(resolve(here, '../evidence/manifest.json')).environment.paint.sources;

function calculate(log, source, checksum) {
  assert.equal(Object.keys(log).length, domain.length);
  for (const r of rows) assert.deepEqual(Object.keys(log[r.k]).sort(), fields[r.q].slice().sort());
  const probes = score(histogram(control.seen, log), rules);
  const full = auditRules(rows, log, rules);
  const { events } = changes(rows, log, { rules, log: prior.log });
  const changed = Object.keys(base).filter((k) => base[k] !== source.sources[k]);
  return {
    script,
    training: manifest.identity,
    from: old.id,
    source,
    changedSincePhaseTwo: changed,
    checksum,
    plan: control.paths.map((p) => p.join(' ')),
    checks: { ...cost(control.paths), capabilityProbes: 1, probes },
    validation: { ...cost(audit), queries: rows.length, full, events },
  };
}

if (process.argv[2] === '--check') {
  const dir = process.argv[3] ? resolve(process.argv[3]) : resolve(here, 'forecast');
  const saved = read(resolve(dir, 'forecast.json'));
  const bytes = readFileSync(resolve(dir, 'observations.json.gz'));
  assert.deepEqual(calculate(JSON.parse(gunzipSync(bytes)), saved.source, hash(bytes)), saved);
  console.log('Verified frozen forecast', saved.checksum);
} else {
  const api = await loadPaint();
  const log = {};
  await controlledIO(async (select) => {
    const caps = await capabilities(api, select);
    assert.deepEqual(caps, old.caps, 'changed schedule must be studied separately');
    async function execute(paths) {
      for (const path of paths) {
        const out = await runTrace(api, select, path);
        for (const [k, v] of Object.entries(out.log)) {
          if (log[k]) assert.deepEqual(v, log[k], k);
          else log[k] = v;
        }
      }
    }
    await execute(control.paths);
    const first = score(histogram(control.seen, log), rules);
    console.log('frozen probes', cost(control.paths), 'misses', first.miss);
    await execute(audit);
    assert.deepEqual(score(histogram(control.seen, log), rules), first);
  });
  api.checkSources();
  const bytes = gzipSync(JSON.stringify(log));
  const output = calculate(log, api.evidence, hash(bytes));
  const parent = resolve(root, 'runs');
  mkdirSync(parent, { recursive: true });
  const dir = mkdtempSync(resolve(parent, 'forecast-'));
  writeFileSync(resolve(dir, 'observations.json.gz'), bytes);
  writeFileSync(resolve(dir, 'forecast.json'), JSON.stringify(output, null, 2) + '\n');
  console.log(dir, output.changedSincePhaseTwo, output.validation.full.totals);
}

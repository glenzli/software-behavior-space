import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { archive, readStudy } from './study.mjs';
import { replay, verifySources } from './replay.mjs';
import { analysis } from './analysis.mjs';
import { digest, fresh } from './ledger.mjs';
import { freeze } from './freeze.mjs';
import { capture } from './capture.mjs';
import { methods } from './policies.mjs';
import { additional, timing } from './after.mjs';
import { supplement } from './supplement.mjs';
const file = (name) => JSON.parse(readFileSync(join(archive, name + '.json'), 'utf8'));
const manifest = file('manifest');
const study = replay(readStudy(archive, manifest.audit));
assert.equal(study.draw.replay, false);
assert.equal(study.draw.freezeId, manifest.freeze);
assert.equal(study.reports.draw, manifest.draw);
assert.equal(study.audit.prediction, manifest.predictions);
const data = analysis(study);
assert.deepEqual(data, file('summary'));
assert.deepEqual(additional(study), file('exploration'));
assert.deepEqual(timing(study, file('bench')), file('timing'));
const linked = file('supplement');
assert.deepEqual(
  linked.map((r) => r.i),
  study.cases.filter((t) => t.failure?.stage === 'compile' && t.module === 'filter').map((t) => t.i),
);
for (const record of linked) {
  const t = study.cases[record.i];
  assert.equal(record.ref, t.ref);
  assert.equal(record.traces, digest(t.group.old));
  assert.equal(record.summary.rawPaths, 0);
}
const flag = process.argv[2];
if (flag && !['--source', '--live'].includes(flag)) throw Error('Expected --source or --live');
if (flag) {
  verifySources(study);
  assert.deepEqual(supplement(study), linked);
}
if (flag === '--live') {
  const dir = fresh();
  const freezeId = freeze(dir);
  const again = replay(readStudy(dir, capture(dir, freezeId, study.draw.seed)));
  assert.deepEqual(again.draw.targets, study.draw.targets);
  for (const t of study.cases) {
    const other = again.cases[t.i];
    assert.equal(other.p.source, t.p.source);
    assert.equal(other.failure?.stage, t.failure?.stage);
    if (t.failure) continue;
    assert.equal(other.a.traces, t.a.traces);
    for (const method of methods) assert.deepEqual(other.p.tests[method].result, t.p.tests[method].result);
  }
  console.log('Live replay matched', dir);
}
console.log(
  'SBS blind study verified',
  study.cases.length,
  'targets,',
  data.history.n,
  'comparable historical targets,',
  data.history.failures,
  'rule failures.',
);

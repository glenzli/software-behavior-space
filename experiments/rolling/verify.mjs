import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { digest, get } from '../blind/ledger.mjs';
import { archive, create, freeze } from './record.mjs';
import { saved, sources, plans, load } from './study.mjs';
import { replay } from './replay.mjs';
import { metrics } from './score.mjs';
import { reconstruct } from './followup.mjs';
import { capture } from './capture.mjs';
import { confirm } from './confirm.mjs';
import { replaceSeeds } from './ablation.mjs';

const flag = process.argv[2];
if (flag && !['--source', '--live'].includes(flag)) throw Error('expected --source or --live');
const study = saved(),
  { manifest } = study;
plans(study);
const { ticks, history } = replay(study);
assert.equal(digest(ticks), manifest.ticks);
assert.deepEqual(ticks, get(archive, 'ticks', manifest.ticks));
assert.deepEqual(history, get(archive, 'models', manifest.models));
assert.deepEqual(metrics(study, ticks), JSON.parse(readFileSync(join(archive, 'summary.json'))));
const receipts = get(archive, 'confirmation', manifest.confirmation);
const follow = reconstruct(study, ticks, receipts);
assert.deepEqual(follow, get(archive, 'followup', manifest.followup));
assert.deepEqual(replaceSeeds(study), JSON.parse(readFileSync(join(archive, 'random.json'))));
if (flag) sources(study);
if (flag === '--live') {
  const dir = create();
  const initial = freeze(dir);
  const fresh = load(dir, capture(dir, initial));
  for (const [module, g] of Object.entries(study.frozen.groups)) {
    assert.equal(fresh.frozen.groups[module].source, g.source);
    assert.deepEqual(fresh.frozen.groups[module].old, g.old);
  }
  for (const [i, rec] of fresh.entries.entries()) {
    const saved = study.entries[i];
    assert.equal(rec.source, saved.source);
    assert.equal(rec.check.traces, saved.check.traces);
    for (const [method, test] of Object.entries(rec.tests))
      assert.deepEqual(test.report, saved.tests[method].report);
  }
  const extra = confirm(fresh);
  for (const [i, row] of extra.entries()) {
    assert.equal(row.report, receipts[i].report);
    assert.equal(row.responses, receipts[i].responses);
  }
  console.log('Replayed in', dir);
}
console.log(
  'Verified',
  study.frozen.refs.length,
  'Shadow commits,',
  ticks.length,
  'component updates,',
  follow.paths,
  'supplementary native paths.',
);

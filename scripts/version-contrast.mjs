import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { loadPaint, paintRoot } from '../experiments/paint/load.mjs';
import { controlledIO } from '../experiments/paint/port.mjs';
import { inspectRevision, revisions } from '../experiments/paint/versions/revisions.mjs';
import { runTrace, capabilities } from '../experiments/paint/versions/replay.mjs';
import { evidence, read, loadData, checkSnapshot } from '../experiments/paint/versions/storage.mjs';
import { word, schedule } from '../experiments/paint/versions/schedule.mjs';
import { describe } from '../experiments/paint/versions/queries.mjs';
import { lookup } from '../src/refinement/table.mjs';

checkSnapshot(evidence);
const rules = read(resolve(evidence, 'rules.json'));
const examples = ['start ok', 'edit race', 'start edit ok undo', 'start edit style ok undo'];
for (const [i, revision] of revisions.entries()) {
  const record = loadData(evidence, revision.slice(0, 7));
  const api = await loadPaint(paintRoot, revision, inspectRevision(revision).serial);
  await controlledIO(async (select) => {
    const caps = await capabilities(api, select);
    const legal = new Set(schedule(caps, 5).queries.map((p) => p.join(' ')));
    const results = {};
    for (const input of examples) {
      if (!legal.has(input)) {
        results[input] = 'outside schedule';
        continue;
      }
      const path = word(input);
      const { log } = await runTrace(api, select, path);
      const actual = log[input];
      assert.deepEqual(actual, record.log[input]);
      const r = describe(path);
      const changed = [];
      if (i)
        for (const [field, value] of Object.entries(actual)) {
          const previous = lookup(rules[i - 1].incremental.rules[r.q + '.' + field], r.features);
          if (!previous.known || value !== previous.value)
            changed.push({ field, oldPrediction: previous, current: value });
        }
      results[input] = { actual, changed };
    }
    console.log(JSON.stringify({ commit: record.meta.id.slice(0, 7), caps, results }, null, 2));
  });
  api.checkSources();
}

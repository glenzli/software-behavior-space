import assert from 'node:assert/strict';
import { loadPaint } from '../load.mjs';
import { controlledIO } from '../port.mjs';
import { observePath } from './selection.mjs';
import { openArchive } from './archive.mjs';
import { normalRow } from './normal.mjs';
import { triplesIn } from '../../../src/refinement/greedy.mjs';
import { lookup } from '../../../src/refinement/table.mjs';

const { load } = openArchive(undefined, true);
const pair = load('twins').completion.throughNine.isolated;
const table = load('horizon').one.factors.dirty.table;
const api = await loadPaint();
const sets = pair.map((row) => new Set(triplesIn(row.path)));
assert.deepEqual(sets[0], sets[1]);
assert.deepEqual(pair[0].before, pair[1].before);
const results = await controlledIO(async (select) => {
  const results = [];
  for (const expected of pair) {
    const { path } = expected;
    const trace = await observePath(api, select, path);
    const views = Object.fromEntries(trace.map((v, i) => [path.slice(0, i + 1).join(' '), v]));
    const row = normalRow(path, views);
    const prediction = lookup(table, row.features);
    assert.deepEqual(row.state, expected.before);
    assert.deepEqual(row.value, expected.value);
    assert.equal(prediction.value, row.value.dirty);
    results.push({
      path: path.join(' '),
      before: row.state,
      file: trace.at(-1).file,
      features: Object.fromEntries(table.features.map((f) => [f, row.features[f]])),
      predictedDirty: prediction.value,
      actualDirty: row.value.dirty,
    });
  }
  return results;
});
api.checkSources();
console.log(JSON.stringify({ identicalTriples: sets[0].size, results }, null, 2));

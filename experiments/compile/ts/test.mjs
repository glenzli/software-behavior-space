import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { test } from 'node:test';
import { compile } from './adapter.mjs';
import { executeIR } from '../../../src/compile/ir.mjs';

const config = JSON.parse(readFileSync(new URL('../cohort.json', import.meta.url), 'utf8'));
const repos = process.env.SBS_REPO_ROOT ?? fileURLToPath(new URL('../../../../', import.meta.url));
const work = fileURLToPath(new URL('../../../runs/compile/ts/', import.meta.url));

async function extract(id) {
  const { repo, file, entry, revisions } = config.cases.find(row => row.id === id);
  const results = [];
  for (const revision of revisions) results.push(await compile({ repo: join(repos, repo), revision, file, entry, work }));
  return results;
}

test('Paint obtains the closed Tool type and helper from the three fixed files', async () => {
  const revisions = await extract('paint_common');
  assert(revisions.every(row => row.ok));
  assert.deepEqual(revisions.map(row => row.ir.params[0].values.length), [14, 15, 19]);
  const [first, second, third] = revisions;
  assert.deepEqual(third.analysis.isolatedFunctions, ['isSelectionTool', 'isImageSelectionTool']);
  for (const tool of first.ir.params[0].values) {
    const expected = ['select', 'lasso', 'mask'].includes(tool);
    for (const revision of revisions) assert.equal(executeIR(revision.ir, { tool }).result, expected);
  }
  for (const tool of ['wand', 'range']) {
    for (const revision of [first, second]) assert.equal(executeIR(revision.ir, { tool }).kind, 'unknown');
    assert.equal(executeIR(third.ir, { tool }).result, true);
  }
});

test('Rhythm preserves the integer test domain and both inclusive boundaries', async () => {
  const revisions = await extract('rhythm_tempo');
  assert(revisions.every(row => row.ok));
  assert.deepEqual(revisions[0].ir, revisions[1].ir);
  assert.deepEqual(revisions[1].ir, revisions[2].ir);
  const { ir } = revisions[0];
  for (const [value, expected] of [[29, false], [30, true], [300, true], [301, false]]) {
    assert.equal(executeIR(ir, { value }).result, expected);
  }
  assert.equal(executeIR(ir, { value: 30.5 }).kind, 'unknown');
});

test('Storybook refuses a mutable receiver with a constructor-injected function', async () => {
  const [row] = await extract('storybook_undo');
  assert.equal(row.ok, false);
  const { fields, hidden } = row.analysis;
  const field = name => fields.find(item => item.name === name);
  assert(field('index').writes[0] < field('clone').reads[0]);
  assert(field('entries').reads.length);
  assert.deepEqual(field('maxEntries').reads, []);
  assert(hidden.some(item => item.kind === 'call-can-capture-or-return-alias'));
});

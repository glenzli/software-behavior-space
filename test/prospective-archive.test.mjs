import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { verifyDirectory } from '../experiments/prospective/core.mjs';
import { checkPortable, verifyBundle } from '../src/prospective/records.mjs';

const root = new URL('../experiments/prospective/evidence/', import.meta.url);
const publishedFreeze = '9a7e5fe350a3951e5466197ae1ac202b70ee1a8831d5163c3c4deb62d1f61a60';
const publishedPlan = 'df043660434e4e691659a0b297461d56c07d4b363a10b7857e80fa2ec31ebe24';
const supplementaryPlan = 'd8e360ef9a9a496cc984c4837f0bb44070b029a497eed82ff167039a925c0017';

test('the four-stage main archive can be checked offline against the registered cohort and global budget', async () => {
  const read = async (name) => JSON.parse(await readFile(new URL(name + '.json', root), 'utf8'));
  const frozen = await read('freeze');
  const plan = await read('plan');
  const run = await read('run');
  const audit = await read('audit');
  for (const document of [frozen, plan, run, audit]) checkPortable(document);
  assert.equal(frozen.seal, publishedFreeze);
  assert.equal(plan.seal, publishedPlan);
  assert.equal(frozen.config.budget, 512);
  const cohort = JSON.parse(await readFile(new URL('../cohort.json', root), 'utf8'));
  assert.deepEqual(frozen.config.contract, cohort.contract);
  assert.deepEqual(frozen.config.pairs, cohort.pairs);
  const result = verifyBundle({ frozen, plan, run, audit }, publishedPlan);
  assert.equal(result.stage, 'audit');
  assert.deepEqual(await verifyDirectory(fileURLToPath(root), publishedPlan), result);
  assert(plan.decisions.selectedTotal <= frozen.config.budget);
  assert.equal(plan.decisions.selectedTotal, run.batches.reduce((sum, { target }) => sum + target.result.rows.length, 0));
  assert.deepEqual(audit.result.pairs.map(({ id }) => id), cohort.pairs.map(({ id }) => id));
  assert.equal(audit.result.dependencies.update.length,
    audit.result.pairs.reduce((sum, { rows }) => sum + rows.length, 0));
});

test('small-budget supplementary archive retains rather than clears uninspected real inputs', async () => {
  const directory = new URL('../supplement/', root);
  const [frozen, plan, run, audit] = await Promise.all(['freeze', 'plan', 'run', 'audit'].map(async (name) =>
    JSON.parse(await readFile(new URL(name + '.json', directory), 'utf8'))));
  assert.equal(frozen.config.budget, 6);
  assert.equal(plan.decisions.selectedTotal, 6);
  assert.equal(verifyBundle({ frozen, plan, run, audit }, supplementaryPlan).result.incomplete, true);
  assert.equal(audit.result.pairs[0].real.comparable, 0);
  assert.equal(audit.result.pairs[0].real.deferred, 18);
  assert.equal(audit.result.pairs[0].controls.changedNotSelected, 1);
});

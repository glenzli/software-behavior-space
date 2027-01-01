import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { adaptiveBudget, minimumAdaptive, minimumFixed } from './solve.mjs';

const publicationChecks = [{ id: 'result-code', cost: 1 }, { id: 'staging-directory', cost: 1 }];
const readJson = async url => JSON.parse(await readFile(new URL(url, import.meta.url), 'utf8'));

function stageObservation(row) {
  const { id, value } = row;
  assert.ok(value);
  const after = value.effects.at(-1);
  assert.equal(after.phase, 'after');
  const observed = value.return.status === 'ok' ? 'ok' : value.return.code;
  const residue = after.tree.some(item => item.kind === 'directory' && item.path.endsWith('.partial'));
  const published = after.tree.some(item => item.path === 'published.deck/page');
  return {
    id, answer: observed === 'ok' && published && !residue,
    observations: { 'result-code': observed, 'staging-directory': residue ? 'residual' : 'empty' },
  };
}

function withProvenance(world, row, revision, kind, evidence) {
  return { ...world, provenance: { row, revision, kind, evidence } };
}

function summarize(instance) {
  return { instance, fixed: minimumFixed(instance), adaptive: minimumAdaptive(instance) };
}

export async function buildActual() {
  const [audit, plan, refinement] = await Promise.all([
    readJson('../evidence/audit.json'),
    readJson('../evidence/plan.json'),
    readJson('../refinement/evidence.json'),
  ]);
  const planDeck = plan.pairs.find(row => row.pair.id === 'deck');
  const deck = audit.batches.find(row => row.id === 'deck');
  const baseline = planDeck.pair.base;
  const target = planDeck.pair.target;
  assert.equal(refinement.source.versions[0].revision, baseline);
  assert.equal(refinement.source.versions[1].revision, target);

  const rows = new Map(deck.target.result.rows.map(row => [row.id, row]));
  const published = rows.get('deck/ProjectStage/publish');
  const conflict = rows.get('deck/ProjectStage/conflict-after-new');
  const noCleanup = rows.get('deck/ProjectStage/drop-no-cleanup');
  const registered = new Map(planDeck.static.cases.map(row => [row.id, row]));
  const normal = registered.get(published.id);
  const control = registered.get(noCleanup.id);
  assert.equal(normal.kind, 'real');
  assert.equal(control.kind, 'control');
  assert.equal(registered.get(conflict.id).kind, 'real');
  const { mutation, ...sameInput } = control.input;
  assert.equal(mutation, 'omit-drop-cleanup');
  assert.deepEqual(normal.input, sameInput);
  assert.deepEqual(published.value.return, noCleanup.value.return);
  // Compare the same synthetic initial/prepared trees before distinguishing the final effect.
  assert.deepEqual(published.value.effects.slice(0, 2), noCleanup.value.effects.slice(0, 2));

  const stageReal = withProvenance(stageObservation(published), published.id, target, 'real', 'main-audit');
  const stageControl = withProvenance(stageObservation(noCleanup), noCleanup.id, target, 'control', 'main-audit');
  const stageFailure = withProvenance(stageObservation(conflict), conflict.id, target, 'real', 'main-audit');
  const samePublication = { tests: publicationChecks, worlds: [stageReal, stageControl] };
  const returnOnly = {
    tests: publicationChecks.slice(0, 1),
    worlds: samePublication.worlds.map(world => ({
      ...world, observations: { 'result-code': world.observations['result-code'] },
    })),
  };
  const scriptedConflict = { tests: publicationChecks, worlds: [stageReal, stageControl, stageFailure] };

  const old = refinement.original.rows.find(row => row.id === 'c1-257').value;
  const fresh = refinement.target.rows.find(row => row.id === 'c1-257').value;
  assert.equal(old.capacity, fresh.capacity);
  assert.deepEqual(old.local, fresh.targetTail);
  const pageCases = {
    tests: [{ id: 'compound-cap-outcome', cost: 1 }, { id: 'local-select-outcome', cost: 1 }],
    worlds: [
      withProvenance({ id: 'legacy-local-cap', answer: old.local.status === 'ok',
        observations: { 'compound-cap-outcome': old.local, 'local-select-outcome': old.local } },
      'c1-257/local', baseline, 'real', 'post-audit-refinement'),
      withProvenance({ id: 'guard-moved-up', answer: fresh.local.status === 'ok',
        observations: { 'compound-cap-outcome': fresh.targetTail, 'local-select-outcome': fresh.local } },
      'c1-257/local+targetTail', target, 'isolated-real-source-tail', 'post-audit-refinement'),
    ],
  };
  const adaptive = adaptiveBudget(scriptedConflict, 1);
  return {
    format: 'sbs.separation-actual/1',
    phase: 'post-audit',
    costs: 'unit costs for independent resettable observation projections, not timings',
    provenance: { plan: plan.seal, audit: audit.seal, refinementSource: refinement.source.versions },
    samples: {
      samePublication: summarize(samePublication),
      returnOnly: summarize(returnOnly),
      scriptedConflict: { ...summarize(scriptedConflict), budgetOneCanDecide: adaptive.canDecide },
      pageCases: summarize(pageCases),
    },
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const data = await buildActual();
  const output = new URL('./actual.json', import.meta.url);
  try {
    await writeFile(output, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    assert.deepEqual(data, JSON.parse(await readFile(output, 'utf8')));
  }
  for (const [sample, summary] of Object.entries(data.samples)) {
    console.log(sample, summary.fixed.status, summary.fixed.checks, summary.fixed.cost, summary.adaptive.worstCost);
  }
}

import assert from 'node:assert/strict';
import { normalRow } from './normal.mjs';
import { learn, partition, conflict } from '../../../src/refinement/learn.mjs';
import { compileTable, checkTable, factor, checkFactors } from '../../../src/refinement/table.mjs';
import { actions } from '../model-report.mjs';

const strip = (row) => ({ ...row, state: null });
const summary = ({ path, state, value }) => ({ path, state, value });

export function fitCompletion(plan, observations, selected) {
  const prepare = (p) => strip(normalRow(p, observations));
  const train = [...plan.base, ...plan.extra].map(prepare);
  const fit = learn(train, Object.keys(train[0].features));
  assert.deepEqual(fit.selected, selected);
  const table = compileTable(train, fit.selected);
  const factors = factor(train, fit.selected);
  const test = plan.test.map(prepare);
  return {
    table,
    fit,
    factors,
    individual: checkFactors(factors, test),
    train: partition(train, fit.selected),
    test: partition(test, fit.selected),
    prediction: checkTable(table, test),
  };
}

// This is a new question: start from BEFORE ok and predict both its previous
// outputs and the dirty bit after a subsequent undo. Both actions count.
export function challenges(plan, observations, depth = 8) {
  const eligible = [...plan.base, ...plan.extra, ...plan.test].filter(
    (p) =>
      (depth === 8 ? p.length <= 7 : p.length === depth - 1) &&
      observations[p.slice(0, -1).join(' ')].view.undo,
  );
  return eligible.map((p) => [...p, 'undo']).sort((a, b) => a.length - b.length);
}

export async function observeUndo(paths, observations, replay) {
  const results = {};
  for (const path of paths) {
    const steps = await replay(path);
    for (let i = 1; i < path.length; i++)
      assert.deepEqual(steps[i - 1], observations[path.slice(0, i).join(' ')]);
    results[path.join(' ')] = steps.at(-1).view.dirty;
  }
  return results;
}

function undoRow(path, observations, results) {
  const row = normalRow(path.slice(0, -1), observations, [-1, 1]);
  const afterUndo = results[path.join(' ')];
  assert.equal(typeof afterUndo, 'boolean');
  return { ...row, path, value: { ...row.value, afterUndo } };
}
export function analyzeUndo(paths, observations, results, selected) {
  const make = (path) => undoRow(path, observations, results);
  const train = paths.filter((p) => p.length <= 7).map(make);
  const candidates = Object.keys(train[0].features).filter((k) => !selected.includes(k));
  const prior = (r) => ({ ...r, state: selected.map((k) => r.features[k]) });
  const fit = learn(train.map(prior), candidates);
  const names = [...selected, ...fit.selected];
  const table = compileTable(train, names);
  const factors = factor(train, names);
  const test = paths.filter((p) => p.length === 8).map(make);
  const witness = conflict(train, selected);
  return {
    cost: { train: actions(train.map((r) => r.path)), test: actions(test.map((r) => r.path)) },
    before: {
      train: partition(train, selected),
      test: partition(test, selected),
      example: witness?.map(summary) ?? null,
    },
    fit,
    table,
    factors,
    individual: checkFactors(factors, test),
    after: {
      train: partition(train.map(strip), names),
      test: partition(test.map(strip), names),
      prediction: checkTable(table, test),
    },
  };
}

export function evaluateFrozen(paths, next, observations, results, one, two) {
  function score(data, contract) {
    return {
      actions: actions(data.map((r) => r.path)),
      joint: checkTable(contract.table, data),
      factored: checkFactors(contract.factors, data),
      partition: partition(data.map(strip), contract.table.features),
    };
  }
  return {
    completion: score(
      paths.map((p) => normalRow(p, observations)),
      one,
    ),
    undo: score(
      next.map((p) => undoRow(p, observations, results)),
      two,
    ),
  };
}

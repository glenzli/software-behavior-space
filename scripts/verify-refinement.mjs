import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { normalStudy, recoveryStudy } from '../experiments/paint/refinement/study.mjs';
import { baseline, getMasks, openArchive } from '../experiments/paint/refinement/archive.mjs';
import { explore, follow } from '../src/graph.mjs';
import { triplesIn } from '../src/refinement/greedy.mjs';
import { design, full } from '../experiments/paint/model.mjs';

const input = process.argv.slice(2).find((a) => !a.startsWith('--'));
const { load, identity } = openArchive(
  input ? resolve(input) : baseline,
  process.argv.includes('--current'),
);
const normal = await normalStudy(load);
const recovery = await recoveryStudy(load, getMasks);
for (const [name, data] of Object.entries({ ...normal, ...recovery }))
  assert.deepEqual(data, load(name), name);

const g = explore(design('recovery'), 8);
const masks = getMasks();
const { names, checks, hits, contrasts } = recovery.controls;
const examples = Object.entries(hits).flatMap(([method, v]) =>
  Object.entries(v.hits).map(([mutation, path]) => ({ method, mutation, path })),
);
assert.deepEqual(checks.examples, examples);
assert.equal(checks.pairs.length, contrasts.pairs.length * 2);
for (const [i, { mutation, path, mismatch }] of checks.pairs.entries()) {
  const pair = contrasts.pairs.flat()[i];
  assert.deepEqual(path, pair.path);
  assert.equal(!!mismatch, pair.value);
  const mask = 1 << names.indexOf(mutation);
  const failing = path.findIndex((_, j) => (masks[path.slice(0, j + 1).join(' ')] & mask) !== 0);
  assert.equal(failing, mismatch ? path.length - 1 : -1);
  if (mismatch) {
    assert.deepEqual(mismatch.path, path);
    assert.notDeepEqual(mismatch.actual, mismatch.expected);
  }
}
for (const { id, condition, path, before } of checks.triggers) {
  assert.equal(recovery.cases[id].names[0], condition);
  assert.deepEqual(before, full.state(follow(g.root, path.slice(0, -1)).state));
}
assert.equal(normal.horizon.frozen.completion.factored.wrong, 0);
assert.equal(normal.horizon.frozen.completion.factored.unknown, 0);
assert.equal(normal.horizon.frozen.undo.factored.wrong, 0);
assert.equal(normal.horizon.frozen.undo.factored.unknown, 0);
const [left, right] = normal.twins.completion.throughNine.isolated;
assert.deepEqual(new Set(triplesIn(left.path)), new Set(triplesIn(right.path)));
assert.deepEqual(left.path.slice().sort(), right.path.slice().sort());
assert.deepEqual(left.before, right.before);
assert.notEqual(left.value.dirty, right.value.dirty);
for (const v of Object.values(recovery.controls.audit)) {
  for (const site of Object.values(v.results)) assert.equal(site.quotientAfter.conflicts, 0);
}
console.log('Verified observations, partitions, counterexamples, budgets and transfer scores', identity);

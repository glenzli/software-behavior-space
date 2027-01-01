import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { challenges, verify, verifyLastMatchControl } from './adapter.mjs';

function sealed() {
  return JSON.parse(readFileSync(new URL('./evidence.json', import.meta.url), 'utf8'));
}

test('recomputes every sealed input path and preserves the one-step witness', () => {
  const evidence = sealed();
  const result = verify(evidence);
  assert.equal(result.commonDefaultTraces, 84);
  assert.equal(result.currentTraces, 584);
  assert.equal(result.shortestContinuationSteps, 1);
  const [base, held, equivalent] = challenges(evidence);
  assert.deepEqual(base.coarse, held.coarse);
  assert.deepEqual(base.coarse, equivalent.coarse);
  assert.notDeepEqual(base.answer, held.answer);
  assert.deepEqual(base.answer, equivalent.answer);
  assert.deepEqual(evidence.versions.after.rows.find(([prefix]) => prefix.join('/') === 'hold-baseline'), [
    ['hold-baseline'], [['main', null, [['base-main', 'empty'], ['hold-baseline', 'empty']]]], false,
  ]);
});

test('catches a forged working observation and does not reuse the pre-change store fact', () => {
  const badObservation = sealed();
  const changed = badObservation.versions.after.rows.find(([prefix]) => prefix.join('/') === 'select-default/hold-distinct');
  changed[1][0][1] = 'hold-distinct';
  assert.throws(() => verify(badObservation), /select-default\/hold-distinct/);

  const staleAst = sealed();
  const target = 'src/music/passageVersions.ts#storePassageVersion';
  staleAst.incremental.units[target] = staleAst.versions.before.units[target];
  staleAst.incremental.reused.push(target);
  assert.throws(() => verify(staleAst));
});

test('rejects treating a fifth argument as a supported operation at the earlier revision', () => {
  const wrongArity = sealed();
  wrongArity.versions.before.rows[0][0] = ['hold-distinct'];
  assert.throws(() => verify(wrongArity), /hold-distinct/);
});


test('the separate whole-corpus check exposes identity beyond pool size and contents', () => {
  const result = verify(sealed()).observedCorpus;
  assert.equal(result.pairs, 2048);
  assert.equal(result.disagreements, 295);
  assert.equal(result.checkedExistingGroup, 506);
  assert.equal(result.outsideExistingGroup, 78);
  assert.deepEqual(result.comparisons.map(({ unresolved }) => unresolved), [295, 139, 33, 33, 0]);
  assert.deepEqual(result.minima, [['firstIds']]);
  const [left, right] = result.witness;
  assert.deepEqual(left.coarse, right.coarse);
  assert.deepEqual(left.facets.content, right.facets.content);
  assert.deepEqual(left.facets.poolSize, right.facets.poolSize);
  assert.notDeepEqual(left.answer, right.answer);
});

test('checks the FirstMatch proof fingerprint and the source-level last-match negative control offline', () => {
  const proof = JSON.parse(readFileSync(new URL('./proof.json', import.meta.url), 'utf8'));
  const lean = readFileSync(new URL('./FirstMatch.lean', import.meta.url));
  assert.equal(proof.sha256, createHash('sha256').update(lean).digest('hex'));
  assert.deepEqual(proof.axioms, [
    "'SBS.Transfer.FirstMatch.view_step' depends on axioms: [propext, Quot.sound]",
    "'SBS.Transfer.FirstMatch.observations_eq' depends on axioms: [propext, Quot.sound]",
    "'SBS.Transfer.FirstMatch.view_necessary' depends on axioms: [propext, Classical.choice, Quot.sound]",
    "'SBS.Transfer.FirstMatch.last_match_insufficient' does not depend on any axioms",
  ]);
  verifyLastMatchControl(proof.control, sealed());
  const tampered = structuredClone(proof.control);
  tampered.changed.after = tampered.original.after;
  assert.throws(() => verifyLastMatchControl(tampered, sealed()));
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { atom, matchFrame, negate } from '../src/transfer/frame.mjs';
import { verifyFrame } from '../experiments/transfer/frame.mjs';

const source = { scope: 'typed fixtures', domain: 'demo:fixed-version', evidence: ['specified'], assumptions: [] };
const effect = {
  format: 'sbs.effect/1', action: 'edit', atoms: ['special'], guard: true,
  mayWrites: [{ fields: ['tracked'], when: atom('special') }], unresolved: [],
  coverage: 'complete-in-domain', source,
};
const observation = {
  format: 'sbs.observation/1', id: 'view', dependencies: ['tracked'], coverage: 'complete-in-domain', source,
};

test('frame solves the boundary and is conditional on the supplied effects', () => {
  const results = matchFrame({ effect, observation });
  assert.equal(results.verdict, 'partial-frame');
  assert.equal(results.basis, 'conditional-on-effect-and-observation');
  assert.deepEqual(results.requiredAtoms, { special: false });
  assert.equal(matchFrame({ effect, observation, context: negate(atom('special')) }).verdict, 'frame');
  assert.equal(matchFrame({ effect, observation, context: atom('special') }).verdict, 'needs-check');
  assert.equal(matchFrame({ effect, observation, context: false }).verdict, 'no-valuation');
});

test('competing revisions or state universes cannot share a frame conclusion by name', () => {
  const unrelated = { ...observation, source: { ...source, domain: 'other:fixed-version' } };
  assert.equal(matchFrame({ effect, observation: unrelated }).verdict, 'refused');
});

test('opaque effects and an open observer fail to provide a frame guarantee', () => {
  const override = { ...effect, unresolved: [{ effect: 'foreign callback', when: true }] };
  const untracked = { ...observation, dependencies: ['untracked'] };
  assert.equal(matchFrame({ effect: override, observation: untracked }).verdict, 'unknown');
  assert.equal(matchFrame({ effect, observation: { ...untracked, coverage: 'open' } }).verdict, 'unknown');
});

test('dropping the write condition removes the frame result', () => {
  const unrestricted = { ...effect, mayWrites: [{ fields: ['tracked'], when: true }] };
  assert.equal(matchFrame({ effect: unrestricted, observation, context: negate(atom('special')) }).verdict,
    'needs-check');
  assert.equal(matchFrame({ effect: { ...effect, guard: undefined }, observation }).verdict, 'refused');
});

test('the C++ and TypeScript cases disagree only where their observations or covered conditions change', () => {
  const { examples, native } = verifyFrame();
  assert.equal(examples.shadowOriginal.verdict, 'frame');
  assert.equal(examples.shadowObserveRevision.verdict, 'needs-check');
  assert.equal(examples.shadowMutantZero.verdict, 'needs-check');
  assert.equal(examples.shadowMutantNonzero.verdict, 'frame');
  assert.equal(native.shadow.hit.mutant, true);
  assert.equal(examples.rhythmHold.verdict, 'frame');
  assert.equal(examples.rhythmNewCandidate.verdict, 'needs-check');
  assert.equal(native.rhythm.hold.workingChange, false);
  assert.equal(native.rhythm.hold.poolChange, true);
  assert.equal(examples.rhythmForceAdvance.verdict, 'needs-check');
  assert.equal(native.rhythm.forcedAdvance.workingChange, true);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchLaw, matchRelation } from '../src/transfer/laws.mjs';
import { lawExamples, rhythmRequirements, verifyLawProof } from '../experiments/transfer/laws.mjs';
import { readTransfer } from '../experiments/transfer/run.mjs';

const post = { op: 'eq', value: 'yes' };
const bound = (values) => ({ values, evidence: ['finite-experiment'] });
const query = (lower, upper) => ({
  kind: 'bounds', scope: 'test', post, lower: bound(lower), upper: upper ? bound(upper) : null,
});
const verdict = (lower, upper) => matchLaw(query(lower, upper)).verdict;

test('bounds distinguish witnessed, possible, forced, and empty outcomes', () => {
  assert.equal(verdict(['yes'], ['yes']), 'nonempty-guarantee');
  assert.equal(verdict(['yes'], ['yes', 'no']), 'unknown');
  assert.equal(verdict(['yes'], null), 'unknown');
  assert.equal(verdict(['no'], null), 'refuted');
  assert.equal(verdict(['no'], ['no']), 'unavoidable-violation');
  assert.equal(verdict([], ['no']), 'unknown');
  assert.equal(verdict([], ['yes']), 'unknown');
  assert.equal(verdict([], []), 'no-path');
  assert.equal(verdict(['no'], ['yes']), 'refused');
});

test('asserted upper labels stay conditional and missing evidence refuses the application', () => {
  const withIDs = query(['yes'], ['yes']);
  const result = matchLaw(withIDs);
  assert.equal(result.basis, 'conditional-on-submitted-bounds');
  assert.equal(result.premises[1].status, 'provided');
  const absent = { ...withIDs, upper: { values: ['yes'], evidence: [] } };
  assert.equal(matchLaw(absent).verdict, 'refused');
});

test('an incompatible requirement needs a demanded outcome shared by both clauses', () => {
  const contract = rhythmRequirements();
  assert.equal(matchLaw(contract).verdict, 'requirement-conflict');
  assert.equal(matchLaw({ ...contract, existence: { required: false } }).verdict, 'refused');
  const harmless = structuredClone(contract);
  harmless.clauses[1].post = { op: 'eq', path: ['other'], value: 'select-default' };
  assert.equal(matchLaw(harmless).verdict, 'unknown');
});

test('the same rules classify the Shadow refinement and archived real transitions', async () => {
  const { relation: rhythm } = await readTransfer('rhythm');
  const { relation: wave } = await readTransfer('wave');
  const result = lawExamples({ rhythm, wave });
  assert.equal(result.shadow.coarse.verdict, 'unknown');
  assert.equal(result.shadow.refined.verdict, 'nonempty-guarantee');
  assert.equal(result.shadow.cap.verdict, 'refuted');
  for (const observed of [result.openRelations.rhythm, result.openRelations.wave]) {
    assert.equal(observed.basis, 'verified-archive-facts');
    assert(observed.projections.some(({ verdict }) => verdict === 'reject-merge'));
    assert(observed.bounds.every(({ result: boundResult }) => boundResult.verdict === 'unknown'));
  }
  assert(result.rhythmExplicitPost.bounds.some(({ result: boundResult }) => boundResult.verdict === 'refuted'));
  const malformedPost = matchRelation(rhythm, { post: { op: 'eq', path: ['unknown-field'], value: 1 } });
  assert(malformedPost.bounds.every(({ result: boundResult }) => boundResult.verdict === 'refused'));
});

test('external relations receive whole-input validation and are conditional on submitted facts', async () => {
  const { relation } = await readTransfer('rhythm');
  const submitted = matchRelation(relation);
  assert.equal(submitted.basis, 'conditional-on-submitted-facts');
  assert.equal(submitted.projections[0].basis, 'conditional-on-submitted-facts');
  const empty = structuredClone(relation);
  empty.facts = [];
  assert.equal(matchRelation(empty).status, 'unknown-no-facts');
  empty.source.evidenceDigest = 'unverified';
  const malformedEmpty = matchRelation(empty);
  assert.equal(malformedEmpty.verdict, 'refused');
  assert(!Object.hasOwn(malformedEmpty, 'bounds'));
  const invalid = structuredClone(relation);
  invalid.facts[0].provenance.rowNumber = 999;
  const malformedNonempty = matchRelation(invalid);
  assert.equal(malformedNonempty.verdict, 'refused');
  assert(!Object.hasOwn(malformedNonempty, 'bounds'));
});

test('the archived Lean record matches the source and the required negative controls', () => {
  const proof = verifyLawProof();
  assert.equal(proof.claims.length, 12);
  assert(proof.claims.every(({ axioms }) => axioms.length === 0));
  assert.deepEqual(proof.controls.map(({ name }) => name), ['Witnessless', 'Unframed']);
});

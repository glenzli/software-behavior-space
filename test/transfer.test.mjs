import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  analyzeProjection, checkCandidateCertificate, checkProjectionCounterexample,
  checkedProjection, compileRelation, jsonDigest,
} from '../src/transfer/challenge.mjs';

const spec = {
  id: 'fixture', repo: 'sample-one', peerRepo: 'sample-two', before: 'a'.repeat(40), after: 'b'.repeat(40),
};
const evidence = { fixture: { a: 1, b: 2 } };

function row(id, answer, fields = {}, extra = {}) {
  return { id, scope: 'same revision and observation', prefix: id, coarse: { a: 1, b: 2 },
    facets: fields, continuation: 'request', answer, ...extra };
}

test('same observation with differently ordered JSON keys still gives a checked witness', () => {
  const r = compileRelation(spec, evidence, [
    row('one', 0, { candidate: 0 }, { post: { working: 'new' }, guard: { permitted: 'fixture' } }),
    row('two', 1, { candidate: 1 }, { coarse: { b: 2, a: 1 } }),
  ]);
  assert.equal(r.world, 'open');
  assert.equal(r.source.evidenceDigest, jsonDigest({ fixture: { b: 2, a: 1 } }));
  assert.deepEqual(r.source.revisions.map(revision => revision.repo), ['sample-one', 'sample-two']);
  assert.deepEqual(r.facts[0].guard, { kind: 'witnessed', condition: { permitted: 'fixture' } });
  assert.deepEqual(r.facts[0].post, { kind: 'observed', value: { working: 'new' } });
  assert.deepEqual(r.facts[1].post, { kind: 'unknown' });
  assert.deepEqual(r.facts[1].provenance.rowNumber, 2);

  const [result] = checkedProjection(r).scopes;
  const [witness] = result.counterexamples;
  assert.equal(result.status, 'refuted');
  assert(checkProjectionCounterexample(r, witness));
  assert(!checkProjectionCounterexample(r, { ...witness, rightOutcome: witness.leftOutcome }));
  assert(!checkProjectionCounterexample(r, { ...witness, right: 'unrecorded' }));
  const forged = structuredClone(r);
  forged.facts[1].action = 'new request';
  assert(!checkProjectionCounterexample(forged, witness));
});

test('separate scopes cannot imply a witness and unsupported actions supply no pair', () => {
  const r = compileRelation(spec, evidence, [
    row('one', 'permitted'),
    row('two', 'same request on another revision', {}, { scope: 'another' }),
    row('unsupported', 'missing old endpoint', {}, { status: 'unsupported' }),
    row('timeout', 'operation may complete', {}, { status: 'unknown' }),
  ]);
  const [single, other] = checkedProjection(r).scopes;
  assert.equal(single.unavailableFacts, 2);
  assert.equal(single.comparableFacts, 1);
  assert.equal(single.status, 'unknown');
  assert.equal(other.status, 'unknown');
  assert.equal(single.candidates.reason, 'no-comparable-pair');
  assert.equal(r.facts[2].guard.kind, 'unsupported');
  assert.equal(r.facts[2].outcome.kind, 'unsupported');
  assert.equal(r.facts[3].outcome.kind, 'unknown');

  const explicit = compileRelation(spec, evidence, [
    row('one', 'guard refused', { input: false }, { status: 'rejected' }),
    row('two', 'success', { input: true }),
  ]);
  assert.equal(explicit.facts[0].guard.kind, 'witnessed');
  assert.equal(checkedProjection(explicit).scopes[0].differentAnswers, 1);
});

test('checks all tied minima, records an insufficient facet, and respects the field budget', () => {
  const r = compileRelation(spec, evidence, [
    row('one', 'A1', { a: 0, b: 0 }),
    row('two', 'A2', { a: 1, b: 1 }),
    row('three', 'B1', { c: 0, d: 0 }, { continuation: 'another request' }),
    row('four', 'B2', { c: 1, d: 1 }, { continuation: 'another request' }),
    row('five', 'unknown field in the paired row', { hidden: true }, { scope: 'missing facet' }),
    row('six', 'different', {}, { scope: 'missing facet' }),
    row('seven', { x: 1, y: 2 }, {}, { scope: 'control' }),
    row('eight', { y: 2, x: 1 }, {}, { scope: 'control' }),
  ]);
  const [disagreement, missing, control] = checkedProjection(r).scopes;
  const cert = disagreement.candidates;
  assert.equal(cert.size, 2);
  assert.deepEqual(cert.sets, [['a', 'c'], ['a', 'd'], ['b', 'c'], ['b', 'd']]);
  assert(checkCandidateCertificate(r, cert));
  assert(!checkCandidateCertificate(r, { ...cert, sets: cert.sets.slice(1) }));
  assert(!checkCandidateCertificate(r, { ...cert, size: 1, sets: [['a']] }));
  assert(!checkCandidateCertificate(r, { ...cert, sets: [['a', 'c', 'd']] }));
  assert.equal(missing.candidates.status, 'insufficient');
  assert.equal(control.status, 'sample-compatible');
  assert.deepEqual(control.candidates.sets, [[]]);
  const bounded = checkedProjection(r, { fieldBudget: 3 }).scopes[0];
  assert.equal(bounded.status, 'refuted');
  assert.equal(bounded.candidates.status, 'unknown');
  assert.equal(bounded.candidates.reason, 'field-budget');
  assert.equal(analyzeProjection(r, { fieldBudget: 0 }).scopes[0].candidates.status, 'unknown');
});

test('the public command verifies and exports the Rhythm relation offline', () => {
  const entry = fileURLToPath(new URL('../scripts/sbs.mjs', import.meta.url));
  const command = (...args) => JSON.parse(execFileSync(process.execPath, [entry, 'transfer', ...args, '--json'], { encoding: 'utf8' }));
  const [verified] = command('verify', 'rhythm');
  assert.equal(verified.status, 'verified');
  const exported = command('ir', 'rhythm');
  assert.equal(exported.format, 'sbs.relation/1');
  assert.equal(exported.facts.length, 3);
  const results = command('explain', 'rhythm');
  assert.equal(results.scopes[0].differentAnswers, 2);
  assert(checkProjectionCounterexample(exported, results.scopes[0].counterexamples[0]));
  assert(command('list').some(item => item.id === 'rhythm' && item.status === 'available'));
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { capture, verify } from './index.mjs';
import { recognize } from './scan.mjs';
import { check, qualify } from '../../../src/recognize/index.mjs';

const value = verify();
const readJson = relative => JSON.parse(readFileSync(new URL(relative, import.meta.url), 'utf8'));

test('pinned Clang operations identify a typed boolean slot with an unclosed acquire gap', () => {
  const { record, timing } = value;
  assert.equal(record.status, 'matched');
  assert.equal(record.slot.initial, false);
  assert.equal(record.slot.guard, 'assert-absent');
  assert.equal(record.slot.gap, 'unclosed');
  assert(record.guardGap.some(step => step.op === 'call'));
  assert.equal(record.conditions.unconditionalRuntimeRejection, 'unknown');
  assert(record.acquire.guard.position < record.acquire.reserve.position);
  assert(record.acquire.reserve.position < record.acquire.handoff.position);
  assert(record.completion.read.position < record.completion.release.position);
  assert(record.completion.exits.some(exit => exit.call === record.completion.read.call
    && exit.occupancyBeforeOperation === true && exit.unconditionalOccupancyOnExit === null));
  assert.deepEqual([timing.frontendMs, timing.compileMs, timing.nativeRunMs], [null, null, null]);
});

test('the 24 archived observations distinguish result return, exception, delayed consumption and reopening', () => {
  const { rows, witnesses } = value.observations;
  assert.equal(rows.length, 24);
  const hit = id => rows.find(row => row.id === id);
  for (const { before, after } of [witnesses.normalRelease, witnesses.errorReturnRelease, witnesses.deferredOccupied]) {
    assert.deepEqual([hit(before).occupied, hit(after).occupied], [true, false]);
  }
  const { released, held } = witnesses.visibleCollision;
  assert.equal(hit(released).callback, hit(held).callback);
  assert.equal(hit(released).futureRunning, hit(held).futureRunning);
  assert.notEqual(hit(released).occupied, hit(held).occupied);
  assert.equal(hit(released).result.error, true);
  assert(!Object.hasOwn(hit(held), 'result'));
  assert.equal(witnesses.inadmissibleReentry.measured, false);
  assert.deepEqual(Object.values(witnesses.reopened).map(id => hit(id).occupied), [false, true, false]);
});

test('renaming preserves extraction while release order, wrong operands and unresolved paths do not', () => {
  const [renamed, early, different, missing, unknown] = value.controls;
  assert.equal(renamed.status, 'matched');
  assert.notEqual(renamed.slot.field, value.record.slot.field);
  assert.equal(early.status, 'mismatch');
  assert.equal(early.exception.occupancyBeforeOperation, false);
  assert.equal(different.status, 'mismatch');
  assert.equal(different.slot.operand, 'unconfirmed');
  assert.equal(missing.status, 'mismatch');
  assert.equal(unknown.status, 'unknown');
  const { syntax, storage } = readJson('../../retry/shadow/plan.json').static;
  const method = syntax[value.record.completion.method];
  method.body[value.record.completion.read.position].type = 'bool';
  assert.equal(recognize({ syntax, storage }).status, 'mismatch');
});

test('the same generic kernel preserves the identified slot without certifying runtime interception', () => {
  const contract = readJson('../contract.json');
  const certificate = qualify(value.record, contract);
  assert.equal(check(value.record, contract, certificate), true);
  assert.equal(certificate.sites.length, 1);
  const [site] = certificate.sites;
  assert.equal(site.verdict, 'UNKNOWN');
  assert.equal(site.line, value.record.acquire.guard.at.line);
  assert(site.premises.some(p => p.id === 'absence-dominates-write' && p.observed === 'assert-absent' && p.status === 'open'));
  assert(site.premises.some(p => p.id === 'clear-check-write-gap' && p.observed === 'unclosed' && p.status === 'open'));
  assert.equal(site.identityDigest, null);
  assert.equal(site.claims.whileHeld.verdict, 'UNKNOWN');
  assert.deepEqual(capture().record, value.record);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileText } from '../contract-text.mjs';
import { verifyDirectory } from '../verify.mjs';
import { ask, matchRecorded } from './ask.mjs';

const evidence = verifyDirectory(fileURLToPath(new URL('../evidence/', import.meta.url)),
  'af4a3fd199beaa001d2dc2ea6f3ad05e8ef6f07fb39cb3b6618f13f9d71006ee');
const contract = name => JSON.parse(readFileSync(new URL('../contracts/' + name + '.json', import.meta.url), 'utf8'));

test('asking the saved request IR finds the exact repair of the coarse observation', () => {
  const raw = compileText(readFileSync(new URL('./request.sbs.txt', import.meta.url), 'utf8'));
  const response = ask(evidence, 'shadow_request', raw);
  assert.equal(response.source.revision.slice(0, 7), 'cbc18af');
  assert.equal(response.verdict, 'holds-in-model');
  assert.deepEqual(response.observation.minimumAdditions.returns.sets, [['first']]);
  assert.equal(response.observation.coarseReturns.native.first.status, 'confirms');
  assert.equal(response.observation.coarseReturns.native.cold.status, 'confirms');
});

test('applying the old contract to the expanded input domain rechecks the wand counterexample from recorded returns', () => {
  const response = ask(evidence, 'paint_expanded', contract('legacy'), '6f74096');
  assert.equal(response.verdict, 'model-counterexample');
  assert.deepEqual(response.counterexample.input, { tool: 'wand' });
  assert.equal(response.counterexample.native.first.status, 'confirms');
  assert.equal(response.counterexample.native.cold.status, 'confirms');
  assert.equal(response.counterexample.native.first.verdict.obligations[0].value, false);
});

test('scope and domain mismatches cannot claim fresh product behavior', () => {
  const raw = contract('legacy');
  const widened = structuredClone(raw);
  widened.params[0].values.push('synthetic_unknown_tool');
  const mismatch = ask(evidence, 'paint_expanded', widened);
  assert.equal(mismatch.verdict, 'unknown');
  assert.match(mismatch.reason, /超出 IR/);
  const int = { ...raw, params: [{ name: 'tool', type: 'int', values: [1] }] };
  assert.equal(ask(evidence, 'paint_expanded', int).verdict, 'unknown');
  assert.match(ask(evidence, 'shadow_timer', contract('unsupported')).reason, /QTimer/);
  assert.throws(() => ask(evidence, 'paint_expanded', raw, '1111111'), /没有唯一/);
});

test('fresh evidence requires both native steps and exact arguments after the real state update', () => {
  const raw = contract('request');
  const index = evidence.plan.cases.findIndex(row => row.id === 'shadow_request');
  const version = evidence.plan.cases[index].revisions.at(-1);
  const native = evidence.run.cases[index].revisions.at(-1);
  const sample = native.rows[0];
  const before = sample.input;
  assert.equal(matchRecorded(raw, version.extraction.ir, before, { rows: [sample] }).status, 'observed');
  const shortened = { ...raw, steps: [raw.steps[0]], ensures: [raw.ensures[2]], observe: undefined };
  assert.equal(matchRecorded(shortened, version.extraction.ir, before, { rows: [sample] }).status, 'unknown');
  const stale = structuredClone(sample);
  stale.frames[1].input.autosave_requested_ = false;
  assert.equal(matchRecorded(raw, version.extraction.ir, before, { rows: [stale] }).status, 'unknown');
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { verifyOverlap } from './cli.mjs';

const expected = '59d0ca6f91fd3987893ea4c9cc5a156c66f1bb438b6968a6db62a4af63905bb9';
const data = (name) => JSON.parse(readFileSync(new URL('./' + name, import.meta.url), 'utf8'));
const plan = data('plan.json');
const evidence = data('evidence.json');

test('a common in-flight read and missing A receipt allow opposite outcomes for B', () => {
  const summary = verifyOverlap(plan, evidence, expected);
  assert.deepEqual(summary.earlySame, { head: 'old', aCommits: 0, bCommits: 0 });
  assert.deepEqual(summary.totals, [1, 1, 2]);
  assert.equal(summary.staleRetry.reply, 'head-conflict');
  assert.equal(summary.rollbackRetry.receipt, 'B');
  assert.equal(summary.retargeted.expected, 'A');
});

test('a resealed A receipt attributed to B is rejected', () => {
  const changed = structuredClone(evidence);
  const row = changed.rows.find(({ id }) => id === 'rollback-lost');
  row.second.receipt = 'A';
  delete changed.seal;
  assert.throws(() => verifyOverlap(plan, { ...changed, seal: jsonDigest(changed) }, expected));
});

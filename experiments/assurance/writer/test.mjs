import assert from 'node:assert/strict';
import test from 'node:test';
import { extract, run, versions } from './adapter.mjs';
import { checkReviewedClosure, tokenize } from './source.mjs';

const cases = await Promise.all(versions.map(extract));
const row = (index, id) => cases[index].cases.find((item) => item.id === id);

test('transaction mode comes from the fixed selected entry and changes the predicted WAL race', () => {
  assert.deepEqual(cases.map(({ ir }) => ir.transaction), ['deferred', 'immediate', 'immediate']);
  const old = row(0, 'after_check').predicted;
  const newer = row(1, 'after_check').predicted;
  assert.equal(old.facts.reply, 'busy-snapshot');
  assert.equal(old.facts.rivalCommits, 1);
  assert.equal(newer.facts.acknowledged, true);
  assert(newer.events.indexOf('rival-busy') < newer.events.indexOf('target-commit'));
  assert(newer.events.indexOf('rival-head-conflict') > newer.events.indexOf('reply-ok'));
});

test('identical response shape does not constrain durable publication', () => {
  const apparent = ['before_send', 'before_commit', 'after_commit', 'prior_head_no_reply'].map((id) => row(2, id).predicted.facts);
  assert.deepEqual(apparent.map(({ reply }) => reply), Array(4).fill('actor-unavailable'));
  assert.deepEqual(apparent.map(({ targetCommits, rivalCommits }) => [targetCommits, rivalCommits]), [[0, 0], [0, 0], [1, 0], [0, 1]]);
  assert.deepEqual(row(2, 'before_commit').predicted.events.slice(-3), ['target-staged', 'drop-before-commit', 'reply-lost']);
});

test('only the unreachable commit path can reuse across the transaction-mode change', () => {
  function same(index) {
    return cases[index].cases.filter(({ id, deps }) => JSON.stringify(deps) === JSON.stringify(row(index + 1, id).deps)).map(({ id }) => id);
  }
  assert.deepEqual(same(0), ['before_send']);
  assert.equal(same(1).length, 8);
  const helpers = { ...cases[0].ir.checkedHelperTokens, ensure_ref_expectation: 'unreviewed-token-shape' };
  assert.throws(() => checkReviewedClosure(helpers), /超出已审阅/);
});

test('comments, raw strings and lifetimes do not introduce Rust declarations', async () => {
  const tokens = tokenize('/* { /* fn hiding */ } */ r#"fn hidden()"# fn actual<T: \'static>() { let x = b\'q\'; }');
  assert.equal(tokens.filter(({ value }) => value === 'fn').length, 1);
  assert.deepEqual(await run(versions[0], []), []);
  await assert.rejects(run(versions[0], ['unregistered']), /未声明/);
});

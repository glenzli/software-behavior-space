import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { audit } from '../../experiments/commitment/capture.mjs';
import { solve } from '../../src/commitment/decision.mjs';
import { check, problems, issue, summary } from '../../src/commitment/certificate.mjs';
import { readAttempt, obligation } from '../../src/commitment/obligations.mjs';

const load = name => JSON.parse(readFileSync(new URL('../../experiments/commitment/' + name + '.json', import.meta.url)));
const request = load('recovery');
const one = load('receipts/book1'), two = load('receipts/book2');
const proof = load('receipts/book2-proof');
const tools = proof.tools;

function reseal(doc) {
  const { seal, ...body } = doc;
  return { ...body, seal: jsonDigest(body) };
}

test('explicit post-count reference agrees with the obligation for every bounded prefix', () => {
  for (const sink of ['append', 'ensure']) for (const action of request.actions) {
    for (let installs = 0; installs <= 3; installs++) for (let writes = 0; writes <= 3; writes++) {
      const eligible = action !== 'resumeLocal' || installs > 0;
      const final = installs + Number(action === 'repeat' && (sink === 'append' || !installs));
      const local = writes + Number(action !== 'accept');
      assert.equal(obligation({ installs, writes }, action, sink), eligible && final === 1 && local === 1 ? 'YES' : 'NO');
    }
  }
  assert.equal(obligation({ installs: 0, writes: 0 }, 'repeat', 'unqualified'), 'UNKNOWN');
});

test('no commit follows from a receipt or cleanup, and partial attempts cannot enter a settled proof', () => {
  const attempt = (...events) => ({ events: ['add', ...events, 'delete'], result: 'error', held: false });
  assert.equal(readAttempt(attempt('invoke', 'receipt')).installs, 0);
  assert.equal(readAttempt(attempt('invoke', 'commit')).read.receipt, false);
  for (const row of [attempt('receipt'), attempt('local'), attempt('invoke', 'apply'),
    attempt('invoke', 'commit', 'commit'), attempt('invoke', 'receipt', 'apply', 'local', 'local'),
    { ...attempt(), held: true }, { ...attempt(), result: 'pending' }]) assert.throws(() => readAttempt(row));
});

test('source observations yield a policy using two bits or one under stable coalescing', () => {
  for (const v of ['book1', 'book2']) {
    const doc = audit(v, load('receipts/' + v));
    const cases = problems(doc, request);
    const cert = issue(doc, request, tools, cases, solve);
    assert(check(doc, request, tools, cert));
    assert.deepEqual(cert, load('receipts/' + v + '-proof'));
    const { verdicts: out } = summary(doc, cert);
    assert.deepEqual(out.append.strategies.map(s => s.observe), [['installed', 'applied']]);
    assert.deepEqual(out.ensure.strategies.map(s => s.observe), [['applied']]);
    assert.deepEqual(out.append.prefixOnly.obstruction, ['beforeCommit', 'lostReceipt']);
    assert.deepEqual(out.ensure.prefixOnly.obstruction, ['beforeApply', 'afterApply']);
    assert.equal(out.unqualified.full.status, 'UNKNOWN');
    assert.equal(out.append.histories, v === 'book1' ? 8 : 6);
    assert.equal(doc.counts.append.repeatSafe.length, 2);
    assert.equal(doc.counts.ensure.repeatSafe.length, v === 'book1' ? 6 : 5);
  }
});

test('late effect and settled failure agree through two full actions and need different repeat answers', () => {
  for (const doc of [one, two]) {
    for (const sink of ['append', 'ensure']) {
      assert.deepEqual(doc.delayed[sink].attempts, doc.records.find(r => r.sink === sink && r.fault === 'beforeCommit').attempts);
      assert.equal(doc.delayed[sink].externalCount, sink === 'append' ? 2 : 1);
    }
  }
  const { verdicts } = summary(two, proof);
  assert.deepEqual(verdicts['eligibility-append'].withoutOutstanding.obstruction, ['beforeCommit', 'delayed']);
  assert.deepEqual(verdicts['eligibility-append'].strategies.map(x => x.observe), [['installed', 'outstanding']]);
  assert.deepEqual(verdicts['eligibility-ensure'].strategies.map(x => x.observe), [['applied']]);
});

test('success can be incomplete across downstream obligations after a same-value retry', () => {
  const { verdicts, local } = summary(two, proof);
  assert(local.every(row => row.active && row.trace.at(-1) === 'return'));
  assert.deepEqual(local.map(row => [row.undo, row.published, row.dirty]), [
    [true, true, true], [true, true, true], [false, false, false], [true, false, false],
  ]);
  assert.deepEqual(verdicts.continuation.strategies.map(s => s.observe), [['undo', 'published'], ['undo', 'dirty']]);
  assert.equal(verdicts.continuation.prefixOnly.status, 'UNSAT');
});

test('a restriction to unconditional retry cannot invent a recovery action even with full reads', () => {
  const restricted = { ...request, actions: ['repeat'] };
  const cert = issue(two, restricted, tools, problems(two, restricted), solve);
  assert(check(two, restricted, tools, cert));
  for (const name of ['append', 'ensure']) {
    const c = cert.claims[name].certificate;
    assert(c.profiles.every(profile => profile.status === 'UNSAT'));
    assert.deepEqual(c.minimal, []);
  }
});

test('changed source, request, operation identity, ledger or certificate cannot reuse the old proof', () => {
  assert.throws(() => audit('book2', one), /STALE_SOURCE/);
  assert.throws(() => check(one, request, tools, proof), /STALE_EVIDENCE/);
  assert.throws(() => check(two, load('client'), tools, proof), /STALE_REQUEST/);
  assert.throws(() => check(two, request, { ...tools, extra: 'new' }, proof), /STALE_CERTIFICATE/);
  for (const edit of [
    x => { x.records[2].attempts[0].events.splice(2, 1); },
    x => { x.delayed.append.late.fromAttempt = 1; },
    x => { x.local[2].dirty = true; },
    x => { x.ir.localRetry = 'none'; },
    x => { x.sources.files.native.sha256 = 'different'; },
  ]) {
    const mutated = structuredClone(two);
    edit(mutated);
    assert.throws(() => audit('book2', reseal(mutated)));
  }
  for (const edit of [
    x => { x.claims.ensure.certificate.minimal = [0]; },
    x => { x.claims.append.problem.rows[0].verdict[0] = 'UNKNOWN'; },
    x => { delete x.claims.unqualified; },
    x => { x.scope.liveRuntime = 'SAT'; },
  ]) {
    const mutated = structuredClone(proof);
    edit(mutated);
    assert.throws(() => check(two, request, tools, reseal(mutated)));
  }
});

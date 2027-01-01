// Independent predictions at the admitted cut. No untrusted code or fixture
// implementation is used here. Only one injection, settled calls, stable ID.
import assert from 'node:assert/strict';
import { readAttempt, obligation } from '../../src/commitment/obligations.mjs';

export const faults = ['preflight', 'beforeCommit', 'lostReceipt', 'afterReceipt',
  'beforeApply', 'afterApply', 'staleBefore', 'staleAfter', 'none'];
export const environments = ['append', 'ensure'];

export function predict(ir, fault, sink) {
  assert(faults.includes(fault) && environments.includes(sink)
    && ['none', 'stale-revision'].includes(ir.localRetry), 'UNSUPPORTED_CONTRACT');
  const stale = fault === 'staleBefore' || fault === 'staleAfter';
  const retryLocal = ir.localRetry === 'stale-revision' && stale;
  const events = ['add'];
  if (fault !== 'preflight') {
    events.push('invoke');
    if (fault !== 'beforeCommit') {
      events.push('commit');
      if (fault !== 'lostReceipt') {
        events.push('receipt');
        if (fault !== 'afterReceipt') {
          events.push('apply');
          if (!['beforeApply', 'staleBefore'].includes(fault)) events.push('local');
          if (retryLocal) events.push('apply', 'local');
        }
      }
    }
  }
  events.push('delete');
  const result = fault === 'none' || retryLocal ? 'ok' : 'error';
  const attempts = [{ events, result, held: false }];
  if (result === 'error') {
    const install = sink === 'append' || !events.includes('commit');
    attempts.push({ events: ['add', 'invoke', ...(install ? ['commit'] : []),
      'receipt', 'apply', 'local', 'delete'], result: 'ok', held: false });
  }
  return attempts;
}

export function inspect(ir, records) {
  assert.equal(records.length, faults.length * environments.length);
  const summaries = {};
  for (const [i, sink] of environments.entries()) {
    const failed = [], repeatSafe = [], duplicate = [], internal = [];
    let commands = 0, actions = 0;
    for (const [j, fault] of faults.entries()) {
      const expected = predict(ir, fault, sink);
      const entry = records[i * faults.length + j];
      assert.deepEqual(entry, { fault, sink, attempts: expected }, 'TRACE_DISAGREEMENT_' + fault);
      const parts = entry.attempts.map(readAttempt);
      actions += parts.length;
      commands += parts.filter(p => p.read.invoked).length;
      const total = key => parts.reduce((n, p) => n + p[key], 0);
      const installs = total('installs'), writes = total('writes');
      const fulfilled = installs === 1 && writes === 1;
      if (parts.length === 2) {
        failed.push(fault);
        assert.equal(obligation(parts[0], 'repeat', sink), fulfilled ? 'YES' : 'NO');
        if (fulfilled) repeatSafe.push(fault);
      }
      if (parts[0].tries > 1) internal.push(fault);
      if (!fulfilled) duplicate.push({ fault, installs, writes });
    }
    summaries[sink] = { failed, repeatSafe, duplicate, internal, commands, actions };
  }
  return summaries;
}

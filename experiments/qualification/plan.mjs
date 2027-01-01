import assert from 'node:assert/strict';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { evaluate } from './static/index.mjs';

// The planner receives only the two static cuts, a pinned input table and old observations.
// There is no execution callback and no target evidence argument.
export function plan(rows, oldIR, targetIR, prior) {
  assert.deepEqual(prior.map(p => p.id), rows.map(row => row.id));
  const groups = new Map();
  const decisions = rows.map(({ id, args, rule, expect }, i) => {
    const old = evaluate(oldIR, args);
    const next = evaluate(targetIR, args);
    assert(old.kind === 'known' && typeof prior[i].value === 'boolean' && old.value === prior[i].value,
      '旧版原件与模型不符，停止签发 ' + id);
    const priorReads = jsonDigest(old.reads);
    const rebound = priorReads !== jsonDigest(next.reads);
    if (next.kind === 'unknown') {
      return { id, action: 'unknown', priorReads, rebound, reason: next.reason, reads: next.reads };
    }
    assert(next.kind === 'known' && typeof next.value === 'boolean' && next.trace.length > 0);
    const key = { rule, expect, reads: next.reads, trace: next.trace };
    const fingerprint = jsonDigest(key);
    if (!groups.has(fingerprint)) groups.set(fingerprint, {
      id: 'c' + groups.size, ...key, value: next.value, representative: null,
    });
    const group = groups.get(fingerprint);
    assert.equal(group.value, next.value, '同一读集与原子轨迹产生不同值，须加细');
    const same = old.value === next.value;
    if (!same && group.representative === null) group.representative = id;
    return { id, action: same ? 'transfer' : 'reacquire', group: group.id, priorReads, rebound,
      satisfies: next.value === expect };
  });
  const classes = [...groups.values()];
  const selected = classes.map(c => c.representative).filter(id => id !== null);
  return { decisions, classes, selected };
}

// A discrepancy invalidates this transport. It is never used to repair a sealed prediction.
export function resolve(decision, previous, selected) {
  assert.deepEqual(selected.map(r => r.id), decision.selected);
  const byId = new Map(selected.map(r => [r.id, r.value]));
  const groups = new Map(decision.classes.map(c => [c.id, c]));
  const failed = [];
  const rows = decision.decisions.map((item, i) => {
    assert.equal(item.id, previous[i].id);
    if (item.action === 'unknown') return { id: item.id, via: 'unknown' };
    const group = groups.get(item.group);
    const transfer = item.action === 'transfer';
    const value = transfer ? previous[i].value : byId.get(group.representative);
    assert.equal(typeof value, 'boolean');
    if (group.value !== value) failed.push(item.id);
    return { id: item.id, value, satisfies: value === group.expect,
      via: transfer ? 'transfer' : item.id === group.representative ? 'native' : 'class' };
  });
  return { rows, failed, eligible: failed.length === 0 };
}

import assert from 'node:assert/strict';
import { recognize } from './scan.mjs';

export function controlsFor(input, record) {
  const owner = record.slot.watcher;
  const field = record.slot.field;
  const start = record.acquire.method;
  const finish = record.completion.method;
  const replacements = new Map([
    [start, 'holdIncoming'], [finish, 'consumeIncoming'], [field, 'this.ownedFlag'], [field.slice(5), 'ownedFlag'],
    [owner, 'this.inbox'], [owner.slice(5), 'inbox'],
    [record.acquire.handoff.call, 'this.inbox.acceptFuture'], [record.completion.read.call, 'this.inbox.fetchValue'],
  ]);
  function rename(value) {
    if (typeof value === 'string') return replacements.get(value)
      ?? (value.startsWith(owner + '.') ? 'this.inbox' + value.slice(owner.length) : value);
    if (Array.isArray(value)) return value.map(rename);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, value]) =>
      [rename(key), rename(value)]));
    return value;
  }
  const renamed = recognize(rename(input));
  assert.equal(renamed.status, 'matched');
  assert.equal(renamed.slot.field, 'this.ownedFlag');

  const clone = () => structuredClone(input);
  const read = record.completion.read.position;
  const release = record.completion.release.position;
  const moved = clone();
  const [write] = moved.syntax[finish].body.splice(release, 1);
  moved.syntax[finish].body.splice(read, 0, write);
  const early = recognize(moved);
  assert.equal(early.slot.release, 'before-result');
  const readException = early.completion.exits.find(exit => exit.call === record.completion.read.call);
  assert.equal(readException.occupancyBeforeOperation, false);

  const unrelated = clone();
  unrelated.storage.push({ ...unrelated.storage.find(row => 'this.' + row.name === field), name: 'otherSlot' });
  unrelated.syntax[finish].body[release].expr[1] = ['ref', 'this.otherSlot'];
  const different = recognize(unrelated);
  assert.equal(different.status, 'mismatch');
  assert.equal(different.slot.operand, 'unconfirmed');

  const omitted = clone();
  omitted.syntax[finish].body.splice(release, 1);
  const missing = recognize(omitted);
  assert.equal(missing.status, 'mismatch');
  assert.equal(missing.completion.release, null);

  const branched = clone();
  branched.syntax[finish].body.splice(read, 0, {
    op: 'if', test: ['opaque', 'SyntheticBranch'], then: [], else: [], at: record.completion.read.at,
  });
  const unknown = recognize(branched);
  assert.equal(unknown.status, 'unknown');
  assert.equal(unknown.conditions.releaseIfResultThrows, 'unknown');
  return [
    { id: 'renaming-preserves-structure', status: renamed.status, slot: renamed.slot, method: renamed.acquire.method },
    { id: 'release-before-read', status: early.status, slot: early.slot, exception: readException },
    { id: 'release-another-field', status: different.status, slot: different.slot, reason: different.reason },
    { id: 'no-release', status: missing.status, slot: missing.slot, reason: missing.reason },
    { id: 'unknown-branch', status: unknown.status, blockers: unknown.blockers, reason: unknown.reason },
  ];
}

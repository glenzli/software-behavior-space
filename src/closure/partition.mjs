import assert from 'node:assert/strict';
import { domains, modes } from './domain.mjs';

// A repeated read reuses its binding, even when reached via another guard.
function* read(row, field) {
  if (Object.hasOwn(row.when, field)) {
    yield [row, row.when[field]];
    return;
  }
  assert(Object.hasOwn(domains, field), 'UNSUPPORTED_INPUT');
  for (const value of domains[field]) yield [{ ...row, when: { ...row.when, [field]: value } }, value];
}

function record(row, ...events) {
  return { ...row, events: row.events.concat(events) };
}

function* predicate(node, row, mode) {
  const [op, left, right] = node;
  if (op === 'read') {
    yield* read(row, left);
  } else if (op === 'call') {
    assert.equal(left, 'current');
    const call = record(row, 'current');
    if (mode === 'opaque-current') {
      yield [call, 'unknown'];
      return;
    }
    for (const [path, value] of read(call, left)) {
      yield [path, value === 'throw' ? 'throw' : value === 'yes'];
    }
  } else {
    assert(['not', 'and', 'or'].includes(op), 'UNSUPPORTED_BOOLEAN_OP');
    for (const [path, value] of predicate(left, row, mode)) {
      if (typeof value !== 'boolean') yield [path, value];
      else if (op === 'not') yield [path, !value];
      else if (value === (op === 'or')) yield [path, value];
      else yield* predicate(right, path, mode);
    }
  }
}

// Only completions that leave the protected region perform cleanup.
function leave(row, result) {
  return { ...record(row, 'delete'), result, held: false, gap: null };
}

function suspend(row, gap) {
  return { ...row, result: gap ? 'UNKNOWN' : 'pending', held: true, gap };
}

function* capability(ir, row, mode) {
  const call = record(row, 'invoke');
  if (mode === 'opaque-invoke') {
    yield suspend(call, 'invoke');
    return;
  }
  for (const [path, result] of predicate(ir.predicate, record(call, 'callback'), mode)) {
    if (result === 'unknown') yield suspend(path, 'current');
    else if (result === 'throw') yield leave(record(path, 'callback.throw'), 'current-error');
    else if (result === false) yield leave(record(path, 'callback.no'), 'veto');
    else {
      assert.equal(result, true);
      for (const [waiting, delivery] of read(record(path, 'callback.yes', 'gate'), 'delivery')) {
        yield delivery === 'pending' ? suspend(waiting, null)
          : leave(waiting, delivery === 'fulfill' ? 'success' : 'delivery-error');
      }
    }
  }
}

export function partition(ir, mode) {
  assert(modes.includes(mode), 'UNSUPPORTED_MODE');
  assert.deepEqual(ir.ops, ['key', 'has', 'busyTranslate', 'busyThrow', 'add',
    'staleTranslate', 'invoke', 'await', 'delete'], 'UNSUPPORTED_OUTER_CFG');
  const rows = [];
  for (const [tested, busy] of read({ when: {}, events: ['has'] }, 'busy')) {
    const before = busy ? record(tested, 't.busy') : record(tested, 'add', 't.stale');
    for (const [row, translation] of read(before, 'translate')) {
      if (busy) rows.push({ ...row, result: translation === 'throw' ? 'translation-error' : 'busy', held: true, gap: null });
      else if (translation === 'throw') rows.push(leave(row, 'translation-error'));
      else rows.push(...capability(ir, row, mode));
    }
  }
  return rows;
}

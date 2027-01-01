import { schedules, inputs } from './external.mjs';

// A finite simulation certificate for the two TRANSITION TABLES.
// A mismatch returns a concrete shortest word in the fixed alphabet.
export function compareMachines(spec, machine) {
  const queue = schedules.map((mode) => ({ mode, left: 'idle', right: 'idle', word: '' }));
  const pairs = new Map();
  let tests = 0;
  for (const { mode, left, right, word } of queue) {
    const key = [mode, left, right].join('/');
    if (pairs.has(key)) continue;
    pairs.set(key, [mode, left, right]);
    for (const op of inputs) {
      const expected = spec.table.get(left + '/' + op);
      if (!expected) continue;
      const actual = machine.table.get((machine.conditional ? mode + '/' : '') + right + '/' + op);
      if (!actual) return { kind: 'unknown', schedule: mode, script: word + op };
      tests++;
      if (expected.out !== actual.out) return { kind: 'counterexample', schedule: mode, script: word + op };
      queue.push({ mode, left: expected.to, right: actual.to, word: word + op });
    }
  }
  return { kind: 'invariant', pairs: [...pairs.values()], tests };
}

export function verifyInvariant(spec, machine, certificate) {
  if (!certificate) return false;
  if (certificate.kind === 'counterexample') {
    if (!schedules.includes(certificate.schedule) || typeof certificate.script !== 'string') return false;
    let left = 'idle',
      right = 'idle',
      mismatch = false;
    const mode = machine.conditional ? certificate.schedule + '/' : '';
    for (const op of certificate.script) {
      const a = spec.table.get(left + '/' + op),
        b = machine.table.get(mode + right + '/' + op);
      if (!a || !b) return false;
      mismatch ||= a.out !== b.out;
      left = a.to;
      right = b.to;
    }
    return mismatch;
  }
  if (certificate.kind !== 'invariant') return false;
  const pairs = certificate.pairs;
  if (!Array.isArray(pairs) || pairs.some((p) => !Array.isArray(p) || p.length !== 3)) return false;
  const contains = (schedule, x, y) => pairs.some(([m, a, b]) => m === schedule && x === a && y === b);
  if (!schedules.every((m) => contains(m, 'idle', 'idle'))) return false;
  let count = 0;
  for (const [m, x, y] of pairs) {
    if (!schedules.includes(m)) return false;
    for (const [key, u] of spec.table) {
      const [state, op] = key.split('/');
      if (state !== x) continue;
      const edge = (machine.conditional ? m + '/' : '') + y + '/' + op;
      const v = machine.table.get(edge);
      if (!v || v.out !== u.out || !contains(m, u.to, v.to)) return false;
      count++;
    }
  }
  return count === certificate.tests;
}

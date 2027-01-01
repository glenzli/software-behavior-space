import assert from 'node:assert/strict';
import { canonicalChoices, pattern, renamings } from '../../src/contracts/symmetry.mjs';
import { schedules } from './external.mjs';
const letters = [...'ABCD'];
export const weak = [letters];
const rename = (v, map) => v.replace(/[A-D]/g, (c) => map[c]);
export function automorphisms(machine, types = weak) {
  return renamings(letters, (map) => {
    if (!types.every((group) => group.every((c) => group.includes(map[c])))) return false;
    for (const [key, v] of machine.table) {
      const w = machine.table.get(rename(key, map));
      if (!w || w.to !== rename(v.to, map) || w.out !== rename(v.out, map)) return false;
    }
    return true;
  });
}

export function representatives(depth, types = weak) {
  const out = [];
  function walk(prefix, weight, owed) {
    if (prefix.length === depth) {
      for (const schedule of schedules) out.push({ script: prefix + (owed ? '!' : ''), schedule, weight });
      return;
    }
    for (const choice of canonicalChoices(prefix, types))
      walk(prefix + choice.op, weight * choice.weight, true);
    walk(prefix + 'X', weight, true);
    if (owed) walk(prefix + '!', weight, false);
  }
  walk('', 1, false);
  return out;
}
export function typesFromTraining(lines) {
  const members = new Map();
  for (const word of lines)
    for (const c of word)
      if (c !== '.') {
        const q = c.toUpperCase(),
          empty = q !== c;
        if (members.has(q)) assert.equal(members.get(q), empty);
        members.set(q, empty);
      }
  assert.equal(members.size, letters.length);
  return [false, true]
    .map((empty) => letters.filter((c) => members.get(c) === empty))
    .filter((g) => g.length);
}

// Compare each concrete execution against its *recorded representative*.
// A lower-case letter denotes a published query with zero visible matches.
export function auditOrbits(items, lines, depth, types) {
  const observed = new Map(items.map(({ schedule, script }, i) => [schedule + '/' + script, lines[i]]));
  const groups = representatives(depth, types);
  assert.equal(
    groups.reduce((s, g) => s + g.weight, 0),
    items.length,
  );
  const conflicts = new Set();
  let wrong = 0,
    wrongRich = 0,
    example = null;
  for (const [i, { schedule, script }] of items.entries()) {
    const { value, names } = pattern(script, types);
    const key = schedule + '/' + value;
    const expected = observed.get(key);
    assert.ok(expected !== undefined);
    const actual = lines[i].replace(/[a-dA-D]/g, (c) => {
      const n = names.get(c.toUpperCase());
      assert.ok(n);
      return c === c.toLowerCase() ? n.toLowerCase() : n;
    });
    if (actual.toUpperCase() !== expected.toUpperCase()) wrong++;
    if (actual !== expected) {
      conflicts.add(key);
      wrongRich++;
      example ??= { schedule, script, representative: value, actual: lines[i], template: expected };
    }
  }
  return { representatives: groups.length, wrong, wrongRich, mixed: conflicts.size, example };
}

import assert from 'node:assert/strict';
import { jsonDigest } from '../transfer/challenge.mjs';
import { domains, volume } from './domain.mjs';
import { regions } from './project.mjs';

// Inputs need not split in the same order in both certificates. Intersect the
// disjoint partial assignments to obtain their common refinement.
export function compare(left, right) {
  assert.equal(jsonDigest(left.contract), jsonDigest(right.contract), 'INCOMPARABLE_CONTRACTS');
  const counts = { total: 0, unknown: 0, differentTrace: 0, differentResult: 0, differentHeld: 0 };
  const changes = [];
  for (const a of left.rows) {
    for (const b of right.rows) {
      if (Object.entries(a.when).some(([key, value]) => Object.hasOwn(b.when, key) && b.when[key] !== value)) continue;
      const when = { ...a.when, ...b.when };
      const size = volume(when);
      counts.total += size;
      if (a.gap || b.gap) {
        counts.unknown += size;
        continue;
      }
      const different = [];
      if (jsonDigest(a.events) !== jsonDigest(b.events)) different.push('Trace');
      if (a.result !== b.result) different.push('Result');
      if (a.held !== b.held) different.push('Held');
      for (const key of different) counts['different' + key] += size;
      if (different.length) {
        const input = Object.fromEntries(Object.entries(domains).map(([k, values]) => [k, when[k] ?? values[0]]));
        changes.push({ when, size, different, input, from: a.result, to: b.result });
      }
    }
  }
  assert.equal(counts.total, volume({}), 'INCOMPLETE_INTERSECTION');
  return { counts, changes };
}

// Two disjoint cubes contain inputs differing in one coordinate exactly when
// their fixed assignments disagree on that coordinate alone.
function coordinates(rows, observation) {
  const seen = new Set();
  const necessary = {};
  for (const [i, a] of rows.entries()) {
    if (a.gap) continue;
    seen.add(observation(a));
    for (let j = 0; j < i; j++) {
      const b = rows[j];
      if (b.gap || observation(a) === observation(b)) continue;
      const conflict = Object.keys(a.when).filter(k => Object.hasOwn(b.when, k) && a.when[k] !== b.when[k]);
      if (conflict.length === 1) {
        const [k] = conflict;
        necessary[k] ??= [j, i];
      }
    }
  }
  const rest = Object.keys(domains).filter(k => !Object.hasOwn(necessary, k));
  return rows.some(row => row.gap)
    ? { status: 'LOWER_BOUND', necessary, unresolved: rest, observedClasses: seen.size }
    : { status: 'MINIMAL_COORDINATE_SUPPORT', necessary, eliminable: rest, observedClasses: seen.size };
}

export function support(table) {
  return coordinates(table.rows, row => jsonDigest([row.events, row.result, row.held]));
}

// Input is an already verified cover. A hit is irreversible as an observation
// of this prefix. An absent event needs a complete trace up to the chosen cut.
// At an opaque call we know that control reached the call site, not its effects.
export function occurrence(table, event) {
  assert(['has', 'add', 'invoke', 'current', 'delete'].includes(event), 'UNTRACKED_EVENT');
  const counts = { yes: 0, no: 0, unknown: 0 };
  const rows = table.rows.map(({ when, events, gap }) => {
    const answer = events.includes(event) ? 'yes' : gap ? 'unknown' : 'no';
    counts[answer] += volume(when);
    return { when, answer, gap: answer === 'unknown' ? gap : null };
  });
  assert.equal(counts.yes + counts.no + counts.unknown, volume({}), 'INCOMPLETE_OCCURRENCE');
  return { event, counts, answers: rows.map(row => row.answer), regions: regions(rows),
    support: coordinates(rows, row => row.answer) };
}

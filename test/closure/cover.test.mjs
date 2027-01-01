import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { check } from '../../src/closure/certificate.mjs';
import { compare, occurrence, support } from '../../src/closure/compare.mjs';
import { domains, modes } from '../../src/closure/domain.mjs';
import { partition } from '../../src/closure/partition.mjs';
import { project } from '../../src/closure/project.mjs';
import { plan } from '../../experiments/closure/probe.mjs';

const [one, two] = ['book1', 'book2'].map(name =>
  JSON.parse(readFileSync(new URL('../../experiments/closure/receipts/' + name + '.json', import.meta.url))));

function forged(edit) {
  const clone = structuredClone(two);
  edit(clone);
  const { seal, ...payload } = clone;
  return { ...payload, seal: jsonDigest(payload) };
}

test('reconstruct the exact symbolic covers and verify each archived certificate independently', () => {
  for (const doc of [one, two]) {
    assert.equal(check(doc.ir, doc).checked, true);
    for (const mode of modes) {
      const { rows, summary } = doc.tables[mode];
      assert.deepEqual(partition(doc.ir, mode), rows);
      assert.equal(summary.total, 1152);
      assert.equal(summary.total, summary.open + summary.classified);
    }
    assert.equal(doc.tables['opaque-invoke'].summary.open, 288);
  }
  assert.equal(one.tables['opaque-current'].summary.open, 0);
  assert.equal(two.tables['opaque-current'].summary.open, 54);
});

test('a different source or an edited cover is refused even after recomputing its digest', () => {
  assert.throws(() => check(two.ir, one), /STALE_OR_DIFFERENT_SOURCE/);
  for (const edit of [
    doc => { doc.ir.predicate = one.ir.predicate; },
    doc => { doc.tables.controlled.rows = one.tables.controlled.rows; },
    doc => { doc.tables.controlled.rows = doc.tables.controlled.rows.filter(r => r.result !== 'pending'); },
    doc => { doc.tables['opaque-current'].summary.open = 0; },
    doc => { doc.tables['opaque-current'].contract.current = 'pure'; },
    doc => { doc.callers.sites[2].evidence = 'ABSENT'; },
    doc => { doc.tools['src/closure/check.mjs'] = 'different'; },
  ]) assert.throws(() => check(two.ir, forged(edit)));
});

test('a complete image is one program with multiple environmental branches, not selectable exits', () => {
  for (const doc of [one, two]) {
    const table = doc.tables.controlled;
    const design = project(doc.ir, table.contract, table.rows);
    assert.equal(jsonDigest(design), table.designRef);
    assert.equal(design.rows.length, 2);
    assert(design.rows.every(r => !r.open && r.options.length === 1));
    const branches = design.rows.flatMap(r => r.options[0].branches);
    assert.equal(branches.length, doc === one ? 7 : 12);
    assert(branches.some(b => b.outcome.result === 'pending' && b.to === 'suspended-held'));
    for (const row of table.rows) {
      const before = row.when.busy ? 'occupied' : 'free';
      const compatible = design.rows.find(r => r.stateId === before).options[0].branches;
      assert(compatible.some(b => b.outcome.result === row.result && jsonDigest(b.outcome.events) === jsonDigest(row.events)
        && design.states.find(s => s.id === b.to).values.held === row.held));
    }
  }
  const t = two.tables['opaque-current'];
  assert.equal(t.designRef, null);
  assert.throws(() => project(two.ir, t.contract, t.rows), /OPEN_RESPONSE_SET/);
});

test('caller restrictions separate an unprovided callback, a plain search and an open helper', () => {
  assert.deepEqual(two.callers.sites.map(s => [s.line, s.evidence, s.initial.open, s.narrowed.open, s.narrowed.total]),
    [[1171, 'ABSENT', 0, 0, 288], [1333, 'PLAIN_SOME', 36, 0, 192], [1366, 'OPEN', 36, 36, 288]]);
  assert.deepEqual(two.ir.callers.sites[2].calls.map(c => c.name),
    ['liveJobs.current.find', 'findAttempt', 'otherWorkAtIllustrationTarget']);
  assert.equal(two.callers.callerReachability, 'UNKNOWN');
  assert.deepEqual(one.callers.sites.map(s => s.evidence), ['ABSENT', 'ABSENT']);
  const probes = plan(two, 'opaque-current');
  assert.equal(probes.length, 5);
  assert(probes.every(p => !p.input.automatic && p.input.hasCurrent && p.matchingSites.includes(1366)));
  assert.deepEqual(probes.find(p => p.input.current === 'throw').matchingSites, [1366]);
  assert.equal(plan(one, 'opaque-current').length, 0);
});

test('a necessary input has a pair of actual assignments differing on that axis alone', () => {
  for (const doc of [one, two]) {
    const table = doc.tables.controlled;
    const { necessary, eliminable } = support(table);
    assert.deepEqual(eliminable, doc === one ? ['hasCurrent', 'invalidated', 'current'] : []);
    for (const [key, [i, j]] of Object.entries(necessary)) {
      const a = table.rows[i], b = table.rows[j];
      const point = row => Object.fromEntries(Object.entries(domains).map(([k, values]) =>
        [k, row.when[k] ?? a.when[k] ?? b.when[k] ?? values[0]]));
      const left = point(a), right = point(b);
      assert.deepEqual(Object.keys(domains).filter(k => left[k] !== right[k]), [key]);
      assert.notDeepEqual([a.events, a.result, a.held], [b.events, b.result, b.held]);
    }
  }
  assert.deepEqual(support(two.tables['opaque-current']).unresolved, ['hasCurrent', 'current']);
});

test('a coarser view can hide different calls and gaps never count as agreement', () => {
  const compareMode = mode => compare(one.tables[mode], two.tables[mode]).counts;
  assert.deepEqual(compareMode('controlled'), { total: 1152, unknown: 0,
    differentTrace: 81, differentResult: 72, differentHeld: 24 });
  assert.equal(compareMode('opaque-current').unknown, 54);
  assert.equal(compareMode('opaque-invoke').unknown, 288);
  assert.throws(() => compare(one.tables.controlled, two.tables['opaque-current']), /INCOMPARABLE_CONTRACTS/);
});

test('the union of maximal closed entry conditions is exact and every relaxation has a gap', () => {
  for (const doc of [one, two]) {
    for (const table of Object.values(doc.tables)) {
      const { primes, closed } = table.regions;
      let observed = 0;
      for (const busy of [true, false]) for (const automatic of [true, false]) for (const hasCurrent of [true, false]) {
        const input = { busy, automatic, hasCurrent };
        const hit = primes.some(p => Object.entries(p.when).every(([k, v]) => input[k] === v));
        const certified = !table.rows.some(r => r.gap && Object.entries(input)
          .every(([k, v]) => r.when[k] === undefined || r.when[k] === v));
        assert.equal(hit, certified);
        observed += Number(hit);
      }
      assert.equal(observed, closed);
      for (const { when, relax } of primes) {
        for (const [key, value] of Object.entries(when)) {
          const counter = relax[key];
          assert.equal(counter.when[key], !value);
          assert(table.rows.some(r => r.gap === counter.gap && Object.entries(r.when)
            .every(([k, v]) => counter.when[k] === v)));
          for (const k of Object.keys(when)) if (k !== key) assert.equal(counter.when[k], when[k]);
        }
      }
    }
  }
  assert.deepEqual(two.tables['opaque-current'].regions.primes.map(p => p.when), [{ hasCurrent: false }, { busy: true }]);
  assert.deepEqual(two.tables['opaque-invoke'].regions.primes.map(p => p.when), [{ busy: true }]);
});

test('a call-site hit is decidable even when its effects and subsequent cleanup are open', () => {
  for (const doc of [one, two]) {
    for (const table of Object.values(doc.tables)) {
      const hit = occurrence(table, 'invoke');
      assert.deepEqual(hit.counts, { yes: 288, no: 864, unknown: 0 });
      assert.equal(hit.regions.closed, 8);
      assert.deepEqual(Object.keys(hit.support.necessary).sort(), ['busy', 'translate']);
      assert.equal(hit.support.eliminable.length, 7);
      for (const [i, row] of table.rows.entries()) {
        assert.equal(hit.answers[i], !row.when.busy && row.when.translate === 'ok' ? 'yes' : 'no');
      }
    }
    const outer = doc.tables['opaque-invoke'];
    const cleanup = occurrence(outer, 'delete');
    assert.deepEqual(cleanup.counts, { yes: 288, no: 576, unknown: 288 });
    assert.equal(cleanup.regions.closed, 4);
    assert.equal(cleanup.support.status, 'LOWER_BOUND');
    assert.throws(() => occurrence(outer, 'invoke-success'), /UNTRACKED_EVENT/);
  }
  const current = two.tables['opaque-current'];
  assert.deepEqual(occurrence(current, 'current').counts, { yes: 54, no: 1098, unknown: 0 });
  assert.equal(occurrence(current, 'delete').counts.unknown, 54);
});

test('each definite event answer persists under every intersecting controlled completion', () => {
  for (const doc of [one, two]) for (const table of Object.values(doc.tables)) {
    for (const event of ['has', 'add', 'invoke', 'current', 'delete']) {
      const { answers } = occurrence(table, event);
      for (const [i, row] of table.rows.entries()) {
        if (answers[i] === 'unknown') continue;
        const completions = doc.tables.controlled.rows.filter(r => Object.entries(row.when)
          .every(([k, v]) => !Object.hasOwn(r.when, k) || r.when[k] === v));
        assert(completions.length > 0);
        assert(completions.every(r => r.events.includes(event) === (answers[i] === 'yes')));
      }
    }
  }
});

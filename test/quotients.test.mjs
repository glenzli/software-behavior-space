import test from 'node:test';
import assert from 'node:assert/strict';
import { quotient, checkQuotient, sameBehavior } from '../src/contracts/quotient.mjs';
import { assignments, decide } from '../src/contracts/decision.mjs';
import { postcondition, sufficient } from '../src/contracts/conditions.mjs';
import {
  checkLength,
  view,
  monitor,
  study,
  conflictPatterns,
  compactConflict,
  derivePolicy,
} from '../experiments/async/quotients.mjs';
import { certify } from '../experiments/async/check-law.mjs';
import { read, evidence } from '../experiments/async/archive.mjs';
const [early, late] = read(evidence, 'mixed').map((x) => x.fits.active.model);
test('Transaction view forgets all persistent state; allowing another submission exposes history', () => {
  const report = study();
  assert.deepEqual(report, read(evidence, 'quotients'));
  assert.deepEqual(report.shared.views, ['transaction', 'finished']);
  assert.deepEqual(report.shared.claims, ['finished']);
  assert.deepEqual(quotient(view(early, 'owner')).sizes, [2, 4, 6]);
  assert.deepEqual(quotient(view(late, 'owner')).sizes, [2, 4]);
  assert.equal(quotient(view(early, 'transaction')).rows.length, 1);
  // The result flag gives both versions three classes but different transitions.
  assert.equal(sameBehavior(quotient(view(early, 'results')), quotient(view(late, 'results'))), false);
});
test('Observation alone admits a spurious path; any quotient that hides the pending query is rejected', () => {
  const source = view(early, 'public');
  const a = source.rows[0].edges.A.to,
    b = source.rows[0].edges.B.to;
  assert.deepEqual(source.rows[a].value, source.rows[b].value);
  assert.notEqual(source.rows[a].edges['!'].out, source.rows[b].edges['!'].out);
  const certificate = quotient(source);
  assert.ok(checkQuotient(source, certificate));
  certificate.map[a] = certificate.map[b];
  assert.equal(checkQuotient(source, certificate), false);
  const copy = quotient(source);
  delete copy.rows[0].edges.A;
  assert.equal(checkQuotient(source, copy), false);
});
test('For all starting states, relation powers agree with stepwise reachability on the original model', () => {
  for (const model of [early, late]) {
    for (const property of ['finished', 'results', 'owner']) {
      const source = monitor(model, property);
      const q = quotient(source);
      for (let i = 0; i < source.rows.length; i++) {
        let frontier = new Set([i]);
        for (let k = 0; k <= 10; k++) {
          const result = checkLength(q, k, [q.map[i]]);
          const values = new Set([...frontier].map((j) => source.rows[j].value));
          const ok = values.has('pass'),
            bad = values.has('fail');
          const bit = 1 << q.map[i];
          assert.equal(!!(result.mustPass & bit), ok && !bad);
          assert.equal(!!(result.mustFail & bit), bad && !ok);
          assert.equal(!!(result.mayFail & bit), bad);
          assert.equal(!!(result.mayPass & bit), ok);
          frontier = new Set(
            [...frontier].flatMap((j) => Object.values(source.rows[j].edges).map((e) => e.to)),
          );
        }
      }
    }
  }
  const q = quotient(monitor(early));
  assert.equal(checkLength(q, 1).kind, 'unreachable');
  assert.equal(checkLength(q, 2).kind, 'always');
  assert.equal(checkLength(q, 3).kind, 'sometimes');
  assert.equal(checkLength(q, 1000000000000n).products, 52);
  assert.throws(() => checkLength(q, Number.MAX_SAFE_INTEGER + 1));
  const all = postcondition(
    q,
    1,
    () => true,
    () => true,
    (r) => r.value === 'pass',
  );
  assert.equal(all.kind, 'sometimes');
});
test('An independently traversed invariant proves a recurrence on the finite table and rejects a wrong policy', () => {
  for (const [model, rule, other] of [
    [early, 'after-release', 'always'],
    [late, 'always', 'after-release'],
  ]) {
    assert.equal(derivePolicy(model).fits, rule);
    assert.ok(certify(model, rule));
    assert.equal(certify(model, other), false);
    const copy = structuredClone(model);
    copy.rows[copy.rows[0].edges.A].edges['!'] = 0;
    assert.equal(certify(copy, rule), false);
  }
});
test('Backward sufficient conditions cover exactly the conflict set and every literal is necessary', () => {
  for (const model of [early, late])
    for (let n = 1; n <= 5; n++) {
      const { patterns } = conflictPatterns(model, n);
      const { graph } = compactConflict(model, n);
      for (const pattern of patterns) {
        const { matched, total } = assignments(graph, pattern);
        assert.equal(matched, total);
        for (const [i, b] of [...pattern].entries())
          if (b !== '*') {
            const relaxed = assignments(graph, pattern.slice(0, i) + '*' + pattern.slice(i + 1));
            assert.notEqual(relaxed.matched, relaxed.total);
          }
      }
      for (let i = 0; i < 2 ** graph.variables; i++) {
        const bits = i.toString(2).padStart(graph.variables, '0');
        const covered = patterns.some((p) => [...p].every((c, j) => c === '*' || c === bits[j]));
        assert.equal(covered, assignments(graph, bits).matched === '1');
      }
    }
  const q = quotient(view(early, 'owner'));
  assert.throws(() =>
    sufficient(
      q,
      () => false,
      [],
      () => true,
    ),
  );
  assert.throws(() =>
    sufficient(
      q,
      () => true,
      [[{ bits: [], actions: [] }]],
      () => true,
    ),
  );
});
test('Reduced diagrams share suffixes, retain counts for skipped variables, and support partial observations', () => {
  const { graph } = compactConflict(early, 3);
  assert.deepEqual(assignments(graph, '0*1**'), { total: '8', matched: '2' });
  assert.deepEqual(assignments(graph, '0110*'), { total: '2', matched: '2' });
  assert.deepEqual(assignments(graph, '0*11*'), { total: '4', matched: '0' });
  assert.throws(() => assignments(graph, '1010'));
  const long = compactConflict(early, 100);
  assert.equal(long.total, String(1n << 199n));
  assert.equal(long.matched, String(1n << 197n));
  assert.equal(long.graph.nodes.length - 2, 296);
  assert.equal(compactConflict(late, 100).graph.root, 0);
  assert.throws(() => decide(quotient(view(early, 'owner')), [['!']], () => true), /missing/);
});

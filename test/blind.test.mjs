import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { put, get } from '../experiments/blind/ledger.mjs';
import { detect } from '../experiments/blind/detect.mjs';
import { indexOld } from '../experiments/blind/oracle.mjs';
import { fit, quadsIn, minimize, contrasts } from '../experiments/blind/policies.mjs';
import { indexCoverage } from '../src/refinement/greedy.mjs';
import { workload, followup } from '../experiments/blind/analysis.mjs';
import { firstDifferences } from '../experiments/blind/divergence.mjs';

test('blind ledger rejects substitution and cannot overwrite a saved record', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sbs-ledger-'));
  try {
    const sha = put(dir, 'a', { n: 1 });
    assert.throws(() => put(dir, 'a', { n: 2 }), /EEXIST/);
    put(dir, 'b', { n: 2 });
    assert.throws(() => get(dir, 'b', sha), /fingerprint/);
    assert.deepEqual(get(dir, 'a', sha), { n: 1 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test('ordered quads can repeat or skip, and pruning retains feasible coverage', () => {
  assert.deepEqual(
    quadsIn('00123')
      .map(JSON.parse)
      .map((x) => x.join('')),
    ['0012', '0013', '0023', '0123', '0123'],
  );
  const index = indexCoverage(['abc', 'cab', 'bc', 'dc', 'd'], [], (s) => [...s]);
  const ids = minimize(index, [1, 2, 3, 0, 4]);
  assert.equal(new Set(ids.flatMap((i) => index.items[i])).size, 4);
  assert.equal(ids.length, 2);
});
function example() {
  // A tiny 6-step population includes every action so all field rules can fit.
  const paths = ['012345', '678901', '000000', '000001'];
  const old = paths.map((p, k) =>
    Array.from({ length: 7 }, (_, j) => {
      const row = Array(12).fill(0);
      row[10] = k === 2 ? 1 : 0;
      row[0] = j > 0 && p[j - 1] === '0' ? row[10] : 0;
      return row;
    }).flat(),
  );
  const rules = fit('filter', paths, old);
  return { paths, old, rules };
}
test('a witnessed old key refutes a rule once, unseen states remain unknown', () => {
  const { paths, old, rules } = example();
  const inspect = indexOld('filter', paths, { old, rules });
  assert.equal(inspect(old).summary.wrong, 0);
  const keep = contrasts('filter', paths, old, rules);
  assert.equal(keep['pick.rows'].size, 2);
  const changed = structuredClone(old);
  changed[2][10] = 2;
  changed[2][12] = 9;
  changed[2][24] = 8;
  changed[2][36] = 7;
  const report = detect('filter', paths, [2], [changed[2]], rules, old);
  assert.equal(report.unknown, 1);
  assert.equal(report.wrong, 2);
  assert.equal(report.cells, 1);
  assert.equal(report.witnesses['pick.rows'].step, 2);
  const full = inspect(changed).summary;
  assert.deepEqual(full.witnesses, report.witnesses);
  assert.equal(full.unknown, 1);
  assert.equal(full.badPaths, 1);
  assert.deepEqual(detect('filter', paths, [0], [changed[0]], rules, old).witnesses, {});
});
test('the first divergent observation excludes later effects and keeps simultaneous fields', () => {
  const { paths, old } = example();
  const rows = structuredClone(old);
  rows[0][12]++;
  rows[0][13]++;
  rows[0][24]++;
  rows[1][0]++;
  const first = firstDifferences('filter', paths, old, rows);
  assert.deepEqual(first[0], { step: 1, ids: ['pick.rows', 'pick.ids'] });
  assert.deepEqual(first[1], { step: 0, ids: ['init.rows'] });
  assert.deepEqual(first[2], { step: null, ids: [] });
});
test('a different trace can still satisfy the old conditional rules', () => {
  const { paths, old, rules } = example();
  const row = old[2].slice();
  for (let t = 0; t <= 6; t++) {
    row[t * 12 + 10] = 0;
    row[t * 12] = 0;
  }
  const r = detect('filter', paths, [2], [row], rules, old);
  assert.equal(r.rawPaths, 1);
  assert.equal(r.unknown + r.wrong, 0);
  assert.equal(r.first, null);
});
test('review costs exclude misses and triage charges the union of paths', () => {
  const fake = {
    i: 4,
    group: { plans: [{ sbs: [0, 1], triples: [1, 2, 3] }] },
    hits: [['x', 'y'], ['z'], ['x'], ['y', 'w']],
    a: { summary: { broken: ['x', 'y', 'z', 'w'] } },
    p: {
      tests: {
        sbs: { result: { wrong: 3, witnesses: { x: {}, y: {}, z: {} } } },
        triples: { result: { witnesses: { x: {}, y: {}, z: {}, w: {} } } },
      },
    },
  };
  assert.deepEqual(workload([fake], 'triples'), {
    shared: 3,
    onlySbs: 0,
    onlyOther: 1,
    neither: 0,
    sbsPaths: 2,
    otherPaths: 3,
  });
  assert.deepEqual(followup([fake]), { paths: 4, hit: 4, expanded: 1, alerts: 1 });
});

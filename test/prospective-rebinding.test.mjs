import assert from 'node:assert/strict';
import { test } from 'node:test';
import { referenceCell } from '../src/maintenance/evaluate.mjs';
import { cells, prepareModel } from '../src/maintenance/ir.mjs';
import { maintainSeries, refreshFromCertificate } from '../src/maintenance/maintain.mjs';

test('equal output under a rebound dependency still invalidates when the new dependency changes', () => {
  const entry = 'src/entry.ts';
  const left = 'src/left.ts';
  const right = 'src/right.ts';
  const claim = { id: 'observe-entry', atoms: [], when: true, ensure: '@entry' };
  const v1 = {
    id: 'v1', revision: 'a'.repeat(40), kind: 'real',
    files: { [entry]: '1'.repeat(64), [left]: '2'.repeat(64), [right]: '3'.repeat(64) },
    facts: {
      entry: { expr: '@left', file: entry, line: 1 },
      left: { expr: false, file: left, line: 1 },
      right: { expr: false, file: right, line: 1 },
    },
    claims: [claim],
  };
  const v2 = {
    ...v1, id: 'v2', revision: 'b'.repeat(40),
    files: { ...v1.files, [entry]: '4'.repeat(64) },
    facts: { ...v1.facts, entry: { ...v1.facts.entry, expr: '@right' } },
  };
  const v3 = {
    ...v2, id: 'v3', revision: 'c'.repeat(40),
    files: { ...v2.files, [right]: '5'.repeat(64) },
    facts: { ...v2.facts, right: { ...v2.facts.right, expr: true } },
  };
  const models = [v1, v2, v3];

  const { versions } = maintainSeries(models);
  const rows = versions.map(({ certificate }) => {
    assert.equal(certificate.rows.length, 1);
    return certificate.rows[0];
  });
  const cold = models.map(model => {
    const program = prepareModel(model);
    const [cell] = cells(program);
    return referenceCell(program, cell);
  });
  assert.deepEqual(rows, cold);
  assert.deepEqual(rows.map(({ post }) => Number(post)), [0, 0, 1]);
  assert(rows.every(row => row.query === rows[0].query));

  assert.deepEqual(rows[0].reads.map(({ name }) => name), ['entry', 'left']);
  assert.deepEqual(rows.slice(1).map(row => row.reads.map(({ name }) => name)), [
    ['entry', 'right'], ['entry', 'right'],
  ]);
  assert.deepEqual(versions[1].transition.facts, ['entry']);
  assert.deepEqual(versions[2].transition.facts, ['right']);
  assert.deepEqual(versions[2].transition.files, [right]);
  assert.deepEqual(rows[1].reads[0], rows[2].reads[0]);
  for (const { work } of versions.slice(1)) {
    assert.equal(work.dynamic.reused, 0);
    assert.equal(work.dynamic.evaluated, 1);
    assert.equal(work.dynamic.invalidated['read-fact-changed'], 1);
  }

  // The stale left binding still exists in v2, but is not part of its executed read set.
  const stale = structuredClone(versions[1].certificate);
  stale.rows[0].reads[1] = rows[0].reads[1];
  assert.throws(() => refreshFromCertificate(v2, stale, v3), /依赖轨迹与冷算不一致/);
});

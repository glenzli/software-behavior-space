import assert from 'node:assert/strict';
import { get, read, design } from './archive.mjs';
import { nodes } from './online.mjs';
import { coalesce, receipt, extraCode } from './reuse.mjs';
import { ledger } from './replay.mjs';

export function confirm(dir) {
  const meta = ledger(dir);
  const reuse = read(dir, 'reuse');
  assert.deepEqual({ code: reuse.code, workload: reuse.workload }, design());
  assert.equal(reuse.extra, extraCode());
  assert.equal(reuse.trials.length, 3);
  for (const rows of reuse.trials)
    assert.deepEqual(
      rows.map((r) => r.n),
      meta.versions.map((v) => v.n),
    );
  return (current, index) => {
    const { n } = current;
    const audit = get(dir, 'audit-' + n, meta.audits[n]);
    const rows = reuse.trials.map((trial) => trial[index]);
    for (const row of rows) assert.equal(row.continuous.hash, audit.checksum);
    for (const policy of index === 0 ? ['full'] : ['slice', 'full']) {
      const model = current.models[policy];
      const run = current.runs[policy];
      const { group, representatives } = coalesce();
      const { ids } = group(
        run.checks.map((id) => {
          const { parent, op } = nodes[id];
          return { id, op, before: model.states[parent] };
        }),
      );
      for (const [k, rep] of ids.entries())
        assert.deepEqual(
          model.edges[rep],
          model.edges[run.checks[k]],
          'same checkpoint produced different evidence',
        );
      const expected = receipt({ ...run, model }, representatives);
      for (const row of rows) {
        const { count, hash } = row[policy];
        assert.deepEqual({ count, hash }, expected, 'different jobs or physical receipts');
      }
    }
    return rows;
  };
}

export function timing(rows) {
  const result = {};
  for (const p of ['slice', 'full', 'continuous']) {
    const sums = [0, 1, 2].map((i) => rows.reduce((total, row) => total + row[i][p].ms, 0));
    const median = [...sums].sort((a, b) => a - b)[1];
    result[p] = { ms: sums.map(Math.round), median: Math.round(median) };
    if (p !== 'continuous') result[p].count = rows.reduce((total, row) => total + row[0][p].count, 0);
  }
  return result;
}

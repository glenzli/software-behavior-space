import assert from 'node:assert/strict';
import { history } from './replay.mjs';
import { evaluate, aggregate } from './score.mjs';
import { flow } from './lineage.mjs';
import { confirm, timing } from './verify-reuse.mjs';
import { coverage } from './coverage.mjs';

export async function study(dir, source = false) {
  const check = confirm(dir);
  const rows = [],
    repeats = [];
  for await (const { prior, current } of history(dir, { source })) {
    const repeated = check(current, rows.length);
    const row = evaluate(prior, current);
    assert.equal(row.totals.full.bad, 0, 'restoration or instrumentation changed outcomes');
    if (prior) {
      row.coverage = coverage(prior, current);
      row.flow = flow(prior, current);
      assert.equal(row.flow.propagated, row.totals.slice.inputHit);
      row.reduced = repeated[0].slice.count;
      repeats.push(repeated);
    }
    row.reducedFull = repeated[0].full.count;
    rows.push(row);
  }
  return { rows, sum: aggregate(rows.slice(1)), reused: timing(repeats) };
}

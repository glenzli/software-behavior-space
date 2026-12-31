import { checkTable } from '../../src/refinement/table.mjs';
import { distinguish } from '../../src/observation/separate.mjs';
import assert from 'node:assert/strict';

export function layers(data, queue) {
  const rows = data.map((r) => ({ ...r, claimed: r.outcome === 'claimed' }));
  const seen = new Set(
    rows.map((r) => JSON.stringify([r.mode, r.gap, r.destination, r.reopen, r.changed, r.conflictFlag])),
  );
  assert.equal(rows.length, 288);
  assert.equal(seen.size, 288);
  const fromQueue = (field, subset = rows) =>
    checkTable(
      queue['retry.admit'],
      subset.map((r) => ({ features: r, value: r[field] })),
    );
  // Directory entries and ordinary files look identical to both probes during training.
  const basic = rows.filter(
    (r) => !r.reopen && r.gap !== 'recover' && ['file', 'absent'].includes(r.destination),
  );
  const audit = rows.filter((r) => !basic.includes(r));
  const names = ['target', 'retryable', 'conflictFlag', 'entry', 'exists', 'matches'];
  const fit = (field, candidates = names) => distinguish(basic, audit, [], candidates, [field]);
  const matching = rows.filter((r) => r.conflictFlag === (r.mode === 'conflict'));
  const count = (filter, where = rows) => where.filter(filter).length;
  const modes = Object.fromEntries(
    ['absent', 'file', 'directory', 'dangling'].map((kind) => {
      const selected = matching.filter((r) => r.destination === kind);
      return [
        kind,
        {
          cases: selected.length,
          listed: count((r) => r.listed, selected),
          claimed: count((r) => r.claimed, selected),
          rendered: count((r) => r.rendered, selected),
        },
      ];
    }),
  );
  return {
    n: rows.length,
    listed: count((r) => r.listed),
    occupied: count((r) => r.outcome === 'occupied'),
    rejected: count((r) => r.outcome === 'rejected'),
    claimed: count((r) => r.claimed),
    rendered: count((r) => r.rendered),
    sourceChanged: count((r) => r.claimed && !r.matches),
    modes,
    listCheck: fromQueue('listed'),
    claimCheck: fromQueue('claimed'),
    matchingClaim: fromQueue('claimed', matching),
    training: basic.length,
    claimRule: fit('claimed'),
    renderRule: fit('rendered'),
    withoutEntry: fit(
      'claimed',
      names.filter((k) => k !== 'entry'),
    ),
    noSource: fit(
      'rendered',
      names.filter((k) => k !== 'matches'),
    ),
  };
}

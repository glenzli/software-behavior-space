import assert from 'node:assert/strict';
import { execute } from '../../src/behavior/ir.mjs';
import { reachable, quotient, checkQuotient } from '../../src/contracts/quotient.mjs';
import { storeAction, compute } from './actions.mjs';
import { storeDomain, storeKeys } from './domains.mjs';
import { power } from '../../src/behavior/powers.mjs';
import { orbit } from '../../src/behavior/orbit.mjs';

// Keep each getter and each return until after reachability. Q_ASSERT
// rejection is not a normal return; any opaque operation aborts the graph.
export function storeGraph(ir) {
  const full = reachable(ir.initial, (s) => {
    const edges = {};
    for (const k of storeKeys) {
      const [name, ...args] = storeAction(k);
      const result = execute(ir, s, name, args);
      if (result.kind === 'rejected') continue;
      assert.equal(result.kind, 'computed', result.reason);
      edges[k] = { out: result.out, to: result.state };
    }
    return { value: { ...s, deferred: compute(ir, s, ['hasDeferredCompletionAction']).out }, edges };
  });
  return full;
}

export function storeStudy(ir) {
  const full = storeGraph(ir);
  // Compare all guards to a separate enumeration before identifying them
  // with the caller protocol. Check the mapping onto the reachable graph.
  const domain = storeDomain(),
    seen = new Set(),
    accessIds = {};
  for (const { access, legal } of domain) {
    let id = full.initial;
    for (const op of access) id = full.rows[id].edges[op].to;
    assert.equal(Object.keys(full.rows[id].edges).sort().join(''), [...legal].sort().join(''));
    seen.add(id);
    accessIds[access] = id;
  }
  assert.equal(seen.size, domain.length);
  assert.equal(seen.size, full.rows.length);
  const levels = {};
  let finer, abstract;
  for (const [name, view, output] of [
    ['full', (v) => v, (x) => x],
    ['deferredAndPayload', (v) => v.deferred, (x, k) => ('TUV'.includes(k) ? x : null)],
    ['deferred', (v) => v.deferred, () => null],
    ['guards', () => null, () => null],
  ]) {
    const rows = full.rows.map((r) => ({
      value: view(r.value),
      edges: Object.fromEntries(
        Object.entries(r.edges).map(([k, e]) => [k, { to: e.to, out: output(e.out, k) }]),
      ),
    }));
    const m = { rows, initial: full.initial };
    const q = quotient(m);
    assert.ok(checkQuotient(m, q));
    const factor = [];
    if (finer)
      for (const [i, b] of finer.entries()) {
        factor[b] ??= q.map[i];
        assert.equal(factor[b], q.map[i]);
      }
    finer = q.map;
    levels[name] = { size: q.rows.length, map: q.map, factor, sizes: q.sizes };
    if (name === 'deferred') abstract = q;
  }
  const edges = full.rows.reduce((n, r) => n + Object.keys(r.edges).length, 0);
  const lengths = ['0', '1', '2', '3', '4', '5', '6', '1000000000000'].map((n) => {
    const a = power(full, n),
      b = power(abstract, n);
    const image = orbit(full, n, (r) => r.value.deferred);
    const start = a.from(full.initial);
    assert.deepEqual(start, image.destinations);
    for (let i = 0; i < full.rows.length; i++) {
      const projected = new Set(a.from(i).map((j) => abstract.map[j]));
      assert.deepEqual(projected, new Set(b.from(abstract.map[i])));
    }
    const withPending = start.filter((i) => full.rows[i].value.deferred).length;
    return {
      n,
      products: a.products,
      states: start.length,
      withPending,
      withoutPending: start.length - withPending,
      classes: b.from(abstract.initial).length,
      images: image.images,
      period: image.period,
    };
  });
  return {
    states: full.rows.length,
    edges,
    rejected: full.rows.length * storeKeys.length - edges,
    accessIds,
    levels,
    lengths,
  };
}

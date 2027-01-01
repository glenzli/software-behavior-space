import assert from 'node:assert/strict';
import { reachable, quotient, checkQuotient } from '../../src/contracts/quotient.mjs';
import { postcondition } from '../../src/contracts/conditions.mjs';
import { refine } from '../../src/behavior/cover.mjs';
import { checkResult } from '../../src/behavior/check-cover.mjs';
import { orbit } from '../../src/behavior/orbit.mjs';
import { power } from '../../src/behavior/powers.mjs';
import { compute, maskAction, max } from './actions.mjs';

// At entry AF has completed token 1. Only the remaining distance to the
// real uint64 cap is varied. No arithmetic or guard is patched in the IR.
export function tail(ir, remaining) {
  assert.ok(Number.isInteger(remaining) && remaining >= 0 && remaining <= 8);
  const watched = String(BigInt(max) - BigInt(remaining));
  let start = { ...ir.initial, '@generation_': watched };
  for (const k of 'AF') start = compute(ir, start, maskAction(start, k)).state;
  assert.equal(start['@active_request_'], null);
  return reachable(start, (s) => {
    const live = s['@active_request_'];
    const value = { g: s['@generation_'], token: live?.job_token ?? null };
    const edges = {};
    for (const k of live ? 'CFDX' : 'ABDX') {
      const call = k === 'D' ? ['complete_request', '1', watched] : maskAction(s, k);
      const { state: to, out } = compute(ir, s, call);
      edges[k] = { to, out: k === 'D' ? out === 'Current' : k === 'F' ? out === 'Current' : out !== null };
    }
    return { value, edges };
  });
}
export const protocols = {
  any: { initial: 0, step: () => 0 },
  // B denotes a token other than 1. Only aliasing with the watched
  // callback is observed; no actual allocator trace is inferred.
  fresh: { initial: 0, step: (_, e) => (e.op === 'A' ? null : 0) },
  barrier: {
    initial: 0,
    step: (q, e) => (e.op === 'A' && !q ? null : Number(q || e.op === 'C' || e.op === 'X')),
  },
};
export const bad = (e) => e.op === 'D' && e.out === true;
export const token = (r) => r.value.token;

function hierarchy(machine) {
  const levels = {};
  const projections = {
    full: [(v) => v, (_, out) => out],
    token: [tokenValue, (_, out) => out],
    replay: [(v) => v.token !== null, (k, out) => (k === 'D' ? out : null)],
    enabled: [() => null, () => null],
  };
  function tokenValue(v) {
    return v.token;
  }
  let prior;
  for (const [name, [value, output]] of Object.entries(projections)) {
    const projected = {
      initial: machine.initial,
      rows: machine.rows.map((r) => ({
        value: value(r.value),
        edges: Object.fromEntries(
          Object.entries(r.edges).map(([a, e]) => [a, { to: e.to, out: output(a, e.out) }]),
        ),
      })),
    };
    const q = quotient(projected);
    assert.ok(checkQuotient(projected, q));
    const factor = [];
    if (prior)
      for (const [i, block] of prior.map.entries()) {
        factor[block] ??= q.map[i];
        assert.equal(factor[block], q.map[i]);
      }
    levels[name] = { ...q, factor };
    prior = q;
  }
  return levels;
}

function history(machine) {
  return reachable([machine.initial, false], ([i, failed]) => {
    const edges = {};
    for (const [op, e] of Object.entries(machine.rows[i].edges))
      edges[op] = { to: [e.to, failed || bad({ op, out: e.out })], out: null };
    return { value: failed, edges };
  });
}
export function study(ir, remaining = 4) {
  const machine = tail(ir, remaining);
  const results = {};
  for (const [name, env] of Object.entries(protocols)) {
    const result = refine(machine, token, env, bad);
    assert.ok(checkResult(machine, env, bad, result));
    results[name] = result;
  }
  const monitor = quotient(history(machine));
  const lengths = ['0', '1', '2', '3', '1000000000000'].map((n) => {
    const byImage = orbit(monitor, n, (r) => !r.value);
    const wide = power(monitor, n);
    assert.deepEqual(wide.from(monitor.initial), byImage.destinations);
    const exact = { kind: 'computed', products: wide.products, pre: wide.predecessors((r) => !r.value) };
    if (monitor.rows.length > 30)
      return { n, byImage, exact, byPower: { kind: 'unknown', reason: '30-state limit' } };
    const byPower = postcondition(
      monitor,
      n,
      (_, i) => i === monitor.initial,
      () => true,
      (r) => !r.value,
    );
    assert.equal(byPower.kind, byImage.outcome);
    assert.equal(
      byPower.destinations,
      byImage.destinations.reduce((mask, i) => mask | (1 << i), 0),
    );
    return { n, byImage, byPower, exact };
  });
  return { remaining, machine, levels: hierarchy(machine), monitor, lengths, results };
}

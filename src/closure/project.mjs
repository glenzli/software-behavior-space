import assert from 'node:assert/strict';
import { jsonDigest, canonicalJSON } from '../transfer/challenge.mjs';

// Only information available at entry can constrain a future-independent guarantee.
const entryFields = ['busy', 'automatic', 'hasCurrent'];

function intersects(when, guard) {
  return Object.entries(guard).every(([k, v]) => !Object.hasOwn(when, k) || when[k] === v);
}

export function regions(rows) {
  const open = rows.filter(r => r.gap);
  const witness = guard => open.find(r => intersects(r.when, guard));
  let boxes = [{}];
  for (const key of entryFields) {
    boxes = boxes.flatMap(g => [g, { ...g, [key]: false }, { ...g, [key]: true }]);
  }
  const complete = boxes.filter(g => Object.keys(g).length === entryFields.length);
  const primes = [];
  for (const when of boxes) {
    if (witness(when)) continue;
    const relax = {};
    for (const key of Object.keys(when)) {
      const less = { ...when };
      delete less[key];
      const hit = witness(less);
      if (hit) relax[key] = { gap: hit.gap, when: { ...less, ...hit.when } };
    }
    if (Object.keys(relax).length === Object.keys(when).length) primes.push({ when, relax });
  }
  return { entryFields, primes, profiles: complete.length, closed: complete.filter(g => !witness(g)).length };
}

export function parseGuard(text) {
  const guard = {};
  for (const clause of text.split(',')) {
    const [key, value, ...rest] = clause.split('=');
    assert(entryFields.includes(key) && !Object.hasOwn(guard, key) && !rest.length
      && ['true', 'false'].includes(value), 'INVALID_ENTRY_GUARD');
    guard[key] = value === 'true';
  }
  return guard;
}

// The step here is one boundary observation, not a promise of settlement.
// Exactly one fixed program response. Every possible trace is an environment branch.
export function project(ir, contract, source, guard = {}) {
  assert(Object.entries(guard).every(([k, v]) => entryFields.includes(k) && typeof v === 'boolean'), 'INVALID_ENTRY_GUARD');
  const rows = source.filter(row => intersects(row.when, guard));
  assert(rows.length && rows.every(row => row.gap === null), 'OPEN_RESPONSE_SET');
  const entry = held => ({ id: held ? 'occupied' : 'free', values: { held, phase: 'entry' }, enabled: ['observe'] });
  const states = Object.hasOwn(guard, 'busy') ? [entry(guard.busy)] : [entry(false), entry(true)];
  const initial = states.map(s => s.id);
  const grouped = new Map(initial.map(id => [id, new Map()]));
  for (const { when, held, events, result } of rows) {
    assert.equal(typeof when.busy, 'boolean');
    const phase = result === 'pending' ? 'suspended' : 'settled';
    const to = phase + (held ? '-held' : '-free');
    if (!states.some(s => s.id === to)) states.push({ id: to, values: { held, phase }, enabled: [] });
    const kind = result === 'pending' || result === 'success' ? 'return'
      : result === 'busy' ? 'source-throw' : 'external-throw';
    const branch = { to, outcome: { kind, result, events } };
    grouped.get(when.busy ? 'occupied' : 'free').set(canonicalJSON(branch), branch);
  }
  return { format: 'sbs.design/1', unit: 'action', environment: 'isolated-callback-cut/1', initial, states,
    actions: [{ id: 'observe', params: {}, choices: { sourceSHA: ir.sourceSHA, entryGuard: guard,
      irDigest: jsonDigest(ir), contractDigest: jsonDigest(contract) } }],
    rows: [...grouped].map(([stateId, branches]) => ({
      stateId, actionId: 'observe', open: false, options: [{ id: 'program', branches: [...branches.values()] }],
    })),
  };
}

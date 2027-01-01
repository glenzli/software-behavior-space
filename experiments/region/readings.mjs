import assert from 'node:assert/strict';
import { record } from '../../src/compile/ir.mjs';
import { replay } from '../../src/region/solve.mjs';

// Query only the distances. A stability field, a minimum read set, and
// a permit at one horizon are not presumed valid at any other horizon.
export function horizonProfile(ctx, certificate) {
  assert(ctx.request.source === 'history' && certificate, '时限曲线需要可接续的历史模型');
  const blocked = new Set(ctx.entirelyBlocked);
  const profile = [];
  for (let h = 0; h <= ctx.query.horizon; h++) {
    const current = { safe: 0, allBlockedSafe: 0, bad: 0, unknown: 0, withUnknownPath: 0 };
    for (const row of certificate.distances) {
      const gap = row.unknown !== null && row.unknown <= h;
      if (gap) current.withUnknownPath++;
      if (row.bad !== null && row.bad <= h) current.bad++;
      else if (gap) current.unknown++;
      else {
        current.safe++;
        if (blocked.has(row.id)) current.allBlockedSafe++;
      }
    }
    const last = profile.at(-1);
    if (last && Object.keys(current).every(key => current[key] === last[key])) last.through = h;
    else profile.push({ from: h, through: h, ...current });
  }
  return profile;
}

// A reading restricts start states only. It never prunes later transitions.
export function inspectReading({ graph, request }, certificate, reading) {
  assert(graph && certificate, '来源未资格化，不能按读数发放保证');
  const example = graph.states[0].fields;
  record(reading, Object.keys(example), '实际读数');
  const has = key => Object.hasOwn(reading, key);
  const agreement = (fields, terms) => terms.every(([key, value]) => fields[key] === value);
  const entries = Object.entries(reading);
  const rows = graph.states.filter(row => agreement(row.fields, entries));
  assert(rows.length, '这些读数与初域不相容，不能作空域保证');
  const labels = new Map(certificate.distances.map(row => [row.id, row]));
  const counts = { safe: 0, bad: 0, unknown: 0 };
  const first = { bad: null, unknown: null };
  for (const { id } of rows) {
    const label = labels.get(id);
    counts[label.verdict]++;
    for (const kind of ['bad', 'unknown']) {
      const distance = label[kind];
      if (distance !== null && (!first[kind] || distance < first[kind].distance)) first[kind] = { id, distance };
    }
  }
  const { horizon } = request.query;
  let through = horizon;
  for (const [kind, earliest] of Object.entries(first)) {
    if (!earliest || earliest.distance > horizon) { first[kind] = null; continue; }
    through = Math.min(through, earliest.distance - 1);
    earliest.word = replay(graph, certificate, earliest.id, kind);
  }
  // Keep the cheapest still-compatible ways to certify a *positive* answer.
  // A more detailed reading may reveal none of these conditions holds.
  let cost = Infinity;
  const options = new Map();
  for (const { terms, covered } of certificate.local.conditions) {
    const missing = terms.filter(([key]) => !has(key));
    const extra = missing.reduce((sum, [key]) => sum + certificate.query.costs[key], 0);
    if (extra > cost || !rows.some(row => agreement(row.fields, terms))) continue;
    if (extra < cost) { options.clear(); cost = extra; }
    const key = JSON.stringify(missing);
    if ((options.get(key)?.covered ?? 0) < covered) options.set(key, { missing, covered });
  }
  return { reading, compatible: rows.length, counts, guaranteedThrough: through, first,
    decision: counts.safe === rows.length ? 'safe' : counts.bad === rows.length ? 'bad'
      : counts.unknown === rows.length ? 'unknown' : 'mixed',
    possiblePermits: { extraCost: Number.isFinite(cost) ? cost : null,
      alternatives: [...options.values()].sort((a, b) => b.covered - a.covered).map(entry => entry.missing) } };
}

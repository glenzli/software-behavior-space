import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sha256 } from '../recognition/judge/slices.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { domains } from '../../src/closure/domain.mjs';
import { prepare } from './native.mjs';

// Refine a stopped prefix under the controlled contract only.
export function plan(doc, mode) {
  const table = doc.tables[mode];
  const candidates = [];
  for (const [i, open] of table.rows.entries()) {
    if (!open.gap) continue;
    const seen = new Set();
    for (const { when, events, result, held } of doc.tables.controlled.rows) {
      if (!Object.entries(open.when).every(([k, v]) => !Object.hasOwn(when, k) || when[k] === v)) continue;
      const fixed = { ...when, ...open.when };
      // Restrict to declared argument shapes before picking unbound axes.
      // These sites match arguments, not necessarily the full caller history.
      const compatible = doc.callers.sites.filter(site => Object.entries(site.restriction)
        .every(([key, values]) => !Object.hasOwn(fixed, key) || values.includes(fixed[key])));
      if (!compatible.length) continue;
      const input = Object.fromEntries(Object.entries(domains).map(([key, values]) =>
        [key, fixed[key] ?? (compatible[0].restriction[key] ?? values)[0]]));
      const matchingSites = compatible.filter(site => Object.entries(site.restriction)
        .every(([key, values]) => values.includes(input[key]))).map(site => site.line);
      const expected = { events, result, held };
      const id = jsonDigest(expected);
      if (seen.has(id)) continue;
      seen.add(id);
      assert.deepEqual(events.slice(0, open.events.length), open.events);
      candidates.push({ row: i, gap: open.gap, matchingSites, input, expected });
    }
  }
  const priority = ['current-error', 'pending', 'veto', 'delivery-error', 'success'];
  return candidates.sort((a, b) => priority.indexOf(a.expected.result) - priority.indexOf(b.expected.result) || a.row - b.row);
}

export async function probe(bytes, doc, mode, budget) {
  assert.equal(sha256(bytes), doc.ir.sourceSHA);
  const candidates = plan(doc, mode);
  const selected = candidates.slice(0, budget);
  const runner = selected.length ? prepare(bytes) : null;
  const records = [];
  for (const proposal of selected) {
    const observed = await runner(proposal.input);
    assert.deepEqual(observed, proposal.expected, 'CONTROLLED_TRACE_DISAGREES');
    records.push({ ...proposal, observed });
  }
  const body = { format: 'sbs.cover-probes/1', coverageRef: doc.seal, authority: 'CONTROLLED_OBSERVATION',
    mode, budget, candidates: candidates.length, planRef: jsonDigest(selected), records,
    tools: Object.fromEntries(['native.mjs', 'probe.mjs'].map(name =>
      [name, sha256(readFileSync(new URL(name, import.meta.url)))])),
    controlledPoints: records.length, originalOpenAfter: doc.tables[mode].summary.open,
    actualCallerReachability: 'UNKNOWN', liveRuntime: 'UNKNOWN' };
  return { ...body, seal: jsonDigest(body) };
}

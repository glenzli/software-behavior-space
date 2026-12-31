import assert from 'node:assert/strict';
import { compare } from '../../../src/discovery/difference.mjs';
import { entries, samples, study } from './queries.mjs';
import { evaluate } from './challenge.mjs';
import { inventory } from './inventory.mjs';

export function inspectData(v) {
  const train = v.rows.filter((r) => r.train),
    audit = v.rows.filter((r) => !r.train);
  assert.equal(audit.length, v.budget.test);
  assert.equal(new Set(v.rows.map((r) => JSON.stringify(r.path))).size, v.rows.length);
  for (const r of v.rows) {
    assert.ok(r.train ? r.path.length <= v.budget.depth : r.path.length > v.budget.depth);
    assert.deepEqual(Object.keys(r.effects), r.pre.enabled);
    assert.ok(r.pre.disabled.every((id) => !r.pre.enabled.includes(id)));
    for (const e of Object.values(r.effects)) assert.equal(e.active, e.finish);
  }
  assert.equal(
    v.rows.reduce((n, r) => n + r.pre.enabled.length, 0),
    v.cost.terminals,
  );
  const passed = v.carry.filter(
    (r) =>
      r.before !== r.expected &&
      r.manifest === r.expected &&
      r.decoded === r.expected &&
      r.undo === r.before &&
      r.redo === r.expected,
  );
  return {
    ref: v.source.ref,
    train: train.length,
    audit: audit.length,
    cost: v.cost,
    candidates: v.candidates,
    changing: Object.keys(v.fields).length,
    inventory: inventory(v),
    access: study(v, 'access'),
    writes: study(v, 'write'),
    entry: entries(v),
    acceptance: evaluate(v),
    history: {
      checked: v.carry.length,
      passed: passed.length,
      failures: v.carry.filter((r) => !passed.includes(r)).map((r) => r.path),
    },
  };
}
export function analyse(versions) {
  const findings = versions.map(inspectData);
  const changes = findings
    .slice(1)
    .map((b, i) => compare(versions[i], versions[i + 1], findings[i], b, samples));
  return { findings, changes };
}

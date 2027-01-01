import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { executeStep } from '../../../src/retry/ir.mjs';
import { verifyPlan } from './plan.mjs';
import { sealedEvidence } from './evidence.mjs';

const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const plan = verifyPlan(read('plan.json'), 'ba4ce7c061c98ee72920b6be35847052349fa13d8286cdd2a4cc8e9d6b4c4f92');
const state = { length: 3, index: 2, entry_0: 'A', entry_1: 'B', entry_2: 'C', entry_3: '' };
const { ir, control } = plan.extraction;
const step = { op: 'undo', input: { cloneEmits: true }, calls: { clone: 'fail' } };

test('clone sees the moved cursor in original and the old cursor in control', () => {
  const a = executeStep(ir, state, [], step);
  const b = executeStep(control.ir, state, [], step);
  assert.deepEqual([a.exit.kind, b.exit.kind], ['throw', 'throw']);
  assert.deepEqual([a.state.index, b.state.index], [1, 2]);
  assert.deepEqual(a.events, [{ event: 'clone-observed', values: ['B'] }]);
  assert.deepEqual(a.events, b.events);
  assert.deepEqual(a.journal.filter(row => row.op === 'write' || row.op === 'call').map(row => row.op), ['write', 'call']);
  assert.deepEqual(b.journal.filter(row => row.op === 'write' || row.op === 'call').map(row => row.op), ['call']);
});

test('unknown callback outcome cannot be treated as a quiet rollback', () => {
  const result = executeStep(ir, state, [], { ...step, calls: {} });
  assert.equal(result.exit.kind, 'unknown');
  assert.equal(result.state.index, 1);
  assert.deepEqual(result.events, []);
  assert.equal(executeStep(ir, state, [], { ...step, calls: { clone: 'reenter' } }).exit.kind, 'unknown');
});

test('offline transcript verification rejects altered actual events', () => {
  const recorded = read('evidence.json');
  assert.deepEqual(sealedEvidence(plan, recorded.native, recorded.nativeMs), recorded);
  const changed = structuredClone(recorded.native);
  const target = changed.rows.find(row => row.id === 'original.distinct.3.2.undo.afterEvent');
  target.retry[0].events = [];
  assert.throws(() => sealedEvidence(plan, changed, recorded.nativeMs), /公共 IR/);
});

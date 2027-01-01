import assert from 'node:assert/strict';
import test from 'node:test';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { fingerprint, format, sha } from '../static/common.mjs';
import { design, lift } from './index.mjs';
import { independentComparison } from './verify.mjs';

const file = 'shipping/gate.ts';
const helperId = file + '#isCleared';
const call = ['call', helperId, [['arg', 0]]];

function fixture(body = call) {
  const definition = (name, params, body) => {
    const row = { id: file + '#' + name, file, name, line: 1, syntaxSha256: sha(name),
      kind: 'function', params, body };
    return { ...row, fingerprint: fingerprint(row) };
  };
  const gate = definition('gate', ['parcel', 'lane', 'held'], body);
  const helper = definition('isCleared', ['parcel'], ['opaque', '未建模的清关答复']);
  const ir = { format, kind: 'ok', entry: gate.id, declarations: [gate, helper] };
  const premise = { helper: { id: helper.id, fingerprint: helper.fingerprint }, irDigest: jsonDigest(ir),
    environment: '固定合成状态', deterministic: true, total: true, effectFree: true, result: 'bool' };
  return { ir, premise };
}

const row = (id, parcel, lane, held) => ({ id, args: [parcel, lane, held] });
const qualify = (ir, rows, premise) => design(ir, rows, rows.map(value => value.id), premise);

test('only nonconstant members request probes, and equal helper arguments share one Boolean value', () => {
  const { ir, premise } = fixture(['and', call, ['arg', 2]]);
  const rows = [row('a0', 'parcelA', 'west', false), row('a1', 'parcelA', 'east', true),
    row('a2', 'parcelA', 'north', true), row('b0', 'parcelB', 'east', false)];
  const plan = qualify(ir, rows, premise);
  assert.equal(plan.groups.length, 2);
  assert.deepEqual(plan.representatives, ['a1']);
  assert.deepEqual([plan.minimum.lower, plan.minimum.upper], [1, 1]);
  assert.deepEqual(plan.groups.map(group => group.args), [['parcelA'], ['parcelB']]);
  const result = lift(ir, rows, plan.pending, premise, [{ id: 'a1', value: true }]);
  assert.deepEqual(result.rows, [
    { id: 'a0', value: false, via: 'constant' },
    { id: 'a1', value: true, via: 'representative', representative: 'a1' },
    { id: 'a2', value: true, via: 'same-arguments', representative: 'a1' },
    { id: 'b0', value: false, via: 'constant' },
  ]);
});

test('a negating observation is inverted before lifting to every member', () => {
  const { ir, premise } = fixture(['not', call]);
  const rows = [row('a0', 'parcelA', 'west', false), row('a1', 'parcelA', 'east', true)];
  const plan = qualify(ir, rows, premise);
  assert.deepEqual(plan.groups[0].members[0].outputs, [true, false]);
  const result = lift(ir, rows, plan.pending, premise, [{ id: 'a0', value: false }]);
  assert.equal(result.witnesses[0].result, true);
  assert.deepEqual(result.rows.map(item => item.value), [false, false]);
});

test('distinct actual arguments need independent representatives', () => {
  const { ir, premise } = fixture();
  const rows = [row('a', 'parcelA', 'west', false), row('b', 'parcelB', 'west', false)];
  const plan = qualify(ir, rows, premise);
  assert.deepEqual(plan.representatives, ['a', 'b']);
  assert.throws(() => lift(ir, rows, plan.pending, premise, [{ id: 'a', value: false }]), /缺少必要/);
  const result = lift(ir, rows, plan.pending, premise, [{ id: 'a', value: false }, { id: 'b', value: true }]);
  assert.deepEqual(result.rows.map(answer => answer.value), [false, true]);
});

test('independent observations expose agreement failure under different hidden states', () => {
  const { ir, premise } = fixture();
  const rows = [row('old-state', 'parcelA', 'west', false), row('new-state', 'parcelA', 'west', false)];
  const result = lift(ir, rows, ['old-state', 'new-state'], premise, [{ id: 'old-state', value: false }]);
  const observed = [{ id: 'old-state', value: false }, { id: 'new-state', value: true }];
  assert.deepEqual(independentComparison(result.rows, observed, result.plan.representatives), {
    heldOut: 1, mismatches: [{ id: 'new-state', predicted: false, observed: true }],
  });
  assert.throws(() => lift(ir, rows, ['old-state', 'new-state'], premise, observed), /无法绑定/);
});

test('loss of purity evidence, binding changes and overlap with known rows refuse the claim', () => {
  const { ir, premise } = fixture();
  const rows = [row('a', 'parcelA', 'west', false)];
  assert.throws(() => qualify(ir, rows, undefined), /缺少固定环境/);
  assert.throws(() => qualify(ir, rows, { ...premise, effectFree: false }), /缺少固定环境/);
  assert.throws(() => qualify(ir, rows, { ...premise, irDigest: '0'.repeat(64) }), /未绑定/);
  assert.throws(() => qualify(ir, rows, { ...premise, helper: { ...premise.helper, fingerprint: '0'.repeat(64) } }),
    /未绑定/);
  const guarded = fixture(['and', ['arg', 2], call]);
  const shared = [row('known', 'parcelA', 'west', false), row('unknown', 'parcelA', 'east', true)];
  assert.throws(() => design(guarded.ir, shared, ['unknown'], guarded.premise), /共享调用实参/);
  assert.throws(() => design(guarded.ir, shared, [], guarded.premise), /未列出的未知/);
});

test('call-site replication or a computed argument is outside the structural precondition', () => {
  const rows = [row('a', 'parcelA', 'west', true)];
  const doubled = fixture(['or', call, call]);
  assert.throws(() => qualify(doubled.ir, rows, doubled.premise), /唯一直接调用点/);
  const computed = fixture(['call', helperId, [['not', ['arg', 2]]]]);
  assert.throws(() => qualify(computed.ir, rows, computed.premise), /直取入口参数/);
});

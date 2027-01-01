import assert from 'node:assert/strict';
import test from 'node:test';
import { augment, monitor } from '../src/region/compile.mjs';

const always = { id: 'defined', ensure: ['lit', true] };
const stays = { id: 'same_value', ensure: ['eq', ['var', 'pre.value'], ['var', 'post.value']] };
const supported = (facts = { calls: 1 }) => ({ identity: 'fixture', actions: ['run', 'outside'], states: [
  { id: 'a', fields: { value: 1 }, edges: [{ action: 'run', to: 'b', facts }, { action: 'outside', kind: 'unknown', reason: 'solver absent' }] },
  { id: 'b', fields: { value: 2 }, edges: [{ action: 'run', to: 'b', facts: { calls: 0 } }] },
] });

test('typed monitoring binds action, before, after and facts and preserves explicit and missing unknowns', () => {
  const raw = supported();
  const result = monitor(raw, { id: 'one_write', ensure: ['and', ['eq', ['var', 'action'], ['lit', 'run']],
    ['eq', ['add', ['var', 'pre.value'], ['var', 'fact.calls']], ['var', 'post.value']]] });
  assert.deepEqual(result.states[0].edges[0], { action: 'run', kind: 'pass', to: 'b' });
  assert.deepEqual(result.states[0].edges[1], raw.states[0].edges[1]);
  assert.equal(result.states[1].edges.length, 1);
  assert.deepEqual(monitor(raw, stays).states[0].edges[0], { action: 'run', kind: 'bad', reason: '不满足 same_value' });
  assert.notEqual(monitor(raw, always).identity, monitor(raw, stays).identity);
  assert.notEqual(monitor(supported({ calls: 0 }), always).identity, monitor(raw, always).identity);
});

test('type and fact drift are rejected; exact overflow remains unknown', () => {
  assert.throws(() => monitor(supported({ calls: 'many' }), always), /事实字段及类型/);
  const drift = supported();
  drift.states[1].fields.value = 'value';
  assert.throws(() => monitor(drift, stays), /观察字段及类型/);
  assert.throws(() => monitor(supported(), { id: 'bad_type', ensure: ['var', 'fact.calls'] }), /返回布尔/);
  const { states } = monitor(supported({ calls: Number.MAX_SAFE_INTEGER }),
    { id: 'bounded', ensure: ['ge', ['add', ['var', 'fact.calls'], ['lit', 1]], ['lit', 1]] });
  assert.equal(states[0].edges[0].kind, 'unknown');
  const empty = { identity: 'empty', actions: ['run'], states: [{ id: 'a', fields: {}, edges: [{ action: 'run', kind: 'unknown' }] }] };
  assert.equal(monitor(empty, always).states[0].edges[0].kind, 'unknown');
  assert.throws(() => monitor(empty, { id: 'leaf', ensure: ['eq', ['var', 'fact.calls'], ['lit', 0]] }), /未声明变量/);
});

test('derived booleans observe each prefix even when the last state restores the initial value', () => {
  const graph = { identity: 'alternating', actions: ['run', 'stay'], states: [
    { id: 'a', fields: { on: true }, edges: [{ action: 'run', kind: 'pass', to: 'b' }, { action: 'stay', kind: 'pass', to: 'a' }] },
    { id: 'b', fields: { on: false }, edges: [{ action: 'run', kind: 'pass', to: 'a' }, { action: 'stay', kind: 'pass', to: 'b' }] },
  ] };
  const generated = augment(graph, ['on'], ['run', 'stay'], 2);
  assert.deepEqual(generated.states[0].fields, { on: true, stable0: false, stable1: true });
  assert.deepEqual(generated.states[1].fields, { on: false, stable0: false, stable1: true });
  assert.deepEqual(graph.states[0].fields, { on: true });
  assert.notEqual(generated.identity, augment(graph, ['on'], ['run', 'stay'], 0).identity);
});

test('a missing, unknown or failed basis step denies that feature except at zero steps', () => {
  const graph = monitor(supported(), always);
  assert.equal(augment(graph, ['value'], ['outside'], 0).states[1].fields.stable0, true);
  assert.throws(() => augment(graph, ['value'], ['outside'], 1), /未决或终止边/);
  assert.throws(() => augment(monitor(supported(), stays), ['value'], ['run'], 1), /未决或终止边/);
  assert.throws(() => augment(graph, ['value'], ['not_registered'], 0), /派生观察动作未知/);
});

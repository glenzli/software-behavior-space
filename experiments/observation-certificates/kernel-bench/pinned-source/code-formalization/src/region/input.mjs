import assert from 'node:assert/strict';
import { record, scalarType } from '../compile/ir.mjs';
import { canonicalJSON, jsonDigest } from '../transfer/challenge.mjs';

export const format = 'sbs.region/1';
export const limits = { states: 10_000, actions: 128, fields: 12, edges: 400_000,
  cells: 1_048_576, conditions: 10_000 };
export const verdicts = ['safe', 'bad', 'unknown'];

function boundedList(list, min, max, label) {
  assert(Array.isArray(list) && list.length >= min && list.length <= max, label + '须是预算内的有限列表');
  assert(Array.from(list.keys()).every(index => Object.hasOwn(list, index)), label + '含缺项');
  return list;
}

function name(value, label) {
  assert(typeof value === 'string' && value.length > 0 && value.length <= 512, label + '须是有界非空字符串');
  return value;
}

export function graphInput(graph) {
  record(graph, ['identity', 'actions', 'states'], '细图');
  const identity = name(graph.identity, '细图标识');
  const actions = boundedList(graph.actions, 1, limits.actions, '动作').map(item => name(item, '动作名'));
  const actionIndex = new Map(actions.map((action, index) => [action, index]));
  assert.equal(actionIndex.size, actions.length, '同名动作重复');
  const states = boundedList(graph.states, 1, limits.states, '细态');
  assert(states.length * actions.length <= limits.edges, '状态与动作组合超过预算');
  const stateIndex = new Map();
  let fields;
  const rows = states.map((state, index) => {
    record(state, ['id', 'fields', 'edges'], '细态');
    const id = name(state.id, '细态标识');
    assert(!stateIndex.has(id), '细态标识重复 ' + id);
    stateIndex.set(id, index);
    const data = record(state.fields, null, '观察字段');
    const keys = Object.keys(data).sort();
    assert(keys.length <= limits.fields, '观察字段数超过预算');
    fields ??= keys;
    assert.deepEqual(keys, fields, '各细态须提供同一组观察字段');
    const values = fields.map(field => {
      name(field, '观察字段名');
      const value = data[field];
      const type = scalarType(value);
      assert(type && (type !== 'string' || value.length <= 4096), '观察字段须为有界的标量 ' + field);
      return value;
    });
    return { id, values };
  });
  const fieldIndex = new Map(fields.map((field, index) => [field, index]));
  const masks = 2 ** fields.length;
  assert(rows.length * masks <= limits.cells, '细态与字段子集组合超过搜索预算');

  let explicit = 0;
  for (const [index, state] of states.entries()) {
    const outgoing = new Map();
    for (const edge of boundedList(state.edges, 0, actions.length, '细边')) {
      record(edge, ['action', 'kind', 'to', 'reason'], '细边');
      assert(actionIndex.has(edge.action) && !outgoing.has(edge.action), '细边动作未知或重复 ' + edge.action);
      assert(['pass', 'bad', 'unknown'].includes(edge.kind), '细边种类未声明');
      if (Object.hasOwn(edge, 'reason')) {
        assert(typeof edge.reason === 'string' && edge.reason.length <= 4096, '细边原因须是有界字符串');
      }
      if (edge.kind === 'pass') assert(stateIndex.has(edge.to), '通过边必须指向已登记细态');
      else assert(!Object.hasOwn(edge, 'to'), '终结边不得声明后态');
      outgoing.set(edge.action, { action: edge.action, kind: edge.kind,
        to: edge.kind === 'pass' ? stateIndex.get(edge.to) : null, missing: false, reason: edge.reason ?? null });
      explicit++;
    }
    rows[index].edges = actions.map(action => outgoing.get(action) ?? { action, kind: 'unknown', to: null,
      missing: true, reason: '缺少已登记转移' });
  }
  return { identity, sha256: jsonDigest(graph), rows, fields, actions, actionIndex, stateIndex, fieldIndex, masks,
    explicit, missing: rows.length * actions.length - explicit };
}

export function queryInput(graph, raw) {
  record(raw, ['horizon', 'observe', 'costs'], '问题');
  const { horizon } = raw;
  assert(Number.isInteger(horizon) && horizon >= 0 && horizon <= 100, '检查步数须为 0 到 100 的整数');
  const observed = boundedList(raw.observe, 0, graph.fields.length, '当前观察');
  assert(observed.every(field => graph.fieldIndex.has(field)) && new Set(observed).size === observed.length,
    '当前观察字段未知或重复');
  const chosen = new Set(observed);
  const observe = graph.fields.filter(field => chosen.has(field));
  const given = Object.hasOwn(raw, 'costs') ? record(raw.costs, graph.fields, '读取成本') : {};
  const costs = Object.fromEntries(graph.fields.map(field => {
    const cost = Object.hasOwn(given, field) ? given[field] : 1;
    assert(Number.isSafeInteger(cost) && cost > 0, '读取成本须是正安全整数 ' + field);
    return [field, cost];
  }));
  assert(Number.isSafeInteger(Object.values(costs).reduce((total, cost) => total + cost, 0)), '总读取成本过大');
  const normalized = { horizon, observe, costs };
  return { ...normalized, sha256: jsonDigest(normalized) };
}

export function verdict(bad, unknown, horizon) {
  return bad !== null && bad <= horizon ? 'bad' : unknown !== null && unknown <= horizon ? 'unknown' : 'safe';
}

export function same(actual, expected, label) {
  assert.equal(canonicalJSON(actual), canonicalJSON(expected), label);
}

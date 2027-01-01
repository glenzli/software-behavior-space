import assert from 'node:assert/strict';
import { evaluate, exact, identifier, infer, record, scalarType, singleton } from '../compile/ir.mjs';
import { jsonDigest } from '../transfer/challenge.mjs';
import { graphInput, limits, queryInput } from './input.mjs';

function typedFields(data, label) {
  return Object.keys(record(data, null, label)).sort().map(name => {
    const type = scalarType(data[name]);
    assert(type && (type !== 'string' || data[name].length <= 4096), `${label}字段须为有界标量 ${name}`);
    return [name, type];
  });
}

const prefix = (name, entries) => entries.map(([key, value]) => [name + '.' + key, value]);

export function monitor(graph, requirement) {
  record(graph, ['identity', 'actions', 'states'], '来源细图');
  record(requirement, ['id', 'ensure'], '转移要求');
  identifier(requirement.id, '转移要求');
  assert(requirement.id.length <= 512, '转移要求的名称超出预算');
  assert(Array.isArray(graph.states) && graph.states.length > 0 && graph.states.length <= limits.states,
    '来源细态数超出预算');
  assert(Array.isArray(graph.actions) && graph.actions.length > 0 && graph.actions.length <= limits.actions
    && graph.states.length * graph.actions.length <= limits.edges, '来源动作或状态动作组合超出预算');

  let stateTypes, factTypes;
  const states = Array.from(graph.states, state => {
    record(state, ['id', 'fields', 'edges'], '来源细态');
    const types = typedFields(state.fields, '观察');
    stateTypes ??= types;
    assert.deepEqual(types, stateTypes, '各状态观察字段及类型须一致');
    assert(Array.isArray(state.edges) && state.edges.length <= graph.actions.length, '来源细边数超出动作预算');
    const edges = Array.from(state.edges, edge => {
      if (edge?.kind === 'unknown') return { ...record(edge, ['action', 'kind', 'reason'], '未知来源边') };
      record(edge, ['action', 'to', 'facts'], '已知来源边');
      const types = typedFields(edge.facts, '已知事实');
      factTypes ??= types;
      assert.deepEqual(types, factTypes, '各已知边事实字段及类型须一致');
      return { action: edge.action, kind: 'pass', to: edge.to };
    });
    return { id: state.id, fields: { ...state.fields }, edges };
  });
  graphInput({ identity: graph.identity, actions: graph.actions, states });
  const typeEnv = new Map([['action', 'string'], ...prefix('pre', stateTypes), ...prefix('post', stateTypes),
    ...prefix('fact', factTypes ?? [])]);
  assert.equal(infer(requirement.ensure, typeEnv), 'bool', '转移要求必须返回布尔');

  const bindings = new Map(states.map(state => [state.id, Object.entries(state.fields).map(([name, value]) => [name, exact(value)])]));
  for (const [index, state] of states.entries()) {
    const pre = prefix('pre', bindings.get(state.id));
    state.edges = state.edges.map((edge, position) => {
      if (edge.kind === 'unknown') return edge;
      const { action, to } = edge;
      const rawFacts = Object.entries(graph.states[index].edges[position].facts).map(([name, value]) => [name, exact(value)]);
      const env = new Map([['action', exact(action)], ...pre, ...prefix('post', bindings.get(to)), ...prefix('fact', rawFacts)]);
      const value = evaluate(requirement.ensure, env);
      const answer = singleton(value);
      if (answer === true) return edge;
      if (answer === false) return { action, kind: 'bad', reason: `不满足 ${requirement.id}` };
      return { action, kind: 'unknown', reason: value.reason ?? `未能判定 ${requirement.id}` };
    });
  }
  return { identity: jsonDigest({ format: 'sbs.region.monitor/1', graph: jsonDigest(graph), requirement }),
    actions: [...graph.actions], states };
}

export function augment(graph, observe, basis, horizon) {
  const input = graphInput(graph);
  const query = queryInput(input, { horizon, observe });
  assert(Array.isArray(basis) && basis.length <= limits.fields - input.fields.length
    && Array.from(basis).every(action => input.actionIndex.has(action)) && new Set(basis).size === basis.length,
  '派生观察动作未知、重复或超过字段预算');
  assert(input.rows.length * 2 ** (input.fields.length + basis.length) <= limits.cells, '派生观察超出搜索预算');
  const visible = query.observe.map(field => input.fieldIndex.get(field));
  const unresolved = 0, stable = 1, changed = 2;
  const values = basis.map((action, index) => {
    assert(!input.fieldIndex.has('stable' + index), '派生观察与现有字段重名');
    const column = input.actionIndex.get(action);
    const edges = input.rows.map(row => row.edges[column]);
    const equal = edges.map((edge, state) => edge.kind === 'pass' && visible.every(field =>
      input.rows[state].values[field] === input.rows[edge.to].values[field]));
    let previous = new Uint8Array(edges.length).fill(stable);
    for (let length = 1; length <= horizon; length++) {
      previous = Uint8Array.from(edges, (edge, state) => edge.kind !== 'pass' ? unresolved
        : equal[state] ? previous[edge.to] : changed);
    }
    const unknownAt = previous.indexOf(unresolved);
    assert(unknownAt === -1, `派生观察 ${action} 在 ${input.rows[unknownAt]?.id} 遇到未决或终止边`);
    return previous;
  });
  const result = structuredClone(graph);
  result.identity = jsonDigest({ format: 'sbs.region.stability/1', graph: input.sha256, observe: query.observe, basis, horizon });
  for (const [state, row] of result.states.entries()) {
    for (const [index, column] of values.entries()) row.fields['stable' + index] = column[state] === stable;
  }
  return result;
}

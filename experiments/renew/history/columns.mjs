import assert from 'node:assert/strict';
import { identifier, infer, record, scalarType } from '../../../src/compile/ir.mjs';
import { monitor } from '../../../src/region/compile.mjs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { facts, stateId } from '../../region/history/model.mjs';

export function retainColumns(dependencies, previous, materialize, unit, guarded = new Map()) {
  const columns = new Map(), missing = new Map(), removed = [];
  const work = { unit, computed: 0, reused: 0, withdrawn: 0, actions: [], removed };
  for (const [action, parts] of dependencies) {
    const dependency = jsonDigest(parts);
    const prior = previous.get(action);
    if (prior?.dependency === dependency) {
      columns.set(action, prior);
      work.reused += prior.edges.length;
    } else {
      missing.set(action, { dependency, parts });
      if (prior) {
        const count = prior.edges.length - (guarded.get(action)?.size ?? 0);
        work.withdrawn += count;
        if (count) removed.push({ action, count, reason: '依赖改变' });
      }
    }
  }
  for (const [action, prior] of previous) if (!dependencies.has(action)) {
    work.withdrawn += prior.edges.length;
    removed.push({ action, count: prior.edges.length, reason: '请求移除了动作' });
  }
  const prepared = missing.size ? materialize([...missing.keys()]) : new Map();
  for (const [action, { dependency, parts }] of missing) {
    const edges = prepared.get(action);
    assert(Array.isArray(edges), '缺少已实现的动作列 ' + action);
    columns.set(action, { dependency, parts, edges, digest: jsonDigest(edges) });
    const retained = guarded.get(action)?.size ?? 0;
    work.computed += edges.length - retained;
    work.reused += retained;
  }
  for (const action of dependencies.keys()) {
    const current = columns.get(action);
    const prior = previous.get(action);
    const recomputed = missing.has(action);
    const changed = prior && recomputed ? Object.keys(current.parts).filter(key =>
      jsonDigest(current.parts[key]) !== jsonDigest(prior.parts[key])) : [];
    const retained = recomputed ? guarded.get(action)?.size ?? 0 : current.edges.length;
    const computed = current.edges.length - retained;
    work.actions.push({ action, status: computed === 0 ? 'reused' : retained ? 'partial' : 'computed',
      count: current.edges.length, computed, reused: retained, changed,
      reason: !recomputed ? '已验证的语义依赖一致' : retained ? '复用前态守卫成立的行'
        : prior ? '动作依赖改变' : '没有本轮可复用的动作列',
      dependency: current.dependency });
  }
  return { columns, work };
}

export function sourceColumns(context, actions) {
  const { machine } = context;
  return new Map(actions.map(action => {
    const { move, environment } = context.actions.find(candidate => candidate.name === action);
    const edges = machine.states.map(state => {
      const outcome = machine.step(state, move, environment === 'opaque' ? 'normal' : environment);
      if (environment === 'opaque' && (outcome.exit !== 'blocked' || outcome.calls !== 0)) {
        return { action, kind: 'unknown', reason: '无法判定未获资格的复制能力是否重入、退出或改变状态' };
      }
      return { action, to: stateId(outcome.state), facts: facts(outcome) };
    });
    return [action, edges];
  }));
}

export function validateRequirement(raw, requirement) {
  record(requirement, ['id', 'ensure'], '转移要求');
  identifier(requirement.id, '转移要求');
  assert(requirement.id.length <= 512, '转移要求的名称超出预算');
  const env = new Map([['action', 'string']]);
  for (const [field, value] of Object.entries(raw.states[0].fields)) {
    env.set('pre.' + field, scalarType(value));
    env.set('post.' + field, scalarType(value));
  }
  let sample;
  for (const { edges } of raw.states) {
    sample = edges.find(edge => edge.kind !== 'unknown');
    if (sample) break;
  }
  if (sample) for (const [key, value] of Object.entries(sample.facts)) env.set('fact.' + key, scalarType(value));
  assert.equal(infer(requirement.ensure, env), 'bool', '转移要求必须返回布尔');
}

export function monitoredColumns(raw, requirement, actions, guarded) {
  const positions = actions.map(action => raw.actions.indexOf(action));
  const targets = new Set();
  const affected = raw.states.map(({ id, fields, edges }, index) => {
    const pending = positions.flatMap((position, column) => guarded.get(actions[column])?.has(index) ? [] : [edges[position]]);
    if (pending.length) targets.add(id);
    for (const edge of pending) if (edge.kind !== 'unknown') targets.add(edge.to);
    return { id, fields, edges: pending };
  });
  const states = affected.filter(row => targets.has(row.id));
  const slice = { identity: raw.identity, actions, states };
  const hasKnown = states.some(row => row.edges.some(edge => edge.kind !== 'unknown'));
  // The complete graph already qualified the requirement. An all-unknown slice
  // carries no facts into evaluate, so keep its unknown edges unchanged.
  const checked = hasKnown ? monitor(slice, requirement).states : states;
  const byRow = new Map(checked.map(row => [row.id, new Map(row.edges.map(edge => [edge.action, edge]))]));
  return new Map(actions.map(action => [action, raw.states.map(({ id }, index) => {
    const edge = guarded.get(action)?.get(index) ?? byRow.get(id)?.get(action);
    assert(edge, '增量监视缺少动作或状态 ' + action + ' ' + id);
    return edge;
  })]));
}

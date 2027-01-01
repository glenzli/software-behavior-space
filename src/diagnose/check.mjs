import assert from 'node:assert/strict';
import { record } from '../compile/ir.mjs';
import { cap, format, limits, list, prepare, text } from './input.mjs';

function newId(index, id, label) {
  text(id, label, true);
  assert(!index.has(id), label + '重复');
}

function sortedKey(values) {
  return [...values].sort((a, b) => a - b).join(',');
}

function rank(depth, size) {
  assert(depth === null || (Number.isInteger(depth) && depth >= 0 && depth <= size), '诊断步数越界');
  return depth === null ? Infinity : depth;
}

function complete(start, rows, successor) {
  assert(rows.has(start), '初始节点未登记');
  const visited = new Set([start]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    for (const id of successor(rows.get(queue[i]))) {
      assert(rows.has(id), '后继未登记');
      if (!visited.has(id)) { visited.add(id); queue.push(id); }
    }
  }
  assert.equal(visited.size, rows.size, '证书包含不可达节点');
}

function beliefTable(model, supplied) {
  const byId = new Map();
  const byPairs = new Map();
  const stride = model.states.length;
  let members = 0;
  const rows = list(supplied, [1, limits.beliefs], '信念证书', 'adaptive');
  for (const [index, row] of rows.entries()) {
    record(row, ['id', 'pairs', 'labels', 'actions', 'depth', 'first', 'counters'], '信念证书行');
    newId(byId, row.id, '信念 ID');
    const labels = new Set();
    const codes = new Set();
    for (const pair of list(row.pairs, [1, limits.beliefPairs], '信念成员', 'adaptive')) {
      cap(++members, limits.beliefPairs, 'adaptive', '信念成员总数');
      assert(Array.isArray(pair) && pair.length === 2, '信念成员必须包含世界和当前状态');
      const from = model.worldIndex.get(pair[0]);
      const state = model.stateIndex.get(pair[1]);
      assert(from !== undefined && state !== undefined, '未声明的世界或状态');
      const code = from * stride + state;
      assert(!codes.has(code), '信念成员重复');
      codes.add(code);
      labels.add(model.worlds[from].label);
    }
    assert.deepEqual(list(row.labels, [1, model.worlds.length], '初始标签列'), [...labels].sort(), '信念标签与初始世界不同');
    const key = sortedKey(codes);
    assert(!byPairs.has(key), '同一信念被拆成多个节点');
    const entry = { row, index, codes, pure: labels.size === 1, rank: rank(row.depth, rows.length), actions: new Map() };
    byId.set(row.id, entry);
    byPairs.set(key, row.id);
  }
  return { byId, byPairs };
}

function allowed(model, codes) {
  const totals = new Uint32Array(model.probes.length);
  for (const code of codes) {
    const { byProbe } = model.states[code % model.states.length];
    for (const [probe, moves] of byProbe.entries()) if (moves.length) totals[probe]++;
  }
  return [...totals.keys()].filter(probe => totals[probe] === codes.size);
}

function verifyBeliefEdges(model, table) {
  let work = 0;
  let branches = 0;
  const stride = model.states.length;
  for (const { row, codes, pure, actions } of table.byId.values()) {
    const candidates = pure ? [] : allowed(model, codes);
    for (const action of list(row.actions, [0, limits.probes], '共同探针表', 'adaptive')) {
      record(action, ['probe', 'branches'], '共同探针');
      const column = model.probeIndex.get(action.probe);
      assert(candidates.includes(column) && !actions.has(action.probe), '探针不共同合法或重复');
      const observed = new Map();
      for (const code of codes) {
        for (const move of model.states[code % stride].byProbe[column]) {
          cap(++work, limits.beliefWork, 'adaptive', '信念转移展开数');
          const group = observed.get(move.seen) ?? new Set();
          group.add(code - code % stride + move.to);
          observed.set(move.seen, group);
        }
      }
      const outcome = new Map();
      for (const branch of list(action.branches, [1, limits.beliefBranches], '读数分支表', 'adaptive')) {
        cap(++branches, limits.beliefBranches, 'adaptive', '读数分支总数');
        record(branch, ['seen', 'to'], '读数分支');
        const next = observed.get(branch.seen);
        assert(next && !outcome.has(branch.seen), '读数分支未知或重复');
        const expected = table.byPairs.get(sortedKey(next));
        assert(expected !== undefined && branch.to === expected, '读数后继未完整合并世界和状态');
        outcome.set(branch.seen, branch.to);
      }
      assert.equal(outcome.size, observed.size, '读数分支遗漏');
      actions.set(action.probe, outcome);
    }
    assert.equal(actions.size, candidates.length, '遗漏共同合法的探针');
  }
}

function verifyRank(row, goal, current, actions) {
  let best = Infinity;
  for (const depth of actions.values()) if (depth < best) best = depth;
  assert.equal(current, goal ? 0 : 1 + best, '最坏必需步数不满足局部递推 ' + row.id);
  if (goal || current === Infinity) assert.equal(row.first, null, '终结或不可分状态无获胜首问');
  else assert.equal(actions.get(row.first), current - 1, '首问不能取得证明的深度 ' + row.id);
}

function verifyBeliefRanks({ byId }) {
  for (const { row, pure, rank, actions } of byId.values()) {
    const bounds = new Map();
    for (const counter of list(row.counters, [0, limits.probes], '逐动作反制', 'adaptive')) {
      record(counter, ['probe', 'seen', 'to', 'depth'], '反制见证');
      const branches = actions.get(counter.probe);
      assert(branches && !bounds.has(counter.probe), '反制动作未知或重复');
      const chosen = branches.get(counter.seen);
      assert(chosen !== undefined && chosen === counter.to, '反制读数没有这一后继');
      const next = byId.get(chosen);
      assert.equal(next.row.depth, counter.depth, '反制深度与后继不同');
      for (const to of branches.values()) assert(byId.get(to).rank <= next.rank, '反制没有取得最坏后继');
      bounds.set(counter.probe, next.rank);
    }
    assert.equal(bounds.size, actions.size, '欠缺逐动作下界见证');
    verifyRank(row, pure, rank, bounds);
  }
}

function fixedTable(value, beliefs) {
  record(value, ['start', 'states'], '固定问序证书');
  const byId = new Map();
  const byPending = new Map();
  const rows = list(value.states, [1, limits.fixed], '固定问序状态', 'fixed');
  let members = 0;
  for (const row of rows) {
    record(row, ['id', 'pending', 'actions', 'depth', 'first'], '固定问序状态');
    newId(byId, row.id, '固定问序 ID');
    const pending = new Set();
    for (const id of list(row.pending, [0, limits.beliefs], '未决信念列', 'fixed')) {
      cap(++members, limits.fixedMemberships, 'fixed', '固定问序成员总数');
      assert(beliefs.has(id) && !beliefs.get(id).pure && !pending.has(id), '未决信念未登记、已判明或重复');
      pending.add(id);
    }
    const key = sortedKey([...pending].map(id => beliefs.get(id).index));
    assert(!byPending.has(key), '同一固定问序状态被重复登记');
    byPending.set(key, row.id);
    byId.set(row.id, { row, pending, rank: rank(row.depth, rows.length), edges: new Map() });
  }
  return { byId, byPending };
}

function verifyFixed(model, evidence, beliefs, startBelief) {
  const { byId, byPending } = fixedTable(evidence, beliefs);
  const initial = beliefs.get(startBelief);
  assert.equal(evidence.start, byPending.get(initial.pure ? '' : String(initial.index)), '固定问序初态不同');
  let work = 0;
  let edges = 0;
  for (const { row, pending, rank, edges: outgoing } of byId.values()) {
    const goals = pending.size === 0;
    const available = goals ? [] : model.probes.filter(probe => [...pending].every(id => beliefs.get(id).actions.has(probe)));
    for (const action of list(row.actions, [0, limits.probes], '固定问序动作', 'fixed')) {
      record(action, ['probe', 'to'], '固定问序动作');
      assert(available.includes(action.probe) && !outgoing.has(action.probe), '固定问序动作不在所有未决信念共同合法或重复');
      const unresolved = new Set();
      for (const id of pending) {
        for (const target of beliefs.get(id).actions.get(action.probe).values()) {
          cap(++work, limits.fixedWork, 'fixed', '固定问序分支展开数');
          const child = beliefs.get(target);
          if (!child.pure) unresolved.add(child.index);
        }
      }
      const expected = byPending.get(sortedKey(unresolved));
      assert(expected !== undefined && action.to === expected, '固定问序后继必须覆盖所有未决信念');
      cap(++edges, limits.fixedEdges, 'fixed', '固定问序转移总数');
      outgoing.set(action.probe, action.to);
    }
    assert.equal(outgoing.size, available.length, '固定问序遗漏共同合法的动作');
    verifyRank(row, goals, rank, new Map([...outgoing].map(([probe, to]) => [probe, byId.get(to).rank])));
  }
  complete(evidence.start, byId, state => state.edges.values());
}

export function check(problem, certificate) {
  const model = prepare(problem);
  record(certificate, ['format', 'problem', 'start', 'beliefs', 'fixed'], '主动观测证书');
  assert.equal(certificate.format, format);
  assert.equal(certificate.problem, model.digest, '证书与问题摘要不同');
  const table = beliefTable(model, certificate.beliefs);
  const initial = model.worlds.map((world, index) => index * model.states.length + world.start).join(',');
  assert.equal(certificate.start, table.byPairs.get(initial), '初始信念不同');
  verifyBeliefEdges(model, table);
  complete(certificate.start, table.byId, belief => [...belief.actions.values()].flatMap(outcome => [...outcome.values()]));
  verifyBeliefRanks(table);
  verifyFixed(model, certificate.fixed, table.byId, certificate.start);
  return true;
}

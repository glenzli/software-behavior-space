import assert from 'node:assert/strict';
import { cap, limits, prepare } from './input.mjs';

const ordered = values => [...values].sort((a, b) => a - b);

function beliefClosure(model) {
  const { probes, states, worlds } = model;
  const stride = states.length;
  const beliefs = [];
  const pairsByIndex = [];
  const index = new Map();
  let pairs = 0;
  let branches = 0;
  let work = 0;

  function add(codes) {
    const key = codes.join(',');
    if (index.has(key)) return index.get(key);
    cap(beliefs.length + 1, limits.beliefs, 'adaptive', '信念数');
    pairs += codes.length;
    cap(pairs, limits.beliefPairs, 'adaptive', '信念成员总数');
    const id = 'b' + beliefs.length;
    const labels = new Set();
    const members = codes.map(code => {
      const world = worlds[Math.floor(code / stride)];
      labels.add(world.label);
      return [world.id, states[code % stride].id];
    });
    index.set(key, id);
    pairsByIndex.push(codes);
    beliefs.push({ id, pairs: members, labels: [...labels].sort(), actions: [] });
    return id;
  }

  const start = add(worlds.map(({ start }, index) => index * stride + start));
  for (let index = 0; index < beliefs.length; index++) {
    const belief = beliefs[index];
    if (belief.labels.length === 1) continue;
    const members = pairsByIndex[index];
    for (const [column, probe] of probes.entries()) {
      if (members.some(code => states[code % stride].byProbe[column].length === 0)) continue;
      const readings = new Map();
      for (const code of members) {
        const moves = states[code % stride].byProbe[column];
        work += moves.length;
        cap(work, limits.beliefWork, 'adaptive', '信念转移展开数');
        const worldOffset = Math.floor(code / stride) * stride;
        for (const { seen, to } of moves) {
          if (!readings.has(seen)) readings.set(seen, new Set());
          readings.get(seen).add(worldOffset + to);
        }
      }
      branches += readings.size;
      cap(branches, limits.beliefBranches, 'adaptive', '读数分支总数');
      belief.actions.push({ probe, branches: [...readings.keys()].sort().map(seen => ({ seen, to: add(ordered(readings.get(seen))) })) });
    }
  }
  return { start, beliefs };
}

function fixedClosure(probes, start, beliefs) {
  const states = [];
  const pendingByIndex = [];
  const byFamily = new Map();
  const index = new Map(beliefs.map(({ id }, i) => [id, i]));
  const actions = beliefs.map(belief => new Map(belief.actions.map(action => [action.probe, action.branches])));
  const open = beliefs.map(belief => belief.labels.length > 1);
  let memberships = 0;
  let edges = 0;
  let work = 0;

  function add(pending) {
    const key = pending.join(',');
    if (byFamily.has(key)) return byFamily.get(key);
    cap(states.length + 1, limits.fixed, 'fixed', '固定问序状态数');
    memberships += pending.length;
    cap(memberships, limits.fixedMemberships, 'fixed', '固定问序成员总数');
    const id = 'f' + states.length;
    byFamily.set(key, id);
    pendingByIndex.push(pending);
    states.push({ id, pending: pending.map(belief => beliefs[belief].id), actions: [] });
    return id;
  }

  const root = index.get(start);
  const first = add(open[root] ? [root] : []);
  for (let position = 0; position < states.length; position++) {
    const pending = pendingByIndex[position];
    if (pending.length === 0) continue;
    for (const probe of probes) {
      if (pending.some(belief => !actions[belief].has(probe))) continue;
      const next = new Set();
      for (const belief of pending) {
        for (const { to } of actions[belief].get(probe)) {
          cap(++work, limits.fixedWork, 'fixed', '固定问序分支展开数');
          const target = index.get(to);
          if (open[target]) next.add(target);
        }
      }
      cap(++edges, limits.fixedEdges, 'fixed', '固定问序转移总数');
      states[position].actions.push({ probe, to: add(ordered(next)) });
    }
  }
  return { start: first, states };
}

export function buildArena(problem) {
  const model = prepare(problem);
  const { start, beliefs } = beliefClosure(model);
  return { problem: model.digest, start, beliefs, fixed: fixedClosure(model.probes, start, beliefs) };
}

export function step(arena, id, probe, seen) {
  const belief = arena.beliefs.find(row => row.id === id);
  assert(belief, '信念未登记');
  const action = belief.actions.find(row => row.probe === probe);
  assert(action, '探针在当前信念中不共同合法');
  if (seen === undefined) return structuredClone(action.branches);
  const next = action.branches.find(row => row.seen === seen);
  assert(next, '该探针没有这一读数');
  return next.to;
}

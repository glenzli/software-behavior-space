import assert from 'node:assert/strict';
import { record } from '../compile/ir.mjs';
import { jsonDigest } from '../transfer/challenge.mjs';

export const format = 'sbs.diagnose/1';
export const limits = Object.freeze({ probes: 24, worlds: 512, states: 512, moves: 8192,
  beliefs: 4096, beliefPairs: 131_072, beliefBranches: 65_536, beliefWork: 1_048_576,
  fixed: 4096, fixedMemberships: 131_072, fixedEdges: 65_536, fixedWork: 1_048_576 });

export function cap(size, limit, stage, item) {
  if (size <= limit) return;
  const error = new RangeError(`主动观测${item}超过${limit}的预算`);
  error.code = 'SBS_DIAGNOSE_BUDGET';
  error.stage = stage;
  throw error;
}

export function list(value, bounds, label, stage = 'problem') {
  const [min, max] = bounds;
  assert(Array.isArray(value) && value.length >= min, label + '的列表无效');
  cap(value.length, max, stage, label);
  for (let index = 0; index < value.length; index++) assert(Object.hasOwn(value, index), label + '含缺项');
  return value;
}

export function text(value, label, nonempty = false) {
  assert(typeof value === 'string' && value.length <= 512 && (!nonempty || value.length > 0), label + '须为有界字符串');
  return value;
}

function indices(names, label) {
  const index = new Map(names.map((name, position) => [text(name, label, true), position]));
  assert.equal(names.length, index.size, label + '不唯一');
  return index;
}

export function prepare(problem) {
  record(problem, ['probes', 'worlds', 'states'], '主动观测问题');
  const probes = [...list(problem.probes, [0, limits.probes], '探针')];
  const probeIndex = indices(probes, '探针名称');
  const inputs = list(problem.states, [1, limits.states], '运行状态');
  const stateIndex = indices(inputs.map(input => record(input, ['id', 'moves'], '运行状态').id), '运行状态 ID');
  let moveCount = 0;
  const states = inputs.map(({ id, moves }) => {
    const byProbe = probes.map(() => []);
    for (const move of list(moves, [0, limits.moves], '运行转移')) {
      cap(++moveCount, limits.moves, 'problem', '转移总数');
      record(move, ['probe', 'seen', 'to'], '运行转移');
      const probe = probeIndex.get(move.probe);
      const to = stateIndex.get(move.to);
      assert(probe !== undefined && to !== undefined, '转移引用未声明探针或后态');
      byProbe[probe].push({ seen: text(move.seen, '读数'), to });
    }
    return { id, byProbe };
  });
  const worlds = list(problem.worlds, [1, limits.worlds], '初始世界').map(input => {
    record(input, ['id', 'start', 'label'], '初始世界');
    const start = stateIndex.get(input.start);
    assert(start !== undefined, '初始状态未声明');
    return { id: input.id, start, label: text(input.label, '初始标签') };
  });
  const worldIndex = indices(worlds.map(world => world.id), '世界 ID');
  return { probes, probeIndex, states, stateIndex, worlds, worldIndex, digest: jsonDigest(problem) };
}

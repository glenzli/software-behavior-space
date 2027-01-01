import assert from 'node:assert/strict';
import { record } from '../compile/ir.mjs';
import { canonicalJSON, jsonDigest } from '../transfer/challenge.mjs';
import { eventView, initialStates, prepareObservation } from './contract.mjs';
import { label, prepareInvocation, prepareProgram, runStep } from './ir.mjs';

const key = canonicalJSON;
export const stateKey = ({ state, pending }) => key({ state, pending });

export function finiteActions(program, input) {
  assert(Array.isArray(input) && input.length > 0 && input.length <= 64, '动作集超出预算');
  const actions = new Map();
  for (const { id, ...step } of input) {
    label(id, '动作实例');
    assert(!actions.has(id), '动作实例重名 ' + id);
    actions.set(id, prepareInvocation(program, step));
  }
  return actions;
}

export function finiteTable(program, seeds, actions, options = {}) {
  assert(seeds.length * actions.size <= 8192, '状态动作笛卡尔积超出预算');
  const index = new Map();
  for (const seed of seeds) {
    const identity = stateKey(seed);
    assert(!index.has(identity), '闭包含重复的具体状态');
    index.set(identity, seed.id);
  }
  let missing = 0;
  const edges = new Map();
  for (const seed of seeds) {
    const moves = new Map();
    for (const [id, step] of actions) {
      const frame = runStep(program, seed.state, seed.pending, step, options);
      const next = frame.exit.kind === 'unknown' ? null : index.get(stateKey(frame)) ?? null;
      if (next === null) missing++;
      moves.set(id, { frame, next });
    }
    edges.set(seed.id, moves);
  }
  return { index, edges, missing };
}

function edgeView(frame, observe) {
  if (frame.exit.kind === 'unknown') return null;
  return {
    exit: frame.exit.kind,
    result: observe.returns === 'presence' ? frame.exit.result != null : observe.returns === 'ignore' ? null : frame.exit.result ?? null,
    events: eventView(frame.events, observe.events), pending: frame.pending,
  };
}

function partition(nodes, actions, visible, outcomes) {
  function assign(signature) {
    const ids = new Map();
    return new Map(nodes.map(({ id }) => {
      const output = key(signature(id));
      if (!ids.has(output)) ids.set(output, ids.size);
      return [id, ids.get(output)];
    }));
  }
  let classes = assign(id => visible.get(id));
  for (let rounds = 1; rounds <= nodes.length; rounds++) {
    const previous = classes;
    classes = assign(id => [previous.get(id), ...[...actions.keys()].map(action => {
      const edge = outcomes.get(id).get(action);
      return [edge.output, previous.get(edge.next)];
    })]);
    if (nodes.every(({ id }) => previous.get(id) === classes.get(id))) return { classes, rounds };
  }
  throw Error('分区细化没有在有限状态界内稳定');
}

function distinguish(a, b, observed, edges, actions, closed, maxDepth) {
  const queue = [{ a, b, word: [] }];
  const visited = new Set([key([a, b])]);
  for (let index = 0; index < queue.length; index++) {
    const current = queue[index];
    const x = observed.get(current.a);
    const y = observed.get(current.b);
    if (key(x) !== key(y)) return { status: 'distinguished', word: current.word,
      endpoints: [current.a, current.b], outputs: [x, y] };
    if (current.word.length >= maxDepth) continue;
    for (const action of actions.keys()) {
      const left = edges.get(current.a).get(action);
      const right = edges.get(current.b).get(action);
      const word = [...current.word, action];
      if (left.output !== null && right.output !== null && key(left.output) !== key(right.output)) {
        return { status: 'distinguished', word, endpoints: [current.a, current.b], outputs: [left.output, right.output] };
      }
      if (left.next !== null && right.next !== null) {
        const nextX = observed.get(left.next);
        const nextY = observed.get(right.next);
        if (key(nextX) !== key(nextY)) return { status: 'distinguished', word,
          endpoints: [left.next, right.next], outputs: [nextX, nextY] };
        const pair = key([left.next, right.next]);
        if (!visited.has(pair)) {
          visited.add(pair);
          queue.push({ a: left.next, b: right.next, word });
        }
      }
    }
  }
  return { status: closed ? 'same-in-closed-model' : 'unknown' };
}

function coordinates(program, seeds, split, find) {
  return [...program.state.keys()].map(field => {
    const buckets = new Map();
    for (const seed of seeds) {
      const { [field]: value, ...rest } = seed.state;
      const name = key({ state: rest, pending: seed.pending });
      if (!buckets.has(name)) buckets.set(name, []);
      buckets.get(name).push(seed.id);
    }
    let compared = false;
    for (const ids of buckets.values()) {
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          compared = true;
          if (split && split.get(ids[i]) !== split.get(ids[j])) {
            return { field, status: 'needed', pair: [ids[i], ids[j]], witness: find(ids[i], ids[j]) };
          }
        }
      }
    }
    return { field, status: !compared ? 'no-varying-pair' : split ? 'dispensable-in-this-model' : 'unknown' };
  });
}

export function refine(ir, query, options = {}) {
  record(query, ['initial', 'actions', 'observe', 'pairs', 'maxDepth'], '语义划分查询');
  const program = prepareProgram(ir);
  const seeds = initialStates(program, query.initial);
  const actions = finiteActions(program, query.actions);
  const rawView = query.observe ?? {};
  const observe = prepareObservation(rawView.returns === 'presence' ? { ...rawView, returns: 'last' } : rawView, program);
  if (rawView.returns === 'presence') observe.returns = 'presence';
  const { edges, missing } = finiteTable(program, seeds, actions, options);
  const observed = new Map(seeds.map(seed => [seed.id, {
    state: Object.fromEntries(observe.state.map(name => [name, seed.state[name]])), pending: seed.pending,
  }]));
  const unknown = [];
  const outcomes = new Map([...edges].map(([id, moves]) => [id, new Map([...moves].map(([op, { frame, next }]) => {
    if (next === null && unknown.length < 64) unknown.push({
      start: id, action: op, reason: frame.exit.kind === 'unknown' ? frame.exit.reason : '后继未在提交的有限域',
    });
    return [op, { next, output: edgeView(frame, observe) }];
  }))]));
  const split = missing ? null : partition(seeds, actions, observed, outcomes);
  const pairs = query.pairs ?? [];
  const maxDepth = query.maxDepth ?? Math.min(seeds.length, 64);
  assert(Number.isSafeInteger(maxDepth) && maxDepth >= 0 && maxDepth <= 512 && Array.isArray(pairs) && pairs.length <= 32,
    '区分动作搜索预算超出范围');
  function find(a, b) {
    const equal = Boolean(split && split.classes.get(a) === split.classes.get(b));
    return { ...distinguish(a, b, observed, outcomes, actions, equal, maxDepth),
      scope: split ? 'closed-model' : 'known-edges', maxDepth };
  }
  const requested = pairs.map(pair => {
    assert(Array.isArray(pair) && pair.length === 2 && pair.every(id => edges.has(id)), '区分对引用未知起点');
    return { pair, ...find(...pair) };
  });
  const result = {
    format: 'sbs.retry-refinement/1', ir: jsonDigest(ir), query: jsonDigest(query),
    status: split ? 'closed' : 'unknown', states: seeds.length, transitions: seeds.length * actions.size, missing, unknown,
    count: split ? new Set(split.classes.values()).size : null, classes: split ? Object.fromEntries(split.classes) : null,
    rounds: split?.rounds ?? null, requested, coordinates: coordinates(program, seeds, split?.classes, find),
  };
  return { ...result, seal: jsonDigest(result) };
}

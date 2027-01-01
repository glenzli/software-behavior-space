import assert from 'node:assert/strict';
import { record, scalarType } from '../compile/ir.mjs';
import { canonicalJSON, jsonDigest } from '../transfer/challenge.mjs';
import { initialStates } from './contract.mjs';
import { prepareProgram } from './ir.mjs';
import { finiteActions, finiteTable, stateKey } from './refine.mjs';

const key = canonicalJSON;

function* permutations(values, prefix = []) {
  if (!values.length) { yield prefix; return; }
  for (const [index, item] of values.entries()) {
    yield* permutations([...values.slice(0, index), ...values.slice(index + 1)], [...prefix, item]);
  }
}

function subset(items, allowed, category) {
  assert(Array.isArray(items) && new Set(items).size === items.length && items.every(item => allowed.has(item)), category + '引用未声明项');
  return items;
}

function profile(program, input) {
  const atoms = input.atoms;
  assert(Array.isArray(atoms) && atoms.length >= 2 && atoms.length <= 5 && new Set(atoms).size === atoms.length,
    '需给 2 到 5 个不同的不透明原子');
  const type = scalarType(atoms[0]);
  assert(type && atoms.every(item => scalarType(item) === type), '不透明原子须同型');
  const fixed = new Set(input.fixed ?? []);
  assert(Array.isArray(input.fixed ?? []) && fixed.size === (input.fixed ?? []).length
    && [...fixed].every(item => scalarType(item) === type && !atoms.includes(item)), '固定哨兵与原子域不相容');
  const opaque = record(input.opaque, ['state', 'params', 'results', 'events'], '不透明位置');
  const fields = new Set([...program.state.keys()].filter(name => program.state.get(name).type === type));
  const state = subset(opaque.state ?? [], fields, '不透明状态');
  const results = subset(opaque.results ?? [], program.operations, '不透明返回');
  const params = record(opaque.params ?? {}, [...program.operations.keys()], '不透明参数');
  for (const [op, names] of Object.entries(params)) {
    const typed = new Set([...program.operations.get(op).params].flatMap(([name, spec]) => spec.type === type ? [name] : []));
    subset(names, typed, '不透明参数');
  }
  const events = record(opaque.events ?? {}, [...program.events], '不透明事件字段');
  for (const slots of Object.values(events)) {
    assert(Array.isArray(slots) && slots.every(index => Number.isSafeInteger(index) && index >= 0 && index < 32)
      && new Set(slots).size === slots.length, '事件的不透明位置无效');
  }
  return { atoms, fixed, state, results, params, events };
}

function mapped(value, permutation, fixed) {
  if (permutation.has(value)) return permutation.get(value);
  if (value === null || fixed.has(value)) return value;
  throw Error('声明的不透明位置出现原子域外的值');
}

function fields(object, names, change) {
  const copy = { ...object };
  for (const name of names) copy[name] = change(object[name]);
  return copy;
}

export function firstOccurrence(values, atoms, fixed = []) {
  const known = new Set(atoms);
  const reserved = new Set(fixed);
  const labels = new Map();
  return values.map(value => {
    if (reserved.has(value)) return { fixed: value };
    assert(known.has(value), '首现型引用域外原子');
    if (!labels.has(value)) labels.set(value, labels.size);
    return { atom: labels.get(value) };
  });
}

function outcome(frame, declaration, rename) {
  return {
    state: fields(frame.state, declaration.state, rename),
    pending: frame.pending,
    exit: { kind: frame.exit.kind,
      result: declaration.results.includes(frame.op) ? rename(frame.exit.result ?? null) : frame.exit.result ?? null,
      ...(frame.exit.reason && { reason: frame.exit.reason }) },
    events: frame.events.map(event => {
      const values = [...event.values];
      for (const index of declaration.events[event.event] ?? []) values[index] = rename(event.values[index]);
      return { event: event.event, values };
    }),
  };
}

export function checkRenaming(ir, query, options = {}) {
  record(query, ['initial', 'actions', 'atoms', 'fixed', 'opaque'], '重命名验证');
  const program = prepareProgram(ir);
  const spec = profile(program, query);
  const seeds = initialStates(program, query.initial);
  const actions = finiteActions(program, query.actions);
  const orders = [...permutations(spec.atoms)];
  assert(orders.length * seeds.length * actions.size <= 32768, '双射与具体转移的组合超出预算');
  const graph = finiteTable(program, seeds, actions, options);
  const actionKeys = new Map([...actions].map(([id, step]) => [key(step), id]));
  const types = new Map();
  let firstMissing = null;
  let witness = null;
  let unknown = 0;
  let checked = 0;

  for (const seed of seeds) {
    try {
      const values = firstOccurrence(spec.state.map(f => seed.state[f]), spec.atoms, [...spec.fixed]);
      types.set(seed.id, { state: { ...seed.state, ...Object.fromEntries(spec.state.map((name, i) => [name, values[i]])) },
        pending: seed.pending });
    } catch (error) {
      firstMissing ??= { start: seed.id, reason: error.message };
    }
  }
  for (const order of orders) {
    const mapping = new Map(spec.atoms.map((value, index) => [value, order[index]]));
    const rename = value => mapped(value, mapping, spec.fixed);
    const renamePair = { from: spec.atoms, to: order };
    for (const seed of seeds) {
      for (const [action, step] of actions) {
        try {
          const renamedState = fields(seed.state, spec.state, rename);
          const renamedInput = fields(step.input, spec.params[step.op] ?? [], rename);
          const target = graph.index.get(stateKey({ state: renamedState, pending: seed.pending }));
          const actionId = actionKeys.get(key({ ...step, input: renamedInput }));
          if (!target || !actionId) throw Error('置换后的前态或动作不在登记闭包内');
          const left = graph.edges.get(seed.id).get(action);
          const right = graph.edges.get(target).get(actionId);
          if (left.frame.exit.kind === 'unknown' || right.frame.exit.kind === 'unknown') throw Error('置换任一侧的执行未知');
          const expected = outcome(left.frame, spec, rename);
          const actual = outcome(right.frame, spec, current => mapped(current, new Map(spec.atoms.map(x => [x, x])), spec.fixed));
          if (key(expected) !== key(actual)) {
            checked++;
            witness ??= { start: seed.id, action, renamedStart: target, renamedAction: actionId, permutation: renamePair, expected, actual };
            continue;
          }
          if (left.next === null || right.next === null) throw Error('置换任一侧后继未登记');
          checked++;
        } catch (error) {
          unknown++;
          firstMissing ??= { start: seed.id, action, permutation: renamePair, reason: error.message };
        }
      }
    }
  }
  const status = witness ? 'counterexample' : firstMissing ? 'unknown' : 'commutes-in-closed-model';
  const result = {
    format: 'sbs.retry-renaming/1', ir: jsonDigest(ir), query: jsonDigest(query), status,
    states: seeds.length, actions: actions.size, bijections: orders.length, checked, unknown, witness, firstMissing,
    canonicalCount: types.size === seeds.length ? new Set([...types.values()].map(key)).size : null,
    canonicalForms: Object.fromEntries(types),
  };
  return { ...result, seal: jsonDigest(result) };
}

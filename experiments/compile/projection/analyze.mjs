import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { executeIR, infer, normalizeIR, prepareIR, typeMap } from '../../../src/compile/ir.mjs';
import { canonicalJSON } from '../../../src/transfer/challenge.mjs';

const identity = value => canonicalJSON(value);
const variable = name => ['var', name];

export function freeVariables(expression, into = new Set()) {
  const [op, first, ...rest] = expression;
  if (op === 'var') into.add(first);
  else if (op !== 'lit') for (const child of [first, ...rest]) freeVariables(child, into);
  return into;
}

function mapPredicate(expression) {
  const [op, first, ...rest] = expression;
  if (op === 'var') return variable(first.startsWith('pre.') ? first.slice(4) : first);
  if (op === 'lit') return expression;
  return [op, ...[first, ...rest].map(mapPredicate)];
}

function totalScalar(expression) {
  const [op, ...children] = expression;
  if (op === 'lit' || op === 'var') return true;
  if (['add', 'sub', 'mul'].includes(op)) return false;
  return children.every(totalScalar);
}

function totalUpdate(field, expression) {
  if (identity(expression) === identity(variable(field.name))) return true;
  if (expression[0] === 'lit') {
    const value = expression[1];
    return (!field.values || field.values.includes(value))
      && (field.min === undefined || value >= field.min) && (field.max === undefined || value <= field.max);
  }
  return field.min === undefined && field.max === undefined && !field.values && totalScalar(expression);
}

function size(field) {
  if (field.values) return BigInt(field.values.length);
  if (field.type === 'bool') return 2n;
  if (field.type === 'int' && field.min !== undefined && field.max !== undefined) {
    return BigInt(field.max) - BigInt(field.min) + 1n;
  }
  return null;
}

function product(fields) {
  const widths = fields.map(size);
  return widths.includes(null) ? null : widths.reduce((left, right) => left * right, 1n);
}

const countLabel = value => value === null ? 'unbounded' : String(value);

function samples(fields) {
  let result = [{}];
  for (const field of fields) {
    const domain = field.values ?? (field.type === 'bool' ? [false, true]
      : Array.from({ length: Number(size(field)) }, (_, i) => field.min + i));
    result = result.flatMap(row => domain.map(value => ({ ...row, [field.name]: value })));
  }
  return result;
}

function keyOf(names, state) {
  return JSON.stringify(names.map(name => state[name]));
}

function groups(keys) {
  const ids = new Map();
  return { partitions: keys.map(key => {
    if (!ids.has(key)) ids.set(key, ids.size);
    return ids.get(key);
  }), count: () => ids.size };
}

function refine(states, transitions, observations) {
  let { partitions, count } = groups(observations);
  let rounds = 0;
  while (true) {
    rounds++;
    const next = groups(states.map((_, index) => JSON.stringify([partitions[index],
      transitions[index].map(edge => [edge.output, edge.next === null ? null : partitions[edge.next]])])));
    if (next.count() === count()) return { classes: count(), rounds, partitions: next.partitions };
    ({ partitions, count } = next);
  }
}

function distinguish(states, variants, transitions, observations, partitions, initials, limit) {
  const grouped = new Map();
  observations.forEach((key, index) => {
    if (!initials[index]) return;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(index);
  });
  const queue = [];
  const seen = new Set();
  function enqueue(a, b, parent, via) {
    if (a === b || partitions[a] === partitions[b]) return;
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    if (seen.has(key)) return;
    if (seen.size >= limit) return;
    seen.add(key);
    queue.push({ a, b, parent, via });
  }
  for (const group of grouped.values()) {
    // One representative per equivalence class is sufficient to find a collision.
    const representatives = new Map(group.map(index => [partitions[index], index]));
    const [first, ...rest] = representatives.values();
    for (const next of rest) enqueue(first, next, null, null);
  }
  function witness(node, last) {
    const variantsPath = last === null ? [] : [last];
    const final = node;
    while (node.parent) {
      variantsPath.unshift(node.via);
      node = node.parent;
    }
    return { initial: { left: states[node.a], right: states[node.b] },
      steps: variantsPath.map(index => ({ action: variants[index].id, args: variants[index].args })),
      end: { left: states[final.a], right: states[final.b],
        ...(last === null ? { observed: [observations[final.a], observations[final.b]] }
          : { outputs: [transitions[final.a][last].output, transitions[final.b][last].output] }) } };
  }
  for (const node of queue) {
    if (observations[node.a] !== observations[node.b]) return { status: 'distinguished', witness: witness(node, null) };
    for (const [index, left] of transitions[node.a].entries()) {
      const right = transitions[node.b][index];
      if (identity(left.output) !== identity(right.output)) return { status: 'distinguished', witness: witness(node, index) };
      if (left.next !== null && right.next !== null) enqueue(left.next, right.next, node, index);
    }
  }
  return { status: seen.size >= limit ? 'search-budget' : 'no-distinction' };
}

export function analyzeProjection({ actions, observe, initial = ['lit', true], budget = 4096, pairBudget = 16000 }) {
  const start = performance.now();
  assert(Array.isArray(actions) && actions.length && new Set(actions.map(action => action.id)).size === actions.length);
  assert(Array.isArray(observe) && new Set(observe).size === observe.length);
  assert(Number.isSafeInteger(budget) && budget > 0 && budget <= 16384);
  assert(Number.isSafeInteger(pairBudget) && pairBudget > 0 && pairBudget <= 100000);
  const missing = actions.filter(action => action.closed !== true || action.ir?.effects?.length !== 0).map(action => action.id);
  if (missing.length) return { status: 'unknown', reason: 'external-or-alias-boundary-not-closed', actions: missing };

  const normalized = actions.map(action => {
    const ir = normalizeIR(action.ir);
    const model = prepareIR(ir);
    const requires = mapPredicate(action.requires ?? ['lit', true]);
    const types = typeMap(new Map([...model.state, ...model.params]));
    assert.equal(infer(requires, types), 'bool', '动作前提必须是布尔表达式');
    return { id: action.id, ir, model, requires };
  });
  const schema = normalized[0].ir.state ?? [];
  assert(schema.length > 0, '投影需要显式状态');
  const names = schema.map(field => field.name);
  const fields = new Set(names);
  for (const action of normalized) assert.equal(identity(action.ir.state), identity(schema), '动作须共享状态域');
  assert(observe.every(name => fields.has(name)), '观察字段须在共享前态');
  const initialPredicate = mapPredicate(initial);
  const stateTypes = new Map(schema.map(field => [field.name, field.type]));
  assert.equal(infer(initialPredicate, stateTypes), 'bool', '初态筛选必须是布尔表达式');

  const dependencies = [];
  const retained = new Set(observe);
  function include(action, origin, expr) {
    const refs = [...freeVariables(expr)];
    const state = refs.filter(name => fields.has(name));
    state.forEach(name => retained.add(name));
    dependencies.push({ action: action.id, origin, state, params: refs.filter(name => !fields.has(name)) });
  }
  include({ id: null }, 'initial', initialPredicate);
  for (const action of normalized) {
    include(action, 'return', action.ir.expr);
    include(action, 'requires', action.requires);
    for (const field of schema) {
      const next = action.model.updates[field.name];
      // Unknown validity of a hidden write can change whether the action was defined.
      if (next && !totalUpdate(field, next)) retained.add(field.name);
    }
  }
  for (const name of retained) {
    for (const action of normalized) {
      const updated = action.model.updates[name];
      if (updated) include(action, 'post.' + name, updated);
    }
  }
  const projected = schema.filter(field => retained.has(field.name));
  const retainedNames = projected.map(field => field.name);
  const dropped = names.filter(name => !retained.has(name));
  const framed = names.filter(name => normalized.every(action => !Object.hasOwn(action.model.updates, name)));
  const widths = normalized.map(action => product(action.ir.params));
  const variantCount = widths.includes(null) ? null : widths.reduce((a, b) => a + b, 0n);
  const full = product(schema), reduced = product(projected);
  const cells = stateCount => stateCount === null || variantCount === null ? null : stateCount * variantCount;
  const measured = cells(reduced);
  const afterDependencies = performance.now();
  const report = { observed: observe, retained: retainedNames, dropped, framed, dependencies,
    counts: { theoreticalStates: countLabel(full), reducedStates: countLabel(reduced), actionVariants: countLabel(variantCount),
      theoreticalCells: countLabel(cells(full)), reducedCells: countLabel(measured) },
    timing: { dependencyMs: afterDependencies - start } };
  if (measured === null || measured > BigInt(budget)) return { ...report, status: 'unknown', reason: 'reduced-domain-exceeds-budget' };

  const variants = normalized.flatMap(action => {
    const ir = { ...action.ir, state: projected,
      updates: Object.fromEntries(Object.entries(action.model.updates).filter(([name]) => retained.has(name))) };
    const guard = { ...ir, result: 'bool', expr: action.requires, updates: {} };
    return samples(ir.params).map(args => ({ id: action.id, args, ir, guard }));
  });
  const states = samples(projected);
  const indexes = new Map(states.map((state, index) => [keyOf(retainedNames, state), index]));
  const observations = states.map(state => keyOf(observe, state));
  const initials = [];
  const transitions = [];
  for (const state of states) {
    const admitted = executeIR({ params: [], state: projected, result: 'bool', expr: initialPredicate, effects: [] }, state);
    if (admitted.kind === 'unknown') return { ...report, status: 'unknown', reason: admitted.reason };
    initials.push(admitted.result);
    const edges = [];
    for (const { args, ir, guard } of variants) {
      const input = { ...args, ...state };
      const allowed = executeIR(guard, input);
      if (allowed.kind === 'unknown') return { ...report, status: 'unknown', reason: allowed.reason };
      if (!allowed.result) edges.push({ output: { kind: 'outside-prerequisite' }, next: null });
      else {
        const value = executeIR(ir, input);
        if (value.kind === 'unknown') return { ...report, status: 'unknown', reason: value.reason };
        const next = indexes.get(keyOf(retainedNames, value.state ?? {}));
        assert(next !== undefined, '后态必须落在约简域内');
        edges.push({ output: { kind: 'returned', result: value.result }, next });
      }
    }
    transitions.push(edges);
  }
  const partition = refine(states, transitions, observations);
  const witness = distinguish(states, variants, transitions, observations, partition.partitions, initials, pairBudget);
  return { ...report, status: 'computed', classes: partition.classes, refinements: partition.rounds, distinguish: witness,
    timing: { ...report.timing, finiteMs: performance.now() - afterDependencies } };
}

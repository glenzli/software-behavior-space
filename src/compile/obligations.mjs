import assert from 'node:assert/strict';
import { prepareContract, mentions } from './constraints.mjs';
import { evaluate, exact, interval, singleton, stepModel, unknown } from './ir.mjs';

export const modelBudget = 4096;

function partitionCuts(contract, fields) {
  const { program, requires, ensures, invariants, steps, observe } = contract;
  const values = new Set();
  const fallback = new Set();
  const separate = new Map([...fields.keys()].map(name => [name, new Set()]));
  const operators = { eq: 'eq', ne: 'ne', lt: 'gt', le: 'ge', gt: 'lt', ge: 'le' };
  const ordered = view => [...view].sort((a, b) => a - b);
  const original = name => contract.params.has(name) ? name
    : name.startsWith('pre.') && contract.state.has(name.slice(4)) ? name.slice(4) : null;
  const args = name => name.startsWith('current.') && contract.state.has(name.slice(8)) ? name.slice(8) : original(name);
  const invariant = name => contract.params.has(name) ? name : steps.length === 1 ? original(name) : null;

  function literal(expr) { return expr[0] === 'lit' && Number.isSafeInteger(expr[1]); }
  function start(value) { return value < Number.MAX_SAFE_INTEGER ? value + 1 : undefined; }
  function attribute(op, variable, constant, resolve) {
    if (variable[0] !== 'var' || !literal(constant)) return false;
    const name = resolve(variable[1]);
    if (fields.get(name)?.type !== 'int') return false;
    const value = constant[1];
    values.add(value);
    const selected = separate.get(name);
    if (op !== 'gt' && op !== 'le') selected.add(value);
    if (op !== 'lt' && op !== 'ge' && start(value) !== undefined) selected.add(start(value));
    return true;
  }
  function visit(expr, resolve) {
    const [op, ...operands] = expr;
    if (literal(expr)) {
      values.add(operands[0]);
      fallback.add(operands[0]);
      if (start(operands[0]) !== undefined) fallback.add(start(operands[0]));
    } else if (op !== 'lit' && op !== 'var') {
      if (Object.hasOwn(operators, op)
          && (attribute(op, operands[0], operands[1], resolve)
              || attribute(operators[op], operands[1], operands[0], resolve))) return;
      for (const operand of operands) visit(operand, resolve);
    }
  }
  for (const term of [requires, ...ensures.map(item => item.expr), ...Object.values(observe.fine)]) visit(term, original);
  for (const { expr } of invariants) visit(expr, invariant);
  for (const [index, step] of steps.entries()) {
    for (const term of Object.values(step.args)) visit(term, index ? original : args);
  }
  if (program) {
    const recorded = name => {
      if (steps.length === 1 && program.state.has(name)) return name;
      const direct = steps[0].args[name];
      return steps.length === 1 && direct?.[0] === 'var' ? args(direct[1]) : null;
    };
    for (const term of [program.expr, ...Object.values(program.updates)]) visit(term, recorded);
  }
  return {
    values: ordered(values),
    uniform: ordered(new Set([...values].flatMap(value => start(value) === undefined ? [value] : [value, start(value)]))),
    starts: Object.fromEntries([...separate].map(([name, own]) => [name, ordered(new Set([...own, ...fallback]))])),
  };
}

function cardinal(field) {
  if (field.values) return BigInt(field.values.length);
  if (field.type === 'bool') return 2n;
  return BigInt(field.max) - BigInt(field.min) + 1n;
}

function axis(field, exactMode, cuts) {
  if (field.values) return field.values.map(exact);
  if (field.type === 'bool') return [exact(false), exact(true)];
  if (exactMode) return Array.from({ length: Number(cardinal(field)) }, (_, index) => exact(field.min + index));
  const starting = new Set([field.min]);
  for (const value of cuts) {
    if (value >= field.min && value <= field.max) starting.add(value);
  }
  const sorted = [...starting].sort((a, b) => a - b);
  return sorted.map((first, index) => interval(first, sorted[index + 1] === undefined ? field.max : sorted[index + 1] - 1));
}

function size(domain) {
  return domain.type === 'int' ? BigInt(domain.max) - BigInt(domain.min) + 1n : BigInt(domain.values.length);
}

function* worlds(axes, i = 0, prefix = new Map(), weight = 1n) {
  if (i === axes.length) {
    yield { bindings: new Map(prefix), weight };
    return;
  }
  const [name, intervals] = axes[i];
  for (const interval of intervals) {
    prefix.set(name, interval);
    yield* worlds(axes, i + 1, prefix, size(interval) * weight);
  }
}

function withState(env, state, prefix) {
  return new Map([...env, ...[...state].map(([name, value]) => [prefix + '.' + name, value])]);
}

function initial(contract, bindings) {
  const parameters = new Map([...contract.params.keys()].map(name => [name, bindings.get(name)]));
  const state = new Map([...contract.state.keys()].map(name => [name, bindings.get(name)]));
  return { parameters, state, env: withState(parameters, state, 'pre') };
}

function checkPredicates(predicates, env, work, step) {
  return predicates.map(({ id, expr }) => {
    const value = evaluate(expr, env, work);
    const verdict = singleton(value);
    return { id, ...(step && { step }), value: verdict ?? null,
      ...(value.type === 'unknown' && { reason: value.reason }) };
  });
}

function observe(contract, env, work) {
  const groups = {};
  for (const [scope, expressions] of Object.entries(contract.observe)) {
    groups[scope] = Object.fromEntries(Object.entries(expressions)
      .map(([name, expr]) => [name, singleton(evaluate(expr, env, work)) ?? null]));
  }
  return groups;
}

function concluded(predicates) {
  if (predicates.some(item => item.value === false)) return 'refuted';
  return predicates.some(item => item.value === null) ? 'unknown' : 'holds';
}

function exposedState(state) {
  return Object.fromEntries([...state].map(([name, value]) => [name, singleton(value) ?? null]));
}

function specification(contract, env, work) {
  if (contract.result !== 'bool' || contract.state.size || contract.steps.length !== 1
      || contract.invariants.length || contract.ensures.some(({ expr }) =>
        mentions(expr, name => name.startsWith('post.') || name.startsWith('step.')))) {
    return { kind: 'not-checked' };
  }
  const choices = [false, true].map(value => {
    const context = new Map(env);
    context.set('result', exact(value));
    return { result: value, verdict: concluded(checkPredicates(contract.ensures, context, work)) };
  });
  const kind = choices.every(choice => choice.verdict === 'refuted') ? 'conflict'
    : choices.some(choice => choice.verdict === 'holds') ? 'allowed' : 'unknown';
  return { kind, choices };
}

function modeled(contract, initialState, work) {
  if (!contract.program) return { kind: 'unknown', reason: '未提交共同 IR' };
  const context = new Map(initialState.env);
  let state = initialState.state;
  let result;
  const obligations = [];
  const trace = [];
  for (const { id, args } of contract.steps) {
    const env = withState(context, state, 'current');
    const parameters = new Map(Object.entries(args).map(([name, expression]) => [name, evaluate(expression, env, work)]));
    const input = new Map([...parameters, ...state]);
    const execution = stepModel(contract.program, input, work);
    if (execution.type === 'unknown') {
      return { kind: concluded(obligations) === 'refuted' ? 'refuted' : 'unknown', reason: execution.reason, obligations, trace };
    }
    const local = withState(withState(initialState.parameters, state, 'pre'), execution.state, 'post');
    local.set('result', execution.result);
    obligations.push(...checkPredicates(contract.invariants, local, work, id));
    state = execution.state;
    result = execution.result;
    context.set('step.' + id, result);
    trace.push({ id, input: exposedState(input), result: singleton(result) ?? null,
      ...(contract.state.size ? { state: exposedState(state) } : {}) });
  }
  const outcome = withState(context, state, 'post');
  outcome.set('result', result);
  obligations.push(...checkPredicates(contract.ensures, outcome, work));
  return { kind: concluded(obligations), obligations, trace, observations: observe(contract, outcome, work) };
}

export function evaluateObligation(contract, bindings, work) {
  const start = initial(contract, bindings);
  const pre = evaluate(contract.requires, start.env, work);
  const admission = singleton(pre);
  if (admission === false) return { domain: 'outside' };
  if (admission !== true) return { domain: 'unknown', reason: pre.reason ?? '前件在格内不恒定' };
  return { domain: 'inside', specification: specification(contract, start.env, work), model: modeled(contract, start, work) };
}

function representative(bindings, corner) {
  return Object.fromEntries([...bindings].map(([name, value]) => [name, value.type === 'int' ? value[corner] : value.values[0]]));
}

const point = values => new Map(Object.entries(values).map(([name, value]) => [name, exact(value)]));
const stringifyCounts = values => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.toString()]));

function measured() {
  return { cells: 0, representatives: 0, expressionVisits: 0, modelSteps: 0, admissibleRepresentatives: 0 };
}

export function solveContract(raw, ir, { cells = modelBudget, native = 32 } = {}) {
  assert(Number.isInteger(cells) && cells >= 1 && cells <= 65536, '模型格预算超出范围');
  assert(Number.isInteger(native) && native >= 0 && native <= 4096, '原件调用预算超出范围');
  const contract = prepareContract(raw, ir);
  const fields = new Map([...contract.params, ...contract.state]);
  assert(fields.size <= 32, '参数与状态的维数超出预算');
  const total = [...fields.values()].reduce((product, field) => product * cardinal(field), 1n);
  const exactMode = total <= BigInt(cells);
  const cuts = exactMode ? { values: [], uniform: [], starts: {} } : partitionCuts(contract, fields);
  const axes = [...fields].map(([name, field]) => [name, axis(field, exactMode, cuts.starts[name] ?? [])]);
  const boxes = axes.reduce((product, [, intervals]) => product * BigInt(intervals.length), 1n);
  const uniformBoxes = exactMode ? boxes : [...fields.values()]
    .reduce((product, field) => product * BigInt(axis(field, false, cuts.uniform).length), 1n);
  const count = {
    outside: 0n, domainUnknown: 0n, admitted: 0n, covered: 0n, modelHolds: 0n, modelRefuted: 0n,
    modelUnknown: 0n, conflicting: 0n, allowedResults: 0n, specificationUnknown: 0n,
  };
  const work = measured();
  const witness = {};
  const cap = Math.floor(native / contract.steps.length);
  const picks = { refuted: [], holds: [] };

  for (const { bindings, weight } of worlds(axes)) {
    if (work.cells >= cells) break;
    work.cells++;
    count.covered += weight;
    const whole = evaluateObligation(contract, bindings, work);
    if (whole.domain === 'outside') {
      count.outside += weight;
      continue;
    }
    if (whole.domain === 'unknown') count.domainUnknown += weight;
    else {
      count.admitted += weight;
      if (whole.specification.kind === 'conflict') count.conflicting += weight;
      else if (whole.specification.kind === 'allowed') count.allowedResults += weight;
      else count.specificationUnknown += weight;
      if (whole.model.kind === 'holds') count.modelHolds += weight;
      else if (whole.model.kind === 'refuted') count.modelRefuted += weight;
      else count.modelUnknown += weight;
    }

    const corners = weight === 1n ? ['min'] : ['min', 'max'];
    for (const corner of corners) {
      const input = representative(bindings, corner);
      work.representatives++;
      const row = weight === 1n ? whole : evaluateObligation(contract, point(input), work);
      if (row.domain !== 'inside') continue;
      work.admissibleRepresentatives++;
      witness.admitted ??= input;
      if (row.specification.kind === 'conflict') witness.conflict ??= { input, choices: row.specification.choices };
      const { kind, obligations, observations, trace } = row.model;
      if (kind === 'refuted') witness.counterexample ??= { input, obligations, trace };
      if (kind === 'unknown') witness.unknown ??= { input, reason: row.model.reason ?? '有限语义不足', ...(obligations && { obligations }) };
      if (Object.hasOwn(picks, kind) && trace?.length === contract.steps.length && picks[kind].length < cap) {
        picks[kind].push({ input, model: { kind, obligations, observations, trace } });
      }
    }
  }

  const omitted = total - count.covered;
  let verdict = 'unknown';
  if (count.outside === total) verdict = 'empty-precondition';
  else if (witness.conflict) verdict = 'contract-conflict';
  else if (witness.counterexample) verdict = 'model-counterexample';
  else if (!omitted && count.domainUnknown === 0n && count.admitted > 0n) {
    if (contract.program && count.modelHolds === count.admitted) verdict = 'holds-in-model';
    else if (!contract.program && count.allowedResults === count.admitted) verdict = 'contract-feasible-in-domain';
  }

  const nativePlan = [...picks.refuted, ...picks.holds].slice(0, cap).map((row, index) => ({
    id: 'input_' + (index + 1), ...row, calls: contract.steps.length,
  }));
  return {
    verdict, contract: contract.canonical,
    proof: {
      method: exactMode ? 'finite-enumeration' : 'integer-cuts-with-conservative-intervals',
      cuts: cuts.values, cutStarts: cuts.starts, axes: Object.fromEntries(axes.map(([name, bands]) => [name, bands.length])),
      domainSize: total.toString(), gridSize: boxes.toString(), uniformGridSize: uniformBoxes.toString(),
      omittedInputs: omitted.toString(),
      counts: stringifyCounts(count),
    },
    witness, nativePlan, work,
  };
}

// Evaluate obligations against recorded native returns, without substituting an IR result.
export function checkNativeTrace(raw, ir, concrete, frames) {
  const contract = prepareContract(raw, ir);
  const start = initial(contract, point(concrete));
  const admitted = singleton(evaluate(contract.requires, start.env));
  if (admitted !== true) return { kind: 'unknown', reason: '原件调用未满足已知前件' };
  let state = start.state;
  const context = new Map(start.env);
  const obligations = [];
  let result;
  if (frames.length !== contract.steps.length) return { kind: 'unknown', reason: '原件步骤未完整观测' };
  for (const [index, step] of contract.steps.entries()) {
    const { result: value, state: post } = frames[index];
    const next = contract.state.size ? point(post) : new Map();
    result = exact(value);
    const local = withState(withState(start.parameters, state, 'pre'), next, 'post');
    local.set('result', result);
    obligations.push(...checkPredicates(contract.invariants, local, undefined, step.id));
    context.set('step.' + step.id, result);
    state = next;
  }
  const env = withState(context, state, 'post');
  env.set('result', result);
  obligations.push(...checkPredicates(contract.ensures, env));
  return { kind: concluded(obligations), obligations, observations: observe(contract, env) };
}

export function nativeStepInput(raw, ir, concrete, frames) {
  const contract = prepareContract(raw, ir);
  if (frames.length >= contract.steps.length) return null;
  const start = initial(contract, point(concrete));
  for (const [index, frame] of frames.entries()) start.env.set('step.' + contract.steps[index].id, exact(frame.result));
  const previous = frames.at(-1);
  const state = previous && contract.state.size ? point(previous.state) : start.state;
  const env = withState(start.env, state, 'current');
  const next = contract.steps[frames.length];
  const args = Object.fromEntries(Object.entries(next.args).map(([name, formula]) => [name, singleton(evaluate(formula, env))]));
  if ([...Object.values(args)].some(value => value === undefined)) return null;
  return { id: next.id, input: { ...args, ...exposedState(state) } };
}

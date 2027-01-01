import assert from 'node:assert/strict';
import { canonicalJSON } from '../transfer/challenge.mjs';

const sorts = new Set(['int', 'bool', 'string']);
const names = /^[A-Za-z_][A-Za-z0-9_]*$/;
const reserved = new Set(['__proto__', 'constructor', 'prototype']);
const minSafe = BigInt(Number.MIN_SAFE_INTEGER);
const maxSafe = BigInt(Number.MAX_SAFE_INTEGER);
const arithmetic = new Set(['add', 'sub', 'mul']);
const ordered = new Set(['lt', 'le', 'gt', 'ge']);
const equal = new Set(['eq', 'ne']);
const boolean = new Set(['and', 'or']);

export const scalarType = value => typeof value === 'string' ? 'string'
  : typeof value === 'boolean' ? 'bool' : Number.isSafeInteger(value) ? 'int' : null;

export function record(value, allowed, label) {
  assert(value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value)),
    label + '须为对象');
  for (const key of Object.keys(value)) {
    assert(!reserved.has(key) && (!allowed || allowed.includes(key)), label + '字段无效 ' + key);
  }
  return value;
}

export function identifier(value, label) {
  assert(typeof value === 'string' && names.test(value) && !reserved.has(value), label + '名称无效');
  return value;
}

export function declarations(values, label, { finite = false } = {}) {
  assert(Array.isArray(values), label + '须为列表');
  const result = new Map();
  for (const item of values) {
    record(item, ['name', 'type', 'min', 'max', 'values'], label);
    const { name, type, min, max } = item;
    identifier(name, label);
    assert(sorts.has(type) && !result.has(name), label + '类型无效或名称重复 ' + name);
    if (min !== undefined || max !== undefined) {
      assert(type === 'int' && (min === undefined || Number.isSafeInteger(min))
        && (max === undefined || Number.isSafeInteger(max)) && (min ?? -Infinity) <= (max ?? Infinity),
      label + '整数范围无效 ' + name);
    }
    if (Object.hasOwn(item, 'values')) {
      assert(Array.isArray(item.values) && item.values.length > 0 && item.values.length <= 4096
        && new Set(item.values).size === item.values.length
        && item.values.every(value => accepts({ type, min, max }, value)), label + '有限域无效 ' + name);
    } else if (finite) {
      assert(type === 'bool' || (type === 'int' && min !== undefined && max !== undefined), label + '缺少有限域 ' + name);
    }
    result.set(name, { ...item });
  }
  return result;
}

export function accepts({ type, min, max, values }, value) {
  return scalarType(value) === type && (values === undefined || values.includes(value))
    && (type !== 'int' || ((min === undefined || value >= min) && (max === undefined || value <= max)));
}

export function infer(expression, env, budget = { remaining: 16384 }, depth = 0) {
  assert(depth <= 200 && --budget.remaining >= 0, '表达式超过预算');
  assert(Array.isArray(expression), '表达式须为前缀数组');
  const [op, a, b, c] = expression;
  if (op === 'var') {
    assert(expression.length === 2 && env.has(a), '未声明变量 ' + a);
    return env.get(a);
  }
  if (op === 'lit') {
    assert(expression.length === 2 && scalarType(a), '不支持的字面值');
    return scalarType(a);
  }
  if (op === 'not') {
    assert(expression.length === 2 && infer(a, env, budget, depth + 1) === 'bool', 'not 需要布尔输入');
    return 'bool';
  }
  if (op === 'if') {
    assert(expression.length === 4 && infer(a, env, budget, depth + 1) === 'bool', 'if 需要布尔条件');
    const then = infer(b, env, budget, depth + 1);
    assert.equal(infer(c, env, budget, depth + 1), then, 'if 两分支类型不一致');
    return then;
  }
  assert(expression.length === 3, '二元运算元数无效');
  const left = infer(a, env, budget, depth + 1);
  const right = infer(b, env, budget, depth + 1);
  if (equal.has(op)) {
    assert.equal(right, left, op + ' 两侧类型不一致');
    return 'bool';
  }
  if (boolean.has(op)) {
    assert(left === 'bool' && right === 'bool', op + ' 需要布尔输入');
    return 'bool';
  }
  if (ordered.has(op) || arithmetic.has(op)) {
    assert(left === 'int' && right === 'int', op + ' 需要整数输入');
    return ordered.has(op) ? 'bool' : 'int';
  }
  throw Error('未知表达式 ' + op);
}

export const typeMap = items => new Map([...items].map(([name, desc]) => [name, desc.type]));

export function prepareIR(raw) {
  record(raw, ['params', 'result', 'expr', 'effects', 'state', 'updates'], '共同 IR');
  const params = declarations(raw.params, '参数');
  const state = declarations(raw.state ?? [], '前态');
  assert(sorts.has(raw.result), '返回类型无效');
  assert(Array.isArray(raw.effects), '缺少外部效果声明');
  canonicalJSON(raw.effects);
  for (const name of state.keys()) assert(!params.has(name), '参数和状态重名 ' + name);
  const env = typeMap(new Map([...params, ...state]));
  assert.equal(infer(raw.expr, env), raw.result, '返回表达式类型不符');
  const updates = record(raw.updates ?? {}, [...state.keys()], '同步后态');
  for (const [name, expression] of Object.entries(updates)) {
    assert.equal(infer(expression, env), state.get(name).type, '更新表达式类型不符 ' + name);
  }
  return { params, state, updates, effects: raw.effects, expr: raw.expr, result: raw.result };
}

export function normalizeIR(raw) {
  const model = prepareIR(raw);
  return {
    params: [...model.params.values()], result: model.result, expr: model.expr, effects: model.effects,
    ...(model.state.size ? { state: [...model.state.values()], updates: model.updates } : {}),
  };
}

export const unknown = reason => ({ type: 'unknown', reason });
export const interval = (min, max = min) => ({ type: 'int', min, max });
export const exact = value => scalarType(value) === 'int' ? interval(value)
  : { type: scalarType(value), values: [value] };
const both = Object.freeze({ type: 'bool', values: [false, true] });

export function singleton(domain) {
  if (domain.type === 'int') return domain.min === domain.max ? domain.min : undefined;
  return domain.values?.length === 1 ? domain.values[0] : undefined;
}

export function fitsDomain(value, declaration) {
  if (value.type !== declaration.type) return false;
  if (value.type !== 'int') return value.values.every(member => accepts(declaration, member));
  if (!accepts(declaration, value.min) || !accepts(declaration, value.max)) return false;
  return !declaration.values || BigInt(declaration.values.filter(n => n >= value.min && n <= value.max).length)
    === BigInt(value.max) - BigInt(value.min) + 1n;
}

function merged(a, b) {
  if (a.type === 'unknown' || b.type === 'unknown') return unknown('可能执行未定义分支');
  if (a.type === 'int') return interval(Math.min(a.min, b.min), Math.max(a.max, b.max));
  const values = [...new Set([...a.values, ...b.values])].sort();
  return values.length <= 128 ? { type: a.type, values } : unknown('可能返回值集合超出预算');
}

function computeInt(op, a, b) {
  const x = [BigInt(a.min), BigInt(a.max)];
  const y = [BigInt(b.min), BigInt(b.max)];
  function apply(left, right) {
    if (op === 'add') return left + right;
    if (op === 'sub') return left - right;
    return left * right;
  }
  const bounds = x.flatMap(left => y.map(right => apply(left, right)));
  const low = bounds.reduce((a, b) => a < b ? a : b);
  const high = bounds.reduce((a, b) => a > b ? a : b);
  return low < minSafe || high > maxSafe ? unknown('整数超出安全范围') : interval(Number(low), Number(high));
}

function compare(op, a, b) {
  if (op === 'gt') return compare('lt', b, a);
  if (op === 'ge') return compare('le', b, a);
  if (op === 'lt' || op === 'le') {
    if (op === 'lt' ? a.max < b.min : a.max <= b.min) return exact(true);
    if (op === 'lt' ? a.min >= b.max : a.min > b.max) return exact(false);
    return both;
  }
  const own = singleton(a);
  const other = singleton(b);
  if (own !== undefined && other !== undefined) return exact(op === 'eq' ? own === other : own !== other);
  const disjoint = a.type === 'int' ? a.min > b.max || b.min > a.max
    : !a.values.some(value => b.values.includes(value));
  return disjoint ? exact(op === 'ne') : both;
}

// Every returned non-unknown interval/set overapproximates values of defined
// evaluations for all bindings in the corresponding product cell.
export function evaluate(expr, env, work) {
  if (work) work.expressionVisits++;
  const [op, a, b, c] = expr;
  if (op === 'var') return env.get(a) ?? unknown('缺少变量观察 ' + a);
  if (op === 'lit') return exact(a);
  const left = evaluate(a, env, work);
  if (left.type === 'unknown') return left;
  if (op === 'not') return { type: 'bool', values: left.values.map(value => !value) };
  if (op === 'if') {
    const test = singleton(left);
    if (test !== undefined) return evaluate(test ? b : c, env, work);
    return merged(evaluate(b, env, work), evaluate(c, env, work));
  }
  if (op === 'and' || op === 'or') {
    const stop = op === 'or';
    const test = singleton(left);
    if (test === stop) return exact(stop);
    const right = evaluate(b, env, work);
    return test !== undefined ? right : merged(exact(stop), right);
  }
  const right = evaluate(b, env, work);
  if (right.type === 'unknown') return right;
  return arithmetic.has(op) ? computeInt(op, left, right) : compare(op, left, right);
}

export function stepModel(model, environment, work) {
  if (work) work.modelSteps++;
  if (model.effects.length) return unknown('存在未覆盖的外部效果');
  for (const [name, field] of [...model.params, ...model.state]) {
    const value = environment.get(name);
    if (!value || !fitsDomain(value, field)) return unknown('输入或前态超出已声明的域 ' + name);
  }
  const result = evaluate(model.expr, environment, work);
  if (result.type === 'unknown') return result;
  const state = new Map();
  for (const [name, field] of model.state) {
    const updated = Object.hasOwn(model.updates, name);
    const value = updated ? evaluate(model.updates[name], environment, work) : environment.get(name);
    if (value.type === 'unknown') return value;
    if (!fitsDomain(value, field)) return unknown('后态超出已声明的域 ' + name);
    state.set(name, value);
  }
  return { type: 'outcome', result, state };
}

export function executeIR(raw, input) {
  const model = prepareIR(raw);
  const names = [...model.params.keys(), ...model.state.keys()];
  try {
    record(input, names, 'IR 输入');
    assert(names.every(name => Object.hasOwn(input, name) && scalarType(input[name])), '缺失或无效输入');
  } catch (error) {
    return { kind: 'unknown', reason: error.message };
  }
  const computed = stepModel(model, new Map(names.map(name => [name, exact(input[name])])));
  if (computed.type === 'unknown') return { kind: 'unknown', reason: computed.reason };
  const result = singleton(computed.result);
  assert(result !== undefined, '点输入产生非点结果');
  const outcome = { kind: 'ok', result, effects: [] };
  if (model.state.size) outcome.state = Object.fromEntries([...computed.state].map(([name, value]) => [name, singleton(value)]));
  return outcome;
}

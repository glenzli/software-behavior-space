import assert from 'node:assert/strict';
import { canonicalJSON } from '../transfer/challenge.mjs';
import { accepts, declarations, fitsDomain, identifier, infer, interval, prepareIR, record, typeMap } from './ir.mjs';

const format = 'sbs.compile-contract/1';
const resultTypes = new Set(['bool', 'int', 'string']);

function variable(name) {
  return ['var', name];
}

function expression(raw) {
  return typeof raw === 'boolean' ? ['lit', raw] : raw;
}

function mustBeBool(expr, env, label) {
  const term = expression(expr);
  assert.equal(infer(term, env), 'bool', label + '须为布尔表达式');
  return term;
}

function predicates(rows, env, label, required = false) {
  assert(Array.isArray(rows) && rows.length <= 128 && (!required || rows.length > 0), label + '缺少条目或超出预算');
  const names = new Set();
  return rows.map(value => {
    record(value, ['id', 'expr'], label);
    const id = identifier(value.id, label);
    assert(!names.has(id), label + '重名 ' + id);
    names.add(id);
    return { id, expr: mustBeBool(value.expr, env, label + '.' + id) };
  });
}

function expressions(items, env, label) {
  record(items, null, label);
  return Object.fromEntries(Object.entries(items).map(([name, expr]) => {
    identifier(name, label);
    const term = expression(expr);
    infer(term, env);
    return [name, term];
  }));
}

export function domainContained(domain, declaration) {
  if (domain.type !== declaration.type) return false;
  if (domain.values) return domain.values.every(value => accepts(declaration, value));
  if (domain.type === 'bool') return [false, true].every(value => accepts(declaration, value));
  return fitsDomain(interval(domain.min, domain.max), declaration);
}

function compatible(inputs, params, label) {
  assert(inputs.size === params.size, label + '名称集合不同');
  for (const [name, field] of params) {
    assert(inputs.has(name) && domainContained(inputs.get(name), field), label + '超出 IR 绑定范围 ' + name);
  }
}

export function prepareContract(raw, rawIR) {
  record(raw, ['format', 'params', 'state', 'result', 'requires', 'ensures', 'invariants', 'observe', 'steps'], '合同');
  assert.equal(raw.format, format);
  if (rawIR !== undefined && rawIR !== null) assert(typeof rawIR === 'object', '无效的 IR');
  const program = rawIR ? prepareIR(rawIR) : null;
  const params = declarations(raw.params, '合同参数', { finite: true });
  const state = declarations(raw.state ?? [], '合同前态', { finite: true });
  for (const name of state.keys()) assert(!params.has(name), '合同参数和状态重名 ' + name);
  assert(!params.has('result'), 'result 为合同保留变量');
  const result = raw.result ?? program?.result;
  assert(resultTypes.has(result), '合同独立求值需要声明 result 类型');
  if (program) {
    assert.equal(program.result, result, '合同与 IR 返回类型不符');
    compatible(state, program.state, '状态声明');
    if (!Object.hasOwn(raw, 'steps')) compatible(params, program.params, '参数声明');
  }

  const initial = typeMap(params);
  for (const [name, field] of state) initial.set('pre.' + name, field.type);
  const requires = mustBeBool(raw.requires, initial, 'requires');
  const stepParams = program?.params ?? params;
  const stepEnv = new Map(initial);
  for (const [name, field] of state) stepEnv.set('current.' + name, field.type);
  const raws = raw.steps ?? [{ id: 'once', args: Object.fromEntries([...params.keys()].map(name => [name, variable(name)])) }];
  assert(Array.isArray(raws) && raws.length > 0 && raws.length <= 16, '组合步数须在 1 至 16');
  const stepIDs = new Set();
  const steps = raws.map(item => {
    record(item, ['id', 'args'], '组合步骤');
    const id = identifier(item.id, '步骤');
    assert(!stepIDs.has(id), '步骤 ID 重复 ' + id);
    stepIDs.add(id);
    record(item.args, [...stepParams.keys()], '步骤实参');
    const args = Object.fromEntries([...stepParams].map(([name, field]) => {
      const binding = item.args[name];
      assert.equal(infer(binding, stepEnv), field.type, '步骤实参类型不符 ' + name);
      return [name, binding];
    }));
    stepEnv.set('step.' + id, result);
    return { id, args };
  });

  const after = new Map(initial);
  after.set('result', result);
  for (const [name, field] of state) after.set('post.' + name, field.type);
  const invariants = predicates(raw.invariants ?? [], after, 'invariants');
  for (const { id } of steps) after.set('step.' + id, result);
  const ensures = predicates(raw.ensures, after, 'ensures', true);
  const requested = record(raw.observe ?? {}, ['coarse', 'fine'], 'observe');
  const coarse = expressions(requested.coarse ?? {}, after, 'coarse');
  const details = expressions(requested.fine ?? {}, after, 'fine');
  for (const name of Object.keys(details)) if (Object.hasOwn(coarse, name)) {
    assert.equal(canonicalJSON(coarse[name]), canonicalJSON(details[name]), '细观察改变了已命名的粗观察 ' + name);
  }
  const fine = { ...coarse, ...details };

  const canonical = {
    format, params: [...params.values()], result, requires, ensures, invariants, steps, observe: { coarse, fine },
    ...(state.size ? { state: [...state.values()] } : {}),
  };
  return { params, state, program, result, requires, ensures, invariants, steps, observe: { coarse, fine }, canonical };
}

export function parseContract(text, limit = 1_000_000) {
  assert(typeof text === 'string' && text.length > 0 && text.length <= limit, 'JSON 文本超出范围');
  const parsed = JSON.parse(text);
  let index = 0;
  function space() {
    while (/\s/.test(text[index] ?? '')) index++;
  }
  function string() {
    const start = index++;
    while (text[index] !== '"') {
      if (text[index] === '\\') index++;
      index++;
    }
    return JSON.parse(text.slice(start, ++index));
  }
  function scan(depth) {
    assert(depth <= 250, 'JSON 嵌套超出范围');
    space();
    const first = text[index];
    if (first === '"') {
      string();
    } else if (first === '{' || first === '[') {
      index++;
      const end = first === '{' ? '}' : ']';
      const keys = new Set();
      space();
      while (text[index] !== end) {
        if (first === '{') {
          const key = string();
          assert(!keys.has(key), 'JSON 键重复 ' + key);
          keys.add(key);
          space();
          index++;
        }
        scan(depth + 1);
        space();
        if (text[index] === ',') {
          index++;
          space();
        }
      }
      index++;
    } else {
      while (index < text.length && !/[\s,}\]]/.test(text[index])) index++;
    }
  }
  scan(0);
  return parsed;
}

export function mentions(expr, test) {
  const [op, ...parts] = expr;
  if (op === 'var') return test(parts[0]);
  if (op === 'lit') return false;
  return parts.some(part => mentions(part, test));
}

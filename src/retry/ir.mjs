import assert from 'node:assert/strict';
import { accepts, declarations, evaluate, exact, identifier, infer, record, singleton, typeMap } from '../compile/ir.mjs';

export const retryIRFormat = 'sbs.retry-ir/1';
const terminal = new Set(['return', 'fail', 'throw', 'block', 'unknown']);
const effectful = new Set(['write', 'call', 'emit', 'open', 'settle']);

export function label(value, category) {
  assert(typeof value === 'string' && /^[A-Za-z_][A-Za-z0-9_.-]{0,95}$/.test(value)
    && !['__proto__', 'constructor', 'prototype'].includes(value), category + '名称无效');
  return value;
}

export function sourcePath(name) {
  assert(typeof name === 'string' && !name.includes('\\') && !name.includes('\0') && !/^[A-Za-z]:/.test(name)
    && name.split('/').every(part => part && part !== '.' && part !== '..'), '源码锚应为仓内相对路径');
  return name;
}

function expressions(values, env) {
  assert(Array.isArray(values) && values.length <= 32, '调用参数或事件负载超出预算');
  for (const value of values) infer(value, env);
}

function validateBody(items, variables, state, meta, depth = 0) {
  assert(depth <= 64 && Array.isArray(items), '指令块不是有效的有限序列');
  const env = new Map(variables);
  for (const item of items) {
    assert(++meta.budget.count <= 4096, 'IR 指令数超出预算');
    record(item, null, '指令');
    const { op, at } = item;
    if (at !== undefined) {
      record(at, ['file', 'line'], '源码锚');
      sourcePath(at.file);
      assert(Number.isSafeInteger(at.line) && at.line > 0, '源码锚行号无效');
    }
    if (op === 'let' || op === 'write') {
      record(item, ['op', 'target', 'expr', 'at'], '绑定或写入');
      const name = identifier(item.target, '写入目标');
      const derived = infer(item.expr, env);
      if (op === 'let') {
        assert(!env.has(name), '禁止遮蔽既有绑定 ' + name);
        env.set(name, derived);
      } else assert.equal(state.get(name)?.type, derived, '写入目标必须是所声明的同型状态 ' + name);
    } else if (op === 'if') {
      record(item, ['op', 'test', 'then', 'else', 'at'], '分支');
      assert.equal(infer(item.test, env), 'bool', '分支条件须为布尔');
      validateBody(item.then, env, state, meta, depth + 1);
      validateBody(item.else, env, state, meta, depth + 1);
    } else if (op === 'call') {
      record(item, ['op', 'name', 'args', 'ok', 'fail', 'at'], '可失败调用');
      meta.calls.add(label(item.name, '调用'));
      expressions(item.args ?? [], env);
      validateBody(item.ok, env, state, meta, depth + 1);
      validateBody(item.fail, env, state, meta, depth + 1);
    } else if (op === 'emit') {
      record(item, ['op', 'event', 'values', 'at'], '事件');
      meta.events.add(label(item.event, '事件'));
      expressions(item.values ?? [], env);
    } else if (op === 'open' || op === 'settle') {
      record(item, ['op', 'name', 'at'], '回调义务');
      label(item.name, '回调义务');
    } else if (terminal.has(op)) {
      record(item, op === 'return' ? ['op', 'value', 'at'] : ['op', 'reason', 'value', 'at'], '出口');
      if (op !== 'return') assert(typeof item.reason === 'string' && item.reason.trim() && item.reason.length <= 512, '出口需给出理由');
      if (Object.hasOwn(item, 'value')) infer(item.value, env);
    } else throw Error('未识别的 IR 指令 ' + op);
  }
}

export function prepareProgram(raw) {
  record(raw, ['format', 'state', 'operations'], '有序 IR');
  assert.equal(raw.format, retryIRFormat);
  const state = declarations(raw.state, '状态');
  assert(state.size <= 64 && !state.has('result'), '状态字段超出预算或使用了 result 保留名');
  record(raw.operations, null, '动作表');
  const operations = new Map();
  const events = new Set();
  const budget = { count: 0 };
  for (const [name, definition] of Object.entries(raw.operations)) {
    label(name, '动作');
    record(definition, ['params', 'body'], '动作定义');
    const params = declarations(definition.params ?? [], '动作参数');
    for (const param of params.keys()) assert(!state.has(param), '参数与状态重名 ' + param);
    const calls = new Set();
    validateBody(definition.body, typeMap(new Map([...state, ...params])), state, { budget, calls, events });
    operations.set(name, { params, calls, body: definition.body });
  }
  assert(operations.size > 0 && operations.size <= 64, '动作数量超出预算');
  return { state, operations, events };
}

export function scalarBindings(items, declaration, category) {
  record(items, [...declaration.keys()], category);
  assert.equal(Object.keys(items).length, declaration.size, category + '缺少字段');
  for (const [name, domain] of declaration) {
    assert(Object.hasOwn(items, name) && accepts(domain, items[name]), category + '超出声明域 ' + name);
  }
  return { ...items };
}

export function pendingNames(names) {
  assert(Array.isArray(names) && names.length <= 64 && new Set(names).size === names.length, '待完成义务须为有限且不重复的名字列表');
  return names.map(name => label(name, '待完成义务')).sort();
}

export function prepareInvocation(program, step) {
  record(step, ['op', 'input', 'calls'], '调用步骤');
  const defined = program.operations.get(step.op);
  assert(defined, '未声明该操作 ' + step.op);
  const input = scalarBindings(step.input ?? {}, defined.params, '动作输入');
  const choices = {};
  const provided = record(step.calls ?? {}, [...defined.calls], '调用脚本');
  for (const [name, value] of Object.entries(provided)) {
    const outcomes = Array.isArray(value) ? value : [value];
    assert(outcomes.length > 0 && outcomes.length <= 64 && outcomes.every(kind => kind === 'ok' || kind === 'fail'),
      '调用结果必须为 ok 或 fail ' + name);
    choices[name] = [...outcomes];
  }
  return { op: step.op, input, calls: choices };
}

export function pointExpression(expr, ...objects) {
  const env = new Map(objects.flatMap(object => Object.entries(object).map(([name, value]) => [name, exact(value)])));
  const answer = evaluate(expr, env);
  return answer.type === 'unknown' ? { ok: false, reason: answer.reason } : { ok: true, value: singleton(answer) };
}

class Interrupted extends Error {}

function value(expr, context, locals) {
  const computed = pointExpression(expr, context.state, context.input, locals);
  if (!computed.ok) throw new Interrupted(computed.reason);
  return computed.value;
}

const where = item => item.at ? { at: item.at } : {};

function executeBody(items, context, inherited = {}) {
  const locals = { ...inherited };
  for (const item of items) {
    try {
      const control = executeInstruction(item, context, locals);
      if (control) return control;
    } catch (error) {
      if (!(error instanceof Interrupted)) throw error;
      return { kind: 'unknown', reason: error.message, ...where(item) };
    }
  }
  return null;
}

function executeInstruction(item, context, locals) {
  const { op } = item;
  const push = event => context.journal.push({ ...event, ...where(item) });
  if (effectful.has(op) && context.sourceFiles && (!item.at || !context.sourceFiles.has(item.at.file))) {
    throw new Interrupted('效果缺少已冻结的源码锚 ' + op);
  }
  if (op === 'let') {
    locals[item.target] = value(item.expr, context, locals);
  } else if (op === 'write') {
    const to = value(item.expr, context, locals);
    const from = context.state[item.target];
    if (!accepts(context.fields.get(item.target), to)) throw new Interrupted('写入超出状态域 ' + item.target);
    context.state[item.target] = to;
    push({ op, target: item.target, from, to });
  } else if (op === 'if') {
    const taken = value(item.test, context, locals) ? 'then' : 'else';
    push({ op, taken });
    return executeBody(item[taken], context, locals);
  } else if (op === 'emit') {
    const event = { event: item.event, values: (item.values ?? []).map(expr => value(expr, context, locals)) };
    context.events.push(event);
    push({ op, ...event });
  } else if (op === 'call') {
    const args = (item.args ?? []).map(expr => value(expr, context, locals));
    const index = context.consumed.get(item.name) ?? 0;
    const outcome = context.choices[item.name]?.[index] ?? null;
    push({ op, name: item.name, args, occurrence: index + 1, outcome });
    if (outcome === null) throw new Interrupted('调用缺少第 ' + (index + 1) + ' 个结果 ' + item.name);
    context.consumed.set(item.name, index + 1);
    return executeBody(item[outcome], context, locals);
  } else if (op === 'open' || op === 'settle') {
    const had = context.pending.has(item.name);
    if (op === 'open' && had) throw new Interrupted('尚未结束的义务重入 ' + item.name);
    if (op === 'settle' && !had) throw new Interrupted('回调找不到有效的待完成义务 ' + item.name);
    if (op === 'open') context.pending.add(item.name);
    else context.pending.delete(item.name);
    push({ op, name: item.name });
  } else {
    const result = Object.hasOwn(item, 'value') ? value(item.value, context, locals) : null;
    const reason = op === 'return' ? {} : { reason: item.reason };
    push({ op, result, ...reason });
    return { kind: op, result, ...reason, ...where(item) };
  }
  return null;
}

export function runStep(program, state, pending, invocation, options = {}) {
  const defined = program.operations.get(invocation.op);
  const start = scalarBindings(state, program.state, '调用前态');
  const context = {
    state: { ...start }, fields: program.state, input: invocation.input, pending: new Set(pendingNames(pending)),
    choices: invocation.calls, consumed: new Map(), events: [], journal: [], sourceFiles: options.sourceFiles,
  };
  const exit = executeBody(defined.body, context) ?? { kind: 'unknown', reason: '该路径没有已知出口' };
  return {
    op: invocation.op, input: invocation.input, calls: invocation.calls, exit,
    before: start, state: context.state, pendingBefore: [...pending].sort(), pending: [...context.pending].sort(),
    events: context.events, journal: context.journal, consumed: Object.fromEntries(context.consumed),
  };
}

export function executeStep(ir, state, pending, step, options = {}) {
  try {
    const program = prepareProgram(ir);
    return runStep(program, state, pending, prepareInvocation(program, step), options);
  } catch (error) {
    return { op: step?.op ?? null, exit: { kind: 'unknown', reason: error.message } };
  }
}

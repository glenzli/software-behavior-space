import assert from 'node:assert/strict';
import { infer, record, scalarType, typeMap } from '../compile/ir.mjs';
import { canonicalJSON, jsonDigest } from '../transfer/challenge.mjs';
import { label, pendingNames, pointExpression, prepareInvocation, prepareProgram, runStep, scalarBindings } from './ir.mjs';

export const retryContractFormat = 'sbs.retry-contract/1';
const unknown = reason => ({ status: 'unknown', reason });

export function initialStates(program, seeds, limit = 512) {
  assert(Array.isArray(seeds) && seeds.length > 0 && seeds.length <= limit, '初始前态须为有界非空集合');
  const ids = new Set();
  return seeds.map(item => {
    record(item, ['id', 'state', 'pending'], '初始前态');
    const id = label(item.id, '前态');
    assert(!ids.has(id), '初始前态重名 ' + id);
    ids.add(id);
    return { id, state: scalarBindings(item.state, program.state, '初始状态'), pending: pendingNames(item.pending ?? []) };
  });
}

export function stepsFor(program, steps, { empty = false } = {}) {
  assert(Array.isArray(steps) && (empty || steps.length > 0) && steps.length <= 16, '动作串须符合步数预算');
  return steps.map(step => prepareInvocation(program, step));
}

export function eventView(events, filter) {
  if (filter === 'ignore') return [];
  if (filter === 'ordered') return events;
  return events.filter(({ event }) => filter.includes(event));
}

export function prepareObservation(value, program) {
  record(value, ['state', 'events', 'returns', 'pending'], '观察');
  const { state = [], events = 'ordered', returns = 'last', pending = 'require-empty' } = value;
  assert(Array.isArray(state) && new Set(state).size === state.length
    && state.every(name => program.state.has(name)), '观察引用未知或重复状态');
  assert(['last', 'ordered', 'ignore'].includes(returns), '返回观察未知');
  assert(['exact', 'require-empty'].includes(pending), '待完成观察未知');
  assert(events === 'ordered' || events === 'ignore' || Array.isArray(events), '事件观察未知');
  if (Array.isArray(events)) {
    assert(new Set(events).size === events.length && events.length <= 64, '事件观察重复或超出预算');
    for (const event of events) assert(program.events.has(event), '观察引用未知事件 ' + event);
  }
  return { state: [...state], events, returns, pending };
}

function predicate(expr, env, category) {
  assert.equal(infer(expr, env), 'bool', category + '须为布尔');
  return expr;
}

function acceptGuard(raw, env) {
  if (raw === undefined) return null;
  record(raw, ['type', 'expr'], '成功守卫');
  assert(['int', 'bool', 'string'].includes(raw.type), '成功守卫需声明 result 类型');
  return { type: raw.type, expr: predicate(raw.expr, new Map([...env, ['result', raw.type]]), '成功守卫') };
}

export function prepareRetry(raw, program) {
  record(raw, ['format', 'id', 'initial', 'requires', 'retryRequires', 'expectFailure', 'failure',
    'recover', 'retry', 'baseline', 'accept', 'observe', 'environmentInputs'], '重试契约');
  assert.equal(raw.format, retryContractFormat);
  const env = typeMap(program.state);
  const expectFailure = raw.expectFailure ?? 'either';
  assert(['throw', 'fail', 'either'].includes(expectFailure), '未知的预期失败出口');
  const failure = stepsFor(program, raw.failure);
  const retry = stepsFor(program, raw.retry);
  const baseline = stepsFor(program, raw.baseline);
  const environmentInputs = record(raw.environmentInputs ?? {}, [...program.operations.keys()], '环境参数');
  for (const [op, fields] of Object.entries(environmentInputs)) {
    assert(Array.isArray(fields) && new Set(fields).size === fields.length
      && fields.every(name => program.operations.get(op).params.has(name)), '环境参数未经动作声明');
  }
  assert(same(retry, baseline), '基准与重试须有同一成功动作、输入和外部调用脚本');
  assert(failure.length <= baseline.length && failure.every((step, index) => {
    const reference = baseline[index];
    const ignored = environmentInputs[step.op] ?? [];
    return step.op === reference.op && Object.entries(step.input).every(([name, value]) =>
      ignored.includes(name) || reference.input[name] === value);
  }), '故障段须对齐同一逻辑请求的前缀');
  return {
    id: raw.id === undefined ? null : label(raw.id, '契约'),
    initial: initialStates(program, raw.initial), expectFailure,
    requires: predicate(raw.requires ?? ['lit', true], env, '前件'),
    retryRequires: predicate(raw.retryRequires ?? ['lit', true], env, '重试前件'),
    failure, retry, recover: stepsFor(program, raw.recover ?? [], { empty: true }), baseline,
    accept: acceptGuard(raw.accept, env), observe: prepareObservation(raw.observe ?? {}, program),
  };
}

export function runSequence(program, start, steps, options = {}) {
  const frames = [];
  const events = [];
  let { state, pending } = start;
  for (const step of steps) {
    const frame = runStep(program, state, pending, step, options);
    frames.push(frame);
    events.push(...frame.events);
    ({ state, pending } = frame);
    if (frame.exit.kind !== 'return') break;
  }
  return { frames, events, state, pending, exit: frames.at(-1)?.exit ?? { kind: 'return', result: null } };
}

function accepted(guard, outcome) {
  if (outcome.exit.kind !== 'return') return { ok: true, value: false };
  if (!guard) return { ok: true, value: true };
  if (outcome.exit.result === null) return { ok: true, value: false };
  if (scalarType(outcome.exit.result) !== guard.type) return { ok: false, reason: '成功守卫缺少对应类型的返回值' };
  return pointExpression(guard.expr, outcome.state, { result: outcome.exit.result });
}

function exitView(exit) {
  return { kind: exit.kind, result: exit.result ?? null };
}

function view(criterion, sequences) {
  const { state, exit, pending } = sequences.at(-1);
  const frames = sequences.flatMap(part => part.frames);
  return {
    state: Object.fromEntries(criterion.state.map(name => [name, state[name]])),
    events: eventView(sequences.flatMap(part => part.events), criterion.events),
    returns: criterion.returns === 'ordered' ? frames.map(frame => exitView(frame.exit))
      : criterion.returns === 'last' ? [exitView(exit)] : [],
    pending: criterion.pending === 'exact' ? pending : [],
  };
}

const same = (a, b) => canonicalJSON(a) === canonicalJSON(b);

function difference(before, after) {
  for (const name of Object.keys(before.state).sort()) {
    if (before.state[name] !== after.state[name]) return { field: 'state.' + name, baseline: before.state[name], retry: after.state[name] };
  }
  for (const part of ['events', 'returns', 'pending']) {
    const x = before[part];
    const y = after[part];
    for (let index = 0; index < Math.max(x.length, y.length); index++) {
      const left = x[index] ?? null;
      const right = y[index] ?? null;
      if (!same(left, right)) return { field: part, index, baseline: left, retry: right };
    }
  }
  return null;
}

function preceding(initial, outcome) {
  const writes = outcome.frames.flatMap(frame => frame.journal.filter(recorded => recorded.op === 'write'));
  const changed = Object.keys(outcome.state).flatMap(name => initial.state[name] === outcome.state[name] ? []
    : [{ name, from: initial.state[name], to: outcome.state[name] }]);
  return { exit: outcome.exit, writes, changed, events: outcome.events, pending: outcome.pending, state: outcome.state };
}

function assess(program, rule, initial, options) {
  const row = { id: initial.id, state: initial.state, pending: initial.pending };
  const premise = pointExpression(rule.requires, initial.state);
  if (!premise.ok) return { ...row, ...unknown(premise.reason) };
  if (!premise.value) return { ...row, status: 'precondition-false', qualified: false, reason: '初始前件为假' };
  row.qualified = true;

  const baseline = runSequence(program, initial, rule.baseline, options);
  row.baseline = baseline;
  if (baseline.exit.kind === 'unknown') return { ...row, ...unknown(baseline.exit.reason) };
  const baseOk = accepted(rule.accept, baseline);
  if (!baseOk.ok) return { ...row, ...unknown(baseOk.reason) };
  if (!baseOk.value) return { ...row, ...unknown('域内一次成功基准未到达成功出口') };
  if (baseline.pending.length) return { ...row, ...unknown('基准仍有待完成义务') };

  const failure = runSequence(program, initial, rule.failure, options);
  row.failure = failure;
  row.failurePrefix = preceding(initial, failure);
  if (failure.exit.kind === 'unknown') return { ...row, ...unknown(failure.exit.reason) };
  const expected = rule.expectFailure === 'either' ? ['throw', 'fail'] : [rule.expectFailure];
  if (failure.frames.length !== rule.failure.length || !expected.includes(failure.exit.kind)) {
    return { ...row, ...unknown('域内失败段末步未到达预期的显式失败出口') };
  }

  const recover = runSequence(program, failure, rule.recover, options);
  row.recover = recover;
  if (recover.exit.kind === 'unknown') return { ...row, ...unknown(recover.exit.reason) };
  if (recover.exit.kind !== 'return') return { ...row, status: 'retry-blocked', reason: '恢复步骤未正常完成' };
  if (recover.pending.length) return { ...row, status: 'retry-blocked', reason: '仍有待完成义务，直接重试被阻止' };
  const allowed = pointExpression(rule.retryRequires, recover.state);
  if (!allowed.ok) return { ...row, ...unknown(allowed.reason) };
  if (!allowed.value) return { ...row, status: 'retry-blocked', reason: '失败后重试守卫为假' };

  const retry = runSequence(program, recover, rule.retry, options);
  row.retry = retry;
  if (retry.exit.kind === 'unknown') return { ...row, ...unknown(retry.exit.reason) };
  if (retry.exit.kind !== 'return') return { ...row, status: 'retry-blocked', reason: '重试未正常完成' };
  const retryOk = accepted(rule.accept, retry);
  if (!retryOk.ok) return { ...row, ...unknown(retryOk.reason) };
  if (!retryOk.value) return { ...row, status: 'retry-blocked', reason: '重试成功守卫为假' };
  if (retry.pending.length) return { ...row, ...unknown('重试仍有待完成义务') };

  const comparison = { baseline: view(rule.observe, [baseline]), retry: view(rule.observe, [failure, recover, retry]) };
  const conflict = difference(comparison.baseline, comparison.retry);
  return conflict ? { ...row, status: 'different', comparison, difference: conflict } : { ...row, status: 'safe-in-model', comparison };
}

export function checkRetry(ir, contract, options = {}) {
  const program = prepareProgram(ir);
  const rule = prepareRetry(contract, program);
  const rows = rule.initial.map(item => assess(program, rule, item, options));
  const counts = Object.fromEntries(['safe-in-model', 'different', 'retry-blocked', 'precondition-false', 'unknown']
    .map(status => [status, rows.filter(row => row.status === status).length]));
  const status = ['different', 'retry-blocked', 'unknown', 'safe-in-model', 'precondition-false']
    .find(name => counts[name]);
  const witness = rows.find(row => row.status === status);
  const coverage = { submitted: rows.length, excluded: counts['precondition-false'],
    qualified: rows.filter(row => row.qualified === true).length, premiseUnknown: rows.filter(row => row.qualified === undefined).length,
    unresolved: counts.unknown };
  const result = { format: 'sbs.retry-result/1', ir: jsonDigest(ir), contract: jsonDigest(contract), status, counts, coverage,
    witness: { id: witness.id, ...(witness.difference && { difference: witness.difference }) }, rows };
  return { ...result, seal: jsonDigest(result) };
}

export function verifyRetry(ir, contract, evidence, options = {}) {
  assert.deepEqual(evidence, checkRetry(ir, contract, options), '重试反例、路径或封存来源不相同');
  return { seal: evidence.seal, status: evidence.status, counts: evidence.counts };
}

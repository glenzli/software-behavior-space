import assert from 'node:assert/strict';
import { infer, record, scalarType } from '../compile/ir.mjs';
import { canonicalJSON, jsonDigest } from '../transfer/challenge.mjs';
import { pointExpression, sourcePath } from '../retry/ir.mjs';

export const sha1 = /^[a-f0-9]{40}$/;
export const sha256 = /^[a-f0-9]{64}$/;
const idShape = /^[a-zA-Z_][a-zA-Z0-9_.-]{0,95}$/;
const fieldShape = /^[a-zA-Z_][a-zA-Z0-9_]{0,95}$/;
const equal = (a, b) => canonicalJSON(a) === canonicalJSON(b);

export function named(id, label, pattern = idShape) {
  assert(typeof id === 'string' && pattern.test(id) && !['__proto__', 'constructor', 'prototype'].includes(id),
    label + '名称无效');
  return id;
}

function scalars(value, label) {
  record(value, null, label);
  assert(Object.keys(value).length <= 128, label + '超出字段预算');
  for (const [name, item] of Object.entries(value)) {
    named(name, label, fieldShape);
    assert(scalarType(item), label + '字段不是有限标量 ' + name);
  }
  return value;
}

export function validateOutcome(value) {
  record(value, ['facts', 'events'], '结果');
  scalars(value.facts, '事实');
  assert(Array.isArray(value.events) && value.events.length <= 256 && value.events.every(event =>
    typeof event === 'string' && event.length > 0 && event.length <= 256), '有序事件不是有界字符串集');
  return value;
}

export function extraction(raw) {
  record(raw, ['revision', 'sources', 'ir', 'cases'], '源码提取');
  assert(sha1.test(raw.revision), '非法修订摘要');
  assert(Array.isArray(raw.sources) && raw.sources.length > 0 && raw.sources.length <= 128, '缺少源码绑定');
  const names = new Set();
  for (const source of raw.sources) {
    record(source, ['file', 'sha256', 'blob'], '源码绑定');
    sourcePath(source.file);
    assert(!names.has(source.file) && sha1.test(source.blob) && sha256.test(source.sha256), '重复或非法源码绑定');
    names.add(source.file);
  }
  canonicalJSON(raw.ir);
  assert(Array.isArray(raw.cases) && raw.cases.length > 0 && raw.cases.length <= 256, '候选域超出预算');
  const ids = new Set();
  for (const row of raw.cases) {
    record(row, ['id', 'input', 'predicted', 'reason', 'deps', 'kind'], '候选');
    named(row.id, '候选');
    assert(!ids.has(row.id), '候选重名 ' + row.id);
    ids.add(row.id);
    scalars(row.input, '输入');
    if (row.predicted === null) assert(typeof row.reason === 'string' && row.reason.length > 0, '缺少未知原因');
    else validateOutcome(row.predicted);
    if (row.kind !== undefined) assert(['real', 'control'].includes(row.kind), '候选类别无效');
    record(row.deps, null, '探针依赖');
    assert(Object.keys(row.deps).length > 0 && Object.keys(row.deps).length <= 128, '缺少依赖指纹');
    canonicalJSON(row.deps);
  }
  return raw;
}

function signature(value, prefix) {
  return Object.fromEntries(Object.entries(value).map(([name, item]) => [prefix + '.' + name, scalarType(item)]));
}

export function signatures(versions) {
  let inputs;
  let facts;
  for (const version of versions) {
    for (const row of extraction(version).cases) {
      const shape = signature(row.input, 'input');
      inputs ??= shape;
      assert(equal(inputs, shape), '输入字段或类型跨候选不一致');
      if (row.predicted === null) continue;
      const observedShape = signature(row.predicted.facts, 'fact');
      facts ??= observedShape;
      assert(equal(facts, observedShape), '预测事实字段或类型跨候选不一致');
    }
  }
  return { ...inputs, ...facts };
}

export function prepareContract(raw, types) {
  record(raw, ['format', 'observe', 'rules'], '验收契约');
  assert.equal(raw.format, 'sbs.assurance/1');
  assert(Array.isArray(raw.observe) && raw.observe.length <= 32 && new Set(raw.observe).size === raw.observe.length
    && raw.observe.every(name => typeof name === 'string' && name.startsWith('fact.') && Object.hasOwn(types, name)),
  '观察字段缺失、重复或未由事实声明');
  assert(Array.isArray(raw.rules) && raw.rules.length >= 1 && raw.rules.length <= 64, '规则范围无效');
  const env = new Map(Object.entries(types));
  const ids = new Set();
  for (const rule of raw.rules) {
    record(rule, ['id', 'when', 'require', 'weight'], '规则');
    named(rule.id, '规则', fieldShape);
    assert(!ids.has(rule.id), '规则重名 ' + rule.id);
    ids.add(rule.id);
    assert(Number.isSafeInteger(rule.weight) && rule.weight >= 1 && rule.weight <= 100, '规则权重须在 1 至 100');
    assert.equal(infer(rule.when, env), 'bool', '规则适用条件须为布尔');
    assert.equal(infer(rule.require, env), 'bool', '规则验收条件须为布尔');
  }
  return raw;
}

function bindings(input, outcome) {
  return Object.fromEntries([
    ...Object.entries(input).map(([name, value]) => ['input.' + name, value]),
    ...Object.entries(outcome?.facts ?? {}).map(([name, value]) => ['fact.' + name, value]),
  ]);
}

function judgment(rule, input, outcome, reason) {
  const env = bindings(input, outcome);
  const when = pointExpression(rule.when, env);
  if (when.ok && when.value === false) return { id: rule.id, status: 'not-applicable' };
  if (!outcome || !when.ok) return { id: rule.id, status: 'unknown', reason: reason ?? when.reason };
  const claim = pointExpression(rule.require, env);
  return claim.ok ? { id: rule.id, status: claim.value ? 'pass' : 'violation' }
    : { id: rule.id, status: 'unknown', reason: claim.reason };
}

export function projection(contract, outcome) {
  if (!outcome) return null;
  return Object.fromEntries(contract.observe.map(name => [name, outcome.facts[name.slice(5)]]));
}

export function assess(edition, contract, types, cache = new Map()) {
  const work = { computed: 0, reused: 0 };
  const rows = edition.cases.map(row => {
    const judgments = contract.rules.map(rule => {
      const key = jsonDigest({ types, rule, input: row.input, predicted: row.predicted, reason: row.reason ?? null, deps: row.deps });
      if (cache?.has(key)) {
        work.reused++;
        return { ...cache.get(key), key, work: 'reuse' };
      }
      const evaluated = judgment(rule, row.input, row.predicted, row.reason);
      cache?.set(key, evaluated);
      work.computed++;
      return { ...evaluated, key, work: 'compute' };
    });
    return { ...row, judgments, observation: projection(contract, row.predicted) };
  });
  return { rows, work };
}

export function actualJudgments(input, outcome, contract, types) {
  validateOutcome(outcome);
  const merged = { ...signature(input, 'input'), ...signature(outcome.facts, 'fact') };
  assert(equal(merged, types), '实测返回字段或类型与已声明通道不同');
  return contract.rules.map(rule => judgment(rule, input, outcome));
}

export function compareOutcome(expected, actual) {
  if (expected === null || actual === null) return null;
  const fields = Object.keys(expected.facts).filter(name => expected.facts[name] !== actual.facts[name]).sort()
    .map(name => ({ name, expected: expected.facts[name], observed: actual.facts[name] }));
  const first = Array.from({ length: Math.max(expected.events.length, actual.events.length) }, (_, index) => index)
    .find(index => expected.events[index] !== actual.events[index]);
  if (!fields.length && first === undefined) return null;
  return { fields, event: first === undefined ? null : {
    index: first, expected: expected.events[first] ?? null, observed: actual.events[first] ?? null,
  } };
}

export function dependence(row) {
  return Object.entries(row.deps).map(([key, value]) => jsonDigest({ key, value })).sort();
}

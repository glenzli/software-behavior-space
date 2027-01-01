import assert from 'node:assert/strict';
import { canonicalJSON, jsonDigest } from '../../../src/transfer/challenge.mjs';
import { evaluate } from '../static/index.mjs';
import { fingerprint, format as irFormat } from '../static/common.mjs';

const fragmentFormat = 'sbs.opaque-helper/1';

function walk(term, visit) {
  assert(Array.isArray(term), 'IR 表达式无效');
  visit(term);
  const [op, left, right] = term;
  if (op === 'call') {
    assert(Array.isArray(right), 'IR 调用实参无效');
    for (const argument of right) walk(argument, visit);
  } else if (op === 'not') {
    walk(left, visit);
  } else if (['and', 'or', 'eq', 'startsWith'].includes(op)) {
    walk(left, visit);
    walk(right, visit);
  } else {
    assert(['arg', 'lit', 'const', 'opaque'].includes(op), 'IR 操作不在已知片段');
  }
}

function oneCall(ir) {
  assert(ir?.kind === 'ok' && ir.format === irFormat && Array.isArray(ir.declarations), '需要已绑定的静态 IR');
  const definitions = new Map(), opaque = new Map(), calls = [];
  for (const declaration of ir.declarations) {
    const { id, kind, body } = declaration;
    assert(typeof id === 'string' && !definitions.has(id), 'IR 声明不唯一');
    assert(declaration.fingerprint === fingerprint(declaration), 'IR 声明指纹不符');
    definitions.set(id, declaration);
    if (kind !== 'function') continue;
    walk(body, ([op, target, args]) => {
      if (op === 'call') calls.push({ from: id, to: target, args });
      if (op === 'opaque') {
        const reasons = opaque.get(id) ?? [];
        reasons.push(target);
        opaque.set(id, reasons);
      }
    });
  }
  assert(opaque.size === 1 && !opaque.has(ir.entry), '未知节点须集中在一个入口之外的函数');
  const [[helperId, reasons]] = opaque;
  const uses = calls.filter(call => call.to === helperId);
  assert(uses.length === 1 && uses[0].from === ir.entry, '未知函数须在入口有唯一直接调用点');
  const helper = definitions.get(helperId);
  const entry = definitions.get(ir.entry);
  assert(entry?.kind === 'function' && Array.isArray(entry.params) && Array.isArray(helper.params)
    && helper.params.length === uses[0].args.length, '函数的形参与调用未对齐');
  const slots = uses[0].args.map(argument => {
    const [op, index] = argument;
    assert(op === 'arg' && argument.length === 2 && Number.isInteger(index)
      && index >= 0 && index < entry.params.length, '调用实参须直取入口参数');
    return index;
  });
  return { helper, reasons, slots };
}

function groundedPremise(ir, helper, premise) {
  assert(premise?.deterministic === true && premise.total === true && premise.effectFree === true
    && premise.result === 'bool' && typeof premise.environment === 'string' && premise.environment.trim(),
  '缺少固定环境下确定、总定义、无额外可见作用的布尔前提');
  assert(premise.helper?.id === helper.id && premise.helper.fingerprint === helper.fingerprint
    && premise.irDigest === jsonDigest(ir), '纯性前提未绑定当前 IR 和未知函数');
  return { helper: { id: helper.id, fingerprint: helper.fingerprint }, irDigest: premise.irDigest,
    environment: premise.environment, deterministic: true, total: true, effectFree: true, result: 'bool' };
}

function replace(ir, helper, value) {
  const replacement = { ...helper, body: ['lit', value] };
  replacement.fingerprint = fingerprint(replacement);
  return { ...ir, declarations: ir.declarations.map(item => item.id === helper.id ? replacement : item) };
}

function keyFor(args, slots) {
  const actual = slots.map(index => args[index]);
  return { args: actual, key: canonicalJSON(actual) };
}

function rowIdentities(rows, pendingIds) {
  assert(Array.isArray(rows) && rows.length > 0 && rows.length <= 4096, '需要完整有界输入表');
  assert(Array.isArray(pendingIds) && new Set(pendingIds).size === pendingIds.length, '待定行 ID 重复');
  const ids = new Set();
  for (const { id, args } of rows) {
    assert(typeof id === 'string' && id.length > 0 && !ids.has(id), '输入行 ID 无效或重复');
    assert(Array.isArray(args) && args.length === 3 && typeof args[0] === 'string'
      && typeof args[1] === 'string' && typeof args[2] === 'boolean', '输入行实参超出源模型的域');
    ids.add(id);
  }
  const pending = new Set(pendingIds);
  for (const id of pending) assert(ids.has(id), '待定行不在完整输入表');
  return pending;
}

function outcome(ir, args) {
  const value = evaluate(ir, args);
  assert(value.kind === 'known' && typeof value.value === 'boolean', '代入返回值后仍无法得到入口布尔值');
  return value.value;
}

export function design(ir, rows, pendingIds, premise) {
  const { helper, reasons, slots } = oneCall(ir);
  const ground = groundedPremise(ir, helper, premise);
  const pending = rowIdentities(rows, pendingIds);
  const fixed = [replace(ir, helper, false), replace(ir, helper, true)];
  const groups = new Map();
  const knownKeys = new Set();
  const order = [];
  const touch = helper.id + '@' + helper.fingerprint;
  for (const { id, args } of rows) {
    const original = evaluate(ir, args);
    const { args: callArgs, key } = keyFor(args, slots);
    if (!pending.has(id)) {
      assert(original.kind === 'known', '完整输入表还包含未列出的未知行 ' + id);
      knownKeys.add(key);
      continue;
    }
    assert(original.kind === 'unknown' && reasons.includes(original.reason) && original.reads.includes(touch),
      '封存未知行没有实际到达所选函数的未知节点 ' + id);
    const outputs = fixed.map(program => outcome(program, args));
    if (!groups.has(key)) groups.set(key, { key, args: callArgs, representative: null, members: [] });
    const group = groups.get(key);
    const member = { id, outputs };
    group.members.push(member);
    if (outputs[0] !== outputs[1]) group.representative ??= id;
    order.push(id);
  }
  const partitions = [...groups.values()];
  assert(partitions.every(group => !knownKeys.has(group.key)), '已知行与待定行共享调用实参，未建立最小性');
  const representatives = partitions.flatMap(group => group.representative === null ? [] : [group.representative]);
  return {
    format: fragmentFormat, stage: 'post-reveal', premise: ground, slots,
    domain: jsonDigest(rows.map(({ id, args }) => ({ id, args }))), pending: order,
    groups: partitions, representatives, need: representatives.length,
    minimum: { lower: representatives.length, upper: representatives.length,
      scope: '固定环境中每个不同实参元组的未知布尔值可自由独立取值' },
  };
}

export function lift(ir, rows, pendingIds, premise, observations) {
  const plan = design(ir, rows, pendingIds, premise);
  assert(Array.isArray(observations), '只能提供逐个代表的实际回执');
  const values = new Map();
  for (const { id, value } of observations) {
    assert(plan.representatives.includes(id) && typeof value === 'boolean' && !values.has(id), '代表回执无法绑定');
    values.set(id, value);
  }
  assert.equal(values.size, plan.need, '缺少必要的代表回执');
  const answers = new Map();
  const witnesses = [];
  for (const { key, args, representative, members } of plan.groups) {
    let result = false;
    if (representative !== null) {
      const { outputs } = members.find(row => row.id === representative);
      const observed = values.get(representative);
      assert.notEqual(outputs[0], outputs[1], '代表回执不可逆');
      result = observed === outputs[1];
      witnesses.push({ id: representative, key, args, outputs, observed, result });
    }
    for (const { id, outputs } of members) {
      const via = outputs[0] === outputs[1] ? 'constant' : id === representative ? 'representative' : 'same-arguments';
      answers.set(id, { id, value: outputs[result ? 1 : 0], via, ...(via !== 'constant' && { representative }) });
    }
  }
  return { plan, witnesses, rows: plan.pending.map(id => answers.get(id)) };
}

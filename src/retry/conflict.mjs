import assert from 'node:assert/strict';
import { infer, record, scalarType } from '../compile/ir.mjs';
import { jsonDigest } from '../transfer/challenge.mjs';
import { initialStates, runSequence, stepsFor } from './contract.mjs';
import { label, pointExpression, prepareProgram } from './ir.mjs';

export function* selections(values, count, start = 0, prefix = []) {
  if (count === 0) { yield prefix; return; }
  for (let index = start; index <= values.length - count; index++) {
    yield* selections(values, count - 1, index + 1, [...prefix, values[index]]);
  }
}

function unique(items, category, limit, format) {
  assert(Array.isArray(items) && items.length > 0 && items.length <= limit, category + '超出预算');
  const output = new Map();
  for (const item of items) {
    const id = label(item.id, category);
    assert(!output.has(id), category + '重名 ' + id);
    output.set(id, format(item));
  }
  return output;
}

function declarations(program, input) {
  record(input, ['initial', 'alternatives', 'clauses', 'groups', 'result', 'events', 'budget'], '有限策略查询');
  const seeds = initialStates(program, input.initial);
  const alternatives = unique(input.alternatives, '备选', 64, row => {
    record(row, ['id', 'steps'], '备选');
    return stepsFor(program, row.steps);
  });
  const types = new Map([['exit', 'string'], ['pending', 'int'], ['alternative', 'string']]);
  for (const [name, field] of program.state) {
    types.set('pre.' + name, field.type);
    types.set('post.' + name, field.type);
  }
  const events = input.events ?? [];
  assert(Array.isArray(events) && events.length <= 64 && new Set(events).size === events.length, '事件计数表无效');
  for (const name of events) {
    assert(program.events.has(name), '计数引用未知事件 ' + name);
    types.set('count.' + label(name, '事件'), 'int');
  }
  if (input.result !== undefined) {
    assert(['int', 'bool', 'string'].includes(input.result), 'result 类型无效');
    types.set('result', input.result);
  }
  const clauses = unique(input.clauses, '子句', 24, row => {
    record(row, ['id', 'expr'], '子句');
    assert.equal(infer(row.expr, types), 'bool', '子句须为布尔');
    return row.expr;
  });
  const ids = new Set(seeds.map(row => row.id));
  const groups = unique(input.groups ?? seeds.map(row => ({ id: row.id, starts: [row.id] })), '观察组', 512, row => {
    record(row, ['id', 'starts'], '观察组');
    assert(Array.isArray(row.starts) && row.starts.length > 0 && new Set(row.starts).size === row.starts.length
      && row.starts.every(id => ids.has(id)), '观察组引用不存在或重复的起点');
    return row.starts;
  });
  assert(seeds.length * alternatives.size <= 16384, '前态与备选组合超出预算');
  return { seeds, alternatives, events, clauses, groups };
}

function table(program, domain, type, options) {
  return domain.seeds.map(initial => {
    const available = [...domain.alternatives].map(([id, steps]) => {
      const outcome = runSequence(program, initial, steps, options);
      const bindings = {
        exit: outcome.exit.kind, pending: outcome.pending.length, alternative: id,
        ...Object.fromEntries(Object.entries(initial.state).map(([name, value]) => ['pre.' + name, value])),
        ...Object.fromEntries(Object.entries(outcome.state).map(([name, value]) => ['post.' + name, value])),
        ...Object.fromEntries(domain.events.map(name => ['count.' + name, outcome.events.filter(event => event.event === name).length])),
      };
      if (type !== undefined && scalarType(outcome.exit.result) === type) bindings.result = outcome.exit.result;
      const truth = Object.fromEntries([...domain.clauses].map(([clause, formula]) => {
        if (outcome.exit.kind === 'unknown') return [clause, null];
        const answer = pointExpression(formula, bindings);
        return [clause, answer.ok ? answer.value : null];
      }));
      return { id, exit: outcome.exit, state: outcome.state, pending: outcome.pending, events: outcome.events, truth };
    });
    return { id: initial.id, state: initial.state, available };
  });
}

function verdict(references, alternatives, lookup) {
  const possible = [];
  let incomplete = false;
  for (const candidate of alternatives) {
    const found = references.map(({ start, clause }) => lookup.get(start).get(candidate)[clause]);
    if (found.includes(false)) continue;
    if (found.includes(null)) incomplete = true;
    else possible.push(candidate);
  }
  return { status: possible.length ? 'feasible' : incomplete ? 'unknown' : 'conflict', possible };
}

function minimum(references, alternatives, lookup, limit) {
  let checked = 0;
  let lowerUnknown = false;
  for (let count = 1; count <= references.length; count++) {
    const level = [];
    let uncertain = false;
    for (const items of selections(references, count)) {
      if (checked++ >= limit) return { status: 'unknown', reason: '最小冲突核搜索预算不足', checked: limit };
      const judgment = verdict(items, alternatives, lookup);
      if (judgment.status === 'unknown') uncertain = true;
      if (judgment.status !== 'conflict') continue;
      const deletion = items.map((removed, index) => ({
        removed, witness: verdict(items.filter((item, pos) => pos !== index), alternatives, lookup).possible[0] ?? null,
      }));
      if (deletion.every(item => item.witness !== null)) level.push({ items, deletion });
    }
    if (level.length) return lowerUnknown
      ? { status: 'unknown', reason: '可能存在更小的未判定核', checked, witnessed: level }
      : { status: 'minimum', size: count, cores: level, checked };
    lowerUnknown ||= uncertain;
  }
  return { status: 'unknown', reason: '逐项删除缺少完整可行见证', checked };
}

export function checkConflict(ir, input, options = {}) {
  const program = prepareProgram(ir);
  const domain = declarations(program, input);
  const rows = table(program, domain, input.result, options);
  const alternatives = [...domain.alternatives.keys()];
  const budget = input.budget ?? 4096;
  assert(Number.isSafeInteger(budget) && budget > 0 && budget <= 65536, '冲突核预算无效');
  const lookup = new Map(rows.map(row => [row.id, new Map(row.available.map(outcome => [outcome.id, outcome.truth]))]));
  const groups = [...domain.groups].map(([id, starts]) => {
    const references = starts.flatMap(start => [...domain.clauses.keys()].map(clause => ({ start, clause })));
    const judgment = verdict(references, alternatives, lookup);
    return { id, starts, ...judgment,
      ...(judgment.status === 'conflict' && { minimum: minimum(references, alternatives, lookup, budget) }) };
  });
  const result = { format: 'sbs.retry-conflict/1', ir: jsonDigest(ir), query: jsonDigest(input), groups, table: rows };
  return { ...result, seal: jsonDigest(result) };
}

import assert from 'node:assert/strict';
import { canonicalJSON, jsonDigest } from '../transfer/challenge.mjs';

const key = canonicalJSON;
const priorities = { feedback: 40, pair: 30, violation: 10, unknown: 9, control: 9, changed: 8, positive: 0 };
const same = (a, b) => key(a) === key(b);

export function captureKey(edition, row, execution) {
  const sources = [...edition.sources].sort((a, b) => a.file < b.file ? -1 : a.file > b.file ? 1 : 0);
  return jsonDigest({ sources, case: row.id, input: row.input, execution, tools: edition.ir?.tool ?? null });
}

function group(rows, rule) {
  const byView = new Map();
  for (const row of rows) {
    const status = row.judgments.find(item => item.id === rule.id).status;
    if (row.observation === null || !['pass', 'violation'].includes(status)) continue;
    const view = key(row.observation);
    if (!byView.has(view)) byView.set(view, { pass: [], violation: [] });
    byView.get(view)[status].push(row);
  }
  return byView.values();
}

function generate(rows, contract, prior, affected) {
  const priorByID = new Map((prior ?? []).map(row => [row.id, row]));
  const tasks = [];
  const weights = new Map(contract.rules.map(rule => [rule.id, rule.weight]));
  const add = (kind, rule, ids, reason, weight = 40) => {
    assert(tasks.length < 65536, '选测任务空间超过预算');
    tasks.push({
      id: [kind, rule, ...ids].join(':'), kind, rule, ids, reason, weight,
      group: kind + ':' + rule,
    });
  };
  for (const rule of contract.rules) {
    for (const pair of group(rows, rule)) {
      for (const good of pair.pass) for (const bad of pair.violation) {
        add('pair', rule.id, [good.id, bad.id], '同观察下的规则判定相反，须完整采集两侧', rule.weight);
      }
    }
  }
  for (const row of rows) {
    if (affected.has(row.id)) add('feedback', 'invalidated-dependency', [row.id], '先前实测偏差撤回了共享依赖下的推断', 100);
    for (const { id, status } of row.judgments) {
      if (status === 'violation') add('violation', id, [row.id], '模型违反该规则', weights.get(id));
      if (status === 'unknown') add('unknown', id, [row.id], '模型无法决定该规则', weights.get(id));
      if (status === 'pass') add('positive', id, [row.id], '风险选测后补一个尚无适用样本的正向对照', weights.get(id));
    }
    if (row.kind === 'control') add('control', row.id, [row.id], '已声明的负对照', 80);
    const earlier = priorByID.get(row.id);
    if (earlier && same(earlier.input, row.input) && !same(earlier.predicted, row.predicted)) {
      const affected = row.judgments.filter(item => item.status !== earlier.judgments.find(old => old.id === item.id)?.status);
      if (affected.length) for (const item of affected) {
        add('changed', item.id, [row.id], '与上一版同输入的规则判定发生变化', weights.get(item.id));
      }
      else add('changed', 'outcome', [row.id], '与上一版同输入的返回或事件发生变化', 35);
    }
  }
  return tasks;
}

function ranks(a, b) {
  const aStrength = priorities[a.task.kind] * a.task.weight;
  const bStrength = priorities[b.task.kind] * b.task.weight;
  return bStrength * a.cost - aStrength * b.cost || bStrength - aStrength
    || a.cost - b.cost || (a.task.id < b.task.id ? -1 : 1);
}

export function select(rows, contract, prior, availability, limit, affected = new Set()) {
  assert(Number.isSafeInteger(limit) && limit >= 0 && limit <= 256, '原件预算无效');
  const tasks = generate(rows, contract, prior, affected);
  const known = new Set(rows.filter(row => availability.has(row.id)).map(row => row.id));
  const selected = [];
  const chosen = [];
  const complete = task => task.ids.every(id => known.has(id));
  while (selected.length < limit) {
    const covered = new Set(tasks.filter(complete).map(task => task.group));
    const applied = new Set(rows.filter(row => known.has(row.id)).flatMap(row => row.judgments
      .filter(item => item.status === 'pass' || item.status === 'violation').map(item => item.id)));
    const left = limit - selected.length;
    const candidates = tasks.flatMap(task => {
      if (covered.has(task.group) || (task.kind === 'positive' && applied.has(task.rule))) return [];
      const missing = task.ids.filter(id => !known.has(id));
      return missing.length > 0 && missing.length <= left ? [{ task, missing, cost: missing.length }] : [];
    });
    if (!candidates.length) break;
    candidates.sort(ranks);
    const winner = candidates[0];
    chosen.push({ task: winner.task.id, kind: winner.task.kind, rule: winner.task.rule,
      newIDs: winner.missing, cost: winner.cost, weight: winner.task.weight, reason: winner.task.reason });
    for (const id of winner.missing) { known.add(id); selected.push(id); }
  }
  const groups = new Set(tasks.filter(complete).map(task => task.group));
  return {
    budget: limit, selected, chosen, available: rows.filter(row => availability.has(row.id)).map(row => row.id),
    fixedOrder: rows.filter(row => !availability.has(row.id)).slice(0, selected.length).map(row => row.id),
    tasks: tasks.map(task => ({
      ...task, status: complete(task) ? 'covered-by-plan' : 'uncovered',
      ...(complete(task) ? {} : { uncovered: groups.has(task.group) ? 'other-witness-for-same-rule' : 'not-covered-with-budget' }),
    })),
  };
}

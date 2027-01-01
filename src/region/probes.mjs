import assert from 'node:assert/strict';
import { graphInput } from './input.mjs';
import { check, route } from './solve.mjs';

const maxDiagnostics = 20;

function outcome(model, id, word) {
  let state = model.stateIndex.get(id);
  let terminal;
  for (const [offset, action] of word.entries()) {
    const { id: at, edges } = model.rows[state];
    const edge = edges[model.actionIndex.get(action)];
    assert(edge, '探针包含未登记动作');
    terminal = { at, offset, ...edge };
    if (edge.kind !== 'pass') break;
    state = edge.to;
  }
  return terminal;
}

function contrastPairs(model, query, distances, rankedBad) {
  const observation = id => {
    const values = model.rows[model.stateIndex.get(id)].values;
    return JSON.stringify(query.observe.map(field => values[model.fieldIndex.get(field)]));
  };
  const safe = new Map();
  for (const item of distances.values()) {
    if (item.verdict !== 'safe') continue;
    const key = observation(item.id);
    if (!safe.has(key)) safe.set(key, item.id);
  }
  const pairs = [];
  const seen = new Set();
  for (const bad of rankedBad) {
    const key = observation(bad.id);
    if (safe.has(key) && !seen.has(key)) {
      pairs.push({ safe: safe.get(key), bad: bad.id });
      seen.add(key);
    }
  }
  return pairs;
}

function matching(model, id, condition) {
  const { values } = model.rows[model.stateIndex.get(id)];
  return condition.terms.every(([field, value]) => values[model.fieldIndex.get(field)] === value);
}

function gaps(model, distances, horizon) {
  const examples = new Map();
  let starts = 0;
  for (const item of distances.values()) {
    if (item.unknown === null || item.unknown > horizon) continue;
    starts++;
    const word = route(model, distances, item.id, 'unknown');
    const edge = outcome(model, item.id, word);
    const key = JSON.stringify([edge.at, edge.action]);
    const previous = examples.get(key);
    if (!previous || word.length < previous.word.length) {
      examples.set(key, { id: item.id, word, at: edge.at, action: edge.action,
        missing: edge.missing, reason: edge.reason ?? '该边缺少足以判定的证据' });
    }
  }
  const ordered = [...examples.values()].sort((left, right) => left.word.length - right.word.length);
  return { starts, distinctTerminals: ordered.length, omitted: Math.max(0, ordered.length - maxDiagnostics),
    examples: ordered.slice(0, maxDiagnostics) };
}

export function planProbes(graph, certificate, budget, expectedQuery) {
  assert(Number.isInteger(budget) && budget >= 0 && budget <= 20, '探针预算须为 0 到 20 的整数');
  const { horizon, observe, costs } = certificate.query;
  const query = { horizon, observe, costs };
  check(graph, expectedQuery ?? query, certificate);
  const model = graphInput(graph);
  const distances = new Map(certificate.distances.map(row => [row.id, row]));
  const rankedBad = [...distances.values()].filter(row => row.verdict === 'bad')
    .sort((left, right) => right.bad - left.bad);
  const pairs = contrastPairs(model, query, distances, rankedBad);
  const probes = [];
  const selected = new Set();
  const badStarts = new Set();
  const safeStarts = new Set();
  const terminals = new Set();
  const key = (id, word) => JSON.stringify([id, word]);
  const add = (id, word, kind, reason) => {
    assert(word.length > 0 && word.length <= horizon, '探针必须为非空且在时限内');
    const edge = outcome(model, id, word);
    assert(edge?.kind === kind && edge.offset === word.length - 1, '探针包含未知边或在目标前终结');
    probes.push({ id, word, reason });
    selected.add(key(id, word));
    if (kind === 'bad') {
      badStarts.add(id);
      terminals.add(JSON.stringify([edge.at, edge.action]));
    } else safeStarts.add(id);
  };
  let paired = 0;
  for (const pair of pairs) {
    if (budget - probes.length < 2) break;
    const word = route(model, distances, pair.bad, 'bad');
    if (selected.has(key(pair.safe, word)) || selected.has(key(pair.bad, word))) continue;
    add(pair.safe, word, 'pass', '同观察安全对照，重放坏侧的最短词');
    add(pair.bad, word, 'bad', '同观察坏边对照');
    paired++;
  }
  for (const { id } of rankedBad) {
    if (probes.length >= budget) break;
    if (badStarts.has(id)) continue;
    const word = route(model, distances, id, 'bad');
    const edge = outcome(model, id, word);
    if (!terminals.has(JSON.stringify([edge.at, edge.action]))) add(id, word, 'bad', '独立终结边的最短坏词');
  }

  let covered = 0;
  for (const condition of certificate.local.conditions) {
    if ([...safeStarts].some(id => matching(model, id, condition))) { covered++; continue; }
    if (probes.length >= budget || horizon === 0) continue;
    const state = model.rows.find(({ id }) => matching(model, id, condition));
    const boundary = condition.deletions.map(({ id }) => distances.get(id)).filter(row => row.verdict === 'bad')
      .sort((left, right) => right.bad - left.bad)[0];
    const word = boundary ? route(model, distances, boundary.id, 'bad')
      : [state.edges.find(edge => edge.kind === 'pass').action];
    add(state.id, word, 'pass', boundary ? '局部许可边界，重放删除条件后的坏词' : '局部许可内的合法一步');
    covered++;
  }
  return { probes, unresolved: {
    contrasts: { total: pairs.length, untested: pairs.length - paired },
    badStarts: { total: rankedBad.length, untested: rankedBad.length - badStarts.size },
    localConditions: { total: certificate.local.conditions.length, uncovered: certificate.local.conditions.length - covered },
    unknown: gaps(model, distances, horizon),
  } };
}

import assert from 'node:assert/strict';
import { canonicalJSON } from '../transfer/challenge.mjs';

const nonblank = (value) => typeof value === 'string' && value.trim().length > 0;

function verifyHistory(data) {
  assert(Array.isArray(data), '历史界须为列表');
  const ids = new Set();
  return data.map(({ id, observation, allow, evidence }) => {
    assert(nonblank(id) && !ids.has(id), '历史 ID 必须非空且在界内唯一');
    ids.add(id);
    canonicalJSON(observation);
    assert(Array.isArray(allow) && allow.every(nonblank), '许可动作须为字符串集合');
    assert(Array.isArray(evidence) && evidence.length > 0 && evidence.every(nonblank), '历史缺少证据 ID');
    return { id, observation, allow: [...new Set(allow)].sort(), evidence };
  });
}

function common(histories) {
  if (!histories.length) return null;
  return histories.slice(1).reduce((allowed, { allow }) => allowed.filter((action) => allow.includes(action)),
    histories[0].allow);
}

function minimalConflict(histories) {
  const chosen = [...histories];
  for (let i = chosen.length - 1; i >= 0 && chosen.length > 1; i--) {
    const candidate = chosen.filter((_, j) => i !== j);
    if (common(candidate).length === 0) chosen.splice(i, 1);
  }
  return chosen;
}

function fibers(histories) {
  const groups = new Map();
  for (const row of histories) {
    const key = canonicalJSON(row.observation);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return [...groups.values()].map((rows) => {
    const allowed = common(rows);
    return { observation: rows[0].observation, histories: rows.map(({ id }) => id), common: allowed,
      ...(allowed.length ? { choose: allowed[0] } : { witness: minimalConflict(rows) }) };
  });
}

export function matchPolicy(query, { basis = 'conditional-on-submitted-histories' } = {}) {
  try {
    assert(query?.format === 'sbs.policy/1' && nonblank(query.scope), '需要政策查询格式和作用域');
    const lower = verifyHistory(query.lower);
    const upper = query.upper == null ? null : verifyHistory(query.upper);
    if (upper) {
      assert(Array.isArray(query.upperBasis) && query.upperBasis.length > 0 && query.upperBasis.every(nonblank),
        '上界缺少覆盖理由的证据 ID');
      const byId = new Map(upper.map((row) => [row.id, canonicalJSON([row.observation, row.allow])]));
      assert(lower.every((row) => byId.get(row.id) === canonicalJSON([row.observation, row.allow])),
        '见证下界未包含于同一观察、许可关系的上界');
    }

    const lowerFibers = fibers(lower);
    const upperFibers = upper ? fibers(upper) : null;
    const answer = {
      scope: query.scope, basis,
      lower: { size: lower.length, fibers: lowerFibers },
      upper: upper ? { size: upper.length, fibers: upperFibers, evidence: query.upperBasis } : null,
    };
    const counterexamples = lowerFibers.filter(({ common }) => common.length === 0);
    if (counterexamples.length > 0) return { ...answer, verdict: 'policy-impossible', counterexamples };
    if (upper?.length === 0) return { ...answer, verdict: 'no-available-history' };
    if (lower.length && upperFibers?.every(({ common }) => common.length > 0)) {
      const strategy = upperFibers.map(({ observation, choose }) => ({ observation, action: choose }));
      return { ...answer, verdict: 'policy-feasible', strategy };
    }
    const obligations = [];
    if (!lower.length) obligations.push('证明至少一条历史可达');
    if (!upperFibers) obligations.push('提供全部实际允许历史的覆盖上界');
    else if (upperFibers.some(({ common }) => common.length === 0)) {
      obligations.push('复验具有空交的上界纤维，或用更精的覆盖排除推测历史');
    }
    return { ...answer, verdict: 'unknown', obligations };
  } catch (error) {
    return { verdict: 'refused', obligations: [error.message] };
  }
}

export function coarsestPolicyPartition(data) {
  const rows = verifyHistory(data);
  if (!rows.length) return { verdict: 'no-available-history' };
  const impossible = rows.find(({ allow }) => allow.length === 0);
  if (impossible) return { verdict: 'no-feasible-partition', witness: [impossible] };
  const parent = rows.map((_, i) => i);
  const representatives = new Map();
  const find = (i) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  for (const [i, { allow }] of rows.entries()) {
    for (const action of allow) {
      if (representatives.has(action)) parent[find(i)] = find(representatives.get(action));
      else representatives.set(action, i);
    }
  }
  const groups = new Map();
  for (const [i, row] of rows.entries()) {
    const component = find(i);
    if (!groups.has(component)) groups.set(component, []);
    groups.get(component).push(row);
  }
  const components = [...groups.values()].map((members) => {
    const allowed = common(members);
    return { histories: members.map(({ id }) => id), common: allowed,
      ...(allowed.length ? {} : { conflict: minimalConflict(members) }) };
  });
  const verdict = components.some(({ common }) => common.length === 0)
    ? 'no-coarsest-feasible-partition' : 'coarsest-feasible-partition';
  return { verdict, components };
}

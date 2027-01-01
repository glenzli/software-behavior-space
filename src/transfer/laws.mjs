import assert from 'node:assert/strict';
import { analyzeProjection, canonicalJSON, checkProjectionCounterexample } from './challenge.mjs';

const theorem = (name) => `SBS.Transfer.${name}`;
const same = (a, b) => canonicalJSON(a) === canonicalJSON(b);
const nonblank = (value) => typeof value === 'string' && value.trim().length > 0;
const canObserve = (row) => row?.guard?.kind === 'witnessed'
  && ['observed', 'rejected'].includes(row.outcome?.kind);
const premise = (name, status, evidence = []) => ({ name, status, evidence });

function checkPost(post) {
  assert(post && typeof post === 'object', '缺少后置谓词');
  switch (post.op) {
    case 'eq':
    case 'neq':
      assert(Array.isArray(post.path ?? []) && (post.path ?? []).every(
        (key) => typeof key === 'string' || (Number.isInteger(key) && key >= 0),
      ), '后置谓词路径必须是字段名或非负数组下标');
      assert(Object.hasOwn(post, 'value'), '后置谓词缺少比较值');
      canonicalJSON(post.value);
      break;
    case 'all':
    case 'any':
      assert(Array.isArray(post.terms), '组合谓词缺少子谓词');
      post.terms.forEach(checkPost);
      break;
    default:
      assert.fail('无法识别的后置谓词');
  }
}

function evaluate(post, value) {
  if (post.op === 'all') return post.terms.every((term) => evaluate(term, value));
  if (post.op === 'any') return post.terms.some((term) => evaluate(term, value));
  const selected = (post.path ?? []).reduce((item, key) => {
    assert(item !== null && typeof item === 'object' && Object.hasOwn(item, key),
      '后置谓词需要证据未记录的字段');
    return item[key];
  }, value);
  const equality = same(selected, post.value);
  return post.op === 'eq' ? equality : !equality;
}

function bound(data, description, requiresEvidence) {
  assert(Array.isArray(data?.values) && Array.isArray(data?.evidence)
    && data.evidence.every(nonblank), `${description}需要结果列表和证据 ID 列表`);
  assert((!requiresEvidence && data.values.length === 0) || data.evidence.length > 0,
    `${description}缺少证据 ID`);
  data.values.forEach(canonicalJSON);
  return data;
}

function matchBounds(query) {
  const { scope, post } = query;
  checkPost(post);
  const lower = bound(query.lower, '下界', false);
  const upper = query.upper === null || query.upper === undefined ? null : bound(query.upper, '上界', true);
  if (upper) {
    const allowed = new Set(upper.values.map(canonicalJSON));
    assert(lower.values.every((value) => allowed.has(canonicalJSON(value))),
      '合法见证出现在所给上界之外');
  }
  const lowerBad = lower.values.filter((value) => !evaluate(post, value));
  const upperBad = upper?.values.filter((value) => !evaluate(post, value));
  const witnessed = lower.values.length > 0;
  const premises = [
    premise('所列见证属于真实合法结果 L ⊆ R', lower.evidence.length ? 'provided' : 'vacuous', lower.evidence),
    premise('上界覆盖真实合法结果 R ⊆ U', upper ? 'provided' : 'missing', upper?.evidence),
    premise('后置谓词可在列出的结果上求值', 'checked'),
  ];
  const obligations = [];
  const result = {
    scope, premises, obligations, basis: 'conditional-on-submitted-bounds',
    witnesses: { good: lower.values.length - lowerBad.length, bad: lowerBad.length, badValues: lowerBad },
    upper: upper ? { total: upper.values.length, bad: upperBad.length } : null,
  };
  if (upper?.values.length === 0) return { ...result, verdict: 'no-path', theorem: theorem('no_path') };
  if (witnessed && upper && upperBad.length === upper.values.length) {
    return { ...result, verdict: 'unavoidable-violation', theorem: theorem('unavoidable_violation') };
  }
  if (lowerBad.length) return { ...result, verdict: 'refuted', theorem: theorem('refuted') };
  if (witnessed && upperBad?.length === 0) {
    return { ...result, verdict: 'nonempty-guarantee', theorem: theorem('nonempty_guarantee') };
  }
  if (!witnessed) obligations.push('提交至少一条在此范围内合法的真实路径');
  if (!upper) obligations.push('提交覆盖全部合法结果且与后置谓词同域的上界');
  else if (upperBad.length) obligations.push('核验上界坏结果的具体可行性，或细化覆盖并排除它');
  return { ...result, verdict: 'unknown' };
}

function matchProjection(query, analysis, archived = false) {
  const { scope, relation } = query;
  const scopeResult = analysis.scopes.find((result) => result.scope === scope);
  assert(scopeResult, '关系 IR 缺少所查范围');
  const witness = scopeResult.counterexamples[0];
  const basis = archived ? 'verified-archive-facts' : 'conditional-on-submitted-facts';
  if (witness) {
    assert(checkProjectionCounterexample(relation, witness), '投影反例未通过独立校验');
    return {
      scope, verdict: 'reject-merge', theorem: theorem('no_deterministic_predictor'), witness, basis,
      premises: [
        premise('两个有回答的合法续行动作，位于同一作用域', 'checked', [witness.left, witness.right]),
        premise('初始观察及续行动作相同，输出不同', 'checked', [witness.relationDigest]),
      ],
      obligations: [],
    };
  }
  return {
    scope, verdict: 'unknown', basis,
    premises: [premise('同一投影与续行动作的两个不同可观察回答', 'missing')],
    obligations: ['给出分叉见证，或证明投影保留全部合法转移及其观察'],
  };
}

function refuse(query, error) {
  return { scope: nonblank(query?.scope) ? query.scope : null, verdict: 'refused', premises: [],
    obligations: [error.message] };
}

function incompatible(a, b) {
  if (!['eq', 'neq'].includes(a.op) || !['eq', 'neq'].includes(b.op)
    || !same(a.path ?? [], b.path ?? [])) return false;
  if (a.op === 'eq' && b.op === 'eq') return !same(a.value, b.value);
  return a.op !== b.op && same(a.value, b.value);
}

function matchRequirements(query) {
  const { scope, existence, clauses } = query;
  assert(Array.isArray(clauses) && clauses.length >= 2, '至少需要两条约束');
  assert(new Set(clauses.map((clause) => clause.id)).size === clauses.length
    && clauses.every((clause) => nonblank(clause.id)), '约束必须有不同的证据 ID');
  clauses.forEach(({ post }) => checkPost(post));
  assert(existence?.required === true && nonblank(existence.evidence), '缺少必须存在同一合法结果的约束证据');
  const prerequisites = premise('作用域内同一次操作必须存在满足全部后置谓词的结果',
    'provided', [existence.evidence]);
  for (const [index, left] of clauses.entries()) {
    const right = clauses.slice(index + 1).find(({ post }) => incompatible(left.post, post));
    if (right) {
      return {
        scope, verdict: 'requirement-conflict', theorem: theorem('required_conflict'),
        basis: 'conditional-on-required-existence',
        premises: [prerequisites, premise('两个后置谓词对同一个字段互斥', 'checked', [left.id, right.id])],
        obligations: [],
      };
    }
  }
  return {
    scope, verdict: 'unknown', premises: [prerequisites, premise('互斥性', 'missing')],
    obligations: ['提交可检查的互斥证明，或给出同时满足全部后置谓词的结果'],
  };
}

export function matchLaw(query) {
  try {
    assert(nonblank(query?.scope), '必须固定作用域');
    switch (query.kind) {
      case 'bounds': return matchBounds(query);
      case 'projection': return matchProjection(query, analyzeProjection(query.relation, { fieldBudget: 0 }));
      case 'requirements': return matchRequirements(query);
      default: assert.fail('未知规则类型');
    }
  } catch (error) {
    return refuse(query, error);
  }
}

export function matchRelation(relation, { post, archived = false } = {}) {
  try {
    const analysis = analyzeProjection(relation, { fieldBudget: 0 });
    if (post !== undefined) checkPost(post);
    return applyRelation(relation, analysis, post, archived);
  } catch (error) {
    return refuse(null, error);
  }
}

function applyRelation(relation, analysis, post, archived) {
  const projections = analysis.scopes.map(({ scope }) => matchProjection({ scope, relation }, analysis, archived));
  const groups = new Map();
  for (const fact of relation.facts) {
    const { scope, action, pre: { coarse } } = fact;
    const key = canonicalJSON([scope, action, coarse]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(fact);
  }
  const bounds = [...groups.values()].map((rows) => {
    const { scope, action, pre: { coarse } } = rows[0];
    const observed = rows.filter(canObserve);
    const values = observed.map(({ outcome }) => outcome);
    const unique = [...new Map(values.map((value) => [canonicalJSON(value), value])).values()];
    const query = {
      kind: 'bounds', scope,
      lower: { values, evidence: observed.map((row) => row.provenance.rowId) },
      upper: null,
      post: post ?? { op: 'any', terms: unique.map((value) => ({ op: 'eq', value })) },
    };
    return { scope, action, coarse, result: matchLaw(query) };
  });
  return {
    world: relation.world, postcondition: post ? 'supplied' : 'diagnostic-observed-answer-set',
    basis: archived ? 'verified-archive-facts' : 'conditional-on-submitted-facts',
    ...(groups.size === 0 ? { status: 'unknown-no-facts' } : {}),
    projections, bounds,
  };
}

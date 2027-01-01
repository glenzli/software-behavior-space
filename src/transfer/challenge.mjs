import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const relationFormat = 'sbs.relation/1';
const witnessFormat = 'sbs.projection-witness/1';
const refinementFormat = 'sbs.refinement-certificate/1';
const outcomeKinds = new Set(['observed', 'rejected', 'unknown', 'unsupported']);
const comparableKinds = new Set(['observed', 'rejected']);
const maximumFieldBudget = 16;

function isRecord(value) {
  if (value === null || typeof value !== 'object') return false;
  return [null, Object.prototype].includes(Object.getPrototypeOf(value));
}

export function canonicalJSON(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + [...value].map(canonicalJSON).join(',') + ']';
  assert(isRecord(value), '关系 IR 只接收 JSON 值');
  return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonicalJSON(value[key])).join(',') + '}';
}

export function jsonDigest(value) {
  return createHash('sha256').update(canonicalJSON(value)).digest('hex');
}

function same(left, right) {
  return canonicalJSON(left) === canonicalJSON(right);
}

function fixedRevisions(spec) {
  const endpoints = spec.revisions ?? ['before', 'after'].filter(role => spec[role]).map(role => ({
    role,
    repo: spec[role + 'Repo'] ?? (role === 'after' ? spec.peerRepo : undefined) ?? spec.repo,
    revision: spec[role],
  }));
  assert(Array.isArray(endpoints) && endpoints.length > 0, 'IR 需要固定源码对象');
  const roles = new Set();
  return endpoints.map(({ role, repo, revision }) => {
    assert(typeof role === 'string' && role.length > 0 && !roles.has(role), '源码对象角色必须可区分');
    assert(typeof repo === 'string' && repo.length > 0, '源码对象缺少仓库');
    assert(typeof revision === 'string' && /^[a-f0-9]{40}$/.test(revision), '源码对象必须使用完整 Git 修订号');
    roles.add(role);
    return { role, repo, revision };
  });
}

function witnessedValue(kind, item, field) {
  const result = { kind };
  if (Object.hasOwn(item, field)) result.value = item[field];
  return result;
}

export function compileRelation(spec, evidence, challenges) {
  assert(typeof spec.id === 'string' && spec.id.length > 0, '缺少实验 ID');
  assert(Array.isArray(challenges), '适配器挑战必须是数组');
  const source = { case: spec.id, revisions: fixedRevisions(spec), evidenceDigest: jsonDigest(evidence) };
  const facts = challenges.map((item, index) => {
    const kind = item.status ?? 'observed';
    const guard = { kind: comparableKinds.has(kind) ? 'witnessed' : kind };
    if (Object.hasOwn(item, 'guard')) guard.condition = item.guard;
    return {
      scope: item.scope,
      provenance: { ...source, rowId: item.id, rowNumber: index + 1, prefix: item.prefix },
      pre: { coarse: item.coarse, facets: item.facets },
      action: item.continuation,
      guard,
      outcome: witnessedValue(kind, item, 'answer'),
      post: witnessedValue(Object.hasOwn(item, 'post') ? 'observed' : 'unknown', item, 'post'),
    };
  });
  const ir = JSON.parse(canonicalJSON({ format: relationFormat, world: 'open', source, facts }));
  validateRelation(ir);
  return ir;
}

function validateRelation(ir) {
  assert.equal(ir.format, relationFormat);
  assert.equal(ir.world, 'open');
  assert(typeof ir.source.case === 'string' && ir.source.case.length > 0);
  assert.match(ir.source.evidenceDigest, /^[a-f0-9]{64}$/);
  assert(same(ir.source.revisions, fixedRevisions(ir.source)));
  assert(Array.isArray(ir.facts));
  const ids = new Set();
  for (const [index, fact] of ir.facts.entries()) {
    const { scope, provenance, pre, action, guard, outcome, post } = fact;
    assert(typeof scope === 'string' && scope.trim().length > 0);
    assert.equal(provenance.case, ir.source.case);
    assert.equal(provenance.evidenceDigest, ir.source.evidenceDigest);
    assert(same(provenance.revisions, ir.source.revisions));
    assert.equal(provenance.rowNumber, index + 1);
    assert(typeof provenance.rowId === 'string' && provenance.rowId.length > 0 && !ids.has(provenance.rowId));
    assert.equal(typeof provenance.prefix, 'string');
    ids.add(provenance.rowId);
    assert(isRecord(pre.facets) && Object.hasOwn(pre, 'coarse'));
    assert(typeof action === 'string' && action.trim().length > 0);
    assert(outcomeKinds.has(outcome.kind));
    assert.equal(guard.kind, comparableKinds.has(outcome.kind) ? 'witnessed' : outcome.kind);
    if (comparableKinds.has(outcome.kind)) assert(Object.hasOwn(outcome, 'value'));
    assert(post.kind === 'unknown' || post.kind === 'observed');
    assert.equal(Object.hasOwn(post, 'value'), post.kind === 'observed');
  }
}

function byScope(facts) {
  const scopes = new Map();
  for (const fact of facts) {
    const scope = scopes.get(fact.scope) ?? [];
    scope.push(fact);
    scopes.set(fact.scope, scope);
  }
  return scopes;
}

function differentFields(left, right) {
  return Object.keys(left).filter(key => Object.hasOwn(right, key) && !same(left[key], right[key])).sort();
}

function checkedBudget(fieldBudget) {
  assert(Number.isInteger(fieldBudget) && fieldBudget >= 0 && fieldBudget <= maximumFieldBudget,
    '字段枚举预算须为 0 至 ' + maximumFieldBudget + ' 之间的整数');
  return fieldBudget;
}

function finalizeChoices(sets) {
  sets.sort((left, right) => {
    const a = canonicalJSON(left);
    const b = canonicalJSON(right);
    return a < b ? -1 : Number(a > b);
  });
  return { status: 'minimum-on-sample', size: sets[0].length, sets };
}

function pendingCandidates(pairs, constraints, fields, budget) {
  if (pairs === 0) return { status: 'unknown', reason: 'no-comparable-pair', sets: [] };
  if (constraints.length === 0) return { status: 'sample-compatible', size: 0, sets: [[]] };
  if (constraints.some(edge => edge.length === 0)) return { status: 'insufficient', reason: 'no-known-difference', sets: [] };
  if (fields.length > budget) return { status: 'unknown', reason: 'field-budget', sets: [] };
}

function choicesBySize(pairs, constraints, fields, budget) {
  const pending = pendingCandidates(pairs, constraints, fields, budget);
  if (pending) return pending;
  for (let size = 1; size <= fields.length; size++) {
    const hits = [];
    function combinations(from, chosen) {
      if (chosen.length === size) {
        if (constraints.every(edge => edge.some(field => chosen.includes(field)))) hits.push(chosen);
        return;
      }
      for (let index = from; index <= fields.length - (size - chosen.length); index++) {
        combinations(index + 1, [...chosen, fields[index]]);
      }
    }
    combinations(0, []);
    if (hits.length > 0) return finalizeChoices(hits);
  }
  throw Error('非空候选字段集的并集应命中每条反例');
}

function candidateFields(constraints) {
  return [...new Set(constraints.flat())].sort();
}

function makeWitness(digest, left, right) {
  return {
    format: witnessFormat, relationDigest: digest, scope: left.scope,
    left: left.provenance.rowId, right: right.provenance.rowId,
    action: left.action, coarse: left.pre.coarse,
    leftOutcome: left.outcome, rightOutcome: right.outcome,
    differingFields: differentFields(left.pre.facets, right.pre.facets),
  };
}

export function analyzeProjection(ir, { fieldBudget = 12 } = {}) {
  validateRelation(ir);
  checkedBudget(fieldBudget);
  const digest = jsonDigest(ir);
  const result = { relationDigest: digest, case: ir.source.case, world: ir.world, scopes: [] };
  for (const [scope, facts] of byScope(ir.facts)) {
    const groups = new Map();
    let comparableFacts = 0;
    for (const fact of facts) {
      if (!comparableKinds.has(fact.outcome.kind)) continue;
      const key = canonicalJSON([fact.pre.coarse, fact.action]);
      const group = groups.get(key) ?? [];
      group.push(fact);
      groups.set(key, group);
      comparableFacts++;
    }
    let pairs = 0;
    let unpairedComparableFacts = 0;
    const counterexamples = [];
    for (const group of groups.values()) {
      if (group.length === 1) unpairedComparableFacts++;
      for (let i = 0; i < group.length; i++) {
        for (let j = i + 1; j < group.length; j++) {
          pairs++;
          if (!same(group[i].outcome, group[j].outcome)) counterexamples.push(makeWitness(digest, group[i], group[j]));
        }
      }
    }
    const constraints = counterexamples.map(witness => witness.differingFields);
    const fields = candidateFields(constraints);
    const candidates = {
      format: refinementFormat, relationDigest: digest, scope, fieldBudget, fields,
      ...choicesBySize(pairs, constraints, fields, fieldBudget),
    };
    let status = 'unknown';
    if (counterexamples.length > 0) status = 'refuted';
    else if (pairs > 0) status = 'sample-compatible';
    result.scopes.push({
      scope, status, facts: facts.length, comparableFacts, unavailableFacts: facts.length - comparableFacts,
      unpairedComparableFacts, pairs, differentAnswers: counterexamples.length, counterexamples, candidates,
    });
  }
  return result;
}

function checkWitness(digest, byId, witness) {
  if (witness.format !== witnessFormat || witness.relationDigest !== digest || witness.left === witness.right) return false;
  const left = byId.get(witness.left);
  const right = byId.get(witness.right);
  if (!left || !right || left.scope !== witness.scope || right.scope !== witness.scope) return false;
  if (!comparableKinds.has(left.outcome.kind) || !comparableKinds.has(right.outcome.kind)) return false;
  return left.action === witness.action && right.action === witness.action
    && same(left.pre.coarse, witness.coarse) && same(right.pre.coarse, witness.coarse)
    && same(left.outcome, witness.leftOutcome) && same(right.outcome, witness.rightOutcome)
    && !same(left.outcome, right.outcome)
    && same(differentFields(left.pre.facets, right.pre.facets), witness.differingFields);
}

export function checkProjectionCounterexample(ir, witness) {
  try {
    validateRelation(ir);
    const byId = new Map(ir.facts.map(fact => [fact.provenance.rowId, fact]));
    return checkWitness(jsonDigest(ir), byId, witness);
  } catch {
    return false;
  }
}

// Enumerate bitsets in numeric order as an independent check of the size-ordered search.
function checkMinimum(constraints, fields) {
  const masks = constraints.map(edge => edge.reduce((bits, field) => bits | (1 << fields.indexOf(field)), 0));
  let size = fields.length + 1;
  const winners = [];
  for (let subset = 1; subset < (1 << fields.length); subset++) {
    if (!masks.every(mask => (mask & subset) !== 0)) continue;
    const chosen = fields.filter((_, index) => (subset & (1 << index)) !== 0);
    if (chosen.length < size) {
      size = chosen.length;
      winners.length = 0;
    }
    if (chosen.length === size) winners.push(chosen);
  }
  return finalizeChoices(winners);
}

function checkRefinement(facts, digest, certificate) {
  if (certificate.format !== refinementFormat || certificate.relationDigest !== digest) return false;
  const budget = checkedBudget(certificate.fieldBudget);
  const comparable = facts.filter(fact => fact.scope === certificate.scope && comparableKinds.has(fact.outcome.kind));
  if (comparable.length === 0 && !facts.some(fact => fact.scope === certificate.scope)) return false;
  let pairs = 0;
  const constraints = [];
  for (const [index, left] of comparable.entries()) {
    for (const right of comparable.slice(index + 1)) {
      if (left.action !== right.action || !same(left.pre.coarse, right.pre.coarse)) continue;
      pairs++;
      if (!same(left.outcome, right.outcome)) constraints.push(differentFields(left.pre.facets, right.pre.facets));
    }
  }
  const fields = candidateFields(constraints);
  const result = pendingCandidates(pairs, constraints, fields, budget) ?? checkMinimum(constraints, fields);
  return same(certificate, {
    format: refinementFormat, relationDigest: digest, scope: certificate.scope, fieldBudget: budget, fields, ...result,
  });
}

export function checkCandidateCertificate(ir, certificate) {
  try {
    validateRelation(ir);
    return checkRefinement(ir.facts, jsonDigest(ir), certificate);
  } catch {
    return false;
  }
}

export function checkedProjection(ir, options) {
  const result = analyzeProjection(ir, options);
  const byId = new Map(ir.facts.map(fact => [fact.provenance.rowId, fact]));
  for (const scope of result.scopes) {
    assert(scope.counterexamples.every(witness => checkWitness(result.relationDigest, byId, witness)),
      '投影反例证书未通过');
    assert(checkRefinement(ir.facts, result.relationDigest, scope.candidates), '最小解释证书未通过');
  }
  return result;
}

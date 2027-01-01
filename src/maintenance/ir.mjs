import assert from 'node:assert/strict';
import { jsonDigest } from '../transfer/challenge.mjs';

const atomBudget = 12;
const expressionDepth = 256;
const digest = /^[a-f0-9]{64}$/;
const nonblank = (value) => typeof value === 'string' && value.trim().length > 0;
const record = (value) => value && [Object.prototype, null].includes(Object.getPrototypeOf(value));

function relativeFile(file) {
  return nonblank(file) && !file.includes('\\') && !/^[A-Za-z]:/.test(file)
    && file.split('/').every((part) => part && part !== '.' && part !== '..');
}

function inspect(expression, level = 1, result = { depth: 0, facts: new Map(), atoms: new Set() }) {
  assert(level <= expressionDepth, '表达式嵌套超出解释器预算');
  result.depth = Math.max(result.depth, level);
  if (expression === null || typeof expression === 'boolean') return result;
  if (typeof expression === 'string') {
    assert(expression.length > 1 && ['$','@'].includes(expression[0]), '必须引用命名事实或已声明原子');
    const name = expression.slice(1);
    if (expression[0] === '$') result.atoms.add(name);
    else result.facts.set(name, Math.max(result.facts.get(name) ?? 0, level));
    return result;
  }
  assert(Array.isArray(expression), '未知的维护表达式');
  const [op, ...operands] = expression;
  assert(['not', 'and', 'or'].includes(op) && (op !== 'not' || operands.length === 1), '未知运算或 not 元数错误');
  for (const operand of operands) inspect(operand, level + 1, result);
  return result;
}

export function prepareModel(raw) {
  assert(record(raw) && nonblank(raw.id), '缺少模型 ID');
  const { id, revision, kind } = raw;
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, '需要 40 位固定版本');
  assert(['real', 'control'].includes(kind), '模型须标明真实版本或受控分支');
  assert(record(raw.files) && record(raw.facts) && Array.isArray(raw.claims), '模型缺少文件、事实或查询');
  const fileList = Object.entries(raw.files).sort(([left], [right]) => left.localeCompare(right));
  for (const [file, hash] of fileList) {
    assert(relativeFile(file) && typeof hash === 'string' && digest.test(hash), '源文件须有相对路径和 SHA-256');
  }
  const files = new Map(fileList);
  const facts = new Map();
  for (const [name, fact] of Object.entries(raw.facts)) {
    assert(nonblank(name) && record(fact) && files.has(fact.file)
      && Number.isSafeInteger(fact.line) && fact.line > 0, '命名事实缺少有效来源');
    const { expr, file, line } = fact;
    const shape = inspect(expr);
    facts.set(name, { expr, file, line, shape, fingerprint: jsonDigest(expr), fileSha256: files.get(file) });
  }

  const inProgress = new Set();
  function staticFact(name) {
    const fact = facts.get(name);
    assert(fact, '缺少命名事实 @' + name);
    assert(!inProgress.has(name), '命名事实形成循环 @' + name);
    if (fact.closure) return fact.closure;
    assert(inProgress.size < expressionDepth, '事实展开深度超出解释器预算');
    inProgress.add(name);
    const result = { depth: fact.shape.depth, facts: new Set([name]), atoms: new Set(fact.shape.atoms) };
    extend(result, fact.shape);
    inProgress.delete(name);
    fact.closure = result;
    return result;
  }

  function extend(result, shape) {
    for (const [name, level] of shape.facts) {
      const child = staticFact(name);
      result.depth = Math.max(result.depth, level + child.depth);
      assert(result.depth <= expressionDepth, '事实与表达式的总展开深度超出解释器预算');
      for (const fact of child.facts) result.facts.add(fact);
      for (const atom of child.atoms) result.atoms.add(atom);
    }
  }

  for (const name of facts.keys()) staticFact(name);
  const ids = new Set();
  const claims = raw.claims.map((claim) => {
    assert(record(claim) && nonblank(claim.id) && !ids.has(claim.id), '模型查询 ID 缺失或重复');
    ids.add(claim.id);
    const { id: claimId, atoms, when, ensure } = claim;
    const contract = Object.hasOwn(claim, 'contract') ? { contract: claim.contract } : {};
    assert(Array.isArray(atoms) && atoms.every(nonblank) && atoms.length <= atomBudget
      && new Set(atoms).size === atoms.length, '须声明至多 12 个互异的布尔原子');
    const dependencies = { depth: 0, facts: new Set(), atoms: new Set() };
    for (const shape of [inspect(when), inspect(ensure)]) {
      for (const atom of shape.atoms) dependencies.atoms.add(atom);
      extend(dependencies, shape);
    }
    assert([...dependencies.atoms].every((atom) => atoms.includes(atom)), '查询引用未声明的布尔原子');
    const usedFacts = [...dependencies.facts].sort();
    const sourceFiles = [...new Set(usedFacts.map((name) => facts.get(name).file))].sort();
    return {
      id: claimId, atoms, when, ensure, ...contract,
      signature: jsonDigest({ id: claimId, atoms, when, ensure, ...contract }),
      staticFacts: usedFacts.map((name) => [name, facts.get(name).fingerprint]),
      staticFiles: sourceFiles.map((file) => [file, files.get(file)]),
    };
  });
  const normalized = {
    id, revision, kind, files: Object.fromEntries(files),
    facts: Object.fromEntries([...facts].map(([name, { expr, file, line }]) => [name, { expr, file, line }])),
    claims: claims.map(({ signature, staticFacts, staticFiles, ...claim }) => claim),
  };
  return { id, revision, kind, files, facts, claims, digest: jsonDigest(normalized) };
}

export function* cells(program, selectedClaim) {
  for (const claim of selectedClaim ? [selectedClaim] : program.claims) {
    for (let mask = 0; mask < 2 ** claim.atoms.length; mask++) {
      const inputs = Object.fromEntries(claim.atoms.map((name, index) => [name, Boolean(mask & (1 << index))]));
      yield { key: JSON.stringify([claim.id, Object.entries(inputs).sort()]), claim, inputs };
    }
  }
}

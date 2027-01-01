import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { prepareContract } from '../../../src/compile/constraints.mjs';
import { normalizeIR, record } from '../../../src/compile/ir.mjs';
import { checkNativeTrace, evaluateObligation } from '../../../src/compile/obligations.mjs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { publishedPlan } from '../../compile/projection/archives.mjs';
import { same, safeRelative, verifyDirectory, verifySeal } from '../../compile/verify.mjs';
import { frozenGrid } from './grid.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const directory = fileURLToPath(new URL('../../compile/evidence/', import.meta.url));
const publishedRun = '720e960405644ed4f3b19af1fbf25464d714bf864e22066f521a0a1620fbf9e1';
const publishedAudit = '0ee40eaac4e14df7af2da842d9e892edf6eda2ea35a53cfb2ceaac0a2b5c56e9';
const action = 'check';
let verified;

function loadArchives() {
  if (verified) return verified;
  const files = verifyDirectory(directory, publishedPlan);
  assert(files.run && files.audit, '第十五期封存缺少原件轮次');
  verifySeal(files.run, 'run', publishedRun);
  verifySeal(files.audit, 'audit', publishedAudit);
  for (const [file, hash] of Object.entries(files.freeze.program)) {
    const bytes = readFileSync(join(root, safeRelative(file, '已封存前端和解释器')));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, '第十五期工具字节与封存不同 ' + file);
  }
  verified = files;
  return verified;
}

export function selection(request) {
  record(request, ['case', 'revision', 'contract', 'horizon'], '单次合同查询');
  assert(!Object.hasOwn(request, 'horizon') || request.horizon === 1,
    '完整合同轨迹只允许一次检查，horizon 必须为 1');
  assert(typeof request.case === 'string', '查询缺少冻结用例');
  const { freeze, plan, run, audit } = loadArchives();
  const at = plan.cases.findIndex(item => item.id === request.case);
  assert(at >= 0, '用例不在第十五期固定计划中');
  const item = plan.cases[at];
  const index = Object.hasOwn(request, 'revision') ? item.revisions.findIndex(row => row.revision === request.revision)
    : item.revisions.length - 1;
  assert(index >= 0, '指定修订不在该用例的固定计划中');
  const revision = item.revisions[index];
  const first = run.cases[at].revisions[index];
  const cold = audit.replay.cases[at].revisions[index];
  const source = {
    cohort: 'sbs.compile/15', case: item.id, revision: revision.revision, repo: item.repo,
    frontend: item.frontend, file: item.file, entry: item.entry, scope: 'single-complete-contract-trace', horizon: 1,
    seals: { freeze: freeze.seal, plan: plan.seal, run: run.seal, audit: audit.seal },
    sources: structuredClone(revision.extraction.sources ?? []),
    absentSources: [...(revision.extraction.absentSources ?? [])],
    irDigest: revision.extraction.ok ? jsonDigest(normalizeIR(revision.extraction.ir)) : null,
    archivedVerdict: revision.model.verdict, archivedContractHash: item.contractSha256,
  };
  return { item, revision, first, cold, source, environment: freeze.environment };
}

function stepsAreFixed(original, candidate) {
  return same(Object.fromEntries(original.params), Object.fromEntries(candidate.params))
    && same(Object.fromEntries(original.state), Object.fromEntries(candidate.state))
    && same(original.steps, candidate.steps);
}

function pointObservations(entry, grid) {
  const points = new Map();
  for (const [index, row] of entry.revision.nativePlan.entries()) {
    const first = entry.first.rows[index], cold = entry.cold.rows[index];
    const complete = [first, cold].filter(record => record.status === 'observed');
    const different = complete.some(record => record.agreement === 'differs')
      || complete.length === 2 && !same(first.frames, cold.frames);
    const status = different ? 'different' : ['unobserved', 'single', 'paired'][complete.length];
    const id = grid.locate(row.input);
    if (!points.has(id)) points.set(id, []);
    points.get(id).push({ sample: row.id, input: row.input, status, first, cold });
  }
  return points;
}

function observationView(packet, contract, ir) {
  const { sample, input, status, first, cold } = packet;
  const recorded = cold.status === 'observed' ? cold : first;
  return {
    sample, input, status, first: first.status, cold: cold.status,
    ...(recorded.status === 'observed'
      ? { frames: recorded.frames, verdict: checkNativeTrace(contract, ir, input, recorded.frames) }
      : { reason: recorded.reason }),
    ...(status === 'different' && { competingFrames: { first: first.frames, cold: cold.frames } }),
  };
}

function classify(verdict, steps, points) {
  if (points.some(row => row.status === 'different')) {
    return { kind: 'unknown', reason: '原件与封存预测或独立冷轮不一致', status: 'native-disagreement' };
  }
  if (verdict.specification.kind === 'conflict') {
    return { kind: 'bad', reason: '合同后件无共同可满足结果', status: 'contract-conflict' };
  }
  const { model } = verdict;
  if (model.trace?.length !== steps || model.kind === 'unknown') {
    return { kind: 'unknown', reason: model.reason ?? '合同在该格未定或轨迹不完整', status: 'model-inconclusive' };
  }
  if (model.kind === 'refuted') {
    return { kind: 'bad', reason: '模型中至少一条合同义务违反', status: 'model-counterexample' };
  }
  assert.equal(model.kind, 'holds');
  return { kind: 'pass', status: 'model-holds' };
}

function decline(source, status, reason, proof = null) {
  return { graph: null, source, status, reason, proof };
}

export function compileSelection(request, entry = selection(request)) {
  const { item, revision, source } = entry;
  if (!revision.extraction.ok) {
    return decline(source, 'unsupported', revision.extraction.reason);
  }
  const ir = revision.extraction.ir;
  const oldProof = revision.model.proof;
  if (ir.effects.length || revision.extraction.analysis?.closed === false) {
    return decline(source, 'unknown-effects', '原件存在未说明的外部效果');
  }
  if (!oldProof || oldProof.omittedInputs !== '0' || oldProof.counts.domainUnknown !== '0') {
    return decline(source, 'unknown-domain', '封存数据不足以恢复完整已声明初域');
  }
  const baseline = prepareContract(item.contract, ir);
  const raw = Object.hasOwn(request, 'contract') ? request.contract : item.contract;
  const contract = prepareContract(raw, ir);
  assert(stepsAreFixed(baseline, contract), '替换合同须沿用封存的初始字段与实际动作轨迹');
  const contractHash = jsonDigest(contract.canonical);
  const sameContract = contractHash === jsonDigest(baseline.canonical);
  const domain = { ...source, contractHash };
  const grid = frozenGrid(baseline, oldProof);
  assert.equal(grid.gridSize, revision.model.work.cells, '原计划没有检查重建网格的每个胞元');
  const points = pointObservations(entry, grid);
  const cells = [];
  const states = [];
  const counts = { outside: 0, domainUnknown: 0, outsideArchive: 0, pass: 0, bad: 0, unknown: 0,
    contractConflicts: 0, modelInconclusive: 0, nativeDisagreement: 0 };
  const observations = { paired: 0, single: 0, unobserved: 0, different: 0, unsampledCells: 0 };
  let archivedAdmitted = 0n;
  let weight = 0n;
  let firstDomainIssue = null;
  let index = 0;
  for (const { bindings, fields, cardinality } of grid.cells()) {
    const id = 'cell_' + (++index);
    const archived = evaluateObligation(baseline, bindings);
    const evaluated = sameContract ? archived : evaluateObligation(contract, bindings);
    if (archived.domain === 'inside') archivedAdmitted += cardinality;
    if (evaluated.domain === 'outside') {
      counts.outside++;
      continue;
    }
    assert.notEqual(archived.domain, 'unknown', '重建的封存初域有未定胞元');
    if (evaluated.domain === 'unknown' || archived.domain !== 'inside') {
      if (evaluated.domain === 'unknown') counts.domainUnknown++;
      else counts.outsideArchive++;
      firstDomainIssue ??= { id, fields, reason: evaluated.reason ?? '此胞元不在原计划的合格初域内' };
      continue;
    }
    const probes = points.get(id) ?? [];
    const classified = classify(evaluated, contract.steps.length, probes);
    counts[classified.kind]++;
    if (classified.status === 'contract-conflict') counts.contractConflicts++;
    if (classified.status === 'model-inconclusive') counts.modelInconclusive++;
    if (classified.status === 'native-disagreement') counts.nativeDisagreement++;
    if (probes.length === 0) observations.unsampledCells++;
    for (const probe of probes) observations[probe.status]++;
    const { kind, reason, status } = classified;
    states.push({ id, fields, edges: [{ action, kind, ...(kind === 'pass' ? { to: id } : { reason }) }] });
    cells.push({
      id, cardinality: cardinality.toString(), status, obligations: evaluated.model.obligations ?? [],
      ...(status === 'contract-conflict' && { specification: evaluated.specification }),
      ...(evaluated.model.trace && { modeledTrace: evaluated.model.trace }),
      points: probes.map(probe => observationView(probe, raw, ir)),
    });
    weight += cardinality;
  }
  assert.equal(index, grid.gridSize, '封存网格重建不完整');
  assert.equal(archivedAdmitted.toString(), oldProof.counts.admitted, '合格原域与封存计数不同');
  const proof = {
    method: oldProof.method, fields: grid.fields, gridCells: grid.gridSize, admittedInputs: weight.toString(),
    counts, pointObservations: observations,
    requirements: { ensures: contract.ensures, invariants: contract.invariants, steps: contract.steps.map(step => step.id) },
    interpretation: '模型的一个检查步代表整条合同轨迹；自环只编码一步通过。区间标签为固定闭区间，原件点仅佐证该点。',
  };
  if (firstDomainIssue) return decline(domain, 'unknown-domain', '固定网格上无法覆盖整个替换合同初域',
    { ...proof, firstDomainIssue });
  if (states.length === 0) return decline(domain, 'empty-precondition', '没有合格初态', proof);
  const identity = jsonDigest({ format: 'sbs.region-compiled/1', source: domain, states });
  const status = counts.contractConflicts ? 'contract-conflict-present' : counts.unknown ? 'unknown-present' : 'graph';
  return structuredClone({ graph: { identity, states, actions: [action] }, source: domain, status, proof, cells });
}

export async function compiled(request) {
  return compileSelection(request);
}

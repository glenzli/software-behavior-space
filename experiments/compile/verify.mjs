import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { canonicalJSON, jsonDigest } from '../../src/transfer/challenge.mjs';
import { parseContract, prepareContract } from '../../src/compile/constraints.mjs';
import { analyzeRevision, canReuseExtraction, compareStatic } from '../../src/compile/incremental.mjs';
import { checkNativeTrace, nativeStepInput } from '../../src/compile/obligations.mjs';
import { accepts, prepareIR, record, scalarType } from '../../src/compile/ir.mjs';

export const hashes = /^[a-f0-9]{64}$/;
export const revisions = /^[a-f0-9]{40}$/;
export const semantic = 'sbs.compile-prefix-interval/1';

export function portable(value) {
  const safe = canonicalJSON(value);
  assert(!/(?:file:\/\/|\/(?:Users\/[^/\s]+\/|home\/[^/\s]+\/|private\/(?:var|tmp)\/|tmp\/[\S]+)|\b(?:sk-[A-Za-z0-9_-]{24,}|gh[pousr]_[A-Za-z0-9]{25,}|AKIA[A-Z0-9]{16})\b|-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----)/.test(safe),
    '证据包含宿主私有路径或凭据形状');
  return value;
}

export function seal(kind, fields) {
  const artifact = { format: 'sbs.compile.' + kind + '/1', ...fields };
  return portable({ ...artifact, seal: jsonDigest(artifact) });
}

export function verifySeal(value, phase, expected) {
  const { seal: digest, ...artifact } = value;
  assert.equal(artifact.format, 'sbs.compile.' + phase + '/1');
  assert.equal(digest, jsonDigest(artifact), '封存摘要不符');
  if (expected !== undefined) assert.equal(digest, expected, '独立公布的封存摘要不符');
  portable(value);
}

export function safeRelative(name, label) {
  assert(typeof name === 'string' && name.length > 0 && !name.includes('\\') && !name.includes('\0')
    && !/^[A-Za-z]:/.test(name) && name.split('/').every(part => part && part !== '..' && part !== '.'),
  label + '必须为仓内相对路径');
  return name;
}

export function checkExtraction(extraction, file) {
  assert(typeof extraction.ok === 'boolean', '提取状态缺失');
  if (!extraction.ok) {
    assert(typeof extraction.reason === 'string' && extraction.reason.length > 0, '拒绝缺少理由');
  } else {
    prepareIR(extraction.ir);
    assert(Array.isArray(extraction.sources) && extraction.sources.some(source => source.file === file), '缺少主入口来源');
  }
  const positions = new Set();
  const blobs = new Map();
  for (const source of extraction.sources ?? []) {
    safeRelative(source.file, '源码来源');
    assert(hashes.test(source.sha256) && /^[a-f0-9]{40,64}$/.test(source.blob)
      && Number.isSafeInteger(source.line) && source.line > 0, '源码锚点无效');
    const binding = source.file + ':' + source.line;
    assert(!positions.has(binding), '位置重复');
    positions.add(binding);
    const identity = source.sha256 + ':' + source.blob;
    if (blobs.has(source.file)) assert.equal(identity, blobs.get(source.file), '同文件的来源内容不一致');
    blobs.set(source.file, identity);
  }
  const absent = extraction.absentSources ?? [];
  assert(Array.isArray(absent) && new Set(absent).size === absent.length, '缺席来源须为唯一列表');
  for (const name of absent) {
    safeRelative(name, '缺席来源');
    assert(!blobs.has(name), '同一来源不可同时存在和缺席');
  }
}

export const same = (a, b) => canonicalJSON(a) === canonicalJSON(b);

export function normalizeNative(ir, value) {
  const program = prepareIR(ir);
  if (!program.state.size) {
    assert.equal(scalarType(value), program.result, '原件标量返回超出类型');
    return { result: value };
  }
  record(value, ['result', 'state'], '原件返回');
  assert.equal(scalarType(value.result), program.result, '原件返回超出类型');
  record(value.state, [...program.state.keys()], '原件后态');
  for (const [name, field] of program.state) {
    assert(Object.hasOwn(value.state, name) && accepts(field, value.state[name]), '原件后态超出域 ' + name);
  }
  return { result: value.result, state: value.state };
}

export function usesInput(ir, input) {
  const program = prepareIR(ir);
  const fields = new Map([...program.params, ...program.state]);
  return Object.keys(input).length === fields.size && [...fields].every(([name, field]) =>
    Object.hasOwn(input, name) && accepts(field, input[name]));
}

export function verifyFrozen(freeze) {
  verifySeal(freeze, 'freeze');
  assert.equal(freeze.semantic, semantic);
  const { cases, budget } = freeze.config;
  assert(Number.isSafeInteger(budget.cells) && budget.cells >= 1 && budget.cells <= 65536
    && Number.isSafeInteger(budget.native) && budget.native >= 0 && budget.native <= 4096, '封存预算无效');
  assert(Array.isArray(cases) && cases.length > 0, '封存用例缺失');
  const ids = new Set();
  for (const { id, frontend, repo, file, entry, contract, contractPath, contractSha256, revisions: ordered } of cases) {
    assert(/^[a-z][a-z0-9_]*$/.test(id) && !ids.has(id), '用例名称无效或重复');
    ids.add(id);
    assert(['ts', 'python', 'rust', 'cpp'].includes(frontend) && /^[a-z][a-z0-9-]*$/.test(repo), '前端或仓库无效');
    safeRelative(file, '源码');
    safeRelative(contractPath, '合同');
    assert(/^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*$/.test(entry), '入口名称不合法');
    assert(hashes.test(contractSha256), '合同摘要无效');
    if (Object.hasOwn(contract, 'result')) prepareContract(contract);
    assert(Array.isArray(ordered) && ordered.length > 0
      && new Set(ordered).size === ordered.length && ordered.every(revision => revisions.test(revision)), '修订顺序无效');
  }
}

function checkBindings(extraction, bindings) {
  record(bindings, null, '查验的来源');
  for (const { file, sha256, blob, line } of extraction.sources ?? []) {
    assert.equal(bindings[file]?.status, 'present', '来源未经固定 Git 对象查验');
    assert.equal(bindings[file].sha256, sha256, '来源 SHA 不符');
    assert.equal(bindings[file].blob, blob, '来源 blob 不符');
    assert(Number.isSafeInteger(bindings[file].lines) && line <= bindings[file].lines, '源码锚点越出文件');
  }
  for (const file of extraction.absentSources ?? []) {
    assert.equal(bindings[file]?.status, 'absent', '缺席来源未经查验');
  }
}

export function verifyPlan(freeze, plan, expected) {
  verifyFrozen(freeze);
  verifySeal(plan, 'plan', expected);
  assert.equal(plan.freeze, freeze.seal, '计划的输入封存不符');
  assert.equal(plan.cases.length, freeze.config.cases.length, '冻结用例分母不符');
  for (const [index, item] of plan.cases.entries()) {
    const { revisions: memo, ...metadata } = item;
    const { revisions: ordered, ...frozen } = freeze.config.cases[index];
    assert.deepEqual(metadata, frozen, '冻结用例输入不符');
    assert.deepEqual(memo.map(row => row.revision), ordered, '冻结修订分母不符');
    let previous = null;
    for (const row of memo) {
      checkExtraction(row.extraction, item.file);
      checkBindings(row.extraction, row.sourceBindings);
      const proposedReuse = canReuseExtraction(previous?.extraction, row.sourceBindings);
      assert(['parsed', 'reused', 'unavailable'].includes(row.sourceAction), '未知的来源操作');
      if (row.sourceAction === 'reused') {
        assert(proposedReuse, '重用未验证完整来源条件');
        assert.deepEqual(row.extraction, previous.extraction, '同源码重用的提取结果变化');
      }
      const fresh = analyzeRevision(item.contract, row.extraction, freeze.config.budget);
      assert.equal(row.key, fresh.key, '义务键不符');
      assert.deepEqual(row.model, fresh.model, '独立义务重算不符');
      assert.deepEqual(row.nativePlan, fresh.model.nativePlan, '样本计划不符');
      assert.equal(row.modelAction, fresh.key === null ? 'unavailable'
        : previous?.key === fresh.key ? 'reused' : 'computed', '义务重用条件不符');
      previous = row;
    }
  }
}

export function verifiedObservation(item, revision, sample, frames) {
  return {
    verdict: checkNativeTrace(item.contract, revision.extraction.ir, sample.input, frames),
    agreement: same(frames, sample.model.trace) ? 'agrees' : 'differs',
  };
}

function checkRows(item, revision, actual) {
  assert.equal(actual.revision, revision.revision, '原件修订不符');
  assert.equal(actual.rows.length, revision.nativePlan.length, '原件样本分母不符');
  let completed = 0;
  for (const [index, sample] of revision.nativePlan.entries()) {
    const observed = actual.rows[index];
    assert.equal(observed.id, sample.id, '原件样本顺序或身份不符');
    assert.deepEqual(observed.input, sample.input, '原件样本重绑定不符');
    const frames = [];
    const ir = revision.extraction.ir;
    assert(Array.isArray(observed.frames) && observed.frames.length <= sample.calls, '原件步骤预算无效');
    for (const frame of observed.frames) {
      const step = nativeStepInput(item.contract, ir, sample.input, frames);
      assert.equal(frame.id, step.id);
      assert.deepEqual(frame.input, step.input, '原件步骤须接前次真实后态');
      assert(usesInput(ir, frame.input), '原件前态或参数超出域');
      const { id, input, ...output } = frame;
      normalizeNative(ir, Object.hasOwn(output, 'state') ? output : output.result);
      assert.deepEqual(Object.keys(output).sort(), prepareIR(ir).state.size ? ['result', 'state'] : ['result']);
      frames.push(frame);
    }
    completed += frames.length;
    assert.equal(observed.status, frames.length === sample.calls ? 'observed' : 'unknown');
    if (observed.status === 'observed') {
      const { verdict, agreement } = verifiedObservation(item, revision, sample, frames);
      assert.deepEqual(observed.verdict, verdict, '原件判定不符');
      assert.equal(observed.agreement, agreement, '原件与模型对照不符');
      assert(!Object.hasOwn(observed, 'reason'), '完整原件记录含拒答原因');
    } else {
      assert(typeof observed.reason === 'string' && observed.reason.length > 0, '缺少原件未知原因');
      assert(!Object.hasOwn(observed, 'verdict') && !Object.hasOwn(observed, 'agreement'), '未完成原件被判作已观测');
    }
  }
  assert(Number.isSafeInteger(actual.requests) && actual.requests >= completed
    && actual.requests <= revision.nativePlan.reduce((sum, row) => sum + row.calls, 0), '原件调用计费越界');
}

export function verifyRun(plan, run) {
  verifySeal(run, 'run');
  assert.equal(run.plan, plan.seal, '原件未绑定冻结计划');
  assert.equal(run.cases.length, plan.cases.length, '原件用例分母不符');
  for (const [index, actual] of run.cases.entries()) {
    const item = plan.cases[index];
    assert.equal(actual.id, item.id);
    assert.equal(actual.revisions.length, item.revisions.length, '原件修订分母不符');
    for (const [version, revision] of actual.revisions.entries()) checkRows(item, item.revisions[version], revision);
  }
}

export function compareRounds(first, second) {
  const counts = { agreed: 0, differed: 0, unverified: 0 };
  const differences = [];
  for (const [index, a] of first.entries()) {
    for (const [version, start] of a.revisions.entries()) {
      const end = second[index].revisions[version];
      for (const [row, left] of start.rows.entries()) {
        const right = end.rows[row];
        if (left.status !== 'observed' || right.status !== 'observed') counts.unverified++;
        else if (same(left.frames, right.frames)) counts.agreed++;
        else {
          counts.differed++;
          differences.push({ case: a.id, revision: start.revision, input: left.input, first: left.frames, second: right.frames });
        }
      }
    }
  }
  return { counts, differences };
}

export function verifyAudit(plan, run, audit) {
  verifySeal(audit, 'audit');
  assert.equal(audit.plan, plan.seal);
  assert.equal(audit.run, run.seal);
  assert.equal(audit.cold.length, plan.cases.length, '冷抽用例分母不符');
  for (const [index, item] of audit.cold.entries()) {
    const warm = plan.cases[index];
    assert.equal(item.id, warm.id);
    assert.equal(item.revisions.length, warm.revisions.length, '冷抽修订分母不符');
    for (const [version, cold] of item.revisions.entries()) {
      assert.notEqual(cold.sourceAction, 'reused', '冷抽不可走来源缓存');
      assert.notEqual(cold.modelAction, 'reused', '冷算不可沿用旧义务');
      checkExtraction(cold.extraction, warm.file);
      checkBindings(cold.extraction, cold.sourceBindings);
      compareStatic(warm.revisions[version], cold);
    }
  }
  verifyRun(plan, audit.replay);
  assert.deepEqual(audit.comparison, compareRounds(run.cases, audit.replay.cases), '两轮原件对照不符');
}

export function readArtifact(directory, phase) {
  return parseContract(readFileSync(path.join(directory, phase + '.json'), 'utf8'), 32_000_000);
}

export function verifyDirectory(directory, expected) {
  const freeze = readArtifact(directory, 'freeze');
  const plan = readArtifact(directory, 'plan');
  verifyPlan(freeze, plan, expected);
  function optional(phase) {
    try { return readArtifact(directory, phase); }
    catch (error) { if (error.code === 'ENOENT') return undefined; throw error; }
  }
  const run = optional('run');
  const audit = optional('audit');
  if (run) verifyRun(plan, run);
  if (audit) {
    assert(run, '审计缺首轮原件归档');
    verifyAudit(plan, run, audit);
  }
  return { freeze, plan, run, audit };
}

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { release } from 'node:os';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { checkContract, checkPairs, checkRows, checkSeal, runnableCases, sealArtifact } from '../../src/prospective/plan.mjs';
import { checkPortable, makePlan, makeRun, makeAudit, snapshot, verifyBundle, verifyPlan } from '../../src/prospective/records.mjs';
import { codeIdentity, loadAdapter, project } from './registry.mjs';

export const roots = join(project, 'runs', 'prospective', 'core');
export const archiveDirectory = join(project, 'experiments', 'prospective', 'evidence');
export const supplementDirectory = join(project, 'experiments', 'prospective', 'supplement');
const cohort = new URL('./cohort.json', import.meta.url);
const names = { freeze: 'freeze.json', plan: 'plan.json', run: 'run.json', audit: 'audit.json' };
export const defaultContract = {
  id: 'same-return-and-effects/v1', observations: ['return', 'effects'], maxSubjects: 40, maxInputs: 12, controls: true,
};
const elapsed = (start) => Number(process.hrtime.bigint() - start);
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function environment() {
  return { platform: process.platform, architecture: process.arch, release: release(),
    node: process.versions.node, v8: process.versions.v8 };
}

async function resourceState() {
  if (process.platform !== 'darwin') return { sample: 'unavailable-on-this-platform' };
  try {
    const content = execFileSync('vm_stat', [], { encoding: 'utf8', timeout: 5_000 });
    return Object.fromEntries(['Pageouts', 'Swapouts'].map((label) => {
      const count = content.match(new RegExp('^' + label + ':\\s+(\\d+)\\.', 'm'))?.[1];
      return [label.toLowerCase(), count ? Number(count) : null];
    }));
  } catch {
    return { sample: 'unavailable' };
  }
}

async function save(directory, stage, artifact) {
  const file = join(directory, names[stage]);
  await writeFile(file, JSON.stringify(artifact, null, 2) + '\n', { flag: 'wx' });
  return relative(project, file);
}

export function readConfig(options = {}) {
  const { repo, base, target, adapter, scope, budget = 512, contract } = options;
  if (repo || base || target || adapter || scope || contract) {
    assert(repo && base && target && adapter && scope, '自定义需要 --repo、--base、--target、--adapter、--scope');
    return {
      budget, selectedBy: 'user-single-pair',
      contract: contract ? json(contract) : defaultContract,
      pairs: [{ id: repo, adapter, repo, base, target, scope }],
    };
  }
  const bytes = readFileSync(cohort);
  const config = JSON.parse(bytes);
  return { ...config, budget, cohortSha256: sha256(bytes), selectedBy: 'registered-cohort' };
}

export async function freeze(options) {
  const config = readConfig(options);
  checkPairs(config.pairs);
  checkContract(config.contract);
  assert(Number.isSafeInteger(config.budget) && config.budget >= 0, '冻结预算须为非负调用数');
  const identity = await codeIdentity(config);
  const artifact = sealArtifact('freeze', { config, identity, environment: environment(), resources: await resourceState() });
  checkPortable(artifact);
  await mkdir(roots, { recursive: true });
  const directory = await mkdtemp(join(roots, 'freeze-'));
  return { stage: 'freeze', seal: artifact.seal, seed: await save(directory, 'freeze', artifact),
    interpreter: identity.interpreter, protocol: identity.protocol, cohort: config.cohortSha256 ?? null,
    noRepositoryRead: true };
}

async function checkFrozen(frozen) {
  checkSeal(frozen, 'freeze');
  const { config } = frozen;
  checkPairs(config.pairs);
  checkContract(config.contract);
  assert.deepEqual(frozen.environment, environment(), '运行环境与预注册不同');
  const current = await codeIdentity(config);
  assert.deepEqual(frozen.identity, current, '适配器、求值器或协议在冻结后变化');
  if (config.selectedBy === 'registered-cohort') {
    assert.equal(sha256(await readFile(cohort)), config.cohortSha256, '正式案例清单在冻结后变化');
  }
}

function repoDirectory(pair) {
  return resolve(process.env.SBS_REPO_ROOT ?? dirname(project), pair.repo);
}

function sourceRevisions(repo, pair, work) {
  const env = { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1',
    GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' };
  const git = (...args) => execFileSync('git', ['--no-replace-objects', '-C', repo, ...args], {
    cwd: work, encoding: 'utf8', timeout: 10_000, maxBuffer: 1_048_576,
    env,
  }).trim();
  const base = git('rev-parse', '--verify', pair.base + '^{commit}');
  const target = git('rev-parse', '--verify', pair.target + '^{commit}');
  assert.equal(base, pair.base);
  assert.equal(target, pair.target);
  git('merge-base', '--is-ancestor', base, target);
  return { baseTree: git('rev-parse', base + '^{tree}'), targetTree: git('rev-parse', target + '^{tree}') };
}

async function prepare(pair, parent, contract) {
  const work = await mkdtemp(join(parent, pair.id + '-prepare-'));
  const repo = repoDirectory(pair);
  const start = process.hrtime.bigint();
  const revisions = sourceRevisions(repo, pair, work);
  const gitVerificationNs = elapsed(start);
  const adapter = await loadAdapter(pair.adapter);
  const extracting = process.hrtime.bigint();
  const prepared = await adapter.prepare({ repo, base: pair.base, target: pair.target, scope: pair.scope, work, contract });
  const extractNs = elapsed(extracting);
  const binding = process.hrtime.bigint();
  const view = snapshot(prepared, contract);
  const sealingNs = elapsed(binding);
  assert(typeof prepared.run === 'function', pair.id + ' 缺少独立执行入口');
  const extraction = { timerNs: extractNs, gitVerificationNs, sealingNs,
    timing: checkPortable(prepared.timing ?? null) };
  return { pair, run: prepared.run, static: view, revisions, extraction };
}

async function runBatch(prepared, side, ids, parent) {
  if (!ids.length) return { timerNs: 0, result: { rows: [], timing: { originalCalls: 0 } } };
  const work = await mkdtemp(join(parent, prepared.pair.id + '-' + side + '-'));
  const start = process.hrtime.bigint();
  let result;
  try {
    result = await prepared.run({ side, ids: [...ids], work });
  } catch {
    result = { rows: ids.map((id) => ({ id, error: 'adapter-execution-failed' })),
      timing: { outcome: 'adapter-threw', originalCountKnown: false } };
  }
  const timerNs = elapsed(start);
  checkRows(ids, result);
  checkPortable(result);
  return { timerNs, result };
}

async function stagePlan(seed) {
  const frozen = json(seed);
  await checkFrozen(frozen);
  await mkdir(roots, { recursive: true });
  const directory = await mkdtemp(join(roots, 'plan-'));
  const prepared = [];
  for (const pair of frozen.config.pairs) prepared.push(await prepare(pair, directory, frozen.config.contract));
  const pairs = [];
  for (const model of prepared) {
    const { pair, static: view, revisions, extraction } = model;
    const ids = runnableCases(view, 'base');
    const old = await runBatch(model, 'base', ids, directory);
    pairs.push({ pair, revisions, static: view, extraction, old });
  }
  const resources = await resourceState();
  const plan = makePlan(frozen, pairs, resources);
  await save(directory, 'freeze', frozen);
  const planFile = await save(directory, 'plan', plan);
  return { stage: 'plan', directory: relative(project, directory), file: planFile,
    plan: plan.seal, freeze: frozen.seal, interpreter: frozen.identity.interpreter, resources,
    decisions: plan.decisions.pairs.map(({ id, decisions, ...lists }) => ({
      id, total: decisions.length, evaluated: decisions.filter(({ action }) => action === 'evaluate').length,
      ...Object.fromEntries(Object.entries(lists).map(([key, ids]) => [key, ids.length])),
    })),
    budget: plan.decisions.budget, selectedTotal: plan.decisions.selectedTotal };
}

function readStage(directory, stage) {
  return json(join(directory, names[stage]));
}

async function readIfPresent(directory, stage) {
  try {
    return JSON.parse(await readFile(join(directory, names[stage]), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export async function stageTarget(directory, expectedSeal, audit = false) {
  const frozen = readStage(directory, 'freeze');
  const plan = readStage(directory, 'plan');
  const run = audit ? readStage(directory, 'run') : null;
  assert(typeof expectedSeal === 'string' && /^[a-f0-9]{64}$/.test(expectedSeal), '执行前须给出独立发布的计划 seal');
  await checkFrozen(frozen);
  verifyPlan(frozen, plan, expectedSeal);
  if (run) verifyBundle({ frozen, plan, run }, expectedSeal);
  const stage = audit ? 'audit' : 'run';
  assert.equal(await readIfPresent(directory, stage), null, '阶段已有封存，不重复执行或覆盖');
  const parent = await mkdtemp(join(directory, stage + '-'));
  const prepared = [];
  for (const planUnit of plan.pairs) {
    const rebuilt = await prepare(planUnit.pair, parent, frozen.config.contract);
    assert.deepEqual(rebuilt.revisions, planUnit.revisions, '重建固定源码树偏离封存');
    assert.deepEqual(rebuilt.static, planUnit.static, '重建输入、静态发现或摘要偏离封存，停止执行');
    prepared.push(rebuilt);
  }
  const batches = [];
  for (const [index, model] of prepared.entries()) {
    const ids = audit ? runnableCases(model.static, 'target') : plan.decisions.schedule[index].ids;
    const target = await runBatch(model, 'target', ids, parent);
    batches.push({ id: model.pair.id, static: jsonDigest(model.static), extraction: model.extraction, target });
  }
  const artifact = audit ? makeAudit(frozen, plan, run, batches) : makeRun(frozen, plan, batches);
  const file = await save(directory, stage, artifact);
  return { stage, seal: artifact.seal, file, plan: plan.seal, resources: await resourceState(),
    ...(audit ? { result: artifact.result } : { outcome: artifact.outcome }) };
}

export async function verifyDirectory(directory, expectedSeal) {
  const frozen = readStage(directory, 'freeze');
  const plan = readStage(directory, 'plan');
  const run = await readIfPresent(directory, 'run');
  const audit = await readIfPresent(directory, 'audit');
  return verifyBundle({ frozen, plan, run, audit }, expectedSeal);
}

export async function archive(directory, expectedSeal, { supplement = false } = {}) {
  assert(typeof expectedSeal === 'string' && /^[a-f0-9]{64}$/.test(expectedSeal), '归档需要发布过的计划 seal');
  const frozen = readStage(directory, 'freeze');
  assert.equal(frozen.config.selectedBy, supplement ? 'user-single-pair' : 'registered-cohort', '归档类型须与冻结计划类型相符');
  const plan = readStage(directory, 'plan');
  const run = readStage(directory, 'run');
  const audit = readStage(directory, 'audit');
  verifyBundle({ frozen, plan, run, audit }, expectedSeal);
  const files = { freeze: frozen, plan, run, audit };
  const destination = supplement ? supplementDirectory : archiveDirectory;
  await mkdir(destination, { recursive: true });
  for (const [stage, item] of Object.entries(files)) {
    checkPortable(item);
    const existing = await readIfPresent(destination, stage);
    if (existing) assert.deepEqual(existing, item, '已存在不同的正式封存，禁止覆盖');
  }
  for (const [stage, item] of Object.entries(files)) {
    if (!await readIfPresent(destination, stage)) await save(destination, stage, item);
  }
  return { stage: 'archive', directory: relative(project, destination), plan: plan.seal, audit: audit.seal };
}

export { stagePlan };

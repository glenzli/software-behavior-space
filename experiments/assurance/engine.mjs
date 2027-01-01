import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseContract } from '../../src/compile/constraints.mjs';
import { portable } from '../compile/verify.mjs';
import { actualJudgments, sha256 } from '../../src/assurance/model.mjs';
import { makeAudit, makeColdStage, makePlan, makeRun, makeSelection, makeStage, same, seal, verifyAudit, verifyPlan, verifyRun }
  from '../../src/assurance/archive.mjs';

export const project = fileURLToPath(new URL('../../', import.meta.url));
const here = fileURLToPath(new URL('./', import.meta.url));
const work = path.join(project, 'runs/assurance/core');
const evidence = path.join(here, 'evidence');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const ms = start => Math.round((performance.now() - start) * 1000) / 1000;
export const registration = {
  history: {
    versions: ['b33ed49913b36f2af67cdf0ce611ba2c88e62645', 'ab8371de04373479200c63fc0f8afbe9b9dcc34c', '9e3353d39418f1577248dfe74d986099ebd4e16f'],
    own: ['adapter.mjs', 'fixtures.mjs', 'syntax.mjs', 'model.mjs'],
    shared: ['experiments/retry/storybook/source.mjs'],
  },
  writer: {
    versions: ['3e85289ca69ce948787da2349b33685f1e4731e7', '9947e6052df18157a92cc55bbd56e2ca2b2939a6', 'cbc18af56eeef1a584e92fabc4081fe6d8af2423'],
    own: ['adapter.mjs', 'native.mjs', 'source.mjs', 'probe.rs'],
    shared: ['experiments/compile/rust/parser.mjs'],
  },
};

function hashFiles(files) {
  return Object.fromEntries([...files].sort().map(file => [file, digest(readFileSync(path.join(project, file)))]));
}

function registered(track) {
  assert(Object.hasOwn(registration, track), '轨道须为 history 或 writer');
  return registration[track];
}

function adapterProgram(track) {
  const spec = registered(track);
  return hashFiles([...spec.own.map(file => 'experiments/assurance/' + track + '/' + file), ...spec.shared]);
}

function program(track) {
  return {
    core: hashFiles([
      ...['model.mjs', 'select.mjs', 'archive.mjs'].map(file => 'src/assurance/' + file),
      'experiments/assurance/engine.mjs', 'experiments/assurance/cli.mjs', 'scripts/assure.mjs',
      'src/compile/ir.mjs', 'src/compile/constraints.mjs', 'src/compile/obligations.mjs', 'src/compile/incremental.mjs',
      'experiments/compile/verify.mjs', 'src/retry/ir.mjs', 'src/transfer/challenge.mjs',
    ]),
    adapter: adapterProgram(track),
  };
}

async function adapter(track) {
  const spec = registered(track);
  const loaded = await import('./' + track + '/adapter.mjs');
  assert.deepEqual(loaded.versions, spec.versions, '适配器修订顺序与登记不同');
  for (const dependency of loaded.dependencies ?? []) assert(spec.shared.includes(dependency), '适配器依赖没有绑定程序摘要');
  assert(typeof loaded.extract === 'function' && typeof loaded.run === 'function', '缺少适配器入口');
  return loaded;
}

async function execution(track, loaded) {
  return portable({
    adapter: adapterProgram(track), node: process.versions.node, v8: process.versions.v8,
    platform: process.platform, arch: process.arch,
    binding: typeof loaded.runtimeIdentity === 'function' ? await loaded.runtimeIdentity() : null,
  });
}

export const published = track => path.join(evidence, track);
export const displayPath = directory => path.relative(project, directory);
export const readJSON = file => parseContract(readFileSync(file, 'utf8'), 64_000_000);

function read(directory, filename, optional = false) {
  try { return readJSON(path.join(directory, filename)); }
  catch (error) {
    if (optional && error.code === 'ENOENT') return undefined;
    throw error;
  }
}

function write(directory, filename, value) {
  portable(value);
  writeFileSync(path.join(directory, filename), JSON.stringify(value) + '\n', { flag: 'wx' });
}

function writeDirectory(requested) {
  const directory = path.resolve(requested);
  assert([work, evidence].some(root => directory.startsWith(root + path.sep)), '只能在本实验运行或归档目录内写入');
  mkdirSync(directory, { recursive: true });
  assert.equal(realpathSync(directory), directory, '试验目录经过符号链接');
  return directory;
}

function scratch(track) {
  mkdirSync(work, { recursive: true });
  return mkdtempSync(path.join(work, track + '-'));
}

export function readContract(track, file) {
  const bytes = readFileSync(file ?? path.join(here, 'contracts', track + '.json'));
  return { contract: parseContract(bytes.toString('utf8')), contractBytes: digest(bytes) };
}

export async function planTrack(track, { budget = 4, contractFile, directory, extract = false, from, anchors } = {}) {
  const spec = registered(track);
  const requested = readContract(track, contractFile);
  if (!extract) {
    const source = verifyBundle(from ?? published(track), track, anchors);
    if (!directory && !contractFile && source.plan.budget === budget) {
      return { directory: path.resolve(from ?? published(track)), plan: source.plan, alreadyRecorded: true };
    }
    const begin = performance.now();
    const { seal: ignored, format, ...plan } = makePlan({
      ...source.plan, ...requested, budget, timing: { extractionMs: spec.versions.map(() => 0), staticMs: 0 },
    });
    const frozen = seal('plan', { ...plan, timing: { ...plan.timing, staticMs: ms(begin) } });
    const output = writeDirectory(directory ?? scratch(track));
    write(output, 'plan.json', frozen);
    return { directory: output, plan: frozen };
  }
  assert(!from, '--extract 与 --from 不能同时使用');
  const loaded = await adapter(track);
  const identity = await execution(track, loaded);
  const versions = [];
  const extractionMs = [];
  for (const revision of spec.versions) {
    const start = performance.now();
    const model = await loaded.extract(revision);
    assert.equal(model.revision, revision, '提取器返回了不同的修订');
    portable(model);
    versions.push(model);
    extractionMs.push(ms(start));
  }
  const begin = performance.now();
  const { seal: ignored, format, ...base } = makePlan({
    track, budget, ...requested, program: program(track), execution: identity, versions,
    timing: { extractionMs, staticMs: 0 },
  });
  const plan = seal('plan', { ...base, timing: { extractionMs, staticMs: ms(begin) } });
  const output = writeDirectory(directory ?? scratch(track));
  write(output, 'plan.json', plan);
  return { directory: output, plan };
}

const selectionFile = revision => 'selection-' + revision + '.json';
const stageFile = revision => 'stage-' + revision + '.json';

export function verifyBundle(directory, track, anchors = {}) {
  const spec = registered(track);
  const plan = verifyPlan(read(directory, 'plan.json'), anchors.plan, spec.versions);
  assert.equal(plan.track, track, '归档轨道不同');
  assert.deepEqual(plan.program, program(track), '已封存程序字节与本地计算入口不同');
  assert.deepEqual(plan.execution.adapter, plan.program.adapter, '原件执行身份未绑定前端');
  portable(plan);
  const run = read(directory, 'run.json', true);
  const audit = read(directory, 'audit.json', true);
  if (anchors.run || audit) assert(run, '缺少独立登记的增量记录');
  if (anchors.audit) assert(audit, '缺少独立登记的冷对照');
  if (run) {
    portable(run);
    verifyRun(plan, run, anchors.run);
    for (const stage of run.stages) {
      assert.deepEqual(read(directory, selectionFile(stage.revision)), stage.plan, '缺少事前独立封存的选测任务');
      assert.deepEqual(read(directory, stageFile(stage.revision)), stage, '阶段证据与汇总不符');
    }
  }
  if (audit) {
    portable(audit);
    verifyAudit(plan, run, audit, anchors.audit);
  }
  return { plan, run, audit };
}

function message(error) {
  const text = String(error?.message ?? '').replace(/\/(?:Users|home|private|tmp|Volumes)\/\S+/g, '<work>')
    .split('\n', 1)[0].slice(0, 300);
  try { return portable(text || '获得原件结果失败'); }
  catch { return '原件适配器未能提供可移植结果'; }
}

async function collect(plan, index, ids, loaded) {
  if (!ids.length) return { captures: [], nativeMs: 0 };
  const edition = plan.versions[index];
  const start = performance.now();
  const expected = new Map(edition.cases.map(row => [row.id, row.input]));
  try {
    const answer = await loaded.run(edition.revision, ids);
    assert(Array.isArray(answer) && answer.length === ids.length, '返回的原件行数不同');
    const returned = new Map(answer.map(row => [row.id, row.observed]));
    assert.equal(returned.size, ids.length, '原件证据含重复行');
    const captures = ids.map(id => {
      try {
        assert(returned.has(id), '遗漏已选择的原件 ID');
        const observed = portable(returned.get(id));
        actualJudgments(expected.get(id), observed, plan.contract, plan.types);
        return { id, observed };
      } catch (error) { return { id, observed: null, reason: message(error) }; }
    });
    return { captures, nativeMs: ms(start) };
  } catch (error) {
    return { captures: ids.map(id => ({ id, observed: null, reason: message(error) })), nativeMs: ms(start) };
  }
}

async function current(track, plan) {
  const runner = await adapter(track);
  assert(same(await execution(track, runner), plan.execution), '当前执行工具或夹具与事前封存不同');
  return runner;
}

export async function runTrack(track, directory, expected, audit = false) {
  assert(typeof expected === 'string' && sha256.test(expected), '实测须传独立公布的计划 --seal');
  const began = performance.now();
  const bundle = verifyBundle(directory, track, { plan: expected });
  const validationMs = ms(began);
  const { plan } = bundle;
  const output = writeDirectory(directory);
  if (audit) {
    assert(bundle.run && !bundle.audit, '冷对照需要已封存增量记录且不覆盖既有记录');
    assert(plan.budget > 0, '预算为零时保留原件未测');
    const runner = await current(track, plan);
    const stages = [];
    for (const [index, edition] of plan.versions.entries()) {
      const start = performance.now();
      const extracted = await runner.extract(edition.revision);
      const extractionMs = ms(start);
      assert.deepEqual(edition, extracted, '固定来源无法独立冷抽');
      const { captures, nativeMs } = await collect(plan, index, edition.cases.map(row => row.id), runner);
      stages.push(makeColdStage(plan, index, extracted, captures, { extractionMs, nativeMs }));
    }
    const compared = makeAudit(plan, bundle.run, stages);
    write(output, 'audit.json', compared);
    return { plan, run: bundle.run, audit: compared };
  }

  assert(!bundle.run, '已有增量记录，保留原件归档');
  const stages = [];
  let runner;
  for (const [index, edition] of plan.versions.entries()) {
    const selection = makeSelection(plan, index, stages);
    const savedSelection = read(output, selectionFile(edition.revision), true);
    const savedStage = read(output, stageFile(edition.revision), true);
    if (savedSelection || savedStage) {
      assert.deepEqual(savedSelection, selection, '无法按原选测续行');
      assert(savedStage, '已有事前选测记录但原件回执缺失，请保留此尝试并在新归档目录复采');
      const recorded = makeStage(plan, index, selection, savedStage.captures, savedStage.timing.nativeMs);
      assert.deepEqual(recorded, savedStage, '既有阶段回执不能独立校验');
      stages.push(recorded);
      continue;
    }
    if (selection.selected.length && !runner) runner = await current(track, plan);
    write(output, selectionFile(edition.revision), selection);
    const { captures, nativeMs } = await collect(plan, index, selection.selected, runner);
    const stage = makeStage(plan, index, selection, captures, nativeMs);
    write(output, stageFile(edition.revision), stage);
    stages.push(stage);
  }
  const run = makeRun(plan, stages, validationMs);
  write(output, 'run.json', run);
  return { plan, run };
}

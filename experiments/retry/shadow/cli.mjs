import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { executeStep, prepareProgram } from '../../../src/retry/ir.mjs';
import { canonicalJSON, jsonDigest } from '../../../src/transfer/challenge.mjs';
import { extractionRoots, inspectSources } from './extract.mjs';
import { controllerCases, controllerInput, predictController, predictQt, qtCases, retryProjection, slotWitness } from './fixtures.mjs';
import { compilerArgs, elapsed, environment, files, revision, sha, stage, tool, workRoot } from './host.mjs';
import { buildModels } from './model.mjs';

const here = resolve(fileURLToPath(new URL('./', import.meta.url)));
const project = resolve(here, '../../..');
const hash = /^[a-f0-9]{64}$/;
const toolSources = ['experiments/retry/shadow/cli.mjs', 'experiments/retry/shadow/controller-probe.cpp',
  'experiments/retry/shadow/extract.mjs', 'experiments/retry/shadow/fixtures.mjs', 'experiments/retry/shadow/host.mjs',
  'experiments/retry/shadow/model.mjs', 'experiments/retry/shadow/qt-probe.cpp', 'experiments/compile/cpp/host.mjs',
  'src/behavior/clang.mjs', 'src/retry/ir.mjs', 'src/compile/ir.mjs', 'src/transfer/challenge.mjs'];
const proofBoundary = {
  slot: '固定 Qt 协调器与 QPromise 生命周期。返回 error、同回调续行和 future 抛异常是不同场景。',
  controller: '仅选定调用快照和有序事件。控制器前缀及方法体为原件，调用对象、消息、信号订阅者和 QtConcurrent 调度使用隔离桩。',
  effects: '副作用后态只在明确的隔离桩投影复算。真实订阅者及重入未知，守卫快照不能自动沿用到下一步。',
  transaction: '工作槽释放、启动调用、返回错误和后端持久发布需要各自的证据。',
};

function sealed(phase, value) {
  const payload = { format: 'sbs.retry.shadow.' + phase + '/1', ...value };
  assert(!/\/(?:Users\/[^/]+\/|private\/var\/|home\/[^/]+\/|tmp\/\S)/.test(canonicalJSON(payload)), '归档混入了宿主路径');
  return { ...payload, seal: jsonDigest(payload) };
}

function checkSeal(phase, file, expected) {
  const { seal, format, ...value } = file;
  assert.equal(format, 'sbs.retry.shadow.' + phase + '/1');
  assert.equal(seal, sealed(phase, value).seal);
  if (expected !== undefined) assert.equal(seal, expected, '外部公布的摘要不符');
}

async function programIdentity() {
  return Object.fromEntries(await Promise.all(toolSources.map(async (file) => [file, sha(await readFile(join(project, file)))])));
}

function bind(unit) {
  return [...unit.records.values()].map(({ bytes, ...binding }) => binding).sort((a, b) => a.file.localeCompare(b.file));
}

async function compileInputs(unit, slices) {
  function excerpt(name) {
    const { file, start, end, suffix, sha256 } = slices[name];
    const { bytes } = unit.records.get(file);
    assert(Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end <= bytes.length && start < end);
    assert(['', ';', '\n}'].includes(suffix));
    const text = bytes.subarray(start, end).toString('utf8') + suffix;
    assert.equal(sha(text), sha256, '字节跨度与冻结原件不同');
    return text;
  }
  const control = join(unit.directory, 'controller-probe.cpp');
  const qt = join(unit.directory, 'qt-probe.cpp');
  await writeFile(control, await readFile(join(here, 'controller-probe.cpp')), { flag: 'wx' });
  await writeFile(qt, await readFile(join(here, 'qt-probe.cpp')), { flag: 'wx' });
  await writeFile(join(unit.directory, 'controller-methods.inc'),
    ['finishStateTask', 'retryAutosave', 'startAutosave', 'scheduleAutosave'].map(excerpt).join('\n\n') + '\n', { flag: 'wx' });
  await writeFile(join(unit.directory, 'controller-constant.inc'), excerpt('debounceConstant') + '\n', { flag: 'wx' });
  return { control, qt, test: join(unit.directory, files.test) };
}

function rejectionChecks(models, controller) {
  const model = models.controller;
  const base = controller.find(({ id }) => id === 'retry_7');
  const calls = [...prepareProgram(model).operations.get(base.op).calls];
  const scripted = Object.fromEntries(calls.map((name) => [name, name === 'this.startStateTask' ? 'fail' : ['ok', 'ok']]));
  const cut = executeStep(model, base.context, [], { op: base.op, calls: scripted });
  assert.equal(cut.exit.kind, 'throw');
  const crossed = cut.journal.filter(({ op }) => op === 'call').map(({ name }) => name);
  assert(crossed.indexOf('QtConcurrent.run') >= 0 && crossed.indexOf('QtConcurrent.run') < crossed.indexOf('this.startStateTask'));
  const good = controller.find(({ id }) => id === 'error_same_snapshot');
  const unused = [...prepareProgram(model).operations.get(good.op).calls];
  const success = executeStep(model, good.context, [], { op: good.op, input: { ...good.injected, resultError: false },
    calls: Object.fromEntries(unused.map((name) => [name, ['ok', 'ok']])),
  });
  assert.equal(success.exit.kind, 'unknown');
  return { enqueueBeforeFailure: { evidence: 'model-only injected startStateTask exception', effects: crossed, exit: cut.exit },
    successOutsidePrefix: success.exit };
}

function selections(staticData) {
  const models = buildModels(staticData);
  const controller = controllerCases();
  const predicted = { qt: predictQt(models.slot), controller: predictController(models.controller, controller) };
  const constraints = retryProjection(controller, predicted.controller);
  const controls = rejectionChecks(models, controller);
  return { models, controller, predicted, constraints, controls };
}

function checkPlan(plan, expected) {
  checkSeal('plan', plan, expected);
  assert.equal(plan.static.revision, revision);
  assert.deepEqual(plan.scope, proofBoundary);
  assert.deepEqual(plan.qtCases, qtCases);
  assert.deepEqual(plan.test, files.test);
  const { models, controller, predicted, constraints, controls } = selections(plan.static);
  assert.deepEqual(plan.models, models);
  assert.deepEqual(plan.controller, controller);
  assert.deepEqual(plan.predicted, predicted);
  assert.deepEqual(plan.constraints, constraints);
  assert.deepEqual(plan.controls, controls);
  assert(plan.static.sources.every(({ file, sha256, blob }) => !file.startsWith('/') && !file.includes('..')
    && hash.test(sha256) && /^[a-f0-9]{40}$/.test(blob)));
  assert.equal(new Set(plan.static.sources.map(({ file }) => file)).size, plan.static.sources.length);
}

export function verifyShadow(plan, evidence, expected) {
  checkPlan(plan, expected);
  checkSeal('evidence', evidence);
  assert.equal(evidence.plan, plan.seal);
  assert.deepEqual(evidence.qt, plan.predicted.qt);
  assert.deepEqual(evidence.controller, plan.predicted.controller);
  assert.deepEqual(evidence.repositoryTest, { file: files.test, exit: 0 });
  assert.deepEqual(retryProjection(plan.controller, evidence.controller), plan.constraints);
  const challenge = slotWitness(plan.models.slot, evidence.qt);
  assert(Object.values(evidence.timing).every((value) => Number.isFinite(value) && value >= 0));
  return { qt: { scenarios: qtCases.length, observations: evidence.qt.length, challenge },
    controller: { matched: evidence.controller.length, retryDomain: plan.constraints, scopes: proofBoundary },
    repoTest: evidence.repositoryTest, sourceCount: plan.static.sources.length, timingMs: evidence.timing };
}

async function write(path, value) {
  await writeFile(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
}

async function read(path) { return JSON.parse(await readFile(path, 'utf8')); }

async function prepare(directory) {
  const sourceStart = process.hrtime.bigint();
  const { unit, tools, ...staticData } = await inspectSources();
  const sourceMs = elapsed(sourceStart);
  const modelStart = process.hrtime.bigint();
  const selected = selections(staticData);
  const modelMs = elapsed(modelStart);
  const syntaxStart = process.hrtime.bigint();
  const inputs = await compileInputs(unit, staticData.boundaries.slices);
  for (const path of Object.values(inputs)) await tool('clang++', [...compilerArgs(unit.directory, tools), '-fsyntax-only', path], unit.directory);
  const syntaxMs = elapsed(syntaxStart);
  const plan = sealed('plan', { scope: proofBoundary, test: files.test, qtCases, static: staticData, ...selected,
    program: await programIdentity(), timing: { sourceMs, modelMs, syntaxMs } });
  checkPlan(plan);
  await mkdir(directory, { recursive: true });
  await write(join(directory, 'plan.json'), plan);
  return { seal: plan.seal, sources: plan.static.sources.length, qtCases: qtCases.length,
    expectedQtRows: plan.predicted.qt.length, controllerCases: plan.controller.length, classes: plan.constraints,
    timingMs: plan.timing };
}

async function execute(directory, plan, expected) {
  checkPlan(plan, expected);
  assert.deepEqual(await programIdentity(), plan.program, '冻结后的实验程序发生变化');
  const timing = {};
  const stageStart = process.hrtime.bigint();
  const unit = await stage(extractionRoots, { prefix: 'native-' });
  assert.deepEqual(bind(unit), plan.static.sources);
  const tools = await environment(unit.directory);
  assert.deepEqual(tools.identity, plan.static.environment);
  const input = await compileInputs(unit, plan.static.boundaries.slices);
  const fixtures = join(unit.directory, 'controller-fixtures.txt');
  await writeFile(fixtures, controllerInput(plan.controller), { flag: 'wx' });
  timing.stageMs = elapsed(stageStart);
  const object = join(unit.directory, 'slot.o');
  const qt = join(unit.directory, 'qt-probe');
  const control = join(unit.directory, 'controller-probe');
  const repoTest = join(unit.directory, 'original-test');
  const args = compilerArgs(unit.directory, tools);
  async function timed(name, command, args) {
    const start = process.hrtime.bigint();
    const result = await tool(command, args, unit.directory);
    timing[name] = elapsed(start);
    return result;
  }
  await timed('compileSlotMs', 'clang++', [...args, '-c', join(unit.directory, files.slot), '-o', object]);
  await timed('compileQtMs', 'clang++', [...args, input.qt, object, ...tools.ld, '-o', qt]);
  await timed('compileTestMs', 'clang++', [...args, input.test, object, ...tools.ld, '-o', repoTest]);
  await timed('compileControlMs', 'clang++', [...args, input.control, ...tools.ld, '-o', control]);
  const qtRun = await timed('runQtMs', qt, []);
  const controlRun = await timed('runControllerMs', control, [fixtures]);
  await timed('runOriginalTestMs', repoTest, []);
  const rows = (text) => text.trim().split('\n').map((line) => JSON.parse(line));
  const evidence = sealed('evidence', { plan: plan.seal, qt: rows(qtRun.stdout), controller: rows(controlRun.stdout),
    repositoryTest: { file: files.test, exit: 0 }, timing });
  const result = verifyShadow(plan, evidence, expected);
  await write(join(directory, 'evidence.json'), evidence);
  return { seal: plan.seal, evidenceSeal: evidence.seal, ...result };
}

async function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: {
    dir: { type: 'string' }, seal: { type: 'string' }, 'evidence-seal': { type: 'string' },
  } });
  const [command] = positionals;
  assert(positionals.length === 1 && ['prepare', 'run', 'verify'].includes(command), '需要 prepare、run 或 verify');
  const directory = values.dir ? resolve(values.dir) : here;
  if (command === 'prepare') {
    assert(directory === here || directory.startsWith(workRoot + '/'), '计划附加输出须位于本实验范围');
    return prepare(directory);
  }
  assert(hash.test(values.seal), '需要独立公布的计划 --seal');
  const plan = await read(join(directory, 'plan.json'));
  if (command === 'run') {
    assert(directory === here || directory.startsWith(workRoot + '/'), '结果附加输出须位于本实验范围');
    return execute(directory, plan, values.seal);
  }
  const evidence = await read(join(directory, 'evidence.json'));
  if (values['evidence-seal']) checkSeal('evidence', evidence, values['evidence-seal']);
  return { seal: plan.seal, evidenceSeal: evidence.seal, ...verifyShadow(plan, evidence, values.seal) };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    console.log(JSON.stringify(await main(), null, 2));
  } catch (error) {
    const clean = (text) => text.replace(/\/(?:Users|private|tmp)\/\S+/g, '<work>');
    console.error(clean(error.message.split('\n')[0]));
    for (const line of (error.stderr ?? '').split('\n').filter((line) => line.includes('error:')).slice(0, 5)) console.error(clean(line));
    process.exitCode = 1;
  }
}

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { executeIR, normalizeIR } from '../../../src/compile/ir.mjs';
import { tool } from '../cpp/host.mjs';
import { hashes, readArtifact, seal, verifyPlan, verifySeal } from '../verify.mjs';

const here = fileURLToPath(new URL('./', import.meta.url));
const project = resolve(here, '../../..');
const fixture = join(here, 'probe.cpp');
const revision = 'cbc18af56eeef1a584e92fabc4081fe6d8af2423';
const sourceFile = 'apps/desktop/src/edit_persistence_state.cpp';
const headerFile = 'apps/desktop/src/edit_persistence_state.hpp';
const dependency = 'apps/desktop/src/localized_ui_message.hpp';
const testFile = 'apps/desktop/tests/edit_persistence_state_test.cpp';
const sourceFiles = [sourceFile, headerFile, dependency, testFile];
const actionNames = ['request', 'request', 'clear', 'clear', 'request'];
const stateNames = ['autosave_requested_', 'close_after_autosave_', 'close_photo_after_autosave_'];
const programs = ['experiments/compile/continuation/cli.mjs', 'experiments/compile/continuation/probe.cpp',
  'experiments/compile/cpp/host.mjs', 'experiments/compile/verify.mjs', 'src/behavior/clang.mjs',
  'src/compile/ir.mjs', 'src/transfer/challenge.mjs'];
const repo = resolve(process.env.SBS_REPO_ROOT ?? dirname(project), 'shadow');
const workRoot = join(project, 'runs/compile/continuation');
const hash = (data) => createHash('sha256').update(data).digest('hex');
const milliseconds = (start) => Math.round(Number(process.hrtime.bigint() - start) / 1000) / 1000;
const starts = Array.from({ length: 8 }, (_, mask) => Object.fromEntries(stateNames.map((name, i) => [name, !!(mask & (1 << i))])));
const timerExpectation = { kind: 'timer', delayMs: 0, watchdogMs: 1000, callbacks: 1, immediateActive: true, laterActive: false };

function git(args) {
  return execFileSync('git', ['--no-replace-objects', '--literal-pathspecs', '-C', repo, ...args], {
    cwd: project, env: { PATH: process.env.PATH ?? '', GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1',
      GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' }, timeout: 10_000, maxBuffer: 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
}

function readSource(file) {
  const entry = git(['ls-tree', '-z', '--full-tree', revision, '--', file]).toString('utf8');
  const [metadata, bound] = entry.slice(0, -1).split('\t');
  const [mode, kind, blob] = metadata.split(' ');
  assert(entry.endsWith('\0') && bound === file && kind === 'blob' && /^100(?:644|755)$/.test(mode));
  const bytes = git(['cat-file', 'blob', blob]);
  return { file, blob, sha256: hash(bytes), bytes };
}

async function program() {
  return Object.fromEntries(await Promise.all(programs.map(async (file) => [file, hash(await readFile(join(project, file)))])));
}

async function platform() {
  await mkdir(workRoot, { recursive: true });
  const clang = (await tool('clang++', ['--version'], workRoot)).stdout.split('\n')[0];
  const qt = (await tool('pkg-config', ['--modversion', 'Qt6Core'], workRoot)).stdout.trim();
  const cflags = (await tool('pkg-config', ['--cflags', 'Qt6Core'], workRoot)).stdout.trim();
  const libs = (await tool('pkg-config', ['--libs', 'Qt6Core'], workRoot)).stdout.trim();
  assert(clang && qt && cflags && libs, 'Qt6Core 工具链不可用');
  return {
    identity: { clang, qt, cflagsSha256: hash(cflags), libsSha256: hash(libs), os: process.platform,
      arch: process.arch, node: process.versions.node },
    cflags: cflags.split(/\s+/), libs: libs.split(/\s+/),
  };
}

function fromMain(directory, expected) {
  assert(hashes.test(expected), '需要公开的主计划 seal');
  const freeze = readArtifact(directory, 'freeze');
  const main = readArtifact(directory, 'plan');
  verifyPlan(freeze, main, expected);
  function extraction(id, entry) {
    const item = main.cases.find((test) => test.id === id);
    assert(item?.repo === 'shadow' && item.frontend === 'cpp' && item.file === sourceFile && item.entry === entry);
    const found = item.revisions.find((row) => row.revision === revision)?.extraction;
    assert(found?.ok && found.analysis.closed && !found.analysis.externalEffects.length && !found.analysis.unresolved.length);
    return found;
  }
  return { request: extraction('shadow_request', 'requestAutosave'), clear: extraction('shadow_clear', 'clearAutosaveRequest') };
}

function checkPlan(plan, expected) {
  verifySeal(plan, 'continuation-plan', expected);
  assert.equal(plan.revision, revision);
  assert(hashes.test(plan.main));
  assert.deepEqual(plan.actions, actionNames);
  assert.deepEqual(plan.initial, starts);
  assert.deepEqual(plan.timer, { delayMs: 0, watchdogMs: 1000, expectedCallbacks: 1 });
  assert.deepEqual(Object.keys(plan.adapters), ['request', 'clear']);
  assert.deepEqual(plan.sources.map(({ file }) => file), sourceFiles);
  assert(plan.sources.every(({ sha256, blob }) => hashes.test(sha256) && /^[a-f0-9]{40}$/.test(blob)));
  for (const adapter of Object.values(plan.adapters)) {
    assert.deepEqual(normalizeIR(adapter), adapter);
    assert.deepEqual(adapter.state, stateNames.map((name) => ({ name, type: 'bool' })));
    assert.equal(adapter.result, 'bool');
    assert.deepEqual(adapter.params, []);
    assert.deepEqual(adapter.effects, []);
  }
}

export function verifyContinuation(plan, evidence, expected) {
  checkPlan(plan, expected);
  verifySeal(evidence, 'continuation-evidence');
  assert.equal(evidence.plan, plan.seal);
  assert.equal(evidence.rows.length, starts.length * actionNames.length, '续行必须覆盖 8 个三位初态的所有 5 步');
  let index = 0;
  for (const [mask, initial] of starts.entries()) {
    let before = initial;
    for (const [step, action] of plan.actions.entries()) {
      const model = executeIR(plan.adapters[action], before);
      assert.equal(model.kind, 'ok');
      assert.deepEqual(evidence.rows[index++], { mask, step, action, before, result: model.result, after: model.state });
      before = model.state;
    }
  }
  assert.deepEqual(evidence.timer, timerExpectation);
  assert.deepEqual(evidence.repositoryTest, { file: testFile, exit: 0 });
  assert.deepEqual(Object.keys(evidence.timing), ['stageMs', 'compileObjectMs', 'compileAndLinkProbeMs', 'compileAndLinkTestMs',
    'runProbeMs', 'runRepositoryTestMs']);
  assert(Object.values(evidence.timing).every((ms) => Number.isFinite(ms) && ms >= 0), '无效阶段计时');
  return { initialStates: starts.length, continuationSteps: index, matchingSteps: index, setupRequests: 4,
    originals: { test: evidence.repositoryTest, timer: evidence.timer }, timingMs: evidence.timing };
}

async function write(path, value) {
  await writeFile(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
}

async function read(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

async function prepare(directory, options) {
  assert(options.main, '需要通过 --main 指定已封存的主计划目录');
  const anchors = fromMain(resolve(options.main), options['main-seal']);
  const sources = sourceFiles.map((file) => {
    const { bytes, ...identity } = readSource(file);
    return identity;
  });
  for (const record of Object.values(anchors)) {
    assert.deepEqual(record.sources.map(({ file }) => file).sort(), [sourceFile, headerFile, dependency].sort());
    for (const { file, sha256, blob } of record.sources) {
      assert.deepEqual(sources.find((row) => row.file === file), { file, sha256, blob });
    }
  }
  const plan = seal('continuation-plan', {
    main: options['main-seal'], revision, sources,
    adapters: { request: anchors.request.ir, clear: anchors.clear.ir },
    initial: starts, actions: actionNames, timer: { delayMs: 0, watchdogMs: 1000, expectedCallbacks: 1 },
    programs: await program(), environment: (await platform()).identity,
  });
  checkPlan(plan);
  await mkdir(directory, { recursive: true });
  await write(join(directory, 'plan.json'), plan);
  return { seal: plan.seal, main: plan.main, initialStates: starts.length, continuationSteps: starts.length * actionNames.length,
    repositoryTest: testFile, timer: plan.timer };
}

async function execute(directory, plan, expected) {
  checkPlan(plan, expected);
  assert.deepEqual(plan.programs, await program(), '续行实现封存后发生变化');
  const environment = await platform();
  assert.deepEqual(plan.environment, environment.identity, '续行工具环境封存后发生变化');
  await mkdir(workRoot, { recursive: true });
  const work = await mkdtemp(join(workRoot, 'qt-'));
  const timing = {};
  const stage = process.hrtime.bigint();
  for (const binding of plan.sources) {
    const { bytes, ...identity } = readSource(binding.file);
    assert.deepEqual(identity, binding);
    const output = join(work, binding.file);
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, bytes, { flag: 'wx' });
  }
  const driver = join(work, 'sequence.cpp');
  await writeFile(driver, await readFile(fixture), { flag: 'wx' });
  timing.stageMs = milliseconds(stage);
  const include = dirname(join(work, headerFile));
  const cxx = ['-std=c++20', '-O0', '-fPIC', '-I', include, ...environment.cflags];
  const object = join(work, 'persistence.o');
  const sequence = join(work, 'sequence');
  const test = join(work, 'original-test');
  async function timed(key, command, args) {
    const start = process.hrtime.bigint();
    const result = await tool(command, args, work);
    timing[key] = milliseconds(start);
    return result;
  }
  await timed('compileObjectMs', 'clang++', [...cxx, '-c', join(work, sourceFile), '-o', object]);
  await timed('compileAndLinkProbeMs', 'clang++', [...cxx, driver, object, ...environment.libs, '-o', sequence]);
  await timed('compileAndLinkTestMs', 'clang++', [...cxx, join(work, testFile), object, ...environment.libs, '-o', test]);
  const { stdout } = await timed('runProbeMs', sequence, []);
  const rows = stdout.trim().split('\n').map((line) => JSON.parse(line));
  const timer = rows.pop();
  await timed('runRepositoryTestMs', test, []);
  const evidence = seal('continuation-evidence', { plan: plan.seal, rows, timer, repositoryTest: { file: testFile, exit: 0 }, timing });
  const summary = verifyContinuation(plan, evidence, expected);
  await write(join(directory, 'evidence.json'), evidence);
  return { seal: plan.seal, evidenceSeal: evidence.seal, ...summary };
}

async function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: {
    dir: { type: 'string' }, main: { type: 'string' }, 'main-seal': { type: 'string' }, seal: { type: 'string' },
    'evidence-seal': { type: 'string' },
  } });
  const [command] = positionals;
  assert(positionals.length === 1 && ['prepare', 'run', 'verify'].includes(command), '需要 prepare、run 或 verify');
  const directory = values.dir ? resolve(values.dir) : here;
  if (command === 'prepare') return prepare(directory, values);
  assert(hashes.test(values.seal), '需要公开的续行计划 --seal');
  const plan = await read(join(directory, 'plan.json'));
  if (command === 'run') return execute(directory, plan, values.seal);
  const evidence = await read(join(directory, 'evidence.json'));
  if (values['evidence-seal']) verifySeal(evidence, 'continuation-evidence', values['evidence-seal']);
  return { seal: plan.seal, evidenceSeal: evidence.seal, ...verifyContinuation(plan, evidence, values.seal) };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    console.log(JSON.stringify(await main(), null, 2));
  } catch (error) {
    console.error(error.message.split('\n')[0].replace(/\/(?:Users|private|tmp)\/\S+/g, '<work>'));
    process.exitCode = 1;
  }
}

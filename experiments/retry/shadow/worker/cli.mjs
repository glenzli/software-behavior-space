import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { executeStep } from '../../../../src/retry/ir.mjs';
import { jsonDigest } from '../../../../src/transfer/challenge.mjs';
import { ast, compilerArgs, elapsed, environment, files, method, revision, sha, sourceRange, stage,
  tool, workRoot } from '../host.mjs';

const here = resolve(fileURLToPath(new URL('./', import.meta.url)));
const repo = resolve(here, '../../../..');
const parentSeal = 'ad5d7e3a28c3409a22c7f66a76e192a1ef7908e34c839ee3bafe9875b6d2ebd6';
const prepareInputs = [
  { id: 'normal', backend: 'ok', type: 'other', nonempty: false },
  { id: 'std-message', backend: 'fail', type: 'stdException', nonempty: true },
  { id: 'std-empty', backend: 'fail', type: 'stdException', nonempty: false },
  { id: 'foreign', backend: 'fail', type: 'other', nonempty: false },
];
const generation = 51;
const slot = join(workRoot, 'worker');
const hex = /^[a-f0-9]{64}$/;
const scope = '原 worker 字节切片和真实 QString。后端、输入内容与返回数据结构是隔离替身，持久提交未知。';

function seal(kind, value) {
  const artifact = { format: `sbs.retry.shadow.worker.${kind}/1`, ...value };
  return { ...artifact, seal: jsonDigest(artifact) };
}

function checkSeal(kind, artifact, expected) {
  const { seal: found, format, ...value } = artifact;
  assert.equal(format, `sbs.retry.shadow.worker.${kind}/1`);
  assert.equal(found, seal(kind, value).seal);
  if (expected !== undefined) assert.equal(found, expected);
}

async function read(path) { return JSON.parse(await readFile(path, 'utf8')); }
async function write(path, value) { await writeFile(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' }); }

async function parent() {
  const { seal, ...plan } = await read(join(here, '../plan.json'));
  assert.equal(seal, parentSeal);
  assert.equal(jsonDigest(plan), parentSeal);
  assert.equal(plan.static.revision, revision);
  return plan;
}

async function program() {
  const paths = ['experiments/retry/shadow/worker/cli.mjs', 'experiments/retry/shadow/worker/probe.cpp',
    'experiments/retry/shadow/host.mjs', 'experiments/compile/cpp/host.mjs', 'src/behavior/clang.mjs',
    'src/retry/ir.mjs', 'src/compile/ir.mjs', 'src/transfer/challenge.mjs'];
  return Object.fromEntries(await Promise.all(paths.map(async (path) => [path, sha(await readFile(join(repo, path)))])));
}

function expectedRows(model) {
  return prepareInputs.map((fixture) => {
    const step = executeStep(model, {}, [], { op: 'autosaveState',
      input: { faultType: fixture.type, nonemptyMessage: fixture.nonempty },
      calls: { 'backend.autosaveWorkingEdit': fixture.backend, 'QString.fromUtf8': 'ok' },
    });
    assert(['return', 'fail', 'throw'].includes(step.exit.kind));
    const row = { id: fixture.id, exit: step.exit.kind === 'throw' ? 'foreign-exception' : 'return', calls: 1 };
    const observed = step.exit.kind === 'throw' ? row : { ...row, errorEmpty: step.exit.kind !== 'fail',
      fixtureMessage: step.exit.kind === 'fail', stateMarker: fixture.backend === 'ok' ? 17 : 0, generation, autosave: true };
    return { modelExit: step.exit.kind, observed };
  });
}

function fileBinding(unit) {
  const { bytes, ...binding } = unit.records.get(files.runner);
  return binding;
}

async function putProbe(unit, binding) {
  const { start, end, sha256 } = binding;
  const { bytes } = unit.records.get(files.runner);
  assert(Number.isInteger(start) && Number.isInteger(end) && start >= 0 && start < end && end <= bytes.length);
  const original = bytes.subarray(start, end);
  assert.equal(sha(original), sha256);
  await writeFile(join(unit.directory, 'worker-original.inc'), original, { flag: 'wx' });
  const probe = join(unit.directory, 'probe.cpp');
  await writeFile(probe, await readFile(join(here, 'probe.cpp')), { flag: 'wx' });
  return probe;
}

function check(plan, original, expected) {
  checkSeal('plan', plan, expected);
  assert.equal(plan.parent, parentSeal);
  assert.equal(plan.revision, revision);
  assert.equal(plan.scope, scope);
  assert.deepEqual(plan.source, original.static.sources.find(({ file }) => file === files.runner));
  assert.deepEqual(plan.worker, original.models.worker);
  assert.deepEqual(plan.fixtures, prepareInputs);
  assert.deepEqual(plan.expected, expectedRows(plan.worker.model));
  assert(hex.test(plan.binding.sha256));
}

export async function verifyWorker(plan, evidence, expected) {
  check(plan, await parent(), expected);
  checkSeal('evidence', evidence);
  assert.equal(evidence.plan, plan.seal);
  assert.deepEqual(evidence.rows, plan.expected.map(({ observed }) => observed));
  assert(Object.values(evidence.timing).every((value) => Number.isFinite(value) && value >= 0));
  return { matches: evidence.rows.length, rows: evidence.rows, staticCatch: plan.worker.catch, timingMs: evidence.timing };
}

async function prepare() {
  const start = process.hrtime.bigint();
  const known = await parent();
  const unit = await stage([files.runner], { work: slot });
  const tools = await environment(unit.directory);
  const roots = await ast(unit, tools, files.runner, 'EditTaskRunner::autosaveState');
  const fn = method(roots, 'autosaveState', unit, files.runner);
  const range = sourceRange(unit, files.runner, fn);
  const binding = { ...range, sha256: sha(unit.records.get(files.runner).bytes.subarray(range.start, range.end)) };
  const sourceAstMs = elapsed(start);
  const syntaxStart = process.hrtime.bigint();
  const code = await putProbe(unit, binding);
  await tool('clang++', [...compilerArgs(unit.directory, tools), '-fsyntax-only', code], unit.directory);
  const syntaxMs = elapsed(syntaxStart);
  const plan = seal('plan', { parent: parentSeal, revision, scope, source: fileBinding(unit), binding,
    worker: known.models.worker, fixtures: prepareInputs, expected: expectedRows(known.models.worker.model),
    program: await program(), environment: tools.identity, timing: { sourceAstMs, syntaxMs } });
  check(plan, known);
  await write(join(here, 'plan.json'), plan);
  return { seal: plan.seal, source: plan.source, binding, expected: plan.expected, timing: plan.timing };
}

async function execute(plan, expected) {
  check(plan, await parent(), expected);
  assert.deepEqual(await program(), plan.program);
  const start = process.hrtime.bigint();
  const unit = await stage([files.runner], { work: slot, prefix: 'native-' });
  assert.deepEqual(fileBinding(unit), plan.source);
  const tools = await environment(unit.directory);
  assert.deepEqual(tools.identity, plan.environment);
  const probe = await putProbe(unit, plan.binding);
  const stageMs = elapsed(start);
  const compileStart = process.hrtime.bigint();
  const binary = join(unit.directory, 'probe');
  await tool('clang++', [...compilerArgs(unit.directory, tools), probe, ...tools.ld, '-o', binary], unit.directory);
  const compileMs = elapsed(compileStart);
  const runStart = process.hrtime.bigint();
  const { stdout } = await tool(binary, [], unit.directory);
  const runMs = elapsed(runStart);
  const rows = stdout.trim().split('\n').map((line) => JSON.parse(line));
  const evidence = seal('evidence', { plan: plan.seal, rows, timing: { stageMs, compileMs, runMs } });
  const verified = await verifyWorker(plan, evidence, expected);
  await write(join(here, 'evidence.json'), evidence);
  return { evidenceSeal: evidence.seal, ...verified };
}

async function cli([command, flag, expected]) {
  if (command === 'prepare') return prepare();
  assert(flag === '--seal' && hex.test(expected));
  const plan = await read(join(here, 'plan.json'));
  if (command === 'run') return execute(plan, expected);
  assert.equal(command, 'verify');
  return verifyWorker(plan, await read(join(here, 'evidence.json')), expected);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    console.log(JSON.stringify(await cli(process.argv.slice(2)), null, 2));
  } catch (error) {
    const clean = (text) => text.replace(/\/(?:Users|private|tmp)\/\S+/g, '<work>');
    console.error(clean(error.message.split('\n')[0]));
    for (const line of (error.stderr ?? '').split('\n').filter((line) => line.includes('error:')).slice(0, 4)) console.error(clean(line));
    process.exitCode = 1;
  }
}

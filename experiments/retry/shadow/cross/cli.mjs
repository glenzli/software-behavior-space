import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { executeStep } from '../../../../src/retry/ir.mjs';
import { jsonDigest } from '../../../../src/transfer/challenge.mjs';
import { compilerArgs, elapsed, environment, files, revision, sha, stage, tool, workRoot } from '../host.mjs';
import { verifyWorker } from '../worker/cli.mjs';
import { extractCross } from './extract.mjs';

const here = resolve(fileURLToPath(new URL('./', import.meta.url)));
const root = resolve(here, '../../../..');
const work = join(workRoot, 'cross');
const workerSeal = 'd59bd7b6b4080ea82d26f85df924f339f5b5bc716dc2bfb30f88cda2371c2f13';
const hex = /^[a-f0-9]{64}$/;
const scope = '同代、无新草稿、当前标识非空、无待处理动作、无同步订阅者或重入，观察到 Autosave 状态消息为止。';
const obligation = '仅在接受本目标的有效回执后才发布保存成功状态';
const fixture = [
  { id: 'std-empty', errorEmpty: true, photoMatches: false, pathMatches: false, targetWrites: 0 },
  { id: 'std-message', errorEmpty: false, photoMatches: false, pathMatches: false, targetWrites: 0 },
  { id: 'wrong-photo', errorEmpty: true, photoMatches: false, pathMatches: true, targetWrites: 0 },
  { id: 'wrong-path', errorEmpty: true, photoMatches: true, pathMatches: false, targetWrites: 0 },
  { id: 'exact', errorEmpty: true, photoMatches: true, pathMatches: true, targetWrites: 1 },
];
const literal = (value) => ['lit', value];
const variable = (name) => ['var', name];
const bools = (names) => names.map((name) => ({ name, type: 'bool' }));
const sourceFiles = [files.control, files.runner];

async function read(path) { return JSON.parse(await readFile(path, 'utf8')); }
async function write(path, value) { await writeFile(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' }); }
function seal(kind, value) {
  const body = { format: `sbs.retry.shadow.cross.${kind}/1`, ...value };
  return { ...body, seal: jsonDigest(body) };
}
function checkSeal(kind, artifact, expected) {
  const { seal: actual, format, ...value } = artifact;
  assert.equal(format, `sbs.retry.shadow.cross.${kind}/1`);
  assert.equal(actual, seal(kind, value).seal);
  if (expected !== undefined) assert.equal(actual, expected);
}

async function parents() {
  const worker = await read(join(here, '../worker/plan.json'));
  await verifyWorker(worker, await read(join(here, '../worker/evidence.json')), workerSeal);
  return worker;
}

async function program() {
  const paths = ['experiments/retry/shadow/cross/cli.mjs', 'experiments/retry/shadow/cross/extract.mjs',
    'experiments/retry/shadow/cross/probe.cpp', 'experiments/retry/shadow/host.mjs',
    'experiments/retry/shadow/worker/cli.mjs', 'experiments/compile/cpp/host.mjs', 'src/behavior/clang.mjs',
    'src/retry/ir.mjs', 'src/compile/ir.mjs', 'src/transfer/challenge.mjs'];
  return Object.fromEntries(await Promise.all(paths.map(async (path) => [path, sha(await readFile(join(root, path)))])));
}

function binding(unit) {
  return [...unit.records.values()].map(({ bytes, ...rest }) => rest).sort((a, b) => a.file.localeCompare(b.file));
}

async function materialize(unit, slices) {
  function at(name) {
    const { file, start, end, sha256 } = slices[name];
    const { bytes } = unit.records.get(file);
    assert(Number.isInteger(start) && Number.isInteger(end) && start >= 0 && start < end && end <= bytes.length);
    const range = bytes.subarray(start, end);
    assert.equal(sha(range), sha256);
    return range.toString('utf8');
  }
  const dir = unit.directory;
  await writeFile(join(dir, 'worker-original.inc'), at('worker'), { flag: 'wx' });
  await writeFile(join(dir, 'apply-original.inc'), at('apply'), { flag: 'wx' });
  const trace = [at('finishPrefix'), at('pending'), at('switchHead'), at('autosaveCase'), 'default: std::abort();', '}', '}'].join('\n');
  await writeFile(join(dir, 'finish-slice.inc'), trace, { flag: 'wx' });
  const path = join(dir, 'probe.cpp');
  await writeFile(path, await readFile(join(here, 'probe.cpp')), { flag: 'wx' });
  return path;
}

function model({ anchors, guards }) {
  const reads = { photo_id: 'photoMatches', source_path: 'pathMatches' };
  assert.equal(guards.identityOperator, '||');
  assert.equal(guards.mismatchReturn, false);
  assert.equal(guards.acceptedReturns, 'changed_after_snapshot');
  const [left, right] = guards.identityFields.map((field) => ['not', variable(reads[field])]);
  const write = (target, expr, at) => ({ op: 'write', target, expr, at });
  const emit = (event, at) => ({ op: 'emit', event, at });
  return { format: 'sbs.retry-ir/1', state: bools(['accepted', 'needsFollowUp', 'dirty', 'requested']), operations: {
    finish: { params: bools(['errorEmpty', 'photoMatches', 'pathMatches', 'snapshotChanged']), body: [
      { op: 'if', test: ['not', variable('errorEmpty')], at: anchors.error, else: [], then: [
        emit('returned-error', anchors.error), { op: 'return', at: anchors.error },
      ] },
      { op: 'if', test: ['or', left, right], at: anchors.mismatch, then: [emit('mismatch', anchors.mismatch)], else: [
        write('accepted', literal(true), anchors.acceptedTail),
        write('needsFollowUp', variable('snapshotChanged'), anchors.acceptedTail),
        write('dirty', variable('snapshotChanged'), anchors.acceptedTail),
        write('requested', variable('snapshotChanged'), anchors.acceptedTail),
      ] },
      { op: 'if', test: variable('needsFollowUp'), at: anchors.followUp,
        then: [{ op: 'unknown', reason: '后续编辑启动在测试前提之外', at: anchors.followUp }], else: [] },
      emit('saved', anchors.saved), { op: 'return', at: anchors.saved },
    ] },
  } };
}

function predictions(ir) {
  return fixture.map(({ id, targetWrites, ...input }) => {
    const step = executeStep(ir, { accepted: false, needsFollowUp: false, dirty: true, requested: true }, [],
      { op: 'finish', input: { ...input, snapshotChanged: false } });
    assert.equal(step.exit.kind, 'return');
    return { id, ...input, ...step.state, backendCalls: 1, targetWrites, statuses: step.events.map(({ event }) => event) };
  });
}

function violations(rows) {
  return rows.filter((row) => row.statuses.includes('saved') && !row.accepted).map(({ id }) => id);
}

function check(plan, worker, expected) {
  checkSeal('plan', plan, expected);
  assert.equal(plan.worker, workerSeal);
  assert.equal(plan.revision, revision);
  assert.equal(plan.scope, scope);
  assert.equal(plan.obligation, obligation);
  assert.deepEqual(plan.cases, fixture);
  assert.deepEqual(plan.extraction.slices.worker, { file: files.runner, ...worker.binding });
  assert.deepEqual(plan.model, model(plan.extraction));
  assert.deepEqual(plan.predictions, predictions(plan.model));
  assert.deepEqual(plan.violations, violations(plan.predictions));
}

export async function verifyCross(plan, evidence, expected) {
  check(plan, await parents(), expected);
  checkSeal('evidence', evidence);
  assert.equal(evidence.plan, plan.seal);
  assert.deepEqual(evidence.rows, plan.predictions);
  assert.deepEqual(violations(evidence.rows), plan.violations);
  const byId = (id) => evidence.rows.find((row) => row.id === id);
  const pair = [byId('std-empty'), byId('exact')];
  assert(pair.every((row) => row.needsFollowUp === false && row.statuses.at(-1) === 'saved'));
  assert.deepEqual(pair.map(({ accepted }) => accepted), [false, true]);
  return { matches: evidence.rows.length, obligation, violations: plan.violations, acceptanceWitness: pair,
    timingMs: evidence.timing };
}

async function prepare() {
  const worker = await parents();
  const start = process.hrtime.bigint();
  const unit = await stage(sourceFiles, { work });
  const env = await environment(unit.directory);
  const extraction = await extractCross(unit, env, worker.binding);
  const astMs = elapsed(start);
  const ir = model(extraction);
  const expected = predictions(ir);
  const syntaxStart = process.hrtime.bigint();
  const path = await materialize(unit, extraction.slices);
  await tool('clang++', [...compilerArgs(unit.directory, env), '-fsyntax-only', path], unit.directory);
  const syntaxMs = elapsed(syntaxStart);
  const plan = seal('plan', { revision, worker: workerSeal, sources: binding(unit), environment: env.identity, program: await program(),
    scope, obligation, extraction, cases: fixture, model: ir, predictions: expected, violations: violations(expected),
    timing: { astMs, syntaxMs } });
  check(plan, worker);
  await write(join(here, 'plan.json'), plan);
  return { seal: plan.seal, timings: plan.timing, matchesExpected: expected.length, violations: plan.violations };
}

async function execute(plan, expected) {
  check(plan, await parents(), expected);
  assert.deepEqual(plan.program, await program());
  const start = process.hrtime.bigint();
  const unit = await stage(sourceFiles, { work, prefix: 'native-' });
  assert.deepEqual(binding(unit), plan.sources);
  const env = await environment(unit.directory);
  assert.deepEqual(env.identity, plan.environment);
  const path = await materialize(unit, plan.extraction.slices);
  const stageMs = elapsed(start);
  const compileStart = process.hrtime.bigint();
  const binary = join(unit.directory, 'probe');
  await tool('clang++', [...compilerArgs(unit.directory, env), path, ...env.ld, '-o', binary], unit.directory);
  const compileMs = elapsed(compileStart);
  const runStart = process.hrtime.bigint();
  const { stdout } = await tool(binary, [], unit.directory);
  const runMs = elapsed(runStart);
  const rows = stdout.trim().split('\n').map((line) => JSON.parse(line));
  const evidence = seal('evidence', { plan: plan.seal, rows, timing: { stageMs, compileMs, runMs } });
  const verified = await verifyCross(plan, evidence, expected);
  await write(join(here, 'evidence.json'), evidence);
  return { evidenceSeal: evidence.seal, ...verified };
}

async function cli([command, flag, expected]) {
  if (command === 'prepare') return prepare();
  assert(flag === '--seal' && hex.test(expected));
  const plan = await read(join(here, 'plan.json'));
  if (command === 'run') return execute(plan, expected);
  assert.equal(command, 'verify');
  return verifyCross(plan, await read(join(here, 'evidence.json')), expected);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    console.log(JSON.stringify(await cli(process.argv.slice(2)), null, 2));
  } catch (error) {
    const clean = (text) => text.replace(/\/(?:Users|private|tmp)\/\S+/g, '<work>');
    console.error(clean(error.stack.split('\n').slice(0, 8).join('\n')));
    for (const line of (error.stderr ?? '').split('\n').filter((line) => line.includes('error:')).slice(0, 4)) console.error(clean(line));
    process.exitCode = 1;
  }
}

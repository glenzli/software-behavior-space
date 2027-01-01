import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { compileDriver, localProcess, renderDriver, runtime } from '../writer/native.mjs';
import { digest, extractSlices, project } from '../writer/source.mjs';

const here = resolve(fileURLToPath(new URL('./', import.meta.url)));
const work = join(project, 'runs', 'assurance', 'overlap');
const revision = 'cbc18af56eeef1a584e92fabc4081fe6d8af2423';
const scope = ['same intent and two distinct attempts and commit ids', 'A paused inside its write transaction before commit',
  'separate observer connection reads before a response can exist', 'same precondition unless explicitly retargeted',
  'caller uses the original blocking request, with no invented timeout', 'writer faults and partial schema are controlled'];
const scenarios = [
  { id: 'published-lost', aRollsBack: false, retarget: false },
  { id: 'rollback-lost', aRollsBack: true, retarget: false },
  { id: 'retargeted', aRollsBack: false, retarget: true },
];
const prelude = ['receive', 'begin', 'variant-check', 'head-check'];
const intent = 'working-target';
const hex = /^[a-f0-9]{64}$/;

const read = async (file) => JSON.parse(await readFile(join(here, file), 'utf8'));
async function write(file, value) {
  await writeFile(join(here, file), JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
}

function seal(kind, value) {
  const item = { format: 'sbs.assurance.overlap.' + kind + '/1', ...value };
  return { ...item, seal: jsonDigest(item) };
}

function checkSeal(kind, item, expected) {
  const { seal: actual, format, ...value } = item;
  assert.equal(format, 'sbs.assurance.overlap.' + kind + '/1');
  assert.equal(actual, seal(kind, value).seal);
  if (expected !== undefined) assert.equal(actual, expected, '独立公布摘要不符');
}

function replacement(code, needle, substitution) {
  assert.equal(code.split(needle).length, 2, '暂停注入点没有唯一绑定');
  return code.replace(needle, () => substitution);
}

async function codeFrom(extracted) {
  const original = renderDriver(extracted.parts);
  const seam = 'fn commit(self) -> Result<(), CatalogError> {';
  const instrumented = replacement(original, seam, seam + '\n        overlap_checkpoint(&self.raw);');
  const base = replacement(instrumented, 'fn main() {', 'fn writer_original_main() {');
  const extra = await readFile(join(here, 'continuation.rs'), 'utf8');
  return base + '\n' + extra;
}

function model(test) {
  const { id, aRollsBack, retarget } = test;
  const firstPublishes = !aRollsBack;
  const bExpected = retarget && firstPublishes ? 'A' : 'old';
  const headAfterA = firstPublishes ? 'A' : 'old';
  const bPublishes = bExpected === headAfterA;
  return { id, early: { head: 'old', aCommits: 0, bCommits: 0 }, aStaged: 1, aReturnedEarly: false,
    first: { attempt: 'A', intent, expected: 'old', reply: 'actor-unavailable', receipt: null, acknowledged: false },
    afterA: { head: headAfterA, aCommits: Number(firstPublishes), bCommits: 0 },
    second: { attempt: 'B', intent, expected: bExpected, reply: bPublishes ? 'ok' : 'head-conflict',
      receipt: bPublishes ? 'B' : null, acknowledged: bPublishes },
    afterB: { head: bPublishes ? 'B' : headAfterA, aCommits: Number(firstPublishes), bCommits: Number(bPublishes) },
    aTrace: [...prelude, ...(firstPublishes ? ['target-commit', 'drop-after-decision'] : ['target-staged', 'drop-before-commit'])],
    bTrace: [...prelude, ...(bPublishes ? ['target-commit'] : [])],
  };
}

async function program() {
  const names = ['experiments/assurance/overlap/cli.mjs', 'experiments/assurance/overlap/continuation.rs',
    'experiments/assurance/writer/source.mjs', 'experiments/assurance/writer/native.mjs',
    'experiments/assurance/writer/probe.rs', 'experiments/compile/rust/parser.mjs', 'src/transfer/challenge.mjs'];
  return Object.fromEntries(await Promise.all(names.map(async (name) => [name, digest(await readFile(join(project, name)))])));
}

function checkPlan(plan, expected) {
  checkSeal('plan', plan, expected);
  assert.equal(plan.revision, revision);
  assert.equal(plan.mode, 'immediate');
  assert.deepEqual(plan.scope, scope);
  assert.deepEqual(plan.scenarios, scenarios);
  assert.deepEqual(plan.predicted, scenarios.map(model));
  assert(hex.test(plan.codeSha256));
}

export function verifyOverlap(plan, evidence, expected) {
  checkPlan(plan, expected);
  checkSeal('evidence', evidence);
  assert.equal(evidence.plan, plan.seal);
  assert.deepEqual(evidence.rows, plan.predicted);
  const [lost, rolled, retargeted] = evidence.rows;
  assert.deepEqual(lost.early, rolled.early);
  assert.deepEqual(lost.first, rolled.first);
  assert.notEqual(lost.second.acknowledged, rolled.second.acknowledged);
  const totals = evidence.rows.map(({ afterB }) => afterB.aCommits + afterB.bCommits);
  assert.deepEqual(totals, [1, 1, 2]);
  assert.equal(retargeted.second.expected, 'A');
  assert(Object.values(evidence.timing).every((value) => Number.isFinite(value) && value >= 0));
  return { matches: evidence.rows.length, totals, earlySame: lost.early, staleRetry: lost.second,
    rollbackRetry: rolled.second, retargeted: retargeted.second, timingMs: evidence.timing };
}

async function prepare() {
  const start = performance.now();
  const extracted = extractSlices(revision);
  const host = runtime();
  const code = await codeFrom(extracted);
  const plan = seal('plan', { revision, mode: extracted.mode, sources: extracted.sources, slices: extracted.report,
    scope, scenarios, predicted: scenarios.map(model), program: await program(), runtime: host,
    codeSha256: digest(code), timing: { prepareMs: performance.now() - start } });
  checkPlan(plan);
  await write('plan.json', plan);
  return { seal: plan.seal, codeSha256: plan.codeSha256, scenarios: scenarios.length };
}

async function execute(plan, expected) {
  checkPlan(plan, expected);
  assert.deepEqual(await program(), plan.program);
  const start = performance.now();
  const extracted = extractSlices(revision);
  const host = runtime();
  const code = await codeFrom(extracted);
  assert.deepEqual(extracted.sources, plan.sources);
  assert.deepEqual(extracted.report, plan.slices);
  assert.deepEqual(host, plan.runtime);
  assert.equal(digest(code), plan.codeSha256);
  const compileStart = performance.now();
  const built = compileDriver(code, host, { directory: work });
  const runStart = performance.now();
  const [env, ...rows] = localProcess(built.binary, [], built.work, 12_000).trim().split('\n').map((line) => JSON.parse(line));
  const runDone = performance.now();
  assert.equal(env.sqlite, host.sqlite);
  const timing = { stageMs: compileStart - start, compileMs: runStart - compileStart, nativeMs: runDone - runStart };
  const evidence = seal('evidence', { plan: plan.seal, rows, timing });
  const checked = verifyOverlap(plan, evidence, expected);
  await write('evidence.json', evidence);
  return { evidenceSeal: evidence.seal, ...checked };
}

async function cli([command, flag, expected]) {
  if (command === 'prepare') return prepare();
  assert(flag === '--seal' && hex.test(expected), '需要公开的 --seal');
  const plan = await read('plan.json');
  if (command === 'run') return execute(plan, expected);
  assert.equal(command, 'verify');
  return verifyOverlap(plan, await read('evidence.json'), expected);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    console.log(JSON.stringify(await cli(process.argv.slice(2)), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkRetry } from '../../src/retry/contract.mjs';
import { buildLaws, storybookSeal } from './laws.mjs';
import { checkSeal, readJSON, readProgram } from './verify.mjs';

const paths = file => new URL(file, import.meta.url);
const root = fileURLToPath(paths('../../'));
const file = name => fileURLToPath(paths(name));
const read = name => readJSON(paths(name));
const tracks = [
  {
    id: 'storybook', run: './storybook/cli.mjs', archive: './storybook/evidence.json',
    plan: storybookSeal, observations: '8eeccf5c23fd20b5d4572e3fbe0568165db1458149607068c98c156ba08d703a',
  },
  {
    id: 'storybook-saturation', run: './storybook/saturation.mjs', archive: './storybook/saturation-evidence.json',
    plan: '4f67b907d273b5829f79818396a05a354ee93c00db3a68d9ab0aeb6d0d58b2b1',
    observations: 'c77420864ea39c3f0f9bb99b6a7ea18e285c677be6bfdddfc979e30ba103941f',
  },
  {
    id: 'shadow-qt', run: './shadow/cli.mjs', archive: './shadow/evidence.json',
    plan: 'ad5d7e3a28c3409a22c7f66a76e192a1ef7908e34c839ee3bafe9875b6d2ebd6',
    observations: '7d6459f66d4184e404574b631bba443e60f626aceff471fd58da58bd265cd74a',
  },
  {
    id: 'shadow-worker', run: './shadow/worker/cli.mjs', archive: './shadow/worker/evidence.json',
    plan: 'd59bd7b6b4080ea82d26f85df924f339f5b5bc716dc2bfb30f88cda2371c2f13',
    observations: '0ebb9a1a1499a9da7aca99f69d8283bd346f148ff92a9171e5a21be455ee313a',
  },
  {
    id: 'shadow-cross', run: './shadow/cross/cli.mjs', archive: './shadow/cross/evidence.json',
    plan: '855c8053ecd2df9d44c726231eabfb62151c9f86eee578881b4f2bd631feb801',
    observations: '48c90e2ba918dae38f585c0f2736792f77424440a3f65beed4f3e276079fd355',
  },
  {
    id: 'shadow-catalog', run: './catalog/cli.mjs', archive: './catalog/evidence.json',
    plan: 'e2669a02479f77d545d28b3fc703fa34a2a7e683be4e8d3bb23b852b39991ee3',
    observations: '4ca7584acc5bf60c67c7b530037c702ee0dc87d8ed78471863746d2cfa1807df',
  },
];
const testFiles = ['../../test/retry.test.mjs', './explorer/test.mjs', './storybook/test.mjs', './shadow/test.mjs'];

function offline(args) {
  return execFileSync(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 30_000, maxBuffer: 2_000_000,
    stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function checkRecordedTests() {
  const artifact = './storybook/upstream-tests.json';
  const bytes = readFileSync(paths(artifact));
  const digest = createHash('sha256').update(bytes).digest('hex');
  assert.equal(digest, 'b82f42b216a42e0685c9efa874a7b67b267e264e9ee1f95816d2aa440747bc44', '上游测试记录发生变化');
  const captured = JSON.parse(bytes.toString('utf8'));
  const { extraction, seal } = checkSeal(read('./storybook/plan.json'), storybookSeal);
  assert.equal(captured.plan, seal);
  assert.equal(captured.revision, extraction.revision);
  assert.deepEqual(captured.sources, extraction.sources.filter(source =>
    ['app/src/project/history.ts', 'app/src/project/history.test.ts'].includes(source.file)));
  assert.equal(captured.tests.length, 3);
  assert(captured.tests.every(row => row.status === 'passed'));
  return { plan: seal, digest, capturedTests: captured.tests.length };
}

function check() {
  const native = tracks.map(({ id, run, archive, plan, observations }) => {
    checkSeal(read(archive), observations);
    const raw = offline([file(run), 'verify', '--seal', plan]);
    const summary = raw.startsWith('{') ? JSON.parse(raw) : raw;
    return { id, plan, observations, verified: true, summary };
  });
  const laws = buildLaws();
  assert.deepEqual(read('./evidence/laws.json'), laws, '派生实验与封存不符');
  const { ir, options } = readProgram(file('./storybook/plan.json'));
  const rules = { undo: 'different', restore: 'safe-in-model' };
  const contracts = Object.entries(rules).map(([id, expected]) => {
    const result = checkRetry(ir, read('./contracts/' + id + '.json'), options);
    assert.equal(result.status, expected, '公开示例结论变化 ' + id);
    assert.equal(result.counts[expected], 3, '公开示例分母变化 ' + id);
    return { id, status: result.status, counts: result.counts, seal: result.seal };
  });
  offline([file('./explorer/build.mjs'), '--check']);
  const tests = offline(['--test', '--test-concurrency=1', ...testFiles.map(file)]);
  return { native, upstream: checkRecordedTests(), laws: laws.seal, contracts, explorer: 'verified',
    tests: tests.split('\n').filter(line => /^(?:ℹ|#) (?:tests|pass|fail)/.test(line)) };
}

try {
  const args = process.argv.slice(2);
  assert(args.length === 0 || (args.length === 1 && args[0] === '--json'), 'node experiments/retry/check.mjs [--json]');
  const result = check();
  if (args[0] === '--json') process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  else {
    for (const track of result.native) process.stdout.write(track.id + ' 已验证\n');
    process.stdout.write('重试契约、三项推理及离线交互数据均已验证\n' + result.tests.join('\n') + '\n');
  }
} catch (error) {
  const failure = error.stderr?.trim() || error.stdout?.trim().split('\n').slice(-18).join('\n') || error.message;
  process.stderr.write('SBS retry check: ' + failure + '\n');
  process.exitCode = 1;
}

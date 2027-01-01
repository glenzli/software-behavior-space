import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { historyFile, readGit, revision, testFile } from './source.mjs';
import { verifyPlan } from './plan.mjs';

const base = new URL('./', import.meta.url);
const workspace = fileURLToPath(new URL('../../../', base));
const planHash = 'ba4ce7c061c98ee72920b6be35847052349fa13d8286cdd2a4cc8e9d6b4c4f92';
const plan = verifyPlan(JSON.parse(readFileSync(new URL('plan.json', base), 'utf8')), planHash);
const result = new URL('upstream-tests.json', base);
const repo = resolve(process.env.SBS_REPO_ROOT ?? resolve(workspace, '..'), 'storybook-co-editor');
const dependency = join(repo, 'app/node_modules/vitest');
const runtime = join(dependency, 'vitest.mjs');
assert(existsSync(runtime), '本机 Vitest 缺失');
assert(!existsSync(result), '保留原测试录制');
const parent = resolve(workspace, 'runs/retry/storybook');
mkdirSync(parent, { recursive: true });
const work = mkdtempSync(join(parent, 'upstream-tests-'));
mkdirSync(join(work, 'src/project'), { recursive: true });
for (const name of [historyFile, testFile]) {
  const { text, ...source } = readGit(repo, name);
  assert.equal(revision, plan.extraction.revision);
  assert.deepEqual(source, plan.extraction.sources.find(row => row.file === name));
  writeFileSync(join(work, 'src/project', name.split('/').at(-1)), text, { flag: 'wx' });
}
mkdirSync(join(work, 'node_modules'));
symlinkSync(dependency, join(work, 'node_modules/vitest'), 'dir');
const config = join(work, 'vitest.config.mjs');
writeFileSync(config, "export default { cacheDir: './vite-cache', test: { environment: 'node', coverage: { enabled: false } } };\n", { flag: 'wx' });
const output = join(work, 'results.json');
const start = performance.now();
execFileSync('nice', ['-n', '12', process.execPath, runtime, 'run', 'src/project/history.test.ts',
  '--root', work, '--config', config, '--configLoader', 'native', '--maxWorkers', '1', '--no-file-parallelism', '--no-cache',
  '--reporter', 'json', '--outputFile', output], {
  cwd: work, timeout: 15000, encoding: 'utf8', maxBuffer: 100000,
  env: { PATH: process.env.PATH ?? '/usr/bin:/bin', CI: '1', TMPDIR: work },
  stdio: ['ignore', 'pipe', 'pipe'],
});
const data = JSON.parse(readFileSync(output, 'utf8'));
assert.equal(data.success, true);
assert.equal(data.numPassedTests, 3);
assert.equal(data.numTotalTests, 3);
const tests = data.testResults.flatMap(item => item.assertionResults.map(test => ({ name: test.title, status: test.status })));
assert(tests.length === 3 && tests.every(test => test.status === 'passed'));
const evidence = { kind: 'original-vitest-history', plan: plan.seal, revision: plan.extraction.revision,
  sources: plan.extraction.sources.filter(source => [historyFile, testFile].includes(source.file)),
  vitestVersion: JSON.parse(readFileSync(join(dependency, 'package.json'), 'utf8')).version,
  tests, elapsedMs: performance.now() - start };
writeFileSync(result, JSON.stringify(evidence, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify(evidence));

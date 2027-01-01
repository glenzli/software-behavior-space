import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, posix } from 'node:path';
import { declarations, exec, git, hash, readObject, testFile } from './source.mjs';

export const upstreamSelector = 'keeps retrying stale admission|stops retrying artwork admission';

function localImports(ts, filename, source) {
  if (!/\.[cm]?[jt]sx?$/.test(filename)) return [];
  const result = new Set();
  const ast = declarations(ts, filename, source);
  function add(value) {
    if (value?.startsWith('.')) result.add(value.split('?')[0]);
  }
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) add(node.moduleSpecifier?.text);
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword
      && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) add(node.arguments[0].text);
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return [...result];
}

function resolveLocal(file, request, paths) {
  const path = posix.join(posix.dirname(file), request);
  return [path, ...['.ts', '.tsx', '.mts', '.mjs', '.js', '.jsx', '.json'].map(suffix => path + suffix),
    ...['/index.ts', '/index.tsx', '/index.mjs', '/index.js'].map(suffix => path + suffix)]
    .find(candidate => paths.has(candidate));
}

export async function upstreamCheck(ts, repo, revision, work) {
  const app = join(work, 'upstream', 'app');
  const original = await readObject(repo, revision, testFile);
  assert.ok(original.includes("vi.mock('@tauri-apps/api/core', () => ({ invoke: transport.invoke }))"),
    'upstream test must mock native transport');
  const paths = new Set((await git(repo, ['ls-tree', '-r', '--name-only', revision, '--', 'app/src']))
    .trim().split('\n').filter(path => /\.(?:[cm]?[jt]sx?|json|css)$/.test(path)));
  const pending = new Set([testFile]);
  const seen = new Set();
  while (pending.size) {
    const file = pending.values().next().value;
    pending.delete(file);
    seen.add(file);
    const source = file === testFile ? original : await readObject(repo, revision, file);
    const output = join(work, 'upstream', file);
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, source);
    for (const request of localImports(ts, file, source)) {
      const target = resolveLocal(file, request, paths);
      if (target && !seen.has(target)) pending.add(target);
    }
  }
  await writeFile(join(app, 'package.json'), await readObject(repo, revision, 'app/package.json'));
  const deps = join(repo, 'app', 'node_modules');
  const depsOptions = process.platform === 'darwin' ? ['-cR'] : ['--reflink=auto', '-a'];
  await exec('cp', [...depsOptions, deps, join(app, 'node_modules')], { cwd: app, timeout: 30000 });
  await writeFile(join(app, 'capture-no-network.mjs'),
    "globalThis.fetch = () => { throw new Error('SBS fixture disallows external fetch'); };\n");
  await writeFile(join(app, 'capture.config.mjs'),
    'export default { cacheDir: ".capture-cache", test: { setupFiles: ["./capture-no-network.mjs"], '
    + 'environment: "node", pool: "forks", fileParallelism: false, maxWorkers: 1 } };\n');
  const args = ['node_modules/vitest/vitest.mjs', 'run', testFile.slice('app/'.length),
    '--config', 'capture.config.mjs', '--testNamePattern', upstreamSelector, '--reporter=json', '--outputFile=capture-test.json'];
  await exec(process.execPath, args, {
    cwd: app, timeout: 45000, maxBuffer: 2 ** 20,
    env: { ...process.env, CI: 'true', TMPDIR: work, TMP: work, TEMP: work },
  });
  const parsed = JSON.parse(await readFile(join(app, 'capture-test.json'), 'utf8'));
  const statuses = parsed.testResults.flatMap(result => result.assertionResults)
    .filter(result => new RegExp(upstreamSelector).test(result.title))
    .map(({ title, status }) => ({ title, status }));
  assert.equal(statuses.length, 3);
  assert.ok(statuses.every(row => row.status === 'passed'));
  return { revision, path: testFile, sha256: hash(original), tests: statuses, mode: 'mocked-node' };
}

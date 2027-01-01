import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isAbsolute, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { createContext, Script } from 'node:vm';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { compiler, sources } from '../judge/fixtures.mjs';
import { fixture, harness } from './harness.mjs';

const format = 'sbs.recognition.cross/1';
const pin = sources.find(source => source.id === 'book2');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const scope = '探索性合成夹具。原箭头共用一个原生 Set，仅执行 source=null 分支。外部更新、通知、同步异常和重入均由夹具提供。';
const anchor = new URL('./anchor.txt', import.meta.url);
const file = new URL('./evidence.json', import.meta.url);
const entries = { heldThenNormal: 'heldThenNormal()', beforeTry: 'failThenPromote("before-try")',
  insideTry: 'failThenPromote("inside-try")', getterReentry: 'getterReentry()' };
const marks = { guard: 1424, readPrior: 1425, register: 1456, pending: 1457, enterTry: 1458, apply: 1469, cleanup: 1482 };

function program() {
  return Object.fromEntries(['index.mjs', 'harness.mjs', '../judge/fixtures.mjs', '../../../src/transfer/challenge.mjs']
    .map(path => [path, sha(readFileSync(new URL(path, import.meta.url)))]));
}

function extract(ts, bytes) {
  const source = ts.createSourceFile(pin.file, bytes.toString('utf8'), ts.ScriptTarget.ESNext, true, ts.ScriptKind.TS);
  assert.equal(source.parseDiagnostics.length, 0);
  function select(predicate, name) {
    const choices = [];
    function visit(node) {
      if (predicate(node)) choices.push(node);
      ts.forEachChild(node, visit);
    }
    visit(source);
    assert.equal(choices.length, 1, name);
    return choices[0];
  }
  const variable = name => select(node => ts.isVariableDeclaration(node) && node.name?.text === name, name).initializer;
  const promote = variable('promote');
  assert(ts.isCallExpression(promote) && promote.expression.getText(source) === 'useCallback');
  const arrows = { promote: promote.arguments[0], setIllustrationBaseline: variable('setIllustrationBaseline') };
  for (const node of Object.values(arrows)) assert(ts.isArrowFunction(node) && node.modifiers?.some(part => part.kind === ts.SyntaxKind.AsyncKeyword));
  const helpers = ['illustrationMutationKey', 'baselineBasis', 'sameTarget'].map(name =>
    [name, select(node => ts.isFunctionDeclaration(node) && node.name?.text === name, name)]);
  const slices = {}, text = {};
  for (const [name, node] of [...Object.entries(arrows), ...helpers]) {
    const start = source.getLineAndCharacterOfPosition(node.getStart(source));
    const end = source.getLineAndCharacterOfPosition(node.getEnd());
    text[name] = node.getText(source);
    slices[name] = { line: start.line + 1, column: start.character + 1, endLine: end.line + 1, endColumn: end.character + 1,
      sha256: sha(text[name]) };
  }
  const lines = source.text.split('\n');
  const anchors = Object.fromEntries(Object.entries(marks).map(([name, line]) => [name, { line, sha256: sha(lines[line - 1]) }]));
  const code = helpers.map(([name]) => text[name]).join('\n') +
    '\nconst originalPromote = (' + text.promote + ');\nconst originalBaseline = (' + text.setIllustrationBaseline + ');\n';
  return { code, slices, anchors };
}

const ms = start => Math.round((performance.now() - start) * 1000) / 1000;

export async function capture() {
  const tools = program();
  const parent = process.env.SBS_REPO_ROOT ?? fileURLToPath(new URL('../../../../', import.meta.url));
  assert(isAbsolute(parent));
  const tsFile = process.env.SBS_RECOGNITION_TYPESCRIPT ?? join(parent, pin.repo, 'app/node_modules/typescript/lib/typescript.js');
  assert(isAbsolute(tsFile));
  let start = performance.now();
  assert.equal(sha(readFileSync(tsFile)), compiler.sha256);
  const compilerHash = ms(start);
  start = performance.now();
  const ts = createRequire(import.meta.url)(tsFile);
  const compilerLoad = ms(start);
  assert.equal(ts.version, compiler.version);
  start = performance.now();
  const bytes = execFileSync('git', ['-C', join(parent, pin.repo), 'show', pin.revision + ':' + pin.file], {
    env: { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0' },
    timeout: 10_000, maxBuffer: 1_000_000,
  });
  const git = ms(start);
  assert.equal(sha(bytes), pin.sha256);
  assert.equal(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'), pin.blob);
  start = performance.now();
  const { code, slices, anchors } = extract(ts, bytes);
  const locate = ms(start);
  start = performance.now();
  const compiled = ts.transpileModule(code, { reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
  assert(!(compiled.diagnostics ?? []).some(item => item.category === ts.DiagnosticCategory.Error), '切片转译失败');
  const sandbox = createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false } });
  new Script('const fixture = ' + JSON.stringify(fixture) + ';\n' + harness + '\n' + compiled.outputText)
    .runInContext(sandbox, { timeout: 1000 });
  const scripts = Object.fromEntries(Object.entries(entries).map(([name, statement]) =>
    [name, new Script(statement + '.then(value => JSON.stringify(value))')]));
  const prepare = ms(start);
  const probes = {}, execute = {};
  for (const [name, script] of Object.entries(scripts)) {
    start = performance.now();
    probes[name] = JSON.parse(await script.runInContext(sandbox, { timeout: 1000 }));
    execute[name] = ms(start);
  }
  assert.deepEqual(program(), tools);
  const body = { format, scope, source: { ...pin, slices, anchors }, compiler, program: tools, fixture,
    probes, timing: { git, compilerHash, compilerLoad, locate, prepare, execute } };
  return { ...body, seal: jsonDigest(body) };
}

function verifyProbes(probes) {
  const key = JSON.stringify([fixture.workspaceId, fixture.pageId, fixture.regionId]);
  assert.deepEqual(Object.keys(probes), Object.keys(entries));
  const { heldThenNormal: control, beforeTry: early, insideTry: late, getterReentry: getter } = probes;
  const returned = value => ({ kind: 'returned', value });
  assert.deepEqual(control.held.keys, [key]);
  assert.equal(control.held.inFlight, 1);
  assert.deepEqual(control.blocked, returned(false));
  assert.deepEqual(control.afterBlocked.keys, [key]);
  assert.equal(control.afterBlocked.calls.pending, 0);
  assert.deepEqual(control.promotion, returned(null));
  assert.deepEqual(control.normal, returned(true));
  assert.deepEqual([control.end.keys, control.end.pending, control.end.calls.apply], [[], [], 1]);

  assert.deepEqual(early.baseline, { kind: 'threw', message: 'fixture pending setter threw' });
  assert.deepEqual([early.afterBaseline.keys, early.afterBaseline.pending], [[key], []]);
  assert.deepEqual([early.afterBaseline.calls.pending, early.afterBaseline.calls.apply], [1, 0]);
  assert.deepEqual(early.promotion, { kind: 'threw', message: 'studio.alreadyQueued' });
  assert.equal(early.entered.calls.stub, 0);
  assert.deepEqual(early.end.keys, [key]);

  assert.deepEqual(late.baseline, returned(false));
  assert.deepEqual([late.afterBaseline.keys, late.afterBaseline.pending, late.afterBaseline.notices], [[], [], ['fixture apply threw']]);
  assert.deepEqual([late.afterBaseline.calls.pending, late.afterBaseline.calls.apply], [2, 1]);
  assert.equal(late.entered.calls.stub, 1);
  assert.deepEqual(late.promotion, returned(null));
  assert.deepEqual(late.end.keys, []);

  assert.deepEqual(getter.baseline, returned(true));
  assert.deepEqual([getter.afterBaseline.keys, getter.afterBaseline.inFlight, getter.afterBaseline.calls.stub], [[], 1, 1]);
  assert.deepEqual([getter.entered.keys, getter.entered.inFlight], [[key], 2]);
  assert.deepEqual([getter.afterReentered.keys, getter.afterReentered.inFlight], [[], 1]);
  assert.deepEqual([getter.reentered, getter.promotion, getter.end.keys], [returned(null), returned(null), []]);
}

export function verify(evidence = JSON.parse(readFileSync(file, 'utf8'))) {
  const { seal, ...body } = evidence;
  const expected = readFileSync(anchor, 'utf8').trim();
  assert.match(expected, /^[0-9a-f]{64}$/);
  assert.equal(seal, expected, '交叉入口归档锚不同');
  assert.equal(jsonDigest(body), expected, '交叉入口归档内容不同');
  assert.deepEqual([body.format, body.scope, body.compiler, body.program, body.fixture], [format, scope, compiler, program(), fixture]);
  const { slices, anchors, ...source } = body.source;
  assert.deepEqual(source, pin);
  assert.deepEqual(Object.fromEntries(Object.entries(anchors).map(([name, item]) => [name, item.line])), marks);
  assert.deepEqual(Object.keys(slices), ['promote', 'setIllustrationBaseline', 'illustrationMutationKey', 'baselineBasis', 'sameTarget']);
  assert.deepEqual([slices.promote.line, slices.setIllustrationBaseline.line, slices.setIllustrationBaseline.endLine], [916, 1414, 1485]);
  for (const position of [...Object.values(anchors), ...Object.values(slices)]) assert.match(position.sha256, /^[0-9a-f]{64}$/);
  const { execute, ...timing } = body.timing;
  assert.deepEqual(Object.keys(timing), ['git', 'compilerHash', 'compilerLoad', 'locate', 'prepare']);
  assert.deepEqual(Object.keys(execute), Object.keys(entries));
  assert([...Object.values(timing), ...Object.values(execute)].every(value => Number.isFinite(value) && value >= 0));
  verifyProbes(body.probes);
  return evidence;
}

if (import.meta.main) {
  try {
    const args = process.argv.slice(2);
    assert(args.length === 1 && ['--capture', '--verify'].includes(args[0]), '用法为 --capture 或 --verify');
    const evidence = args[0] === '--capture' ? await capture() : verify();
    console.log(JSON.stringify(evidence, null, 2));
  } catch (error) {
    process.stderr.write('交叉入口裁判失败。' + error.message.replace(/\/(?:Users|home|private|tmp|Volumes)\/\S+/g, '<work>') + '\n');
    process.exitCode = 1;
  }
}

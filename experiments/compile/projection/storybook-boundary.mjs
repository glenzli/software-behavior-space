import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { publishedPlan, readArchives } from './archives.mjs';
import { boundedControl, controlSeal, sha256 } from './controls.mjs';

const require = createRequire(import.meta.url);
const workspace = fileURLToPath(new URL('../../../', import.meta.url));
const evidence = new URL('./storybook-boundary.json', import.meta.url);
const compilerSha256 = '569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39';
const gitEnv = { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1',
  GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };

function comparison(cases) {
  const [first, second] = cases;
  const equalityPattern = row => {
    const known = new Map();
    return [...row.initial, row.undo.value].map(value => {
      if (!known.has(value)) known.set(value, known.size);
      return known.get(value);
    });
  };
  assert.deepEqual(first.before, second.before);
  assert.notEqual(first.undo.value, second.undo.value);
  const a = equalityPattern(first), b = equalityPattern(second);
  assert.deepEqual(a, b);
  return { sameVisibleBefore: true, sameValueReturned: false, sameEqualityPattern: true, patterns: [a, b] };
}

function capture({ spec, item }) {
  const repo = join(process.env.SBS_REPO_ROOT ?? resolve(workspace, '..'), item.repo);
  const forced = process.env.SBS_COMPILE_TYPESCRIPT ?? process.env.SBS_PROSPECTIVE_TYPESCRIPT;
  const candidates = forced ? [forced] : [repo, join(repo, 'app')].flatMap(directory => {
    try { return [require.resolve('typescript', { paths: [directory] })]; } catch { return []; }
  });
  const file = candidates.find(candidate => isAbsolute(candidate) && sha256(readFileSync(candidate)) === compilerSha256);
  assert(file, '缺少预注册的 TypeScript 工具链');
  const ts = require(file);
  assert.equal(ts.version, '6.0.3');
  const bytes = execFileSync('git', ['--no-replace-objects', '-C', repo, 'cat-file', 'blob', spec.revision + ':' + spec.file],
    { env: gitEnv, maxBuffer: 100000, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] });
  assert.equal(sha256(bytes), spec.sourceSha256);
  const ast = ts.createSourceFile(spec.file, bytes.toString('utf8'), ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
  assert.equal(ast.parseDiagnostics.length, 0);
  const classes = ast.statements.filter(node => ts.isClassDeclaration(node) && node.name?.text === 'ProjectHistory');
  assert.equal(classes.length, 1);
  const [node] = classes;
  assert(!node.heritageClauses?.length && node.members.every(member => !ts.isComputedPropertyName(member.name ?? node.name)
    && !member.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.StaticKeyword || modifier.kind === ts.SyntaxKind.Decorator)));
  const declaration = node.getText(ast);
  const { outputText, diagnostics } = ts.transpileModule(declaration, { fileName: 'history.ts', reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
  assert.equal(diagnostics.length, 0);
  assert.doesNotMatch(outputText, /\brequire\s*\(/);
  const schedule = spec.records.map(({ initial, injectCloneFailure }) => ({ initial, injectCloneFailure }));
  const sourceOfCalls = `
    const visible = history => ({canUndo:history.canUndo, canRedo:history.canRedo});
    function observe(operation) {
      try { return {kind:'returned',value:operation()}; }
      catch(error) { return {kind:'raised',type:error.name,message:error.message}; }
    }
    JSON.stringify(${JSON.stringify(schedule)}.map(({initial,injectCloneFailure}) => {
      let fail = false;
      const clone = value => { if (fail) throw Error('synthetic-clone-rejected'); return value; };
      const history = new exports.ProjectHistory(clone);
      history.reset(initial[0]);
      history.push(initial[1]);
      const before = visible(history);
      fail = injectCloneFailure;
      const undo = observe(() => history.undo());
      const afterUndo = visible(history);
      const record = {initial,injectCloneFailure,before,undo,afterUndo};
      if (injectCloneFailure) {
        fail = false;
        record.redo = observe(() => history.redo());
        record.afterRedo = visible(history);
      }
      return record;
    }));`;
  const code = '"use strict"; const exports = Object.create(null);\n' + outputText + sourceOfCalls;
  const parent = join(workspace, 'runs/compile/ts');
  mkdirSync(parent, { recursive: true });
  const work = mkdtempSync(join(parent, 'history-control-'));
  writeFileSync(join(work, 'history.ts'), declaration + '\n', { flag: 'wx' });
  writeFileSync(join(work, 'history.cjs'), code, { flag: 'wx' });
  const sandbox = vm.createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false } });
  return JSON.parse(new vm.Script(code, { filename: 'history.cjs' }).runInContext(sandbox, { timeout: 500 }));
}

const args = process.argv.slice(2);
const checking = args[0] === '--check';
if (checking) args.shift();
assert(args.length === 0 || (args.length === 2 && args[0] === '--seal'), '用法 storybook-boundary.mjs [--check] [--seal <plan sha>]');
const { plan, run } = readArchives(args[1] ?? publishedPlan);
const control = boundedControl(plan, 'storybook');
const { spec, at } = control;
assert.equal(at.extraction.ok, false);
const expected = { kind: 'storybook-injected-clone-control', controlPlan: controlSeal, plan: plan.seal, run: run.seal,
  revision: spec.revision, sources: at.extraction.sources, entry: spec.entry, cases: spec.records, comparison: comparison(spec.records) };
if (checking) assert.deepEqual(JSON.parse(readFileSync(evidence, 'utf8')), expected, '独立控制与封存预期不同');
else {
  const cases = capture(control);
  const recorded = { ...expected, cases, comparison: comparison(cases) };
  assert.deepEqual(recorded, expected, 'Storybook 原件观察与预先封存的录制不同');
  writeFileSync(evidence, JSON.stringify(recorded, null, 2) + '\n', { flag: 'wx' });
}
console.log(JSON.stringify({ status: checking ? 'verified' : 'observed', cases: 3, extraction: 'still-unsupported' }));

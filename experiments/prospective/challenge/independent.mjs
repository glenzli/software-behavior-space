import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { verifyBundle } from '../../../src/prospective/records.mjs';

const here = new URL('.', import.meta.url);
const project = fileURLToPath(new URL('../../../', import.meta.url));
const require = createRequire(import.meta.url);
const publishedPlan = '52606abe11fe744b43f1275a2f8df937ea3d24f394a2c9fd64c8ddef193bfc1a';
const compilerHash = '569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39';
const file = 'app/src/utils/fonts.ts';
const name = 'getFontFamilyStack';
const unit = file + '#' + name;
const hash = value => createHash('sha256').update(value).digest('hex');
const json = relative => JSON.parse(readFileSync(new URL(relative, here), 'utf8'));

function original(repo, revision) {
  const env = { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1',
    GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
  return execFileSync('git', ['--no-replace-objects', '-C', repo, 'show', revision + ':' + file],
    { env, maxBuffer: 300_000, timeout: 8000 });
}

function inspectInitialization(ts, source) {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  assert.equal(ast.parseDiagnostics.length, 0);
  function literal(node) {
    if (ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)) return true;
    if ([ts.SyntaxKind.NullKeyword, ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword].includes(node.kind)) return true;
    if (ts.isAsExpression(node)) return literal(node.expression);
    if (ts.isArrayLiteralExpression(node)) return node.elements.every(literal);
    if (ts.isObjectLiteralExpression(node)) return node.properties.every(property => ts.isPropertyAssignment(property)
      && !ts.isComputedPropertyName(property.name) && literal(property.initializer));
    return false;
  }
  const entries = [];
  const declared = new Set();
  let exported = null;
  for (const statement of ast.statements) {
    if (ts.isImportDeclaration(statement)) {
      assert(statement.importClause?.isTypeOnly, '禁止运行运行时导入');
      entries.push({ kind: 'type-only import', line: ast.getLineAndCharacterOfPosition(statement.getStart()).line + 1 });
    } else if (ts.isFunctionDeclaration(statement) && statement.name) {
      declared.add(statement.name.text);
      if (statement.name.text === name) {
        assert(statement.modifiers?.some(node => node.kind === ts.SyntaxKind.ExportKeyword));
        assert(!exported, '重名目标');
        exported = statement;
      }
    } else {
      assert(ts.isVariableStatement(statement) && (statement.declarationList.flags & ts.NodeFlags.Const), '未审查的模块初始化');
      for (const declaration of statement.declarationList.declarations) {
        assert(ts.isIdentifier(declaration.name) && declaration.initializer);
        declared.add(declaration.name.text);
        const init = declaration.initializer;
        let kind;
        if (literal(init)) kind = 'literal';
        else if (ts.isArrowFunction(init)) kind = 'function creation';
        else if (ts.isNewExpression(init) && ts.isIdentifier(init.expression) && init.expression.text === 'Set'
            && init.arguments?.length === 1 && ts.isArrayLiteralExpression(init.arguments[0])
            && init.arguments[0].elements.every(ts.isStringLiteral)) kind = 'native Set of literal strings';
        else throw Error('未审查的模块初始化 ' + declaration.name.text);
        entries.push({ kind, binding: declaration.name.text, line: ast.getLineAndCharacterOfPosition(declaration.getStart()).line + 1 });
      }
    }
  }
  assert(!declared.has('Set'));
  assert(exported);
  return { entryLine: ast.getLineAndCharacterOfPosition(exported.getStart()).line + 1, entries };
}

function inputLiteral(input) {
  assert.equal(input.args.length, 1);
  const slot = input.args[0];
  if (slot.kind === 'undefined') return 'void 0';
  assert(slot.kind === 'string' && typeof slot.value === 'string' && slot.value.length <= 96);
  return JSON.stringify(slot.value);
}

function execute(ts, bytes, cases, work, side) {
  const source = bytes.toString();
  assert(bytes.equals(Buffer.from(source)));
  const init = inspectInitialization(ts, source);
  const { outputText, diagnostics } = ts.transpileModule(source, {
    fileName: 'fonts.ts', reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  assert.equal(diagnostics.length, 0);
  assert(!/\brequire\s*\(/.test(outputText));
  // Use the complete original module, with a fresh local exports object and no importer.
  const text = '"use strict"; const exports = Object.create(null);\n' + outputText + '\n['
    + cases.map(item => 'exports.' + name + '(' + inputLiteral(item.input) + ')').join(',\n') + '];';
  writeFileSync(path.join(work, side + '-fonts.ts'), bytes, { flag: 'wx' });
  writeFileSync(path.join(work, side + '-module.cjs'), text, { flag: 'wx' });
  const output = new vm.Script(text, { filename: side + '/fonts.ts' }).runInNewContext(Object.create(null), {
    timeout: 500, codeGeneration: { strings: false, wasm: false },
  });
  assert.equal(output.length, 12);
  assert(output.every(output => typeof output === 'string'));
  return { strings: Array.from(output), release: { sha256: hash(bytes), outputSha256: hash(outputText), ...init } };
}

function observed(row) {
  assert(row?.value && row.value.return?.kind === 'string');
  assert.equal(typeof row.value.return.value, 'string');
  assert.deepEqual(row.value.effects, []);
  return row.value.return.value;
}

const args = process.argv.slice(2);
assert(args.length === 0 || (args.length === 1 && args[0] === '--check'),
  '用法 node independent.mjs [--check]');
const bundle = { frozen: json('evidence/freeze.json'), plan: json('evidence/plan.json'),
  run: json('evidence/run.json'), audit: json('evidence/audit.json') };
const verification = verifyBundle(bundle, publishedPlan);
assert.equal(verification.stage, 'audit');
const [entry] = bundle.plan.pairs;
assert.equal(entry.pair.repo, 'storybook-co-editor');
const cases = entry.static.cases.filter(row => row.kind === 'real' && row.unit === unit);
assert.equal(cases.length, 12);
const root = process.env.SBS_REPO_ROOT ?? path.dirname(project);
const repo = path.join(root, entry.pair.repo);
const compiler = process.env.SBS_PROSPECTIVE_TYPESCRIPT ?? require.resolve('typescript', { paths: [repo, path.join(repo, 'app')] });
assert(path.isAbsolute(compiler));
assert.equal(hash(readFileSync(compiler)), compilerHash);
const ts = require(compiler);
assert.equal(ts.version, '6.0.3');
const scratch = path.join(project, 'runs', 'prospective', 'challenge');
mkdirSync(scratch, { recursive: true });
const work = mkdtempSync(path.join(scratch, 'independent-'));
const old = execute(ts, original(repo, entry.pair.base), cases, work, 'before');
const now = execute(ts, original(repo, entry.pair.target), cases, work, 'after');
const look = rows => new Map(rows.map(row => [row.id, row]));
const baseline = look(entry.old.result.rows);
const selected = look(bundle.run.batches[0].target.result.rows);
const full = look(bundle.audit.batches[0].target.result.rows);
const decisions = look(bundle.plan.decisions.pairs[0].decisions);
const checks = cases.map((item, index) => {
  const { id, input } = item;
  assert.equal(old.release.sha256, item.before.source);
  assert.equal(now.release.sha256, item.after.source);
  assert.equal(old.release.entryLine, item.before.line);
  assert.equal(now.release.entryLine, item.after.line);
  const decision = decisions.get(id);
  const earlier = old.strings[index];
  const later = now.strings[index];
  assert.equal(earlier, observed(baseline.get(id)), '旧版独立对照不符 ' + id);
  assert.equal(later, observed(full.get(id)), '全量独立对照不符 ' + id);
  if (decision.action === 'reuse') {
    assert(!selected.has(id));
    assert.equal(later, earlier, '沿用项的独立观察不符 ' + id);
  } else {
    assert.equal(decision.action, 'evaluate');
    assert.equal(later, observed(selected.get(id)), '选中执行的独立观察不符 ' + id);
  }
  return { id, input, action: decision.action, before: earlier, after: later, same: earlier === later,
    targetSelected: selected.has(id), matchesOriginalAudit: true };
});
const evidence = {
  schema: 1, plan: publishedPlan, audit: verification.audit, compiler: { version: ts.version, sha256: compilerHash },
  unit, revisions: { before: entry.pair.base, after: entry.pair.target }, fullModules: { before: old.release, after: now.release },
  counts: { inputs: checks.length, originalInvocations: checks.length * 2, selected: checks.filter(row => row.targetSelected).length,
    reused: checks.filter(row => !row.targetSelected).length, changed: checks.filter(row => !row.same).length },
  checks,
};
const output = new URL('./independent.json', here);
if (args.length) assert.deepEqual(evidence, parseSealed(output), '独立对照与归档不一致');
else writeFileSync(output, JSON.stringify(evidence, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ work: path.relative(project, work), ...evidence.counts }, null, 2));

function parseSealed(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

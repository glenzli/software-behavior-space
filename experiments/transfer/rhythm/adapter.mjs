import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { auditObservations } from './observations.mjs';

const require = createRequire(import.meta.url);
const modulePath = 'src/music/passageVersions.ts';
const testPath = 'src/music/passageVersions.test.ts';
const target = modulePath + '#storePassageVersion';
const depth = 3;
const inputs = [
  { id: 'select-default', scope: 'main', fixture: 'implicit', mode: 'default' },
  { id: 'hold-distinct', scope: 'main', fixture: 'distinct', mode: 'hold' },
  { id: 'select-distinct', scope: 'main', fixture: 'distinct', mode: 'default' },
  { id: 'hold-equivalent', scope: 'main', fixture: 'explicit-default', mode: 'hold' },
  { id: 'select-equivalent', scope: 'main', fixture: 'explicit-default', mode: 'default' },
  { id: 'select-explicit', scope: 'main', fixture: 'implicit', mode: 'advance' },
  { id: 'select-other', scope: 'other', fixture: 'distinct', mode: 'default' },
  { id: 'hold-baseline', scope: 'main', fixture: 'empty', mode: 'hold' },
];
const commonInputs = inputs.filter(({ mode }) => mode === 'default');
const track = 'synthetic-track';
const fixtures = {
  empty: [],
  implicit: [{ start: 0, duration: 480, pitches: [60] }],
  'explicit-default': [{ start: 0, duration: 480, pitches: [60], voice: 1, velocities: [84] }],
  distinct: [{ start: 0, duration: 480, pitches: [60], velocities: [85] }],
};

export const spec = {
  id: 'rhythm',
  repo: 'rhythm',
  language: 'TypeScript',
  before: '86c7744dcb4d6bcbffa48cb544fb8b85420e9320',
  after: '9483e6be8068c418273ae5a27abfb9c343f49894',
  question: '迟到的乐段候选入库后，是否保留已有工作版本并按内容复用候选？',
  observe: ['各乐段工作版本 ID', '按入库顺序排列的候选 ID 和合成内容', '结果是否复用原数组'],
  actions: inputs.map(({ id }) => id),
  unknown: ['应用层为何判定结果迟到、真实调度与保存重开', '任意内容、无效数据、长前缀和 UI/音频行为'],
};

function sha(value) {
  return createHash('sha256').update(value).digest('hex');
}

function write(root, relative, content) {
  const file = path.join(root, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
  return file;
}

function snapshotSources(repo, revision, root, ts) {
  const sources = new Map();
  function read(file) {
    if (sources.has(file)) return;
    const raw = execFileSync('git', ['-C', repo, 'show', revision + ':' + file]);
    const ast = ts.createSourceFile(file, raw.toString(), ts.ScriptTarget.Latest, true);
    assert.equal(ast.parseDiagnostics.length, 0, file);
    sources.set(file, { raw, dependencies: [] });
    write(root, file, raw);
    for (const statement of ast.statements) {
      if (!ts.isImportDeclaration(statement) || statement.importClause?.isTypeOnly) continue;
      const dependency = statement.moduleSpecifier.text;
      if (dependency === 'vitest' && file === testPath) continue;
      assert(dependency.startsWith('.'), 'unexpected runtime import: ' + dependency);
      const imported = path.posix.normalize(path.posix.join(path.posix.dirname(file), dependency)) + '.ts';
      assert(imported.startsWith('src/'));
      sources.get(file).dependencies.push(imported);
      read(imported);
    }
  }
  read(modulePath);
  read(testPath);
  return sources;
}

function selectedDeclarations(ts, root) {
  const program = ts.createProgram([path.join(root, modulePath)], {
    types: [], noLib: true, module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
  });
  const checker = program.getTypeChecker();
  const file = program.getSourceFile(path.join(root, modulePath));
  const initial = file.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'storePassageVersion');
  assert(initial);

  function declarationOf(node) {
    let symbol = checker.getSymbolAtLocation(node);
    if (symbol?.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    const decl = symbol?.valueDeclaration;
    if (!decl?.getSourceFile().fileName.startsWith(root + path.sep)) return;
    const topFunction = ts.isFunctionDeclaration(decl) && ts.isSourceFile(decl.parent);
    const topVariable = ts.isVariableDeclaration(decl) && ts.isSourceFile(decl.parent.parent.parent);
    if (topFunction || topVariable) return decl;
  }

  const units = new Map();
  function visit(decl) {
    const relative = path.relative(root, decl.getSourceFile().fileName);
    const id = relative + '#' + decl.name.getText();
    if (units.has(id)) return id;
    const unit = { decl, dependencies: [] };
    units.set(id, unit);
    const dependencies = new Set();
    function walk(node) {
      if (ts.isTypeNode(node)) return;
      if (ts.isIdentifier(node)) {
        const dependency = declarationOf(node);
        if (dependency && dependency !== decl) dependencies.add(visit(dependency));
      }
      ts.forEachChild(node, walk);
    }
    walk(decl);
    unit.dependencies = [...dependencies].sort();
    return id;
  }
  visit(initial);
  return units;
}

function astFacts(ts, decl) {
  const branches = [];
  function walk(node) {
    if (ts.isIfStatement(node)) branches.push('if');
    if (ts.isConditionalExpression(node)) branches.push('conditional');
    if (ts.isReturnStatement(node)) branches.push('return');
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) {
      branches.push('nullish');
    }
    ts.forEachChild(node, walk);
  }
  walk(decl);
  return {
    kind: ts.isFunctionDeclaration(decl) ? 'function' : 'value',
    parameters: decl.parameters?.map(parameter => [parameter.name.getText(), parameter.initializer?.getText() ?? null]) ?? [],
    branches,
  };
}

function analyze(ts, root, cache = {}) {
  const declarations = selectedDeclarations(ts, root);
  const units = {};
  const reused = [];
  function extract(id, active = new Set()) {
    if (units[id]) return units[id];
    assert(!active.has(id), 'cyclic value dependency needs a cache policy');
    const { decl, dependencies } = declarations.get(id);
    const syntax = sha(decl.getText());
    const keys = dependencies.map(dependency => extract(dependency, new Set([...active, id])).key);
    const key = sha(JSON.stringify([ts.version, syntax, dependencies, keys]));
    if (cache[id]?.key === key) {
      reused.push(id);
      units[id] = cache[id];
    } else {
      units[id] = { syntax, dependencies, key, facts: astFacts(ts, decl) };
    }
    return units[id];
  }
  for (const id of [...declarations.keys()].sort()) extract(id);
  return { units, reused: reused.sort() };
}

function compile(ts, sources, root, transform = (_, source) => source) {
  write(root, 'package.json', '{"type":"commonjs"}');
  for (const [file, { raw }] of sources) {
    if (file === testPath) continue;
    const result = ts.transpileModule(transform(file, raw.toString()), {
      fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      reportDiagnostics: true,
    });
    assert.equal(result.diagnostics.length, 0, file);
    write(root, file.replace(/\.ts$/, '.js'), result.outputText);
  }
  return require(path.join(root, modulePath.replace(/\.ts$/, '.js'))).storePassageVersion;
}

function nativeTests(repo, root) {
  const manifest = require.resolve('vitest/package.json', { paths: [repo] });
  const directory = path.dirname(manifest);
  const { version, bin } = JSON.parse(readFileSync(manifest, 'utf8'));
  const cli = path.join(directory, bin.vitest);
  const entry = require.resolve('vitest', { paths: [repo] });
  // The config and Vite cache stay in the copy. Only the installed runner is shared read-only.
  const config = write(root, 'vitest.config.mjs', 'export default ' + JSON.stringify({
    cacheDir: path.join(root, '.vite-cache'),
    resolve: { alias: { vitest: path.join(path.dirname(entry), 'dist', 'index.js') } },
    test: { maxWorkers: 1, fileParallelism: false },
  }));
  const report = path.join(root, 'native-results.json');
  execFileSync(process.execPath, [cli, 'run', testPath, '--config', config, '--configLoader', 'runner',
    '--reporter=json', '--outputFile', report], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  const result = JSON.parse(readFileSync(report, 'utf8'));
  return {
    version,
    passed: result.numPassedTests,
    cases: result.testResults.flatMap(file => file.assertionResults.map(({ title, status }) => ({ title, status }))),
  };
}

function take(id, fixture) {
  return { id, prompt: 'fixture:' + id, tracks: [{ id: track, instrument: 'piano', measures: [structuredClone(fixtures[fixture])] }] };
}

function observation(groups) {
  return groups.map(group => [
    group.scope.barIds[0], group.workingId ?? null,
    group.versions.map(take => {
      const match = Object.entries(fixtures).find(([, notes]) =>
        JSON.stringify(notes) === JSON.stringify(take.tracks[0].measures[0]));
      assert(match, 'unrecognized source output');
      return [take.id, match[0]];
    }),
  ]);
}

function callOriginal(store, groups, action) {
  const scope = { barIds: [action.scope], trackIds: [track], meter: '4/4' };
  const args = [groups, scope, take('base-' + action.scope, 'empty'), take(action.id, action.fixture)];
  if (action.mode === 'default') return store(...args);
  return store(...args, action.mode === 'advance');
}

function sourceRows(store, actions) {
  const rows = [];
  function visit(previous, prefix) {
    if (prefix.length === depth) return;
    for (const action of actions) {
      const result = callOriginal(store, previous, action);
      const next = [...prefix, action.id];
      rows.push([next, observation(result), previous === result]);
      visit(result, next);
    }
  }
  visit([], []);
  return rows;
}

function abstractStep(groups, { id, scope, fixture, mode }) {
  const equality = { empty: 0, implicit: 1, 'explicit-default': 1, distinct: 2 };
  const index = groups.findIndex(([key]) => scope === key);
  if (index === -1) {
    return { groups: [...groups, [scope, mode === 'hold' ? null : id, [['base-' + scope, 'empty'], [id, fixture]]]], shared: false };
  }
  const [, working, versions] = groups[index];
  const equal = versions.find(([, stored]) => equality[stored] === equality[fixture]);
  const nextWorking = mode === 'hold' ? working : equal?.[0] ?? id;
  if (equal && nextWorking === working) return { groups, shared: true };
  const candidates = equal ? versions : [...versions, [id, fixture]];
  return { groups: groups.with(index, [scope, nextWorking, candidates]), shared: false };
}

function abstractRows(actions) {
  const table = new Map();
  for (let length = 1; length <= depth; length++) {
    const prefixes = length === 1 ? [[]] : [...table.values()].filter(row => row[0].length === length - 1).map(row => row[0]);
    for (const prefix of prefixes) {
      const groups = table.get(prefix.join('/'))?.[1] ?? [];
      for (const action of actions) {
        const next = [...prefix, action.id];
        const result = abstractStep(groups, action);
        table.set(next.join('/'), [next, result.groups, result.shared]);
      }
    }
  }
  return table;
}

function rowAt(rows, prefix) {
  const row = rows.find(([actions]) => actions.join('/') === prefix.join('/'));
  assert(row, 'missing trace ' + prefix.join('/'));
  return row;
}

function workingGroups(groups) {
  return groups.map(([scope, working]) => [scope, working]);
}

export function challenges(evidence) {
  const rows = evidence.versions.after.rows;
  const reply = 'select-distinct';
  const prefixes = [['select-default'], ['select-default', 'hold-distinct'], ['select-default', 'hold-equivalent']];
  return prefixes.map((prefix, index) => {
    const [, current] = rowAt(rows, prefix);
    const [, later] = rowAt(rows, [...prefix, reply]);
    return {
      id: 'rhythm-pool-' + index,
      scope: 'Rhythm ' + spec.after + ' / 工作版本',
      prefix: prefix.join(' → '),
      coarse: workingGroups(current),
      facets: { candidatePool: current.map(([scope, , versions]) => [scope, versions]) },
      continuation: reply,
      answer: workingGroups(later),
    };
  });
}

function sourceManifest(sources) {
  return Object.fromEntries([...sources].sort(([a], [b]) => a.localeCompare(b))
    .map(([file, { raw, dependencies }]) => [file, { sha256: sha(raw), dependencies }]));
}

function localTypeScript(repo) {
  return require(require.resolve('typescript', { paths: [repo] }));
}

function forceAdvance(ts, file, source) {
  if (file !== modulePath) return source;
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const store = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'storePassageVersion');
  const conditionals = [];
  function walk(node) {
    if (ts.isConditionalExpression(node) && node.condition.getText() === 'advanceWorkingVersion'
        && node.whenFalse.getText() === 'group.workingId') conditionals.push(node);
    ts.forEachChild(node, walk);
  }
  walk(store);
  assert.equal(conditionals.length, 1);
  const { condition } = conditionals[0];
  return source.slice(0, condition.getStart(ast)) + 'true' + source.slice(condition.getEnd());
}

function changeVersionMatch(ts, file, source) {
  if (file !== modulePath) return source;
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const store = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'storePassageVersion');
  const matches = [];
  function walk(node) {
    if (ts.isPropertyAccessExpression(node) && node.name.text === 'find'
        && node.expression.getText() === 'previous?.versions') matches.push(node.name);
    ts.forEachChild(node, walk);
  }
  walk(store);
  assert.equal(matches.length, 1, 'the negative control must change only the candidate lookup');
  const [at] = matches;
  return source.slice(0, at.getStart(ast)) + 'findLast' + source.slice(at.getEnd());
}

export async function captureLastMatchControl({ repo, work }) {
  assert(path.isAbsolute(repo) && path.isAbsolute(work));
  assert.deepEqual(readdirSync(work), []);
  const ts = localTypeScript(repo);
  const sources = snapshotSources(repo, spec.after, path.join(work, 'source'), ts);
  const original = compile(ts, sources, path.join(work, 'original'));
  const changed = compile(ts, sources, path.join(work, 'last'),
    (file, source) => changeVersionMatch(ts, file, source));
  const earlier = inputs.find(action => action.id === 'hold-baseline');
  const later = { id: 'promote-empty-new-id', scope: 'main', fixture: 'empty', mode: 'default' };
  function trace(store) {
    const before = callOriginal(store, [], earlier);
    return { before: observation(before), after: observation(callOriginal(store, before, later)) };
  }
  return {
    revision: spec.after, sourceSha256: sha(sources.get(modulePath).raw), edit: 'versions.find → versions.findLast',
    actions: [earlier, later], original: trace(original), changed: trace(changed),
  };
}

export function verifyLastMatchControl(control, evidence) {
  assert.equal(control.revision, spec.after);
  assert.equal(control.sourceSha256, evidence.versions.after.files[modulePath].sha256);
  assert.equal(control.edit, 'versions.find → versions.findLast');
  assert.deepEqual(control.actions, [
    inputs.find(action => action.id === 'hold-baseline'),
    { id: 'promote-empty-new-id', scope: 'main', fixture: 'empty', mode: 'default' },
  ]);
  const [, before] = rowAt(evidence.versions.after.rows, ['hold-baseline']);
  assert.deepEqual(control.original.before, before);
  assert.deepEqual(control.changed.before, before);
  assert.deepEqual(control.original.after, [['main', 'base-main', before[0][2]]]);
  assert.deepEqual(control.changed.after, [['main', 'hold-baseline', before[0][2]]]);
}

export async function capture({ repo, work }) {
  assert(path.isAbsolute(repo) && path.isAbsolute(work));
  assert.deepEqual(readdirSync(work), []);
  const ts = localTypeScript(repo);
  const versions = {};
  let previous = {};
  let incremental;
  let negative;
  for (const [label, revision] of [['before', spec.before], ['after', spec.after]]) {
    const root = path.join(work, label);
    const sources = snapshotSources(repo, revision, root, ts);
    const full = analyze(ts, root);
    const store = compile(ts, sources, path.join(work, 'compiled-' + label));
    const signature = full.units[target].facts.parameters;
    assert.equal(signature.length, label === 'before' ? 4 : 5);
    versions[label] = { revision, files: sourceManifest(sources), units: full.units,
      native: nativeTests(repo, root), rows: sourceRows(store, label === 'before' ? commonInputs : inputs) };
    if (label === 'after') {
      const result = analyze(ts, root, previous);
      assert.deepEqual(result.units, full.units);
      incremental = { reused: result.reused, units: result.units };
      const mutant = compile(ts, sources, path.join(work, 'compiled-mutant'), (file, source) => forceAdvance(ts, file, source));
      const prefix = ['select-default', 'hold-distinct'];
      negative = { edit: 'force-advance-existing-group', prefix, row: rowAt(sourceRows(mutant, inputs), prefix) };
    }
    previous = full.units;
  }
  return { schema: 1, typescript: ts.version, depth, fixtures, inputs, versions, incremental, negative };
}

function verifyUnitGraph(units, version) {
  assert(units[target]);
  for (const [id, unit] of Object.entries(units)) {
    assert.match(unit.syntax, /^[a-f\d]{64}$/);
    const keys = unit.dependencies.map(dependency => {
      assert(units[dependency], id + ' 缺少依赖 ' + dependency);
      return units[dependency].key;
    });
    assert.equal(unit.key, sha(JSON.stringify([version, unit.syntax, unit.dependencies, keys])));
  }
}

export function verify(evidence) {
  assert.equal(evidence.schema, 1);
  assert.equal(evidence.depth, depth);
  assert.deepEqual(evidence.fixtures, fixtures);
  assert.deepEqual(evidence.inputs, inputs);
  const { before, after } = evidence.versions;
  assert.equal(before.revision, spec.before);
  assert.equal(after.revision, spec.after);
  assert.match(evidence.typescript, /^\d+\.\d+\.\d+$/);
  for (const [version, actionSet, expectedCount] of [[before, commonInputs, 5], [after, inputs, 7]]) {
    assert(version.files[modulePath] && version.files[testPath]);
    for (const file of Object.values(version.files)) {
      assert.match(file.sha256, /^[a-f\d]{64}$/);
      assert(file.dependencies.every(dependency => version.files[dependency]));
    }
    verifyUnitGraph(version.units, evidence.typescript);
    assert.equal(version.native.passed, expectedCount);
    assert.equal(version.native.cases.length, expectedCount);
    assert(version.native.cases.every(test => test.status === 'passed'));
    const independentlyComputed = abstractRows(actionSet);
    assert.equal(version.rows.length, independentlyComputed.size);
    for (const row of version.rows) {
      const key = row[0].join('/');
      assert.deepEqual(row, independentlyComputed.get(key), key);
      independentlyComputed.delete(key);
    }
    assert.equal(independentlyComputed.size, 0);
  }
  assert.deepEqual(before.units[target].facts.parameters, [['groups', null], ['scope', null], ['before', null], ['after', null]]);
  assert.deepEqual(after.units[target].facts.parameters, [...before.units[target].facts.parameters, ['advanceWorkingVersion', 'true']]);
  const afterLookup = new Map(after.rows.map(row => [row[0].join('/'), row]));
  for (const row of before.rows) assert.deepEqual(row, afterLookup.get(row[0].join('/')), 'default compatibility');
  assert.deepEqual(evidence.incremental.units, after.units);
  const reused = Object.keys(after.units).filter(id => after.units[id].key === before.units[id]?.key).sort();
  assert.deepEqual(evidence.incremental.reused, reused);
  assert(reused.length > 0 && !reused.includes(target));
  assert.notEqual(before.files[modulePath].sha256, after.files[modulePath].sha256);
  assert.equal(before.units[modulePath + '#samePassage'].key, after.units[modulePath + '#samePassage'].key);

  const rows = challenges(evidence);
  assert.deepEqual(rows[0].coarse, rows[1].coarse);
  assert.deepEqual(rows[0].coarse, rows[2].coarse);
  assert.notDeepEqual(rows[0].facets, rows[1].facets);
  assert.deepEqual(rows[0].facets, rows[2].facets);
  assert.notDeepEqual(rows[0].answer, rows[1].answer);
  assert.deepEqual(rows[0].answer, rows[2].answer);

  const negative = evidence.negative;
  assert.equal(negative.edit, 'force-advance-existing-group');
  assert.deepEqual(negative.prefix, ['select-default', 'hold-distinct']);
  const correct = rowAt(after.rows, negative.prefix);
  const wrong = structuredClone(correct);
  wrong[1][0][1] = 'hold-distinct';
  assert.deepEqual(negative.row, wrong);
  assert.notDeepEqual(negative.row, correct);

  return {
    summary: '同一工作版本可隐藏迟到候选。随后选择相同内容时，有候选的历史复用既有 ID，另一条历史生成新 ID。',
    commonDefaultTraces: before.rows.length,
    currentTraces: after.rows.length,
    maxSteps: evidence.depth,
    reusedAstUnits: reused.length,
    recomputedAstUnits: Object.keys(after.units).length - reused.length,
    nativeTests: { before: before.native.passed, after: after.native.passed },
    shortestContinuationSteps: 1,
    witness: rows.slice(0, 2),
    negativeControlDetected: true,
    observedCorpus: auditObservations(spec, evidence),
    unsupportedBefore: inputs.filter(({ mode }) => mode !== 'default').map(({ id }) => id),
  };
}

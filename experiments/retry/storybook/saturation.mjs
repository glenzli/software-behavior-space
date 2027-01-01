import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import vm from 'node:vm';
import { prepareInvocation, prepareProgram, runStep } from '../../../src/retry/ir.mjs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { extract } from './frontend.mjs';
import { flatState, verifyPlan } from './plan.mjs';
import { sha256 } from './source.mjs';

const base = new URL('./', import.meta.url);
const workspace = fileURLToPath(new URL('../../../', import.meta.url));
const mainFile = new URL('./plan.json', base);
const planFile = new URL('./saturation-plan.json', base);
const evidenceFile = new URL('./saturation-evidence.json', base);
const contractSha256 = '8992cefcc48a7bc719222c1e173c2823da97ec34a83eda36df28a34ae5a2b820';
const entries = ['A', 'B', 'C', 'D'];
const schedules = { direct: ['undo'], pair: ['redo', 'undo'], saturate: ['redo', 'redo', 'undo', 'undo'], baseline: ['undo'] };

function schedulePlan(main) {
  const contract = readFileSync(new URL('../contracts/resume.json', base));
  assert.equal(sha256(contract), contractSha256);
  assert.deepEqual(JSON.parse(contract).initial.map(row => row.state), [1, 2].map(index => flatState({ index, entries })));
  const make = (strategy, index, output, cursor, cloneValues) => ({ strategy, initialIndex: index,
    actions: schedules[strategy], expected: { output, cursor, cloneValues } });
  const expected = [
    make('baseline', 2, 'B', 1, ['B']),
    make('direct', 1, 'A', 0, ['A']), make('direct', 2, 'B', 1, ['B']),
    make('pair', 1, 'B', 1, ['C', 'B']), make('pair', 2, 'C', 2, ['D', 'C']),
    make('saturate', 1, 'B', 1, ['C', 'D', 'C', 'B']), make('saturate', 2, 'B', 1, ['D', 'C', 'B']),
  ];
  const cases = ['pure', 'counted'].flatMap(profile => expected.map(item => ({ ...item, profile,
    expected: { ...item.expected, cloneValues: profile === 'pure' ? [] : item.expected.cloneValues } })));
  const core = 'src/retry/ir.mjs';
  assert.equal(sha256(readFileSync(resolve(workspace, core))), main.program[core]);
  const data = { format: 'sbs.storybook-saturation-plan/1', main: main.seal, revision: main.extraction.revision,
    source: main.extraction.sources[0], scriptSha256: sha256(readFileSync(new URL('./saturation.mjs', base))), contractSha256, entries, cases,
    scope: 'manual legal starting cursors; no concurrent actions; counted profile logs the projected clone arguments' };
  return { ...data, seal: jsonDigest(data) };
}

function recompute(main, plan) {
  const program = prepareProgram(main.extraction.ir);
  const sourceFiles = new Set(main.extraction.sources.map(row => row.file));
  return plan.cases.map(test => {
    let state = flatState({ entries: plan.entries, index: test.initialIndex });
    const trail = [];
    for (const op of test.actions) {
      const call = prepareInvocation(program, { op, input: { cloneEmits: test.profile === 'counted' }, calls: { clone: 'ok' } });
      const current = runStep(program, state, [], call, { sourceFiles });
      assert.equal(current.exit.kind, 'return');
      const cloneValues = current.events.map(event => {
        assert.equal(event.event, 'clone-observed');
        return event.values[0];
      });
      trail.push({ op, before: state.index, after: current.state.index, result: current.exit.result, cloneValues });
      state = current.state;
    }
    const { after: cursor, result: output } = trail.at(-1);
    const cloneValues = trail.flatMap(row => row.cloneValues);
    assert.deepEqual({ output, cursor, cloneValues }, test.expected);
    return { strategy: test.strategy, initialIndex: test.initialIndex, profile: test.profile, output, cursor, cloneValues, trail };
  });
}

function nativeScript(plan, realClone) {
  return plan.cases.map(test => {
    let recording = false;
    let segment = [];
    const clone = test.profile === 'pure' ? realClone : value => {
      if (recording) segment.push(value);
      return realClone(value);
    };
    const history = new exports.ProjectHistory(clone, 50, () => false);
    history.reset(plan.entries[0]);
    for (const value of plan.entries.slice(1)) history.push(value);
    for (let step = plan.entries.length - 1; step > test.initialIndex; step--) history.undo();
    if (history.index !== test.initialIndex) throw Error('saturation fixture did not reach the declared cursor');
    recording = true;
    const trail = test.actions.map(op => {
      segment = [];
      const before = history.index;
      const result = history[op]();
      return { op, before, after: history.index, result, cloneValues: segment };
    });
    const { after: cursor, result: output } = trail.at(-1);
    return { strategy: test.strategy, initialIndex: test.initialIndex, profile: test.profile, output, cursor,
      cloneValues: trail.flatMap(item => item.cloneValues), trail };
  });
}

function execute(repo, main, plan) {
  const original = extract(repo);
  assert.deepEqual(original.report, main.extraction);
  const { ts, unit, structure, context } = original;
  const declaration = structure.definition.getText(unit.ast);
  const { outputText, diagnostics } = ts.transpileModule(declaration, { fileName: 'history.ts', reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
  assert.equal(diagnostics.length, 0);
  assert.doesNotMatch(outputText, /\brequire\s*\(/);
  const text = '"use strict"; const exports=Object.create(null);\n' + outputText
    + '\nJSON.stringify((' + nativeScript.toString() + ')(' + JSON.stringify(plan) + ',' + context.clone + '));';
  const parent = resolve(workspace, 'runs/retry/storybook');
  mkdirSync(parent, { recursive: true });
  const work = mkdtempSync(join(parent, 'saturate-'));
  writeFileSync(join(work, 'history.ts'), declaration + '\n', { flag: 'wx' });
  writeFileSync(join(work, 'saturate.cjs'), text, { flag: 'wx' });
  const sandbox = vm.createContext(Object.assign(Object.create(null), { structuredClone }),
    { codeGeneration: { strings: false, wasm: false } });
  return JSON.parse(new vm.Script(text, { filename: 'saturate.cjs' }).runInContext(sandbox, { timeout: 1500 }));
}

function record(main, plan, rows) {
  assert.deepEqual(rows, recompute(main, plan));
  const baseline = rows.find(row => row.strategy === 'baseline' && row.profile === 'counted');
  const selected = rows.filter(row => row.strategy === 'saturate');
  assert(selected.every(row => row.output === baseline.output && row.cursor === baseline.cursor));
  assert(selected.filter(row => row.profile === 'counted').every(row => jsonDigest(row.cloneValues) !== jsonDigest(baseline.cloneValues)));
  const summary = { baseline: { output: baseline.output, cursor: baseline.cursor, clones: baseline.cloneValues.length },
    saturate: selected.map(row => ({ from: row.initialIndex, profile: row.profile, output: row.output, cursor: row.cursor, clones: row.cloneValues.length })),
    otherStrategiesDifferAtSomeStart: true };
  const data = { format: 'sbs.storybook-saturation-evidence/1', plan: plan.seal, rows, summary };
  return { ...data, seal: jsonDigest(data) };
}

const { positionals, values } = parseArgs({ allowPositionals: true,
  options: { main: { type: 'string' }, seal: { type: 'string' }, repo: { type: 'string' } } });
const [command] = positionals;
try {
  assert(positionals.length === 1 && ['plan', 'run', 'verify'].includes(command),
    '用法 saturation.mjs plan --main SHA | run --seal SHA | verify --seal SHA');
  const stored = command === 'plan' ? undefined : JSON.parse(readFileSync(planFile, 'utf8'));
  const main = verifyPlan(JSON.parse(readFileSync(mainFile, 'utf8')), values.main ?? stored?.main);
  const plan = schedulePlan(main);
  if (command === 'plan') {
    recompute(main, plan);
    writeFileSync(planFile, JSON.stringify(plan, null, 2) + '\n', { flag: 'wx' });
    console.log(JSON.stringify({ status: 'sealed', seal: plan.seal, main: plan.main, cases: plan.cases.length }));
  } else {
    assert.equal(stored.seal, values.seal, '需要先公布独立策略计划摘要');
    assert.deepEqual(stored, plan, '策略计划或程序字节变更');
    if (command === 'run') {
      assert(!existsSync(evidenceFile));
      const repo = resolve(values.repo ?? join(process.env.SBS_REPO_ROOT ?? resolve(workspace, '..'), 'storybook-co-editor'));
      const observed = record(main, plan, execute(repo, main, plan));
      writeFileSync(evidenceFile, JSON.stringify(observed, null, 2) + '\n', { flag: 'wx' });
      console.log(JSON.stringify({ status: 'observed', seal: observed.seal, ...observed.summary }));
    } else {
      const observed = JSON.parse(readFileSync(evidenceFile, 'utf8'));
      assert.deepEqual(observed, record(main, plan, observed.rows));
      console.log(JSON.stringify({ status: 'verified', seal: observed.seal, ...observed.summary }));
    }
  }
} catch (error) {
  process.stderr.write('Storybook saturation: ' + error.message.split('\n')[0].replace(/\/(?:Users|home|private|tmp)\/\S+/g, '<work>') + '\n');
  process.exitCode = 1;
}

import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { verifyPlan } from '../../src/assurance/archive.mjs';
import { canonicalJSON, jsonDigest } from '../../src/transfer/challenge.mjs';
import { portable } from '../compile/verify.mjs';
import { anchorsFor } from '../assurance/check.mjs';
import { published, readJSON } from '../assurance/engine.mjs';
import { readSource, runtimeIdentity, versions } from '../assurance/history/adapter.mjs';
import { inspect } from '../assurance/history/syntax.mjs';
import { compiler, parse, sha256 } from '../retry/storybook/source.mjs';

const evidenceFile = new URL('./native.json', import.meta.url);
const designFile = new URL('./design.json', import.meta.url);
const designSeal = '0562345fe810d9ee8dd0b6e8995cab4db0eed1a80cde156e78c942a55aa6b687';
const nativeSeal = '2cc687d9e24db5d67627ed96f64e8c02958cabaacf04187fd43b578feac4833a';
const originalActions = ['undo', 'redo', 'edit', 'metadata', 'keys'];
const environments = ['normal', 'fail', 'notifyFail'];
const elapsed = start => Math.round((performance.now() - start) * 1000) / 1000;
const same = (left, right) => canonicalJSON(left) === canonicalJSON(right);
const modelDirectory = published('history');
const localError = error => error.message.split('\n', 1)[0].replace(/\/(?:Users|private|tmp|home|Volumes)\/\S+/g, '<work>');

export function fixturePanel() {
  const single = (n, i, action, environment) => ({ id: `n${n}-i${i}-${action}-${environment}`, n, i,
    steps: [{ action, environment }] });
  const steps = [[1, 0], [2, 0], [3, 1], [2, 1]].flatMap(([n, i]) => originalActions.flatMap(action =>
    environments.map(environment => single(n, i, action, environment))));
  const focus = [
    ...environments.map(environment => single(4, 2, 'undo', environment)),
    ...environments.map(environment => single(4, 1, 'redo', environment)),
    single(4, 3, 'undo', 'normal'), single(3, 0, 'redo', 'normal'),
    single(49, 48, 'edit', 'normal'),
    ...environments.map(environment => single(50, 49, 'edit', environment)),
    single(50, 48, 'edit', 'normal'), single(50, 48, 'edit', 'fail'),
  ];
  const sequences = [49, 50].map(n => ({ id: `n${n}-i48-redo-edit`, n, i: 48,
    steps: [{ action: 'redo', environment: 'normal' }, { action: 'edit', environment: 'normal' }] }));
  const repeatedKeys = { id: 'n1-i0-keys-50', n: 1, i: 0,
    steps: Array.from({ length: 50 }, () => ({ action: 'keys', environment: 'normal' })) };
  return [...steps, ...focus, ...sequences, repeatedKeys];
}

// Only the fixture and its call script enter the production-class VM.
function probe(fixture) {
  const synthetic = j => ({ project_name: 'Synthetic', last_modified: '1', global_script: `snapshot-${j}`, stage: 'draft' });
  let environment = 'normal';
  let calls = 0;
  let events = [];
  const fault = Error('fixture clone failure');
  const store = new exports.ProjectHistory(value => {
    calls++;
    if (environment === 'notifyFail') events.push('clone-notice');
    if (environment !== 'normal') throw fault;
    return structuredClone(value);
  }, 50, exports.sameProjectContent);
  store.reset(synthetic(0));
  const initialSlot = store.entries[0];
  const order = value => {
    const keys = Object.keys(value ?? {});
    const script = keys.indexOf('global_script'), stage = keys.indexOf('stage');
    if (script < 0 || stage < 0) return null;
    return script < stage ? 'script-stage' : 'stage-script';
  };
  const snapshot = () => ({ n: store.entries.length, i: store.index, canUndo: store.canUndo, canRedo: store.canRedo,
    firstScript: store.entries[0]?.global_script ?? null, firstOriginal: store.entries[0] === initialSlot,
    firstOrder: order(store.entries[0]), currentOrder: order(store.entries[store.index]) });
  for (let j = 1; j < fixture.n; j++) store.push(synthetic(j));
  for (let j = fixture.n - 1; j > fixture.i; j--) {
    if (store.undo() === null) throw Error('fixture prefix undo blocked');
  }
  const prepared = snapshot();
  if (prepared.n !== fixture.n || prepared.i !== fixture.i || !prepared.firstOriginal || prepared.firstScript !== 'snapshot-0') {
    throw Error('fixture prefix did not reach the requested storage state');
  }
  const steps = fixture.steps.map(step => {
    const start = snapshot();
    const first = store.entries[0], second = store.entries[1];
    const { action } = step;
    environment = step.environment;
    calls = 0;
    events = [];
    let exit = 'ok';
    try {
      if (action === 'undo' || action === 'redo') {
        if (store[action]() === null) exit = 'blocked';
      } else {
        const active = store.entries[start.i];
        if (action === 'edit') store.push({ ...active, global_script: 'edited' });
        else if (action === 'metadata') store.push({ ...active, project_name: 'Renamed' });
        else if (action === 'keys') {
          const entries = Object.entries(active);
          const a = entries.findIndex(([key]) => key === 'global_script');
          const b = entries.findIndex(([key]) => key === 'stage');
          if (a < 0 || b < 0) throw Error('fixture cannot swap its ordinary keys');
          [entries[a], entries[b]] = [entries[b], entries[a]];
          store.push(Object.fromEntries(entries));
        } else throw Error('fixture action is not registered');
      }
    } catch (error) {
      if (error !== fault) throw error;
      exit = 'throw';
    }
    const after = snapshot();
    const firstRetained = store.entries.includes(first);
    const secondBecameFirst = second !== undefined && store.entries[0] === second;
    return { action, environment, start, observed: { ...after, exit, calls, events,
      firstRetained, secondBecameFirst, evicted: !firstRetained && secondBecameFirst } };
  });
  return { id: fixture.id, steps };
}

function captureRevision(revision, panel) {
  const prepare = performance.now();
  const { repo, source } = readSource(revision);
  const ts = compiler(repo);
  inspect(parse(ts, source));
  const { outputText, diagnostics } = ts.transpileModule(source.text, { fileName: source.file, reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
  assert.equal(diagnostics.length, 0, '原件转译失败');
  assert.doesNotMatch(outputText, /\brequire\s*\(/, '隔离执行不得加载其他模块');
  const program = '"use strict"; const exports = Object.create(null);\n' + outputText + '\nJSON.stringify('
    + JSON.stringify(panel) + '.map(' + probe.toString() + '));';
  const local = vm.createContext(Object.assign(Object.create(null), { structuredClone }),
    { codeGeneration: { strings: false, wasm: false } });
  const script = new vm.Script(program, { filename: 'refinement-history-probe.cjs' });
  const preparationMs = elapsed(prepare);
  const run = performance.now();
  const cases = JSON.parse(script.runInContext(local, { timeout: 1500 }));
  const vmMs = elapsed(run);
  const { text, ...identity } = source;
  return { revision, sources: [identity], timing: { preparationMs, vmMs }, cases };
}

function capture() {
  assert.equal(sha256(readFileSync(designFile)), designSeal, '原件采集前须有独立封存的粗设计');
  const panel = fixturePanel();
  const body = {
    format: 'sbs.refinement.native/1', design: designSeal, historyPlan: anchorsFor('history', modelDirectory).plan,
    runtime: runtimeIdentity(), panel, versions: versions.map(revision => captureRevision(revision, panel)),
  };
  return portable({ ...body, seal: jsonDigest(body) });
}

const stateFields = ['n', 'i', 'canUndo', 'canRedo', 'firstScript', 'firstOriginal', 'firstOrder', 'currentOrder'];
const outcomeFields = [...stateFields, 'exit', 'calls', 'events', 'firstRetained', 'secondBecameFirst', 'evicted'];
const fields = (value, names) => assert.deepEqual(Object.keys(value).sort(), [...names].sort(), '原件记录字段不同');

function measuredState(row) {
  const { n, i, canUndo, canRedo, firstOriginal, firstScript, firstOrder, currentOrder } = row;
  assert(Number.isSafeInteger(n) && Number.isSafeInteger(i), '原件计数必须为整数');
  assert([canUndo, canRedo, firstOriginal].every(value => typeof value === 'boolean'), '原件能力和首槽身份必须为布尔');
  assert(firstScript === null || typeof firstScript === 'string', '原件首槽文本未知');
  assert([firstOrder, currentOrder].every(value => ['script-stage', 'stage-script', null].includes(value)), '原件键序未知');
  return { n, i, canUndo, canRedo, firstOriginal, firstScript, firstOrder, currentOrder };
}

function compareCase(entry, fixture, machine, revision, mismatches) {
  assert.equal(entry.id, fixture.id, '原件场景顺序或 ID 不符');
  assert.equal(entry.steps.length, fixture.steps.length, '原件缺少登记步骤');
  let previous = null;
  for (const [index, frame] of entry.steps.entries()) {
    const { action, environment, start, observed } = frame;
    assert.deepEqual({ action, environment }, fixture.steps[index], '原件动作或故障注入错位');
    fields(start, stateFields);
    fields(observed, outcomeFields);
    const before = measuredState(start);
    const after = measuredState(observed);
    if (previous) assert.deepEqual(before, previous, '原件连续动作的前后态不相接');
    else assert(before.n === fixture.n && before.i === fixture.i && before.firstOriginal && before.firstScript === 'snapshot-0',
      '原件前缀没有达到声明的存储状态');
    previous = after;
    const { calls, events, exit, evicted, firstRetained, secondBecameFirst } = observed;
    assert(Number.isSafeInteger(calls) && calls >= 0 && Array.isArray(events) && events.every(event => typeof event === 'string')
      && ['ok', 'blocked', 'throw'].includes(exit), '原件退出和复制观察无效');
    assert([firstRetained, secondBecameFirst, evicted].every(value => typeof value === 'boolean')
      && evicted === (!firstRetained && secondBecameFirst), '原件的容量淘汰须由首槽引用推导');
    const projection = { n: after.n, i: after.i, canUndo: after.canUndo, canRedo: after.canRedo, calls, events, exit, evicted };
    try {
      const nativeBefore = { canUndo: before.canUndo, canRedo: before.canRedo };
      const wantedBefore = machine.observe({ n: before.n, i: before.i });
      const { state, ...step } = machine.step({ n: before.n, i: before.i }, action, environment);
      const expected = { ...state, ...machine.observe(state), ...step };
      if (!same(wantedBefore, nativeBefore) || !same(expected, projection)) mismatches.push({
        revision, id: entry.id, step: index + 1, action, environment, start: before, expectedBefore: wantedBefore,
        expected, observed: projection,
      });
    } catch (error) {
      mismatches.push({ revision, id: entry.id, step: index + 1, action, environment, start: before,
        unknown: localError(error), observed: projection });
    }
  }
}

function boundaryCases(cases) {
  const terminal = id => cases.find(entry => entry.id === id).steps.at(-1);
  const repeat = cases.find(entry => entry.id === 'n1-i0-keys-50').steps;
  return {
    edit49: terminal('n49-i48-edit-normal'), edit50: terminal('n50-i49-edit-normal'),
    redoEdit49: cases.find(entry => entry.id === 'n49-i48-redo-edit').steps,
    redoEdit50: cases.find(entry => entry.id === 'n50-i48-redo-edit').steps,
    keys49: repeat[48], keys50: repeat[49],
  };
}

export async function verifyNative(evidence, expectedSeal) {
  if (evidence === undefined) {
    evidence = readJSON(evidenceFile);
    expectedSeal ??= nativeSeal;
  }
  const { seal, ...body } = portable(evidence);
  assert.equal(body.format, 'sbs.refinement.native/1', '原件证据格式不同');
  assert.equal(seal, jsonDigest(body), '原件记录摘要不符');
  if (expectedSeal !== undefined) assert.equal(seal, expectedSeal, '独立公布的原件记录摘要不符');
  assert.equal(sha256(readFileSync(designFile)), designSeal, '粗设计字节与事前封存不同');
  assert.equal(body.design, designSeal, '原件记录未绑定粗设计');
  const knownPlan = anchorsFor('history', modelDirectory).plan;
  const plan = verifyPlan(readJSON(new URL('../assurance/evidence/history/plan.json', import.meta.url)), knownPlan, versions);
  assert.equal(body.historyPlan, plan.seal, '原件记录未绑定 History 来源与行为 IR');
  assert(body.runtime.kind === 'node-vm' && body.runtime.node && body.runtime.v8, '原件执行工具信息缺失');
  const panel = fixturePanel();
  assert.deepEqual(body.panel, panel, '原件面板与声明不同');
  assert.deepEqual(body.versions.map(entry => entry.revision), versions, '原件修订集合不同');
  const { historyMachine } = await import('./history.mjs');
  const mismatches = [];
  const results = body.versions.map((entry, index) => {
    const model = plan.versions[index];
    assert.deepEqual(entry.sources, model.sources, '原件 Git 对象或文件字节与封存不同');
    assert.deepEqual(body.runtime.typescript, model.ir.tool, '原件 TypeScript 工具摘要与提取工具不同');
    assert([entry.timing.preparationMs, entry.timing.vmMs].every(value => Number.isFinite(value) && value >= 0), '原件计时无效');
    assert.equal(entry.cases.length, panel.length, '原件场景数量不同');
    const machine = historyMachine(model.ir);
    for (const [position, sample] of entry.cases.entries()) compareCase(sample, panel[position], machine, entry.revision, mismatches);
    return { revision: entry.revision, sources: entry.sources, timing: entry.timing, cases: panel.length,
      steps: panel.reduce((total, fixture) => total + fixture.steps.length, 0), boundaries: boundaryCases(entry.cases) };
  });
  return { status: mismatches.length ? 'original-model-mismatch' : 'verified', seal, design: designSeal, versions: results,
    steps: results.reduce((total, row) => total + row.steps, 0), mismatches };
}

async function main(command) {
  assert(process.argv.length === 3 && ['capture', 'fresh', 'verify'].includes(command),
    'node experiments/refinement/native.mjs verify');
  if (command === 'capture') assert(!existsSync(evidenceFile), '已有首轮原件记录，另采请使用 fresh');
  const evidence = command === 'verify' ? undefined : capture();
  if (command === 'capture') {
    // Preserve the raw observations even if the independently loaded model disagrees.
    writeFileSync(evidenceFile, JSON.stringify(evidence) + '\n', { flag: 'wx' });
  }
  if (command === 'fresh') process.stdout.write(JSON.stringify(evidence) + '\n');
  const result = await verifyNative(evidence);
  if (command !== 'fresh') process.stdout.write(JSON.stringify(result) + '\n');
  if (result.status !== 'verified') process.exitCode = 1;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { await main(process.argv[2]); }
  catch (error) {
    process.stderr.write('SBS refinement native: ' + localError(error) + '\n');
    process.exitCode = 1;
  }
}

import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { verifyPlan } from '../../../src/assurance/archive.mjs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { anchorsFor } from '../../assurance/check.mjs';
import { published, readJSON } from '../../assurance/engine.mjs';
import { readSource, runtimeIdentity, versions } from '../../assurance/history/adapter.mjs';
import { inspect } from '../../assurance/history/syntax.mjs';
import { portable } from '../../compile/verify.mjs';
import { compiler, parse, revision } from '../../retry/storybook/source.mjs';
import { inputs } from './fixtures.mjs';
import { evaluate } from './model.mjs';
import { loadNative } from './native.mjs';

const archiveFile = new URL('./archive.json', import.meta.url);
const previousPlan = new URL('../../assurance/evidence/history/plan.json', import.meta.url);
const sealed = 'a07e792afb8e84bb023b31cc4044335ec90fb0e5804d925e2cab5ea02be99747';

function timed(action) {
  const start = performance.now();
  const value = action();
  return { value, ms: Math.round((performance.now() - start) * 1000) / 1000 };
}

function provenance() {
  const plan = verifyPlan(readJSON(previousPlan), anchorsFor('history', published('history')).plan, versions);
  return { plan: plan.seal, ...plan.versions.find(entry => entry.revision === revision) };
}

function count(rows) {
  const tally = (steps, kind) => steps.reduce((total, step) => total + step.trace.filter(event => event.kind === kind).length, 0);
  const seeded = rows.map(row => row.seeded);
  let cumulativePushCalls = 0;
  const rounds = ['first', 'retry'].map(name => {
    const steps = rows.map(row => row[name]);
    cumulativePushCalls += steps.length;
    return { name, pushCalls: steps.length, cumulativePushCalls, comparisons: tally(steps, 'compare'), clones: tally(steps, 'clone') };
  });
  return { instances: rows.length, setupHistoryCalls: seeded.length * 4,
    setupComparisons: tally(seeded, 'compare'), setupClones: tally(seeded, 'clone'),
    targetPushCalls: cumulativePushCalls, rounds };
}

function checkRows(expected, observed) {
  assert.equal(observed.length, expected.length, '原件世界数不匹配');
  for (const [index, row] of expected.entries()) {
    assert.deepEqual(observed[index], row, `原件与 AST 推演不一致 ${row.id}`);
  }
}

function sample(worlds, runtime, prior) {
  const source = timed(() => readSource(revision));
  const { text, ...identity } = source.value.source;
  assert.deepEqual([identity], prior.sources, '原件 blob 或源码摘要与已验收计划不同');
  const ts = timed(() => compiler(source.value.repo));
  const ast = timed(() => parse(ts.value, source.value.source));
  const lowered = timed(() => ({ ...inspect(ast.value), tool: runtime.typescript }));
  assert.deepEqual(lowered.value, prior.ir, '重新提取的 IR 与已验收计划不同');
  const predicted = timed(() => evaluate(lowered.value, worlds));
  const native = timed(() => loadNative(ts.value, source.value.source, worlds));
  const observed = timed(native.value);
  checkRows(predicted.value, observed.value);
  return { ir: lowered.value, ast: ast.value, identity, observed: observed.value, predicted: predicted.value,
    stats: { sourceReadMs: source.ms, typeScriptLoadMs: ts.ms, parseMs: ast.ms, lowerMs: lowered.ms, modelMs: predicted.ms,
      nativeSetupMs: native.ms, executeMs: observed.ms, calls: count(observed.value), observations: jsonDigest(observed.value) } };
}

export function model(archive) {
  assert.deepEqual(archive.inputs, inputs(), '受控世界声明不同');
  return evaluate(archive.ir, archive.inputs).map(({ id, first, retry }) => ({ id, first, retry }));
}

export function capture() {
  const worlds = inputs();
  const runtime = runtimeIdentity();
  const prior = provenance();
  const first = sample(worlds, runtime, prior);
  const warm = sample(worlds, runtime, prior);
  checkRows(first.observed, warm.observed);

  const reusedSourceFile = timed(() => ({ ...inspect(warm.ast), tool: runtime.typescript }));
  assert.deepEqual(reusedSourceFile.value, warm.ir, 'SourceFile 复用产生了不同的 IR');
  const fromRetainedSource = timed(() => evaluate(reusedSourceFile.value, worlds));
  checkRows(warm.predicted, fromRetainedSource.value);
  const reusedIR = timed(() => evaluate(warm.ir, worlds));
  checkRows(warm.predicted, reusedIR.value);
  const body = {
    format: 'sbs.diagnosis.history/1', revision, plan: prior.plan, sources: [first.identity], runtime, ir: first.ir,
    inputs: worlds, original: first.observed,
    timing: { first: first.stats, warmFull: warm.stats,
      targetPushCallsTotal: first.stats.calls.targetPushCalls + warm.stats.calls.targetPushCalls,
      retainedSourceFile: { lowerMs: reusedSourceFile.ms, modelMs: fromRetainedSource.ms, evaluatedWorlds: worlds.length,
        targetPushCalls: 0, ir: jsonDigest(reusedSourceFile.value), model: jsonDigest(fromRetainedSource.value) },
      retainedIR: { modelMs: reusedIR.ms, evaluatedWorlds: worlds.length, targetPushCalls: 0, model: jsonDigest(reusedIR.value) } },
  };
  return portable({ ...body, seal: jsonDigest(body) });
}

function checkArchive(archive, expectedSeal) {
  const { seal, ...body } = portable(archive);
  assert.equal(seal, jsonDigest(body), '两步历史归档摘要不同');
  if (expectedSeal !== undefined) assert.equal(seal, expectedSeal, '与公布的原件归档摘要不同');
  assert.equal(body.format, 'sbs.diagnosis.history/1');
  const prior = provenance();
  assert.equal(body.revision, prior.revision);
  assert.equal(body.plan, prior.plan);
  assert.deepEqual(body.sources, prior.sources);
  assert.deepEqual(body.ir, prior.ir);
  assert.deepEqual(body.runtime.typescript, prior.ir.tool);
  assert.equal(body.runtime.kind, 'node-vm');
  assert.deepEqual(body.inputs, inputs());
  const rows = evaluate(body.ir, body.inputs);
  checkRows(rows, body.original);
  const { first, warmFull, retainedSourceFile, retainedIR } = body.timing;
  for (const stage of [first, warmFull]) {
    assert.equal(stage.observations, jsonDigest(body.original), '原件重复测量摘要不同');
    assert.deepEqual(stage.calls, count(body.original));
  }
  assert.equal(body.timing.targetPushCallsTotal, first.calls.targetPushCalls + warmFull.calls.targetPushCalls);
  assert.equal(retainedSourceFile.ir, jsonDigest(body.ir));
  assert.equal(retainedSourceFile.model, jsonDigest(rows));
  assert.equal(retainedSourceFile.evaluatedWorlds, body.inputs.length);
  assert.equal(retainedIR.model, jsonDigest(rows));
  assert.equal(retainedIR.evaluatedWorlds, body.inputs.length);
  assert.equal(retainedSourceFile.targetPushCalls, 0);
  assert.equal(retainedIR.targetPushCalls, 0);
  const keys = ['sourceReadMs', 'typeScriptLoadMs', 'parseMs', 'lowerMs', 'modelMs', 'nativeSetupMs', 'executeMs'];
  assert([...keys.map(key => first[key]), ...keys.map(key => warmFull[key]), retainedSourceFile.lowerMs,
    retainedSourceFile.modelMs, retainedIR.modelMs]
    .every(value => Number.isFinite(value) && value >= 0), '性能样本缺失或无效');
  return archive;
}

export function verify() {
  return checkArchive(readJSON(archiveFile), sealed);
}

if (import.meta.main) {
  try {
    const [, , command] = process.argv;
    assert(process.argv.length === 3 && ['capture', 'verify'].includes(command), 'node experiments/diagnosis/history/index.mjs verify');
    if (command === 'capture') assert(!existsSync(archiveFile), '保留已封存的原件，另取证请调用 capture()');
    const archive = command === 'capture' ? checkArchive(capture()) : verify();
    if (command === 'capture') writeFileSync(archiveFile, JSON.stringify(archive) + '\n', { flag: 'wx' });
    process.stdout.write(JSON.stringify({ seal: archive.seal, revision: archive.revision, worlds: archive.inputs.length,
      steps: archive.inputs.length * 2, timing: archive.timing }) + '\n');
  } catch (error) {
    console.error(error.message.replace(/\/(?:Users|home|private|tmp|Volumes)\/\S+/g, '<work>'));
    process.exitCode = 1;
  }
}

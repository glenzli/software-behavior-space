import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { readJSON } from '../../assurance/engine.mjs';
import { readSource, runtimeIdentity } from '../../assurance/history/adapter.mjs';
import { inspect } from '../../assurance/history/syntax.mjs';
import { portable } from '../../compile/verify.mjs';
import { compiler, parse, revision } from '../../retry/storybook/source.mjs';
import { verify as verifyHistory } from '../history/index.mjs';
import { loadNative } from './native.mjs';

const stored = new URL('./evidence.json', import.meta.url);
const baselineId = 'same.throw.notify-ok';
const id = 'same.throw.notify-twice-ok';
const sealed = '182c90248b7f38a308031b4a314b54c9f48ca6f796782bddc19fe761e90e51a0';

function timed(action) {
  const start = performance.now();
  const value = action();
  return { value, ms: Math.round((performance.now() - start) * 1000) / 1000 };
}

function prepare(baseline) {
  const priorInput = baseline.inputs.find(row => row.id === baselineId);
  const original = baseline.original.find(row => row.id === baselineId);
  assert.deepEqual(priorInput.modes, ['throw', 'notify-ok']);
  assert.deepEqual(original.seeded.entries, priorInput.history);
  assert.equal(original.seeded.cursor, 1);
  assert.deepEqual([original.first.ok, original.first.canRedo, original.first.notices, original.first.eq], [false, true, 0, true]);
  assert.deepEqual([original.retry.ok, original.retry.canRedo, original.retry.notices, original.retry.eq], [true, true, 1, true]);
  assert.deepEqual(original.first.trace.map(mark => mark.kind), ['compare', 'clone', 'throw']);
  assert.deepEqual(original.retry.trace.map(mark => mark.kind), ['compare', 'clone', 'notice']);
  const input = { ...priorInput, id, modes: ['throw', 'notify-twice-ok'] };
  const common = { pushArgument: input.draft, futureAtClone: true, truncated: false };
  const [comparison, clone, notice] = original.retry.trace;
  const expected = { id, seeded: original.seeded, first: { ...original.first, ...common },
    retry: { ...original.retry, ...common, notices: original.retry.notices + 1,
      trace: [comparison, { ...clone, mode: input.modes[1] }, notice, { ...notice }] } };
  return { input, expected, baseline: { id: baselineId, seal: baseline.seal }, irSha256: jsonDigest(baseline.ir) };
}

function measuredCalls(original) {
  const count = (trace, event) => trace.filter(item => item.kind === event).length;
  const attempts = ['first', 'retry'].map(name => ({ name, pushes: 1,
    comparisons: count(original[name].trace, 'compare'), clones: count(original[name].trace, 'clone'),
    notices: count(original[name].trace, 'notice') }));
  return { baselinePushes: 0, setupHistoryCalls: 4, setupComparisons: count(original.seeded.trace, 'compare'),
    setupClones: count(original.seeded.trace, 'clone'), pushes: attempts.length, attempts };
}

export function capture() {
  const baseline = timed(verifyHistory);
  const selection = timed(() => prepare(baseline.value));
  const { input, expected, irSha256 } = selection.value;
  const read = timed(() => readSource(revision));
  const { text, ...source } = read.value.source;
  assert.deepEqual([source], baseline.value.sources, '双通知原件应来自同一个固定 Git 对象');
  const runtime = runtimeIdentity();
  const loaded = timed(() => compiler(read.value.repo));
  const parsed = timed(() => parse(loaded.value, read.value.source));
  const lowered = timed(() => ({ ...inspect(parsed.value), tool: runtime.typescript }));
  assert.equal(jsonDigest(lowered.value), irSha256, '双通知夹具须使用与基准相同的 History IR');
  const native = timed(() => loadNative(loaded.value, read.value.source, input));
  const original = timed(native.value);
  const check = timed(() => assert.deepEqual(original.value, expected, '双通知原件不符合单一注入差异'));
  const body = {
    format: 'sbs.diagnosis-history-double/1', revision, baseline: selection.value.baseline, sources: [source],
    irSha256, runtime, input, expectedSha256: jsonDigest(expected), original: original.value, calls: measuredCalls(original.value),
    timing: { baselineVerifyMs: baseline.ms, predictionMs: selection.ms, sourceReadMs: read.ms, typeScriptLoadMs: loaded.ms,
      parseMs: parsed.ms, lowerMs: lowered.ms, nativeSetupMs: native.ms, executeMs: original.ms, checkMs: check.ms },
  };
  return portable({ ...body, seal: jsonDigest(body) });
}

function checkArchive(evidence, expectedSeal) {
  const { seal, ...body } = portable(evidence);
  assert.equal(seal, jsonDigest(body), '双通知整档摘要不同');
  if (expectedSeal !== undefined) assert.equal(seal, expectedSeal, '与公布的双通知整档摘要不同');
  assert.equal(body.format, 'sbs.diagnosis-history-double/1');
  const archive = verifyHistory();
  const { input, expected, baseline, irSha256 } = prepare(archive);
  assert.equal(body.revision, archive.revision);
  assert.deepEqual(body.sources, archive.sources);
  assert.deepEqual(body.baseline, baseline);
  assert.equal(body.irSha256, irSha256);
  assert.equal(body.runtime.kind, 'node-vm');
  assert.deepEqual(body.runtime.typescript, archive.runtime.typescript);
  assert.deepEqual(body.input, input);
  assert.equal(body.expectedSha256, jsonDigest(expected));
  assert.deepEqual(body.original, expected, '双通知原件超出单变量对照');
  assert.deepEqual(body.calls, measuredCalls(body.original));
  const fields = ['baselineVerifyMs', 'predictionMs', 'sourceReadMs', 'typeScriptLoadMs', 'parseMs', 'lowerMs',
    'nativeSetupMs', 'executeMs', 'checkMs'];
  assert.deepEqual(Object.keys(body.timing).sort(), fields.sort(), '计时分账不同');
  assert(Object.values(body.timing).every(value => Number.isFinite(value) && value >= 0), '双通知计时无效');
  return evidence;
}

export function verify() {
  const { original, seal } = checkArchive(readJSON(stored), sealed);
  const observe = ({ ok, canRedo, notices }) => ({ ok, canRedo, notices });
  return { id: original.id, first: observe(original.first), retry: observe(original.retry), evidenceSeal: seal };
}

if (import.meta.main) {
  try {
    const [, , command] = process.argv;
    assert(process.argv.length === 3 && ['capture', 'verify'].includes(command), 'node experiments/diagnosis/double/index.mjs verify');
    if (command === 'verify') process.stdout.write(JSON.stringify(verify()) + '\n');
    else {
      assert(!existsSync(stored), '保留已封存的双通知档，另取证应调用 capture()');
      const data = checkArchive(capture());
      writeFileSync(stored, JSON.stringify(data) + '\n', { flag: 'wx' });
      process.stdout.write(JSON.stringify({ seal: data.seal, calls: data.calls, timing: data.timing }) + '\n');
    }
  } catch (error) {
    console.error(error.message.replace(/\/(?:Users|home|private|tmp|Volumes)\/\S+/g, '<work>'));
    process.exitCode = 1;
  }
}

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { normalizeNative, portable, same } from '../../compile/verify.mjs';
import { compileSelection, selection } from './model.mjs';
import { isolate } from './fresh.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const reference = new URL('../evidence/blocked.json', import.meta.url);
const archive = new URL('./bench.json', import.meta.url);
const requestFile = new URL('../requests/blocked.json', import.meta.url);
const referenceDigest = '201ef4a26ee62ab7a32245df2f66908c4269cdf4d75019b85defea43b1f02bbd';
const schedule = [['selected', 'full'], ['full', 'selected'], ['selected', 'full'], ['full', 'selected']];
const ms = value => Math.round(value * 1000) / 1000;

function programHashes() {
  return Object.fromEntries(['bench.mjs', 'worker.mjs', 'fresh.mjs', 'model.mjs', 'grid.mjs'].map(file =>
    [file, createHash('sha256').update(readFileSync(new URL(file, import.meta.url))).digest('hex')]));
}

function context() {
  const packet = portable(JSON.parse(readFileSync(reference, 'utf8')));
  assert.equal(jsonDigest(packet), referenceDigest, '正式首轮记录摘要不同');
  const blocked = JSON.parse(readFileSync(requestFile, 'utf8'));
  assert.equal(jsonDigest(blocked), packet.receipt.request);
  const entry = selection(blocked.input);
  const model = compileSelection(blocked.input, entry);
  assert.equal(model.graph.identity, packet.receipt.graph.identity);
  const { native } = packet;
  assert.equal(native.status, 'matched');
  assert(same(native.source, model.source));
  const ir = entry.revision.extraction.ir;
  const fields = ir.state.map(field => field.name);
  const byID = new Map(model.graph.states.map(state => [state.id, state.fields]));
  const targets = { selected: native.selected.rows, full: native.audit.rows };
  assert.equal(targets.selected.length, 4);
  assert.equal(targets.full.length, 512);
  for (const rows of Object.values(targets)) {
    assert.equal(new Set(rows.map(row => row.id)).size, rows.length);
    for (const row of rows) assert(row.match === 'equal' && same(byID.get(row.id), row.frames[0].input));
  }
  return { entry, source: native.source, nativeSeal: native.seal, graphIdentity: model.graph.identity, ir, fields, targets };
}

function encode(values, metadata) {
  return values.map(value => {
    const { result, state } = normalizeNative(metadata.ir, value);
    return [result, ...metadata.fields.map(field => state[field])].map(Number).join('');
  }).join('');
}

function expectedBits(metadata, kind) {
  return encode(metadata.targets[kind].map(row => {
    const { result, state } = row.frames[0];
    return { result, state };
  }), metadata);
}

function measuredRound(measured, metadata, kind) {
  assert(Array.isArray(measured?.values), '真实基准批次未取得返回 ' + kind);
  assert.equal(measured.values.length, metadata.targets[kind].length);
  const outputs = encode(measured.values, metadata);
  assert.equal(outputs, expectedBits(metadata, kind), '真实批次与正式归档存在原始返回差异 ' + kind);
  return { calls: measured.values.length, outputs, timing: measured.timing };
}

function median(values) {
  const sorted = values.toSorted((a, b) => a - b);
  return ms((sorted[1] + sorted[2]) / 2);
}

function summary(pairs) {
  const selected = pairs.map(pair => pair.selected.timing.executionMs);
  const full = pairs.map(pair => pair.full.timing.executionMs);
  const fullMinusSelected = pairs.map(pair => ms(pair.full.timing.executionMs - pair.selected.timing.executionMs));
  return { selectedMedianMs: median(selected), fullMedianMs: median(full),
    pairedFullMinusSelectedMedianMs: median(fullMinusSelected), pairedFullMinusSelectedMs: fullMinusSelected };
}

async function capture(metadata) {
  const { entry, source, nativeSeal, graphIdentity, fields, targets } = metadata;
  const { clang: frontend, qt, os: platform, arch } = entry.environment;
  const parameters = { repo: join(resolve(process.env.SBS_REPO_ROOT ?? resolve(root, '..')), source.repo),
    revision: source.revision, file: source.file, entry: source.entry };
  const expected = { irDigest: source.irDigest, sources: source.sources.map(({ blob, ...anchor }) => anchor),
    frontend, qt, platform, arch };
  const result = await isolate(parameters, targets.selected.map(row => row.input),
    targets.full.map(row => row.input), expected, schedule);
  assert(!result.reason && Array.isArray(result.pairs), result.reason ?? '配对轮未完成');
  const pairs = result.pairs.map((pair, index) => ({ order: schedule[index],
    selected: measuredRound(pair.selected, metadata, 'selected'), full: measuredRound(pair.full, metadata, 'full') }));
  const data = {
    format: 'sbs.region-compiled-bench/1', reference: referenceDigest, nativeSeal, graphIdentity, source,
    program: programHashes(), environment: result.environment, preparation: result.preparation,
    bitOrder: ['result', ...fields], selectedIDs: targets.selected.map(row => row.id), fullIDs: targets.full.map(row => row.id),
    calibration: measuredRound(result.calibration, metadata, 'full'),
    pairs, summary: summary(pairs),
    scope: '一次独立首编，先校准全表。四对交替启动独立原件进程，复用同一二进制。进程耗时含启动及管道。',
  };
  return portable({ ...data, seal: jsonDigest(data) });
}

function checkRound(round, metadata, kind, compilations) {
  assert.equal(round.calls, metadata.targets[kind].length);
  assert.equal(round.outputs, expectedBits(metadata, kind), '封存返回与正式归档不符 ' + kind);
  const { totalMs, compileMs, executionMs, preparationMs, processes } = round.timing;
  assert([totalMs, compileMs, executionMs, preparationMs].every(value => Number.isFinite(value) && value >= 0));
  assert(Math.abs(totalMs - (compileMs + executionMs + preparationMs)) <= 0.003);
  assert.equal(processes, 1);
  assert.equal(round.timing.compilations, compilations);
  assert.equal(compileMs > 0, compilations > 0);
}

function check(data, metadata, anchor) {
  const { seal, ...body } = portable(data);
  assert.equal(seal, jsonDigest(body), '配对基准摘要不符');
  if (anchor !== undefined) assert.equal(seal, anchor, '独立公布的配对基准摘要不符');
  assert.equal(body.format, 'sbs.region-compiled-bench/1');
  assert.equal(body.reference, referenceDigest);
  assert.equal(body.nativeSeal, metadata.nativeSeal);
  assert.equal(body.graphIdentity, metadata.graphIdentity);
  assert(same(body.source, metadata.source));
  assert(same(body.program, programHashes()));
  const { clang, qt, os, arch } = metadata.entry.environment;
  assert(body.environment.clang === clang && same(body.environment.qt, qt)
    && body.environment.platform === os && body.environment.arch === arch, '运行环境与封存身份不同');
  assert(body.preparation.extractMs > 0 && body.preparation.runtimeCheckMs >= 0);
  assert.deepEqual(body.bitOrder, ['result', ...metadata.fields]);
  assert.deepEqual(body.selectedIDs, metadata.targets.selected.map(row => row.id));
  assert.deepEqual(body.fullIDs, metadata.targets.full.map(row => row.id));
  assert.deepEqual(body.pairs.map(pair => pair.order), schedule);
  checkRound(body.calibration, metadata, 'full', 1);
  for (const pair of body.pairs) {
    checkRound(pair.selected, metadata, 'selected', 0);
    checkRound(pair.full, metadata, 'full', 0);
  }
  assert.deepEqual(body.summary, summary(body.pairs));
  return { seal, verifiedPairs: body.pairs.length,
    verifiedOutputs: body.calibration.calls + body.pairs.reduce((sum, pair) => sum + pair.selected.calls + pair.full.calls, 0),
    preparation: body.preparation, calibration: body.calibration.timing, ...body.summary };
}

try {
  const { values } = parseArgs({ options: { capture: { type: 'boolean' }, seal: { type: 'string' } } });
  assert(!values.capture || !values.seal, '重采与复核锚点不能同时使用');
  const metadata = context();
  if (values.capture) {
    const data = await capture(metadata);
    check(data, metadata);
    console.log(JSON.stringify(data));
  } else {
    console.log(JSON.stringify(check(JSON.parse(readFileSync(archive, 'utf8')), metadata, values.seal), null, 2));
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

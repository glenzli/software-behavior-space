import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { record } from '../../../src/compile/ir.mjs';
import { checkNativeTrace, nativeStepInput } from '../../../src/compile/obligations.mjs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { normalizeNative, portable, same } from '../../compile/verify.mjs';
import { compileSelection, selection } from './model.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = fileURLToPath(new URL('../../../', import.meta.url));
const worker = fileURLToPath(new URL('./worker.mjs', import.meta.url));
const ms = elapsed => Math.round(elapsed * 1000) / 1000;

export async function isolate(options, selected, audit, expected, schedule = null) {
  const work = await mkdtemp(join(here, '.fresh-'));
  try {
    return await new Promise(resolveResult => {
      const env = { PATH: process.env.PATH ?? '/usr/bin:/bin', LANG: 'C.UTF-8',
        ...(process.env.SDKROOT ? { SDKROOT: process.env.SDKROOT } : {}) };
      const child = execFile(process.execPath, [worker], { cwd: work, env, encoding: 'utf8',
        timeout: 60_000, maxBuffer: 2_000_000 }, (error, stdout) => {
        if (error) {
          resolveResult({ reason: '隔离原件进程未完成' });
          return;
        }
        try {
          resolveResult(JSON.parse(stdout));
        } catch {
          resolveResult({ reason: '隔离原件进程没有给出可核返值' });
        }
      });
      child.stdin.on('error', () => {});
      child.stdin.end(JSON.stringify({ options: { ...options, work }, expected, selected, audit, schedule }));
    });
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

function compareRow(actual, state, call, cell, contract, ir) {
  const native = normalizeNative(ir, actual);
  const frames = [{ ...call, ...native }];
  const verdict = checkNativeTrace(contract, ir, state.fields, frames);
  const archived = cell.points.find(point => point.status === 'paired' && same(point.input, state.fields));
  const modelMatch = same(frames, cell.modeledTrace) && same(verdict.obligations, cell.obligations);
  const archiveMatch = archived ? same(frames, archived.frames) : null;
  const match = !modelMatch || archiveMatch === false ? 'different' : archiveMatch === true ? 'equal' : 'unknown';
  return { id: state.id, input: state.fields, frames, verdict, match, modelMatch, archiveMatch,
    archivedSample: archived?.sample ?? null };
}

function roundResult(round, states, calls, cells, contract, ir) {
  const timing = round?.timing ?? null;
  if (!Array.isArray(round?.values)) {
    const reason = round?.reason ?? '缺少完整原件返回';
    return { rows: states.map(({ id, fields: input }) => ({ id, input, match: 'unknown', reason })),
      timing, matched: 0, different: 0, unknown: states.length };
  }
  assert.equal(round.values.length, states.length, '原件批次与调用分母不符');
  const rows = states.map((state, index) => compareRow(round.values[index], state, calls[index],
    cells.get(state.id), contract, ir));
  return { rows, timing, matched: rows.filter(row => row.match === 'equal').length,
    different: rows.filter(row => row.match === 'different').length,
    unknown: rows.filter(row => row.match === 'unknown').length };
}

export async function fresh(request, ids, options = {}) {
  record(options, ['audit'], '原件复核选项');
  assert(!Object.hasOwn(options, 'audit') || typeof options.audit === 'boolean', 'audit 须为布尔值');
  const start = performance.now();
  const entry = selection(request);
  const model = compileSelection(request, entry);
  const preparation = { offlinePlanMs: ms(performance.now() - start), extractMs: null };
  if (request.case !== 'shadow_warmup' || !model.graph) {
    return { status: 'unknown', source: model.source, graphIdentity: model.graph?.identity ?? null,
      preparation, reason: model.reason ?? '本轮独立重提取和原件夹具仅登记 Shadow 空闲预热' };
  }
  const { graph, source } = model;
  assert(Array.isArray(ids) && ids.length <= 512 && new Set(ids).size === ids.length, '原件状态 ID 或预算无效');
  const byID = new Map(graph.states.map(state => [state.id, state]));
  assert(ids.every(id => typeof id === 'string' && byID.has(id)), '原件调用不在已核合格初始域');
  if (ids.length === 0 && !options.audit) {
    return { status: 'unknown', source, graphIdentity: graph.identity, preparation, reason: '没有选择原件输入' };
  }
  const chosen = ids.map(id => byID.get(id));
  const all = options.audit ? graph.states : [];
  const cells = new Map(model.cells.map(cell => [cell.id, cell]));
  const contract = Object.hasOwn(request, 'contract') ? request.contract : entry.item.contract;
  const ir = entry.revision.extraction.ir;
  const actualInputs = states => states.map(({ fields }) => {
    const call = nativeStepInput(contract, ir, fields, []);
    assert(call && Object.values(call.input).every(value => typeof value === 'boolean'),
      '真实预热只接受已登记布尔点的单次调用');
    return call;
  });
  const chosenCalls = actualInputs(chosen), allCalls = actualInputs(all);
  const repo = join(resolve(process.env.SBS_REPO_ROOT ?? resolve(root, '..')), entry.item.repo);
  const parameters = { repo, revision: source.revision, file: source.file, entry: source.entry };
  const sources = source.sources.map(({ blob, ...location }) => location);
  const { clang: frontend, qt, os: platform, arch } = entry.environment;
  const expected = { irDigest: source.irDigest, sources, frontend, qt, platform, arch };
  const probe = await isolate(parameters, chosenCalls.map(call => call.input),
    options.audit ? allCalls.map(call => call.input) : null, expected);
  Object.assign(preparation, probe.preparation);
  const selected = roundResult(probe.selected ?? probe, chosen, chosenCalls, cells, contract, ir);
  const audit = options.audit ? roundResult(probe.audit ?? probe, all, allCalls, cells, contract, ir) : null;
  const totals = audit ? [selected, audit] : [selected];
  const compare = totals.some(round => round.different > 0) ? 'different'
    : totals.some(round => round.unknown > 0) || probe.reason ? 'unknown' : 'matched';
  const evidence = {
    format: 'sbs.region-compiled-fresh/1', status: compare, source, graphIdentity: graph.identity,
    preparation, environment: probe.environment ?? null, selected,
    ...(audit && { audit }),
    ...(probe.reason && { reason: probe.reason }),
    timingScope: '冷 AST 重提一次，首轮独立编译夹具。各轮使用新原件进程和独立前态，全表复验复用已备二进制。',
  };
  return portable({ ...evidence, seal: jsonDigest(evidence) });
}

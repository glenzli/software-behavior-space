import assert from 'node:assert/strict';
import { isDeepStrictEqual as equal } from 'node:util';
import { record } from '../../src/compile/ir.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { createMaintainer } from '../../src/region/maintain.mjs';
import { planProbes } from '../../src/region/probes.mjs';
import { build, assess, receipt } from '../region/workflow.mjs';
import { inspectReading } from '../region/readings.mjs';
import { createHistory } from './history/index.mjs';
import { createCompiled } from './compiled/index.mjs';

// Only complete JSON inputs are admitted. There is no implicit inheritance on omission.
function decode(raw) {
  const item = structuredClone(raw);
  record(item, ['id', 'request', 'at', 'budget'], '维护记录');
  const { request, at = {}, budget = 4, id } = item;
  assert(typeof id === 'string' && /^[A-Za-z0-9_.-]{1,80}$/.test(id), '记录 ID 无效');
  assert(Number.isInteger(budget) && budget >= 0 && budget <= 20, '探针预算越界');
  const history = request?.source === 'history';
  record(request, ['format', 'source', 'input', 'query', ...(history ? ['basis', 'requirement'] : [])], '区域请求');
  assert(request.format === 'sbs.region-request/1' && (history || request.source === 'compiled'), '请求格式或来源未知');
  const { input, query } = request;
  record(query, ['horizon', 'observe', 'costs'], '查询');
  assert(Number.isInteger(query.horizon) && query.horizon >= 0 && query.horizon <= 100
    && Array.isArray(query.observe), '无效步数或观察');
  if (history) {
    record(input, ['moves', 'environments', 'revision'], '历史输入');
    const basis = Object.hasOwn(request, 'basis') ? request.basis : [];
    assert(basis === 'auto' || Array.isArray(basis), '派生观察须列出动作或选择 auto');
  } else {
    record(input, ['case', 'contract', 'revision'], '编译输入');
    assert.equal(query.horizon, 1, '单次合同只允许一次检查');
  }
  record(at, null, '初态读数');
  // Derived columns can silently change meaning if the horizon or basis changes.
  assert(!history || !Object.keys(at).some(key => /^stable\d+$/.test(key)), '初态只收原始读数');
  return { id, request, at, budget };
}

function facets({ request, at, budget }) {
  const { source, input, query, requirement, basis } = request;
  return { scope: [source, input.case], pin: input.revision, actions: input.moves, environment: input.environments,
    requirement: requirement ?? input.contract, basis, observation: query.observe, prices: query.costs,
    horizon: query.horizon, initial: at, budget };
}

function difference(previous, item) {
  if (!previous) return ['initial-build'];
  const before = facets(previous.item);
  return Object.entries(facets(item)).filter(([key, value]) => !equal(before[key], value)).map(([key]) => key);
}

function read(ctx, result, at) {
  if (!result.certificate || !Object.keys(at).length) return null;
  return inspectReading(ctx, result.certificate, at);
}

async function independent(item) {
  const ctx = await build(item.request);
  const result = assess(ctx, item.budget);
  return { ctx, result, reading: read(ctx, result, item.at) };
}

function layer(source) {
  const acquire = source === 'history' ? createHistory() : createCompiled();
  const maintain = createMaintainer();
  return async item => {
    const { ctx, work: adapter } = await acquire(item.request);
    assert.deepEqual(ctx.request, item.request);
    if (Object.hasOwn(item.request.input, 'revision')) assert.equal(ctx.source.revision, item.request.input.revision);
    if (!ctx.graph) return { ctx, result: assess(ctx, item.budget), adapter, solver: null };
    const { certificate, work: solver } = maintain(ctx.graph, ctx.query);
    // This checks every distance and every proposed / omitted projection before selecting probes.
    const plan = planProbes(ctx.graph, certificate, item.budget, ctx.query);
    return { ctx, result: { status: 'checked-model', certificate, plan }, adapter, solver };
  };
}

function work(mode, validation, adapter = null, solver = null) {
  return { mode, validation, adapter, solver };
}

async function evaluate(item, previous, update) {
  let ctx, result, cost;
  if (previous?.result.certificate && equal(previous.item.request, item.request)) {
    ({ ctx, result } = previous);
    if (previous.item.budget === item.budget) {
      cost = work('retain', 'prior-check');
    } else {
      const plan = planProbes(ctx.graph, result.certificate, item.budget, ctx.query);
      result = { ...result, plan };
      cost = work('replan', 'full-check');
    }
  } else {
    const produced = await update(item);
    ({ ctx, result } = produced);
    cost = work(!ctx.graph ? 'withdraw' : previous ? 'update' : 'build',
      ctx.graph ? 'full-check' : 'no-graph', produced.adapter, produced.solver);
  }
  const reading = cost.mode === 'retain' && equal(previous.item.at, item.at)
    ? previous.reading : read(ctx, result, item.at);
  return { ctx, result, reading, work: cost };
}

// State IDs are comparable within the same registered history schema or the
// same compiled case at unchanged input coordinates. Derived features are not IDs.
function movement(previous, next) {
  if (!previous?.result.certificate || !next.result.certificate) return null;
  const old = previous.result.certificate;
  const now = next.result.certificate;
  const before = new Map(old.distances.map((row, index) => [row.id, { row, index }]));
  const transitions = {};
  let joined = 0, lost = 0, gained = 0, newGap = 0, closedGap = 0;
  let example = null;
  for (const [i, b] of now.distances.entries()) {
    const prior = before.get(b.id);
    if (!prior) continue;
    if (next.ctx.request.source === 'compiled'
      && !equal(previous.ctx.graph.states[prior.index].fields, next.ctx.graph.states[i].fields)) continue;
    const a = prior.row;
    joined++;
    const key = a.verdict + '>' + b.verdict;
    transitions[key] = (transitions[key] ?? 0) + 1;
    const oldGap = a.unknown !== null && a.unknown <= old.query.horizon;
    const gap = b.unknown !== null && b.unknown <= now.query.horizon;
    if (!oldGap && gap) newGap++;
    if (oldGap && !gap) closedGap++;
    if (a.verdict === 'safe' && b.verdict !== 'safe') lost++;
    if (a.verdict !== 'safe' && b.verdict === 'safe') gained++;
    if (a.verdict !== b.verdict || oldGap !== gap) example ??= { before: a, after: b };
  }
  return { joined, left: old.distances.length - joined, entered: now.distances.length - joined,
    transitions, lost, gained, newGap, closedGap, example };
}

function describe(item, next, previous, changes, comparable, details) {
  const { ctx, result, reading } = next;
  const { source, proof } = ctx;
  const revisionChanged = previous && previous.ctx.source.revision !== source.revision;
  if (revisionChanged) {
    changes = changes.filter(change => change !== 'pin');
    changes.unshift('revision');
  }
  const { certificate, plan } = result;
  const scope = { repo: source.repo, revision: source.revision, entry: source.entry ?? null,
    ir: source.irSha256 ?? source.irDigest ?? null, sourcePins: source.files ?? source.sources ?? [],
    binding: source.plan ?? source.seals };
  const blocked = new Set(ctx.entirelyBlocked);
  const allBlockedSafe = certificate && ctx.entirelyBlocked ? certificate.distances.reduce((n, row) =>
    n + Number(row.verdict === 'safe' && blocked.has(row.id)), 0) : null;
  const output = { id: item.id, input: jsonDigest(item), changes, scope,
    receipt: next.receipt, previousCertificate: previous?.receipt.certificate ?? null,
    work: next.work, movement: comparable ? movement(previous, next) : null, reading,
    proof, allBlockedSafe, probes: plan?.probes ?? [], gaps: plan?.unresolved ?? null };
  if (details) Object.assign(output, { request: item.request, source, certificate });
  // No caller can mutate the stored graph, the certificate, or the latest dependency set.
  return structuredClone(output);
}

export function createSession({ audit = false, cold = false, details = false } = {}) {
  let previous, update, busy = false;
  return async raw => {
    assert(!busy, '同一会话只允许顺序提交输入');
    busy = true;
    try {
      const item = decode(raw);
      const changes = difference(previous, item);
      const comparable = Boolean(previous?.result.certificate) && !changes.includes('scope');
      if (!cold && !comparable) update = layer(item.request.source);
      const next = cold ? { ...await independent(item), work: work('cold', 'reference') }
        : await evaluate(item, comparable ? previous : null, update);
      if (audit && !cold) {
        const reference = await independent(item);
        for (const key of ['ctx', 'result', 'reading']) {
          assert.deepEqual(next[key], reference[key], item.id + ' 全量对照不一致 ' + key);
        }
      }
      next.receipt = next.work.mode === 'retain' ? previous.receipt : receipt(next.ctx, next.result, item.budget);
      const output = describe(item, next, previous, changes, comparable, details);
      previous = { ...next, item };
      if (!next.ctx.graph) update = undefined;
      return output;
    } catch (error) {
      // No surviving answer after a bad pin, malformed question or failed independent check.
      previous = update = undefined;
      throw error;
    } finally {
      busy = false;
    }
  };
}

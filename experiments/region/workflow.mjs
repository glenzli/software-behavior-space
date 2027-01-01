import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseContract } from '../../src/compile/constraints.mjs';
import { record } from '../../src/compile/ir.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { monitor, augment } from '../../src/region/compile.mjs';
import { solve } from '../../src/region/solve.mjs';
import { planProbes } from '../../src/region/probes.mjs';
import * as histories from './history/index.mjs';
import * as contracts from './compiled/index.mjs';

export const presets = ['buttons', 'cursor', 'opaque', 'blocked', 'allowed', 'paint', 'orientation', 'dynamics', 'timer'];

export function readRequest(name, file) {
  assert(file || presets.includes(name), '未登记的问题。可使用 --request 指定 JSON 文件');
  return parseContract(readFileSync(file ?? new URL('./requests/' + name + '.json', import.meta.url), 'utf8'), 64_000);
}

// This is a snapshot of one qualified finite source cut. A different horizon
// changes generated observations, even if the unmonitored transitions are reusable.
export async function build(raw) {
  const request = structuredClone(raw);
  const { format, source, input, query, requirement, basis = [] } = request;
  const sequential = source === 'history';
  record(request, ['format', 'source', 'input', 'query', ...(sequential ? ['requirement', 'basis'] : [])], '区域请求');
  assert(format === 'sbs.region-request/1' && (sequential || source === 'compiled'), '来源或请求格式未知');
  record(query, ['horizon', 'observe', 'costs'], '区域问题');
  assert(Number.isSafeInteger(query.horizon) && query.horizon >= 0 && query.horizon <= 100
    && Array.isArray(query.observe), '步数或初始观察无效');
  assert(basis === 'auto' || Array.isArray(basis), '派生观察须列出动作或选择 auto');
  if (!sequential) {
    record(input, ['case', 'contract', 'revision'], '编译请求');
    assert.equal(query.horizon, 1, '单次编译合同只接受一次检查，未建立多步闭包');
  }
  const cut = sequential ? histories.history(input) : await contracts.compiled(input);
  const context = { request, source: cut.source ?? null, query, qualification: cut.status ?? 'graph',
    proof: cut.proof ?? null };
  if (!cut.graph) return { ...context, graph: null, reason: cut.reason ?? '缺少有资格的来源关系' };
  const observed = sequential ? monitor(cut.graph, requirement) : cut.graph;
  // A failed candidate must not hide a real violation of the requirement.
  // Only the automatically proposed features may be skipped.
  const candidates = basis === 'auto' ? histories.basisFor(cut.graph) : basis;
  const actions = basis === 'auto' ? candidates.filter(action =>
    observed.states.every(state => state.edges.some(edge => edge.action === action && edge.kind === 'pass'))) : candidates;
  const table = actions.length ? augment(observed, query.observe, actions, query.horizon) : observed;
  const entirelyBlocked = sequential ? cut.graph.states.filter(row =>
    row.edges.length === cut.graph.actions.length && row.edges.every(edge => edge.facts?.exit === 'blocked'))
    .map(row => row.id) : null;
  return { ...context, graph: table, basis: actions, entirelyBlocked,
    skipped: candidates.filter(action => !actions.includes(action)) };
}

export function assess({ graph, query, reason }, budget = 4) {
  assert(Number.isInteger(budget) && budget >= 0 && budget <= 20, '探针预算应为 0 到 20');
  if (!graph) return { status: 'unknown', reason, certificate: null, plan: null };
  const certificate = solve(graph, query);
  // Even with zero budget the planner checks the entire supplied certificate.
  const plan = planProbes(graph, certificate, budget, query);
  return { status: 'checked-model', certificate, plan };
}

// Probe selection sees only model facts. Native programs only receive input
// coordinates and actions. Keep evidence of disagreement even on rejection.
export async function sample(ctx, plan, audit = false) {
  const { source, input } = ctx.request;
  if (!plan?.probes.length) return { status: 'unknown', reason: '没有可执行的已知探针' };
  if (source === 'compiled') {
    const ids = [...new Set(plan.probes.map(({ id }) => id))];
    return contracts.fresh(input, ids, { audit });
  }
  assert(!audit, '全表冷对照只对单次合同开放');
  const probes = plan.probes.filter(row => row.word.every(action => !action.endsWith('.opaque')))
    .map(({ id, word }) => ({ id, word }));
  if (!probes.length) return { status: 'unknown', reason: '没有具备复制环境的可执行探针' };
  const native = await histories.fresh(input, probes);
  return { ...native, excluded: plan.probes.length - probes.length };
}

export function receipt(ctx, evaluated, budget) {
  const { request, source } = ctx;
  const { status, reason, certificate, plan } = evaluated;
  const record = { format: 'sbs.region-receipt/1', request: jsonDigest(request), source: jsonDigest(source),
    budget, status, qualification: ctx.qualification, application: 'unknown', proof: jsonDigest(ctx.proof) };
  if (!certificate) return { ...record, reason };
  return { ...record, graph: certificate.graph, certificate: jsonDigest(certificate), basis: ctx.basis,
    counts: certificate.counts, coverage: certificate.coverage, sufficient: certificate.projections.leastCost,
    guardCount: certificate.local.conditions.length, plan: jsonDigest(plan) };
}

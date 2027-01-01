import assert from 'node:assert/strict';
import { record } from '../../../src/compile/ir.mjs';
import { augment } from '../../../src/region/compile.mjs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { basisFor } from '../../region/history/index.mjs';
import { historyContext, stateFields, stateId } from '../../region/history/model.mjs';
import { monitoredColumns, retainColumns, sourceColumns, validateRequirement } from './columns.mjs';
import { actionDependencies, boundIR } from './dependencies.mjs';
import { guardedReuse } from './guard.mjs';

function ask(raw) {
  const request = structuredClone(raw);
  const { format, source, query, basis = [] } = request;
  record(request, ['format', 'source', 'input', 'query', 'requirement', 'basis'], 'History 增量请求');
  assert(format === 'sbs.region-request/1' && source === 'history', 'History 增量来源或请求格式不同');
  record(query, ['horizon', 'observe', 'costs'], '区域问题');
  assert(Number.isSafeInteger(query.horizon) && query.horizon >= 0 && query.horizon <= 100
    && Array.isArray(query.observe), '步数或初始观察无效');
  assert(basis === 'auto' || Array.isArray(basis), '派生观察须列出动作或选择 auto');
  return request;
}

function graphFrom(rows, actions, columns, identity, expose) {
  return { identity, actions, states: rows.map(({ id, fields }, index) => ({ id, fields,
    edges: actions.map(action => {
      const edge = columns.get(action).edges[index];
      return expose ? { ...edge } : edge;
    }),
  })) };
}

function addFields(graph, rowsDigest, columns, basis, query, previous) {
  const unit = 'state-feature';
  const withdrawn = previous?.count ?? 0;
  if (!basis.length) return { graph, cache: null, work: { unit, computed: 0, reused: 0, withdrawn,
    reason: '本轮未声明派生观察' } };
  const names = Object.keys(graph.states[0].fields).sort();
  assert(Array.from(query.observe).every(field => names.includes(field)) && new Set(query.observe).size === query.observe.length,
    '当前观察字段未知或重复');
  const observe = names.filter(name => query.observe.includes(name));
  assert(Array.from(basis).every(action => columns.has(action)) && new Set(basis).size === basis.length,
    '派生观察动作未知或重复');
  const key = jsonDigest({ rows: rowsDigest, observe, basis, horizon: query.horizon,
    columns: basis.map(action => columns.get(action).digest) });
  const count = graph.states.length * basis.length;
  if (previous?.key === key) {
    const identity = jsonDigest({ format: 'sbs.region.stability/1', graph: jsonDigest(graph), observe, basis, horizon: query.horizon });
    const states = graph.states.map((row, index) => ({ ...row, fields: { ...row.fields, ...previous.features[index] } }));
    return { graph: { ...graph, identity, states }, cache: previous, work: { unit, computed: 0, reused: count,
      withdrawn: 0, reason: '重复动作的已核边、观察与时限一致' } };
  }
  const augmented = augment(graph, query.observe, basis, query.horizon);
  const features = augmented.states.map(row => Object.fromEntries(basis.map((_, i) => ['stable' + i, row.fields['stable' + i]])));
  return { graph: augmented, cache: { key, features, count }, work: { unit, computed: count, reused: 0, withdrawn,
    reason: previous ? '派生观察依赖改变' : '没有可复用的派生观察' } };
}

export function createHistory() {
  let previous = { source: null, transitions: new Map(), monitor: new Map(), requirement: null, augmentation: null };
  return rawRequest => {
    const request = ask(rawRequest);
    const { input, query, requirement, basis = [] } = request;
    const model = historyContext(input);
    const { source, machine } = model;
    const ir = boundIR(source);
    const actions = model.actions.map(entry => entry.name);
    const rows = machine.states.map(state => ({ id: stateId(state), fields: stateFields(machine, state) }));
    const rowsDigest = jsonDigest(rows);
    const transition = retainColumns(actionDependencies(ir, source, model.actions), previous.transitions,
      names => sourceColumns(model, names), 'source-edge');
    const raw = graphFrom(rows, actions, transition.columns, '', false);
    raw.identity = jsonDigest({ source, actions: raw.actions, states: raw.states });

    validateRequirement(raw, requirement);
    const requirementSha = jsonDigest(requirement);
    const monitorDependencies = new Map(actions.map(action => [action, {
      requirement: requirementSha, rows: rowsDigest, edges: transition.columns.get(action).digest,
    }]));
    const unchangedSource = new Set(transition.work.actions.filter(row => row.status === 'reused').map(row => row.action));
    const guarded = guardedReuse(raw, previous.monitor, previous.requirement, requirement, monitorDependencies, unchangedSource);
    const monitored = retainColumns(monitorDependencies, previous.monitor,
      names => monitoredColumns(raw, requirement, names, guarded.edges), 'monitored-edge', guarded.edges);
    const identity = jsonDigest({ format: 'sbs.region.monitor/1', graph: jsonDigest(raw), requirement });
    const observed = graphFrom(rows, actions, monitored.columns, identity, true);
    const candidates = basis === 'auto' ? basisFor(raw) : basis;
    const chosen = basis === 'auto' ? candidates.filter(action => monitored.columns.get(action).edges.every(edge => edge.kind === 'pass'))
      : candidates;
    const derived = addFields(observed, rowsDigest, monitored.columns, chosen, query, previous.augmentation);
    const entirelyBlocked = raw.states.filter(row => row.edges.length === actions.length
      && row.edges.every(edge => edge.facts?.exit === 'blocked')).map(row => row.id);
    const ctx = { request, source, query, qualification: 'graph', proof: null, graph: derived.graph,
      basis: chosen, entirelyBlocked, skipped: candidates.filter(action => !chosen.includes(action)) };
    const changes = Object.keys(source).filter(key => !previous.source || jsonDigest(source[key]) !== jsonDigest(previous.source[key]));
    const work = { binding: { from: previous.source?.revision ?? null, to: source.revision, changes },
      transitions: transition.work, monitor: { ...monitored.work, guard: guarded.work }, augmentation: derived.work };
    previous = { source: structuredClone(source), transitions: transition.columns, monitor: monitored.columns,
      requirement: structuredClone(requirement), augmentation: derived.cache };
    return { ctx, work };
  };
}

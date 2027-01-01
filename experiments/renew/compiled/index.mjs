import assert from 'node:assert/strict';
import { prepareContract } from '../../../src/compile/constraints.mjs';
import { record } from '../../../src/compile/ir.mjs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { compileSelection, selection } from '../../region/compiled/model.mjs';
import { editionBinding, nativeWork, sourceDifference } from './bindings.mjs';

function requestInput(raw) {
  const request = structuredClone(raw);
  record(request, ['format', 'source', 'input', 'query'], '编译维护请求');
  assert(request.format === 'sbs.region-request/1' && request.source === 'compiled', '编译维护请求格式或来源无效');
  const { input, query } = request;
  record(input, ['case', 'revision', 'contract'], '编译维护输入');
  assert(typeof input.case === 'string', '编译维护缺少固定用例');
  if (Object.hasOwn(input, 'revision')) {
    assert(typeof input.revision === 'string' && /^[a-f0-9]{40}$/.test(input.revision), '需要完整固定修订号');
  }
  record(query, ['horizon', 'observe', 'costs'], '编译维护查询');
  assert.equal(query.horizon, 1, '完整合同轨迹只允许一次检查');
  assert(Array.isArray(query.observe) && [...query.observe].every(name => typeof name === 'string' && name.length > 0)
    && new Set(query.observe).size === query.observe.length, '观察字段须互异且为字符串');
  return request;
}

function validateObservations(query, graph) {
  const fields = graph ? Object.keys(graph.states[0].fields) : null;
  if (fields) assert(query.observe.every(name => fields.includes(name)), '观察字段未出现在当前图');
  if (!Object.hasOwn(query, 'costs')) return;
  const costs = record(query.costs, fields, '编译维护读取代价');
  assert(Object.values(costs).every(cost => Number.isSafeInteger(cost) && cost > 0), '读取代价须为正安全整数');
  const toCount = fields ? fields.map(field => Object.hasOwn(costs, field) ? costs[field] : 1) : Object.values(costs);
  assert(Number.isSafeInteger(toCount.reduce((a, b) => a + b, 0)), '总读取代价超过安全整数');
}

function contractsFor({ input }, { item, revision }) {
  const ir = revision.extraction.ir;
  const baseline = prepareContract(item.contract, ir).canonical;
  const current = Object.hasOwn(input, 'contract') ? prepareContract(input.contract, ir).canonical : baseline;
  const archived = jsonDigest(baseline);
  const requested = jsonDigest(current);
  return { archived, requested, separate: archived !== requested };
}

function rebind(cut, entry, contracts) {
  const source = { ...entry.source, contractHash: contracts.requested };
  const { graph } = cut;
  // Preserve the original qualification and reissue the SBS 19 graph identity
  // over the target revision and source pins, even when all model rows agree.
  const identity = jsonDigest({ format: 'sbs.region-compiled/1', source, states: graph.states });
  return { ...cut, source, graph: { ...graph, identity } };
}

function context(request, cut) {
  const base = {
    request, source: cut.source ?? null, query: request.query, qualification: cut.status ?? 'graph',
    proof: cut.proof ?? null,
  };
  if (!cut.graph) return { ...base, graph: null, reason: cut.reason ?? '缺少有资格的来源关系' };
  return { ...base, graph: cut.graph, basis: [], entirelyBlocked: null, skipped: [] };
}

function continuity(previous, edition, contracts) {
  if (edition.model === null) return 'unqualified-current-cut';
  if (!previous) return 'initial-cut';
  if (previous.source.case !== edition.case) return 'different-entry';
  if (!previous.cut.graph) return 'unqualified-previous-cut';
  if (previous.contracts.requested !== contracts.requested) return 'contract-changed';
  if (previous.edition.model !== edition.model) return 'model-binding-changed';
  if (previous.edition.observations !== edition.observations) return 'native-table-changed';
  return 'qualified-cut-reused';
}

function acceptedSamples(cut) {
  return new Set(cut.cells?.flatMap(cell => cell.points.map(point => point.sample)) ?? []);
}

export function createCompiled() {
  let previous = null;
  return raw => {
    const request = requestInput(raw);
    const entry = selection(request.input);
    const contracts = contractsFor(request, entry);
    const sameEdition = previous?.source.case === entry.source.case && previous.source.revision === entry.source.revision;
    const edition = sameEdition ? previous.edition : editionBinding(entry);
    const reason = continuity(previous, edition, contracts);
    const reused = reason === 'qualified-cut-reused';
    const cut = reused ? rebind(previous.cut, entry, contracts) : compileSelection(request.input, entry);
    validateObservations(request.query, cut.graph);
    const source = sourceDifference(entry, edition, previous);
    const samples = reused ? previous.samples : acceptedSamples(cut);
    const { paired, report: native } = nativeWork(edition, source, previous, samples, cut);
    const cells = cut.proof?.gridCells ?? 0;
    const model = {
      action: reused ? 'reused' : cells > 0 ? 'computed' : 'unavailable', reason,
      previousContract: previous?.contracts.requested ?? null, contract: contracts.requested,
      computedCells: reused ? 0 : cells, reusedCells: reused ? cells : 0,
      computedJudgments: reused ? 0 : cells * (contracts.separate ? 2 : 1),
      reusedJudgments: reused ? cells * (contracts.separate ? 2 : 1) : 0,
    };
    const work = {
      kind: 'compiled', source,
      qualification: { status: cut.status, reason: cut.reason ?? null, graph: cut.graph?.identity ?? null },
      bindings: { editionReused: sameEdition, archivedPointRowsRead: sameEdition ? 0 : edition.points.length * 2,
        model: edition.model, observations: edition.observations },
      grid: { rebuilt: reused ? 0 : cells, reused: reused ? cells : 0 },
      model, native,
    };
    previous = { source, edition, cut, contracts, samples, paired };
    return { ctx: structuredClone(context(request, cut)), work: structuredClone(work) };
  };
}

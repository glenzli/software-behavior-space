import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseContract } from '../../src/compile/constraints.mjs';
import { checkNativeTrace } from '../../src/compile/obligations.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { portable } from '../compile/verify.mjs';
import { selection, compileSelection } from './compiled/model.mjs';
import { history } from './history/index.mjs';
import { build, readRequest, assess, receipt, presets } from './workflow.mjs';

const anchors = {
  buttons: '7aa02a585037bf8ae0072c88c739af47fbe02a836c396d4bc7bf78d56fc4d7b3',
  blocked: '201ef4a26ee62ab7a32245df2f66908c4269cdf4d75019b85defea43b1f02bbd',
};

function evidence(name, ctx, outcome) {
  const file = new URL('./evidence/' + name + '.json', import.meta.url);
  const packet = portable(parseContract(readFileSync(file, 'utf8'), 2_000_000));
  assert.equal(jsonDigest(packet), anchors[name], '封存原件与登记摘要不符');
  assert.deepEqual(receipt(ctx, outcome, 4), packet.receipt, '请求、来源、证书或探针计划已变化');
  assert.deepEqual(packet.native.source, ctx.source, '封存原件失去来源绑定');
  return packet.native;
}

// Validate the observed sequence before reusing it for a different question.
// A path through the opaque extension does not license unobserved callbacks.
function reuseHistory(native, plan, contexts) {
  assert.equal(native.status, 'verified');
  assert.deepEqual(native.mismatches, []);
  const planned = plan.probes.map(({ id, word }) => ({ id, word }));
  assert.deepEqual(native.probes.map(({ id, word }) => ({ id, word })), planned);
  const results = {};
  for (const [name, ctx] of Object.entries(contexts)) {
    const cut = history(ctx.request.input);
    assert.deepEqual(cut.source, native.source);
    const actual = new Map(cut.graph.states.map(row => [row.id, row]));
    const monitored = new Map(ctx.graph.states.map(row => [row.id, row]));
    let steps = 0;
    const failedAt = [];
    for (const { id, word, initial, frames } of native.probes) {
      assert.deepEqual(actual.get(id).fields, initial);
      assert.deepEqual(frames.map(frame => frame.action), word);
      let current = id, first = null;
      for (const [offset, frame] of frames.entries()) {
        const row = actual.get(current);
        const edge = row.edges.find(item => item.action === frame.action);
        assert(edge && !edge.kind, '不能把新环境中的未知边当作已观察的边');
        assert.deepEqual(frame, { from: current, before: row.fields, action: edge.action, to: edge.to,
          after: actual.get(edge.to).fields, facts: edge.facts, events: [] });
        const verdict = monitored.get(current).edges.find(item => item.action === edge.action);
        assert(['pass', 'bad'].includes(verdict.kind));
        if (verdict.kind === 'bad') first ??= offset + 1;
        steps++;
        current = edge.to;
      }
      failedAt.push(first);
    }
    assert.equal(steps, native.steps);
    results[name] = { steps, failedAt };
  }
  return results;
}

// Accept a different postcondition only if the machine, call and raw
// observations still agree. Rebind by exact input, including the pre-state.
function reuseWarmup(native, plan, contexts) {
  assert.equal(native.status, 'matched');
  const { seal, ...body } = native;
  assert.equal(seal, jsonDigest(body));
  assert.equal(native.graphIdentity, contexts.blocked.graph.identity);
  assert.deepEqual(native.selected.rows.map(row => row.id), plan.probes.map(row => row.id));
  const results = {};
  for (const [name, ctx] of Object.entries(contexts)) {
    const { input } = ctx.request;
    const entry = selection(input);
    const compiled = compileSelection(input, entry);
    const { contractHash, ...identity } = native.source;
    assert.deepEqual(entry.source, identity);
    const rows = new Map(compiled.cells.map(cell => [cell.id, cell]));
    const states = new Map(ctx.graph.states.map(state => [state.id, state]));
    assert.deepEqual(native.audit.rows.map(row => row.id), [...states.keys()]);
    results[name] = {};
    for (const stage of ['selected', 'audit']) {
      const data = native[stage];
      assert.equal(data.matched, data.rows.length);
      assert.equal(data.different, 0);
      assert.equal(data.unknown, 0);
      const totals = { holds: 0, refuted: 0 };
      for (const seen of data.rows) {
        const cell = rows.get(seen.id);
        const state = states.get(seen.id);
        assert.deepEqual(seen.input, state.fields);
        assert.equal(seen.match, 'equal');
        assert.deepEqual(seen.frames, cell.modeledTrace);
        assert.deepEqual(seen.frames, cell.points.find(point => point.sample === seen.archivedSample
          && point.status === 'paired')?.frames);
        const verdict = checkNativeTrace(input.contract, entry.revision.extraction.ir, seen.input, seen.frames);
        if (name === 'blocked') assert.deepEqual(verdict, seen.verdict);
        assert.deepEqual(verdict.obligations, cell.obligations);
        const expected = { pass: 'holds', bad: 'refuted' }[state.edges[0].kind];
        assert(expected && verdict.kind === expected, '实际结果不能支持当前合同判定');
        totals[expected]++;
      }
      results[name][stage] = totals;
    }
  }
  return results;
}

function checkNavigation(name, ctx, certificate) {
  const byId = new Map(certificate.distances.map(row => [row.id, row]));
  const h = ctx.query.horizon;
  for (const { id, fields } of ctx.graph.states) {
    const { n, i: left, stable0, stable1 } = fields;
    const right = n - 1 - left;
    const first = n === 1 ? null : name === 'cursor' ? 1 : Math.max(1, Math.min(left, right));
    const label = byId.get(id);
    assert.equal(label.bad, first);
    assert.equal(label.unknown, name === 'opaque' && n > 1 ? 1 : null);
    if (name === 'buttons') assert.equal(stable0 && stable1, first === null || first > h);
  }
}

export async function verify() {
  const contexts = {}, outcomes = {};
  for (const name of presets) {
    const ctx = contexts[name] = await build(readRequest(name));
    const result = outcomes[name] = assess(ctx);
    if (name === 'timer') {
      assert(!result.certificate && result.reason);
      console.log(name, '未知', result.reason);
      continue;
    }
    const cert = result.certificate;
    assert(cert, name + ' 缺少可复验的区域');
    if (ctx.request.source === 'history') checkNavigation(name, ctx, cert);
    console.log(name, '起点', cert.counts.states, '满足', cert.counts.safe, '有反例', cert.counts.bad,
      '未知', cert.counts.unknown, '极小条件', cert.local.conditions.length);
  }
  const { buttons, cursor, opaque, blocked, allowed } = contexts;
  const historyRows = reuseHistory(evidence('buttons', buttons, outcomes.buttons),
    outcomes.buttons.plan, { buttons, cursor, opaque });
  const warmupRows = reuseWarmup(evidence('blocked', blocked, outcomes.blocked),
    outcomes.blocked.plan, { blocked, allowed });
  console.log('沿用旧轨迹重判，失败步为 null 表示该条词上没有违反。');
  console.log(JSON.stringify({ historyRows, warmupRows }));
}

import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { read } from '../behavior/archive.mjs';
import { storeGraph } from '../behavior/store-model.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { coldReach, startReach, verifyReach } from '../../src/maintenance/reach.mjs';

function compare(graph, certificate, full = false) {
  const cold = coldReach(graph);
  const replay = verifyReach(graph, certificate);
  assert.deepEqual(cold.states, replay.states);
  return {
    graphEdges: graph.edges.length,
    reaches: replay.states.length,
    cold: cold.work,
    verifier: replay.work,
    certificateSha256: jsonDigest(certificate),
    ...(full ? { certificate } : {}),
  };
}

function route(graph, certificate, target) {
  const rows = new Map(certificate.rows.map((row) => [row.state, row]));
  const edges = new Map(graph.edges.map((edge) => [edge.id, edge]));
  const path = [];
  let state = target;
  for (;;) {
    const via = rows.get(state).via;
    if (via === null) return path.reverse();
    const edge = edges.get(via);
    path.push(edge);
    state = edge.from;
  }
}

export function reachStudy() {
  const { inputs } = read();
  const original = storeGraph(inputs.programs.store);
  const edges = original.rows.flatMap(({ edges }, from) => Object.entries(edges)
    .map(([action, { to }]) => ({ id: from + ':' + action, from, to, action })));
  const graph = { size: original.rows.length, roots: [original.initial], edges };
  assert.equal(graph.size, 240);
  assert.equal(edges.length, 4416);
  const shared = startReach(graph);
  const initial = shared.snapshot();
  const witness = new Set(initial.rows.map(({ via }) => via));
  const edgeOutsideTree = edges.find(({ id, from, to }) => from !== to && !witness.has(id));
  const edgeInTree = edges.find(({ from, action, id }) => from === original.initial && action === 'A' && witness.has(id));
  assert(edgeOutsideTree && edgeInTree);

  function removeIndependently(removals, full = false) {
    const engine = startReach(graph);
    const omitted = new Set(removals.map(({ id }) => id));
    const work = engine.update({ remove: [...omitted] });
    const expected = { ...graph, edges: edges.filter(({ id }) => !omitted.has(id)) };
    const newCertificate = engine.snapshot();
    return { expected, newCertificate, result: { update: work, ...compare(expected, newCertificate, full) } };
  }

  const outside = removeIndependently([edgeOutsideTree], true);
  assert.equal(outside.result.update.withdrawn, 0);
  assert.equal(outside.result.certificateSha256, jsonDigest(initial));
  const beforeState = original.states[edgeOutsideTree.from];
  const afterState = original.states[edgeOutsideTree.to];
  const effect = Object.keys(beforeState).filter((name) => !isDeepStrictEqual(beforeState[name], afterState[name]));
  assert(effect.length > 0);
  const inside = removeIndependently([edgeInTree], true);
  assert(inside.result.update.withdrawn > 0 && inside.result.update.netRetired.length === 0);
  const oldPath = route(graph, initial, edgeInTree.to);
  const viaDetour = route(inside.expected, inside.newCertificate, edgeInTree.to);
  assert(oldPath.some(({ id }) => id === edgeInTree.id)
    && !viaDetour.some(({ id }) => id === edgeInTree.id));

  const saved = edges.filter(({ action }) => action === 's');
  const closedUpdate = shared.update({ remove: saved.map(({ id }) => id) });
  assert(closedUpdate.netRetired.length > 0);
  const closedGraph = { ...graph, edges: edges.filter(({ action }) => action !== 's') };
  const closed = compare(closedGraph, shared.snapshot(), true);
  const reopenedUpdate = shared.update({ add: saved });
  const reopened = compare(graph, shared.snapshot(), true);
  assert.deepEqual(reopenedUpdate.netAdded, closedUpdate.netRetired);

  const actionSweep = [...new Set(edges.map(({ action }) => action))].sort().map((action) => {
    const removal = edges.filter((edge) => edge.action === action);
    return { action, ...removeIndependently(removal).result };
  });
  assert.equal(actionSweep.length, 20);

  const cycle = { size: 3, roots: [0], edges: [
    { id: 'root', from: 0, to: 1, action: 'enter' },
    { id: 'clockwise', from: 1, to: 2, action: 'turn' },
    { id: 'counterclockwise', from: 2, to: 1, action: 'turn' },
  ] };
  const broken = { ...cycle, edges: cycle.edges.slice(1) };
  const fake = { size: 3, roots: [0], rows: [
    { state: 0, rank: 0, via: null },
    { state: 1, rank: 1, via: 'counterclockwise' },
    { state: 2, rank: 2, via: 'clockwise' },
  ] };
  assert.throws(() => verifyReach(broken, fake), /降秩前驱/);
  const lost = startReach(cycle);
  lost.update({ remove: ['root'] });
  assert.throws(() => verifyReach(cycle, lost.snapshot()), /漏掉/);

  return {
    scope: '旧期 Shadow Store 已归档 Clang IR 的原始有限状态图。改变实验动作协议，无原件重新执行。',
    source: { states: graph.size, edges: edges.length, inputSha256: jsonDigest(inputs.programs.store) },
    initial: { build: shared.initialWork, ...compare(graph, initial, true) },
    removeOutsideTree: { edge: edgeOutsideTree, changesFields: effect, ...outside.result },
    removeTreeWithDetour: { edge: edgeInTree, oldPath, detour: viaDetour, ...inside.result },
    closeAction: { action: 's', update: closedUpdate, ...closed },
    reopenAction: { action: 's', update: reopenedUpdate, ...reopened },
    actionSweep,
    negative: {
      isolatedCycle: '删除入口后只剩互相支持的两状态，严格降秩见证核对拒绝',
      omittedOpening: '将未更新证书误用于恢复入口的完整图，覆盖核对拒绝',
    },
  };
}

import assert from 'node:assert/strict';
import { record } from '../compile/ir.mjs';
import { verdict } from '../region/input.mjs';

export const kinds = Object.freeze(['bad', 'unknown']);
const rowFields = ['id', 'bad', 'unknown', 'badFirst', 'unknownFirst', 'verdict'];

export function readRows(model, horizon, evidence) {
  assert(Array.isArray(evidence) && evidence.length === model.rows.length, '距离表必须覆盖所有起点');
  const rows = new Array(model.rows.length);
  for (const supplied of evidence) {
    record(supplied, rowFields, '距离行');
    const { id, bad, unknown, badFirst, unknownFirst } = supplied;
    const index = model.stateIndex.get(id);
    assert(index !== undefined && !rows[index], '距离起点未知或重复');
    for (const [distance, first] of [[bad, badFirst], [unknown, unknownFirst]]) {
      if (distance === null) assert.equal(first, null, '不可达距离没有首动作');
      else {
        assert(Number.isInteger(distance) && distance > 0 && distance <= model.rows.length, '最短距离越界');
        assert(model.actionIndex.has(first), '首动作未登记');
      }
    }
    const answer = verdict(bad, unknown, horizon);
    assert.equal(supplied.verdict, answer, '时限判定与距离不同');
    rows[index] = { id, bad, unknown, badFirst, unknownFirst, verdict: answer };
  }
  return rows;
}

function relevant(edge, terminal) {
  return edge?.kind === terminal || edge?.kind === 'pass';
}

function sameAlternative(current, before, edge, old, terminal) {
  if (!relevant(edge, terminal)) return !relevant(old, terminal);
  if (edge.kind !== old?.kind) return false;
  if (edge.kind === terminal) return true;
  const target = current.rows[edge.to];
  const earlier = before.rows[old.to];
  return target.id === earlier.id && target[terminal] === earlier[terminal];
}

function checkEquation(current, edges, row, terminal) {
  const first = row[terminal + 'First'];
  let least = null;
  let selected = null;
  for (const edge of edges) {
    if (!relevant(edge, terminal)) continue;
    const successor = edge.kind === 'pass' ? current.rows[edge.to][terminal] : 0;
    if (successor === null) continue;
    const candidate = successor + 1;
    if (least === null || candidate < least) least = candidate;
    if (edge.action === first) selected = candidate;
  }
  assert.equal(row[terminal], least, `最短距离递推不成立 ${row.id}/${terminal}`);
  assert.equal(selected, least, `首动作不能实现最短距离 ${row.id}/${terminal}`);
}

export function checkLocalEquations(current, before) {
  const work = Object.fromEntries(kinds.map(kind => [kind, { checked: 0, reused: 0, rebound: 0 }]));
  const oldActions = current.model.actions.map(action => before.model.actionIndex.get(action));
  const removed = before.model.actions.flatMap((action, index) => current.model.actionIndex.has(action) ? [] : [index]);
  for (const [index, { id, edges }] of current.model.rows.entries()) {
    const row = current.rows[index];
    const oldIndex = before.model.stateIndex.get(id);
    const old = before.rows[oldIndex];
    const oldEdges = before.model.rows[oldIndex]?.edges;
    for (const terminal of kinds) {
      const sameClaim = old && row[terminal] === old[terminal] && row[terminal + 'First'] === old[terminal + 'First'];
      const sameInputs = sameClaim && removed.every(action => !relevant(oldEdges[action], terminal))
        && edges.every((edge, action) => sameAlternative(current, before, edge, oldEdges[oldActions[action]], terminal));
      if (sameInputs) {
        work[terminal].reused++;
      } else {
        checkEquation(current, edges, row, terminal);
        work[terminal].checked++;
        if (sameClaim) work[terminal].rebound++;
      }
    }
  }
  return work;
}

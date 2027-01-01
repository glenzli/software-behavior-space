import assert from 'node:assert/strict';
import { verifyPlan } from '../../../src/assurance/archive.mjs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { anchorsFor } from '../../assurance/check.mjs';
import { published, readJSON } from '../../assurance/engine.mjs';
import { versions } from '../../assurance/history/adapter.mjs';

const directory = published('history');
const planFile = new URL('../../assurance/evidence/history/plan.json', import.meta.url);
let plan;

export function boundIR(source) {
  plan ??= verifyPlan(readJSON(planFile), anchorsFor('history', directory).plan, versions);
  assert.equal(source.plan, plan.seal, '增量输入不是已封存的 History 计划');
  const version = plan.versions.find(item => item.revision === source.revision);
  assert(version, '增量输入没有匹配的 History 来源');
  assert.deepEqual(source.files, version.sources, 'History 源码绑定不同');
  assert.equal(source.irSha256, jsonDigest(version.ir), 'History IR 摘要不同');
  return version.ir;
}

function operations(body) {
  return body.map(node => node.op === 'if'
    ? { op: node.op, test: node.test, then: operations(node.then), else: operations(node.else) }
    : { op: node.op });
}

// The admitted bridge reconstructs the active value only from its cursor.
// Check the comparator's branch across every admitted representative cursor.
function comparisonTable(ir, move) {
  const { strategy, ignoresTopLevel } = ir.comparator;
  assert(['serialization', 'recursive-json'].includes(strategy), '未知的 History 比较策略');
  const project = value => Object.fromEntries(Object.entries(value).filter(([key]) => !ignoresTopLevel.includes(key)));
  return Array.from({ length: ir.storage.maxEntries }, (_, i) => {
    const active = { project_name: 'Synthetic', last_modified: '1', global_script: 'snapshot-' + i, stage: 'draft' };
    const draft = move === 'edit' ? { ...active, global_script: 'edited' }
      : move === 'metadata' ? { ...active, project_name: 'Renamed' }
        : { project_name: active.project_name, last_modified: active.last_modified, stage: active.stage, global_script: active.global_script };
    const left = project(active), right = project(draft);
    return strategy === 'serialization' ? JSON.stringify(left) === JSON.stringify(right)
      : Object.keys(left).length === Object.keys(right).length && Object.keys(left).every(name =>
        Object.hasOwn(right, name) && Object.is(left[name], right[name]));
  });
}

export function actionDependencies(ir, source, actions) {
  const storage = { maxEntries: ir.storage.maxEntries, fingerprint: ir.storage.fingerprint };
  const getters = Object.fromEntries(Object.entries(ir.observations).map(([name, value]) => [name, value.fingerprint]));
  const comparisons = new Map();
  return new Map(actions.map(({ move, environment, name }) => {
    const navigation = move === 'undo' || move === 'redo';
    const body = operations(ir.actions[navigation ? move : 'push'].body);
    if (!navigation && !comparisons.has(move)) comparisons.set(move, comparisonTable(ir, move));
    return [name, {
      bridge: source.bridgeSha256, storage, getters, body,
      comparison: navigation ? null : comparisons.get(move), move, environment,
    }];
  }));
}

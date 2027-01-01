import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verifyPlan } from '../../../src/assurance/archive.mjs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { anchorsFor } from '../../assurance/check.mjs';
import { published, readJSON } from '../../assurance/engine.mjs';
import { versions } from '../../assurance/history/adapter.mjs';
import { historyMachine } from '../../refinement/history.mjs';
import { sha256 } from '../../retry/storybook/source.mjs';

const moves = ['undo', 'redo', 'edit', 'metadata', 'keys'];
const environments = ['normal', 'fail', 'notifyFail', 'opaque'];
const planFile = new URL('../../assurance/evidence/history/plan.json', import.meta.url);
const bridge = new URL('../../refinement/history.mjs', import.meta.url);
let plan;

function choices(input, options, label) {
  assert(Array.isArray(input) && input.length > 0 && input.length <= options.length
    && new Set(input).size === input.length && Array.from(input).every(name => options.includes(name)),
  `History ${label}含未知或重复值`);
  return input;
}

export function historyContext(request) {
  const { revision } = request;
  assert.deepEqual(Object.keys(request).sort(), ['environments', 'moves', 'revision'], 'History 请求字段不同');
  assert(versions.includes(revision), 'History 修订必须使用已登记的完整 Git ID');
  const selectedEnvironments = choices(request.environments, environments, '环境');
  const actions = choices(request.moves, moves, '动作').flatMap(move => selectedEnvironments
    .map(environment => ({ move, environment, name: move + '.' + environment })));
  plan ??= verifyPlan(readJSON(planFile), anchorsFor('history', published('history')).plan, versions);
  const { sources, ir } = plan.versions.find(row => row.revision === revision);
  const source = { repo: 'storybook-co-editor', revision, plan: plan.seal, files: structuredClone(sources),
    irSha256: jsonDigest(ir), bridgeSha256: sha256(readFileSync(bridge)),
    domain: { ...structuredClone(ir.boundary), maxEntries: ir.storage.maxEntries,
      opaque: '假定复制能力未获资格。仅明确禁用且无需调用的分支有已知结果。' } };
  return { actions, source, machine: historyMachine(ir) };
}

export const stateId = ({ n, i }) => `n${n}i${i}`;
export const stateFields = (machine, state) => ({ ...state, ...machine.observe(state) });
export const facts = ({ exit, calls, events, evicted }) => ({ exit, calls, notices: events.length, evicted });

export function historyGraph(context) {
  const { actions, machine, source } = context;
  const states = machine.states.map(state => ({
    id: stateId(state), fields: stateFields(machine, state), edges: actions.map(({ name: action, move, environment }) => {
      const result = machine.step(state, move, environment === 'opaque' ? 'normal' : environment);
      if (environment === 'opaque' && (result.exit !== 'blocked' || result.calls !== 0)) {
        return { action, kind: 'unknown', reason: '无法判定未获资格的复制能力是否重入、退出或改变状态' };
      }
      return { action, to: stateId(result.state), facts: facts(result) };
    }),
  }));
  const body = { actions: actions.map(entry => entry.name), states };
  return { identity: jsonDigest({ source, ...body }), ...body };
}

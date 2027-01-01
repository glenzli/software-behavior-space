import assert from 'node:assert/strict';
import vm from 'node:vm';
import { canonicalJSON, jsonDigest } from '../../../src/transfer/challenge.mjs';
import { portable } from '../../compile/verify.mjs';
import { readSource, runtimeIdentity } from '../../assurance/history/adapter.mjs';
import { inspect } from '../../assurance/history/syntax.mjs';
import { compiler, parse } from '../../retry/storybook/source.mjs';
import { facts, stateFields, stateId } from './model.mjs';

const elapsed = started => Math.round((performance.now() - started) * 1000) / 1000;
const same = (first, second) => canonicalJSON(first) === canonicalJSON(second);

function prepareProbes(context, probes) {
  assert(Array.isArray(probes) && probes.length <= 20, 'History 复采预算最多 20 条探针');
  const byState = new Map(context.machine.states.map(state => [stateId(state), state]));
  const byAction = new Map(context.actions.map(step => [step.name, step]));
  return Array.from(probes, item => {
    assert.deepEqual(Object.keys(item).sort(), ['id', 'word'], 'History 探针字段不同');
    assert(byState.has(item.id), 'History 探针起点超出已装入非空历史的范围');
    assert(Array.isArray(item.word) && item.word.length <= 100, 'History 每条探针至多 100 步');
    const steps = Array.from(item.word, name => {
      const step = byAction.get(name);
      assert(step && step.environment !== 'opaque', '探针只能复采请求内的已知环境');
      return step;
    });
    return { id: item.id, word: [...item.word], ...byState.get(item.id), steps };
  });
}

// The VM receives only a reachable prefix and the actual call script.
function runOriginal({ id, word, n, i, steps }) {
  const snapshot = index => ({ project_name: 'Synthetic', last_modified: '1', global_script: 'snapshot-' + index, stage: 'draft' });
  let environment = 'normal';
  let calls = 0;
  let events = [];
  const injected = Error('fixture clone fault');
  const history = new exports.ProjectHistory(value => {
    calls++;
    if (environment === 'notifyFail') events.push('clone-notice');
    if (environment !== 'normal') throw injected;
    return structuredClone(value);
  }, 50, exports.sameProjectContent);
  const fields = () => ({ n: history.entries.length, i: history.index, canUndo: history.canUndo, canRedo: history.canRedo });
  const stateId = ({ n, i }) => `n${n}i${i}`;
  history.reset(snapshot(0));
  for (let position = 1; position < n; position++) history.push(snapshot(position));
  for (let position = n - 1; position > i; position--) {
    if (history.undo() === null) throw Error('fixture prefix was blocked');
  }
  const initial = fields();
  const frames = steps.map(({ move, environment: mode, name: action }, position) => {
    environment = mode;
    calls = 0;
    events = [];
    const before = fields();
    const [first, second] = history.entries;
    let exit = 'ok';
    try {
      if (move === 'undo' || move === 'redo') {
        if (history[move]() === null) exit = 'blocked';
      } else {
        const active = history.entries[before.i];
        if (move === 'edit') history.push({ ...active, global_script: 'edited-' + position });
        else if (move === 'metadata') history.push({ ...active, project_name: 'Renamed-' + position });
        else if (move === 'keys') {
          const entries = Object.entries(active);
          const a = entries.findIndex(([key]) => key === 'global_script');
          const b = entries.findIndex(([key]) => key === 'stage');
          if (a < 0 || b < 0) throw Error('fixture cannot swap both ordinary keys');
          [entries[a], entries[b]] = [entries[b], entries[a]];
          history.push(Object.fromEntries(entries));
        } else throw Error('fixture move is not registered');
      }
    } catch (error) {
      if (error !== injected) throw error;
      exit = 'throw';
    }
    const after = fields();
    const evicted = second !== undefined && history.entries[0] === second && !history.entries.includes(first);
    return { action, from: stateId(before), to: stateId(after), before, after,
      facts: { exit, calls, notices: events.length, evicted }, events };
  });
  return { id, word, initial, frames };
}

function compare(context, requested, original) {
  const { machine } = context;
  const mismatches = [];
  assert.equal(original.length, requested.length, 'History 原件探针数不同');
  for (const [probe, input] of requested.entries()) {
    const output = original[probe];
    assert.equal(output.id, input.id, 'History 原件起点 ID 不同');
    assert.deepEqual(output.word, input.word, 'History 原件动作脚本不同');
    assert.equal(output.frames.length, input.steps.length, 'History 原件轨迹长度不同');
    let state = { n: input.n, i: input.i };
    let before = stateFields(machine, state);
    if (!same(before, output.initial)) mismatches.push({ probe, step: 0, expected: before, observed: output.initial });
    for (const [index, { move, environment, name: action }] of input.steps.entries()) {
      const result = machine.step(state, move, environment);
      const after = stateFields(machine, result.state);
      const expected = { action, before, after, from: stateId(state), to: stateId(result.state),
        facts: facts(result), events: result.events };
      const observed = output.frames[index];
      if (!same(expected, observed)) mismatches.push({ probe, step: index + 1, expected, observed });
      state = result.state;
      before = after;
    }
  }
  return mismatches;
}

export function capture(context, probes) {
  const requested = prepareProbes(context, probes);
  const { source } = context;
  const runtime = runtimeIdentity();
  if (requested.length === 0) return { status: 'no-probes', source, runtime,
    timing: { preparationMs: 0, compileMs: 0, originalMs: 0 }, probes: [], steps: 0, mismatches: [] };

  const preparing = performance.now();
  const original = readSource(source.revision);
  const { file, blob, sha256 } = original.source;
  assert.deepEqual([{ file, blob, sha256 }], source.files, '原件 Git 对象或源码字节与封存 IR 不同');
  const ts = compiler(original.repo);
  const ir = { ...inspect(parse(ts, original.source)), tool: runtime.typescript };
  assert.equal(jsonDigest(ir), source.irSha256, '原件新抽取的 IR 与封存不同');
  const preparationMs = elapsed(preparing);

  const compiling = performance.now();
  const { outputText, diagnostics } = ts.transpileModule(original.source.text, { fileName: file, reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
  assert.equal(diagnostics.length, 0, 'History 原件转译失败');
  assert.doesNotMatch(outputText, /\brequire\s*\(/, 'History 隔离执行不得加载其他模块');
  const program = '"use strict"; const exports = Object.create(null);\n' + outputText + '\nJSON.stringify('
    + JSON.stringify(requested) + '.map(' + runOriginal.toString() + '));';
  const local = vm.createContext(Object.assign(Object.create(null), { structuredClone }),
    { codeGeneration: { strings: false, wasm: false } });
  const script = new vm.Script(program, { filename: 'region-history.cjs' });
  const compileMs = elapsed(compiling);

  const running = performance.now();
  const observed = JSON.parse(script.runInContext(local, { timeout: 1500 }));
  const originalMs = elapsed(running);
  const mismatches = compare(context, requested, observed);
  return portable({ status: mismatches.length ? 'original-model-mismatch' : 'verified', source, runtime,
    timing: { preparationMs, compileMs, originalMs }, probes: observed,
    steps: observed.reduce((total, probe) => total + probe.frames.length, 0), mismatches });
}

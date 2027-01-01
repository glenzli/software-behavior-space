import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { verifySeal } from '../verify.mjs';
import { canonicalJSON } from '../../../src/transfer/challenge.mjs';
import { executeIR } from '../../../src/compile/ir.mjs';
import { analyzeProjection } from './analyze.mjs';
import { recordSummary } from './records.mjs';

const base = new URL('../evidence/', import.meta.url);
const displayFields = ['active', 'preview_running', 'preview_scheduled', 'detail_running',
  'detail_scheduled', 'warmup_running', 'scope_running'];
const expectedState = [...displayFields, 'scope_pending', 'state_task_running'];
const frameFields = ['close_after_autosave_', 'close_photo_after_autosave_'];

// Set only from the plan seal disclosed before acquiring original observations.
export const publishedPlan = 'af4a3fd199beaa001d2dc2ea6f3ad05e8ef6f07fb39cb3b6618f13f9d71006ee';

export function readArchives(expected, directory = base) {
  assert.match(expected, /^[a-f0-9]{64}$/, '须提供独立公布的计划摘要');
  const plan = JSON.parse(readFileSync(new URL('plan.json', directory), 'utf8'));
  const run = JSON.parse(readFileSync(new URL('run.json', directory), 'utf8'));
  verifySeal(plan, 'plan', expected);
  verifySeal(run, 'run');
  assert.equal(run.plan, expected, '原件记录须绑定所选计划');
  return { plan, run };
}

const key = canonicalJSON;

function select(archives, id, amount, steps) {
  const { plan, run } = archives;
  const declaration = plan.cases.filter(item => item.id === id);
  const observations = run.cases.filter(item => item.id === id);
  assert.equal(declaration.length, 1, '计划入口必须唯一 ' + id);
  assert.equal(observations.length, 1, '原件入口必须唯一 ' + id);
  const [item] = declaration;
  const baseline = item.revisions.at(-1);
  const captured = observations[0].revisions.filter(revision => revision.revision === baseline.revision);
  assert.equal(captured.length, 1, '原件记录的目标提交必须唯一 ' + id);
  const { extraction, nativePlan } = baseline;
  const { analysis } = extraction;
  const closed = extraction.ok === true && extraction.ir.effects.length === 0 && analysis?.closed === true
    && analysis.externalEffects?.length === 0 && analysis.unresolved?.length === 0;
  assert(closed, '原件还缺少封闭无外部效果的字段证据 ' + id);
  assert(extraction.sources.length && extraction.sources.every(source => /^[a-f0-9]{64}$/.test(source.sha256)));
  assert.equal(nativePlan.length, amount, '计划输入计数不符 ' + id);
  assert.equal(captured[0].rows.length, amount, '原件输入计数不符 ' + id);
  const expected = new Map(nativePlan.map(row => [row.id, row]));
  const recorded = new Map();
  assert.equal(expected.size, amount, '重复计划输入 ' + id);
  const names = extraction.ir.state.map(field => field.name);
  const storage = analysis.storage.filter(field => field.projected);
  assert.deepEqual(storage.map(field => field.name).toSorted(), names.toSorted(), '投影字段必须来自已验证的对象布局');
  assert(storage.every(field => field.type === 'bool' && Number.isSafeInteger(field.line) && field.line > 0
    && extraction.sources.some(source => source.file === field.file)));
  assert.deepEqual(analysis.writes.toSorted(), Object.keys(extraction.ir.updates ?? {}).sort(), '状态写集与 IR 不同');
  assert(analysis.reads.every(name => names.includes(name)), '读取字段不在已验证的对象布局');
  function validState(state) {
    assert.deepEqual(Object.keys(state).sort(), names.toSorted());
    assert(Object.values(state).every(value => typeof value === 'boolean'));
    return state;
  }
  for (const row of captured[0].rows) {
    const planned = expected.get(row.id);
    assert(planned && row.status === 'observed', '原件记录缺失或无观察 ' + id);
    expected.delete(row.id);
    const input = validState(row.input);
    assert.deepEqual(planned.input, input, '原件初态和已封存输入不同 ' + id);
    assert.equal(row.frames.length, steps, '原件步骤数不符 ' + id);
    assert.equal(planned.model.trace.length, steps, '计划步骤数不符 ' + id);
    let previous = input;
    for (const [index, frame] of row.frames.entries()) {
      assert.deepEqual(validState(frame.input), previous, '原件步骤未连续衔接 ' + id);
      assert.equal(typeof frame.result, 'boolean', '缺少布尔观察 ' + id);
      const { kind, result, state } = executeIR(extraction.ir, frame.input);
      assert.equal(kind, 'ok');
      assert.deepEqual([frame.result, frame.state], [result, state], '共同 IR 和原件不同 ' + id);
      const plannedStep = planned.model.trace[index];
      assert.deepEqual([frame.id, frame.input, frame.result, frame.state],
        [plannedStep.id, plannedStep.input, plannedStep.result, plannedStep.state], '原件和封存计划逐步不同 ' + id);
      previous = validState(frame.state);
    }
    const binding = key(input);
    assert(!recorded.has(binding), '重复原件状态 ' + id);
    recorded.set(binding, row.frames);
  }
  assert.equal(expected.size, 0);
  // These selected contracts admit the entire Boolean product.
  const requires = item.contract.requires ?? item.contract.canonical?.requires;
  assert.deepEqual(requires, ['lit', true], '所选原件表须覆盖全布尔合法域');
  assert.equal(extraction.ir.params.length, 0);
  assert(extraction.ir.state.every(field => field.type === 'bool' && !field.values));
  assert.equal(amount, 2 ** names.length);
  return { id, revision: baseline.revision, ir: extraction.ir, closed, requires,
    sources: extraction.sources, records: recorded, analysis };
}

function scheduler(archives) {
  const scope = select(archives, 'shadow_scope', 512, 1);
  const warmup = select(archives, 'shadow_warmup', 512, 1);
  assert.equal(scope.revision, warmup.revision, '不得混合不同版本的后续动作');
  assert.deepEqual(scope.ir.state, warmup.ir.state);
  assert.deepEqual(scope.ir.state.map(field => field.name).toSorted(), expectedState.toSorted());
  assert.deepEqual(Object.keys(scope.ir.updates ?? {}), []);
  assert.deepEqual(Object.keys(warmup.ir.updates ?? {}), []);
  return { scope, warmup };
}

export function schedulerData(archives) {
  const { scope, warmup } = scheduler(archives);
  const bitsKey = row => row.bits.map(Number).join('');
  const rows = [...scope.records].map(([initial, [scopeFrame]]) => {
    const [warmupFrame] = warmup.records.get(initial);
    assert.deepEqual(scopeFrame.input, warmupFrame.input);
    return { bits: expectedState.map(name => scopeFrame.input[name]), scope: scopeFrame.result, warmup: warmupFrame.result };
  }).toSorted((a, b) => bitsKey(a).localeCompare(bitsKey(b)));
  return { plan: archives.plan.seal, run: archives.run.seal, revision: scope.revision,
    fields: expectedState, initialFields: displayFields, rows, sources: { scope: scope.sources, warmup: warmup.sources } };
}

function recordedWitness(actions, projection) {
  const witness = projection.distinguish?.witness;
  if (!witness) return null;
  function follow(projected) {
    const [first] = actions;
    let from = Object.fromEntries(first.ir.state.map(({ name }) => [name, projected[name] ?? false]));
    const history = [];
    for (const step of witness.steps) {
      const action = actions.find(item => item.id === step.action);
      const [frame] = action.records.get(key(from));
      assert.deepEqual(from, frame.input);
      history.push({ action: action.id, ...frame });
      from = frame.state;
    }
    return history;
  }
  return { left: follow(witness.initial.left), right: follow(witness.initial.right) };
}

function syntheticSchedulerExtension(scope, warmup) {
  const action = { id: 'synthetic_clear_pending', closed: true,
    ir: { ...scope.ir, expr: ['lit', true], updates: { scope_pending: ['lit', false] } } };
  const projection = analyzeProjection({ actions: [scope, warmup, action], observe: [] });
  const idle = Object.fromEntries(scope.ir.state.map(field => [field.name, field.name === 'active']));
  function observation(initial) {
    const scopeBefore = executeIR(scope.ir, initial);
    const warmBefore = executeIR(warmup.ir, initial);
    const cleared = executeIR(action.ir, initial);
    const warmAfter = executeIR(warmup.ir, cleared.state);
    assert([scopeBefore, warmBefore, cleared, warmAfter].every(outcome => outcome.kind === 'ok'));
    return { initial, before: [scopeBefore.result, warmBefore.result], afterClear: cleared.state, subsequentWarmup: warmAfter.result };
  }
  const one = observation({ ...idle, scope_pending: true });
  const another = observation({ ...idle, state_task_running: true });
  assert.deepEqual(one.before, another.before);
  assert.notEqual(one.subsequentWarmup, another.subsequentWarmup);
  assert.equal(projection.classes, 4);
  return { action: action.id, kind: 'synthetic', projection, witness: [one, another] };
}

export function projectionReport(archives) {
  const { scope, warmup } = scheduler(archives);
  const display = analyzeProjection({ actions: [scope], observe: displayFields });
  const combined = analyzeProjection({ actions: [scope, warmup], observe: displayFields });
  const displayByReturn = analyzeProjection({ actions: [scope], observe: [] });
  const combinedByReturn = analyzeProjection({ actions: [scope, warmup], observe: [] });
  assert.deepEqual([displayByReturn.classes, combinedByReturn.classes], [2, 3]);
  const synthetic = syntheticSchedulerExtension(scope, warmup);
  const request = select(archives, 'shadow_request', 8, 2);
  const clear = select(archives, 'shadow_clear', 8, 2);
  assert.equal(request.revision, clear.revision);
  for (const action of [request, clear]) {
    for (const field of frameFields) assert(!Object.hasOwn(action.ir.updates ?? {}, field) && !action.analysis.writes.includes(field),
      '关闭意图必须先证实未写');
    for (const history of action.records.values()) for (const frame of history) {
      for (const field of frameFields) assert.equal(frame.input[field], frame.state[field]);
    }
  }
  const actions = [request, clear];
  const autosave = analyzeProjection({ actions, observe: [] });
  assert.deepEqual(autosave.framed.toSorted(), frameFields.toSorted());
  const stitched = [...request.records.values()].map(([first]) => {
    const [second] = clear.records.get(key(first.state));
    return { request: first, clear: second };
  });
  return { seals: { plan: archives.plan.seal, run: archives.run.seal },
    scheduler: { revision: scope.revision, display, combined, displayByReturn, combinedByReturn, synthetic,
      actualWitness: recordedWitness([scope, warmup], combined) },
    autosave: { revision: request.revision, projection: autosave, actualWitness: recordedWitness(actions, autosave),
      stitchedRequestThenClear: stitched, reconstruction: 'separate-first-step-observations' } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { seal: { type: 'string' }, check: { type: 'boolean' }, record: { type: 'boolean' } } });
  assert(!(values.check && values.record));
  const data = readArchives(values.seal ?? publishedPlan);
  const report = projectionReport(data);
  recordSummary(new URL('./evidence.json', import.meta.url), report, values.check ? 'check' : values.record ? 'record' : null);
  console.log(JSON.stringify(report, null, 2));
}

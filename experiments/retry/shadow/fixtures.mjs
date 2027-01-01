import assert from 'node:assert/strict';
import { executeStep, prepareProgram } from '../../../src/retry/ir.mjs';

export const qtCases = ['normal', 'returned-error', 'future-exception', 'deferred-consumption'];
const retryFields = ['active', 'dirty', 'requested', 'running', 'reserved', 'paintPresent', 'strokeActive'];
const baseState = { active: true, dirty: true, running: false, reserved: false, requested: true, paintPresent: false,
  strokeActive: false, deferred: false, closeAfter: false, pendingPhoto: false, previewQueued: false,
  generation: 7, workingRevision: 9, snapshotRevision: 8 };
const standard = { resultKind: 'Autosave', resultGeneration: 7, resultError: true, clearedVersions: false };
const coverage = [
  ['error_newer_debounced', 'finishAutosaveError'],
  ['error_newer_deferred', 'finishAutosaveError', { deferred: true, closeAfter: true }],
  ['error_newer_deferred_reserved', 'finishAutosaveError', { deferred: true, closeAfter: true, reserved: true }],
  ['error_newer_stroke', 'finishAutosaveError', { paintPresent: true, strokeActive: true }],
  ['error_same_snapshot', 'finishAutosaveError', { workingRevision: 8 }],
  ['error_stale_generation', 'finishAutosaveError', { deferred: true }, { resultGeneration: 6, clearedVersions: true }],
  ['error_draft_clean', 'finishAutosaveError', { dirty: false }],
  ['error_no_request', 'finishAutosaveError', { requested: false }],
  ['error_inactive', 'finishAutosaveError', { active: false }],
  ['error_terminal_deferred', 'finishAutosaveError', { workingRevision: 8, deferred: true, closeAfter: true,
    pendingPhoto: true, previewQueued: true }, { clearedVersions: true }],
  ['start_reserved', 'startAutosave', { reserved: true }],
  ['schedule_reserved', 'scheduleAutosave', { reserved: true }],
  ['start_running', 'startAutosave', { running: true }],
  ['schedule_ready', 'scheduleAutosave'],
];

export function controllerCases() {
  return [...Array.from({ length: 128 }, (_, bits) => ({ id: 'retry_' + bits, op: 'retryAutosave',
    context: { ...baseState, ...Object.fromEntries(retryFields.map((field, i) => [field, !!(bits & (1 << i))])) },
    injected: { ...standard } })), ...coverage.map(([id, op, context = {}, injected = {}]) => ({
    id, op, context: { ...baseState, ...context }, injected: { ...standard, ...injected },
  }))];
}

const fixtureFields = ['active', 'dirty', 'running', 'reserved', 'requested', 'paintPresent', 'strokeActive',
  'deferred', 'closeAfter', 'pendingPhoto', 'previewQueued', 'clearedVersions', 'generation', 'resultGeneration',
  'workingRevision', 'snapshotRevision'];

export function controllerInput(cases) {
  return cases.map(({ id, op, context, injected }) => [id, op, ...fixtureFields.map((field) => {
    const value = Object.hasOwn(context, field) ? context[field] : injected[field];
    assert(typeof value === 'boolean' || Number.isSafeInteger(value));
    return Number(value);
  })].join(' ')).join('\n') + '\n';
}

function projectedStubResult(fixture, effects) {
  const after = { requested: fixture.context.requested, dirty: fixture.context.dirty,
    pendingVersions: fixture.injected.clearedVersions, closeAfter: fixture.context.closeAfter,
    debounce: true, snapshotRevision: fixture.context.snapshotRevision, stickyFailure: false };
  for (const effect of effects) {
    if (effect === 'this.persistence_state_.captureAutosaveSnapshot') after.snapshotRevision = fixture.context.workingRevision;
    if (effect === 'this.persistence_state_.clearPendingVersionActions') after.pendingVersions = false;
    if (effect === 'this.persistence_state_.cancelApplicationClose') after.closeAfter = false;
    if (effect === 'this.persistence_state_.stopAutosaveDebounce') after.debounce = false;
    if (effect === 'this.persistence_state_.scheduleAutosave') after.debounce = true;
    if (effect === 'this.setAutosaveFailure') after.stickyFailure = true;
    if (effect === 'this.clearAutosaveFailure') after.stickyFailure = false;
  }
  return after;
}

function traced(step) {
  return step.journal.flatMap((entry) => entry.op === 'call' ? [entry.name]
    : entry.op === 'emit' && !entry.event.startsWith('dispatch.') ? [entry.event] : []);
}

export function predictController(model, cases) {
  const program = prepareProgram(model);
  return cases.map((fixture) => {
    const operation = program.operations.get(fixture.op);
    const step = executeStep(model, fixture.context, [], { op: fixture.op,
      input: fixture.op === 'finishAutosaveError' ? fixture.injected : {},
      calls: Object.fromEntries([...operation.calls].map((name) => [name, Array(4).fill('ok')])),
    });
    assert.equal(step.exit.kind, 'return', fixture.id + ' ' + (step.exit.reason ?? ''));
    const effects = traced(step);
    return { id: fixture.id, action: fixture.op, effects, observed: projectedStubResult(fixture, effects) };
  });
}

export function retryProjection(cases, rows) {
  const queue = new Map();
  const stopAndQueue = new Map();
  for (const [index, { context, op }] of cases.entries()) {
    if (op !== 'retryAutosave') continue;
    const { effects } = rows[index];
    const launch = effects.includes('QtConcurrent.run');
    const stop = effects.includes('this.persistence_state_.stopAutosaveDebounce');
    const G = context.active && context.dirty && context.requested && !context.running;
    const H = G && !context.reserved && !(context.paintPresent && context.strokeActive);
    assert.equal(stop, G);
    assert.equal(launch, H);
    const key = `${stop}/${launch}`;
    queue.set(String(launch), (queue.get(String(launch)) ?? 0) + 1);
    stopAndQueue.set(key, (stopAndQueue.get(key) ?? 0) + 1);
  }
  return { queue: Object.fromEntries(queue), stopAndQueue: Object.fromEntries(stopAndQueue),
    classes: { queue: queue.size, stopAndQueue: stopAndQueue.size } };
}

const startStep = { op: 'start', input: { requestKind: 'Autosave', futureRunning: false },
  calls: { 'watcher.setFuture': 'ok' } };
const callbackStep = { op: 'finished', calls: { finishedCallback: 'ok' } };
const doneStep = (resultError, thrown) => ({ op: 'complete', input: { futureFinished: true,
  resultKind: 'Autosave', resultGeneration: 42, resultError }, calls: { 'watcher.result': thrown ? 'fail' : 'ok' } });

export function predictQt(slot) {
  const rows = [];
  for (const scenario of qtCases) {
    let state = slot.initial;
    let pending = [];
    let callback = 0;
    function step(invocation, exit) {
      const outcome = executeStep(slot.model, state, pending, invocation);
      assert.equal(outcome.exit.kind, exit);
      state = outcome.state;
      pending = outcome.pending;
      return outcome;
    }
    function seen(event, futureRunning = false, result) {
      rows.push({ scenario, event, callback, running: state.running, futureRunning, kind: state.kind, ...(result ? { result } : {}) });
    }
    function finish(returnedError, thrown, later = false) {
      callback++;
      step(callbackStep, 'return');
      seen('finished');
      if (later) seen('before-late-consume');
      const expected = thrown ? 'throw' : returnedError ? 'fail' : 'return';
      const completed = step(doneStep(returnedError, thrown), expected);
      if (thrown) seen('caught-injected');
      else {
        const emitted = completed.events.find(({ event }) => event === 'resultConsumed');
        assert(emitted);
        const [kind, generation, error] = emitted.values;
        seen(later ? 'returned-late' : 'returned', false, { error, kind, generation });
      }
    }
    seen('idle');
    step(startStep, 'return');
    seen('started', true);
    finish(scenario === 'returned-error', scenario === 'future-exception', scenario === 'deferred-consumption');
    if (scenario === 'returned-error') {
      step(startStep, 'return');
      seen('started-follow-up', true);
      finish(false, false);
    }
    seen('closed-window');
  }
  return rows;
}

export function slotWitness(slot, observations) {
  const returned = observations.find((row) => row.scenario === 'returned-error' && row.event === 'returned');
  const thrown = observations.find((row) => row.scenario === 'future-exception' && row.event === 'caught-injected');
  const queued = observations.find((row) => row.scenario === 'returned-error' && row.event === 'started-follow-up');
  assert(returned && thrown && queued);
  assert.equal(returned.callback, thrown.callback);
  assert.equal(returned.futureRunning, thrown.futureRunning);
  const project = ({ kind, running }) => ({ kind, running });
  const retries = [executeStep(slot.model, project(returned), [], startStep),
    executeStep(slot.model, project(thrown), ['watcher.slot'], startStep)];
  assert.equal(retries[0].exit.kind, 'return');
  assert.equal(retries[1].exit.kind, 'block');
  assert(retries[1].pending.includes('watcher.slot'));
  return { common: { callbacks: returned.callback, futureRunning: returned.futureRunning },
    returned: { source: returned, canStart: true, followUpObserved: queued.event },
    thrown: { source: thrown, canStart: false, reason: 'running_ 的前置条件，禁止调用实际 start' } };
}

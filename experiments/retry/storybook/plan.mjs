import assert from 'node:assert/strict';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { valueFields } from './frontend.mjs';

export const profiles = {
  normal: { retry: ['quiet-ok'], baseline: ['quiet-ok'] },
  before: { retry: ['quiet-throw', 'quiet-ok'], baseline: ['quiet-ok'] },
  afterEvent: { retry: ['noisy-throw', 'noisy-ok'], baseline: ['noisy-ok'] },
};

const alpha = ['A', 'B', 'C', 'D'];
const alternate = ['A', 'A', 'B', 'B'];
const renamed = { A: 'X', B: 'Y', C: 'Z', D: 'W' };
export const upperModes = ['normal', 'clone-fails', 'dispatch-fails-after-event'];

export const status = (index, length) => ({ canUndo: index > 0, canRedo: index >= 0 && index < length - 1 });

function snapshot(index, entries) {
  return { index, entries, ...status(index, entries.length) };
}

export function flatState(observation) {
  return { length: observation.entries.length, index: observation.index,
    ...Object.fromEntries(valueFields.map((name, i) => [name, observation.entries[i] ?? ''])) };
}

export function modeledAttempt(entry, mode, kind) {
  const { action, entries, index } = entry;
  const before = snapshot(index, entries);
  const delta = action === 'undo' ? -1 : 1;
  const target = index + delta;
  if (target < 0 || target >= entries.length) return { before, status: 'returned', value: null, after: before, calls: [], events: [] };
  const attempted = entries[target];
  const failed = mode.endsWith('-throw');
  const events = mode.startsWith('noisy-') ? [{ event: 'clone-observed', values: [attempted] }] : [];
  const after = snapshot(failed && kind === 'control' ? index : target, entries);
  return { before, status: failed ? 'throw' : 'returned', value: failed ? null : attempted,
    ...(failed ? { reason: 'clone-rejected' } : {}), after, calls: [{ name: 'clone', args: [attempted],
      cursorAtCall: kind === 'control' ? index : target }], events };
}

function runLane(entry, modes) {
  const attempts = [];
  let index = entry.index;
  for (const [i, mode] of modes.entries()) {
    if (i > 0 && attempts.at(-1).status !== 'throw') break;
    const outcome = modeledAttempt({ ...entry, index }, mode, entry.kind);
    attempts.push(outcome);
    index = outcome.after.index;
  }
  return attempts;
}

export function compare(retry, baseline) {
  const after = retry.at(-1), once = baseline.at(-1);
  const moved = after.after.index === once.after.index;
  const frame = jsonDigest(after.after.entries) === jsonDigest(once.after.entries);
  const answer = after.status === once.status && after.value === once.value;
  const availability = after.after.canUndo === once.after.canUndo && after.after.canRedo === once.after.canRedo;
  const events = jsonDigest(retry.flatMap(step => step.events)) === jsonDigest(baseline.flatMap(step => step.events));
  return { triggered: retry[0].status === 'throw', cursorEqual: moved, frameEqual: frame, returnEqual: answer,
    availabilityEqual: availability, eventsEqual: events, equivalent: moved && frame && answer && availability && events,
    retryStopsAtBoundary: retry[0].status === 'throw' && after.value === null && once.value !== null };
}

function scenario(id, kind, action, list, entries, index, profile) {
  const entry = { id, kind, action, list, entries, index, profile, ...profiles[profile] };
  const retry = runLane(entry, entry.retry), baseline = runLane(entry, entry.baseline);
  return { ...entry, expected: { retry, baseline, comparison: compare(retry, baseline) } };
}

function upperExpectation(mode) {
  const rejected = mode !== 'normal';
  const classFault = mode === 'clone-fails';
  return { mode, status: rejected ? 'throw' : 'returned',
    ...(rejected ? { reason: classFault ? 'clone-rejected' : 'injected-dispatch-rejected' } : {}),
    index: 1, projectValue: classFault ? 'C' : 'B', dirty: !classFault,
    events: classFault ? [] : ['setProjectState', 'setIsDirty', 'refreshHistoryAvailability', 'dispatchExternalProjectUpdate'] };
}

export function assemble(extraction, program) {
  assert.equal(extraction.format, 'sbs.storybook-retry-extraction/1');
  const cases = [];
  for (const kind of ['original', 'control']) {
    for (const list of ['distinct', 'repeated']) {
      for (let length = list === 'distinct' ? 1 : 2; length <= 4; length++) {
        const entries = (list === 'distinct' ? alpha : alternate).slice(0, length);
        for (let index = 0; index < length; index++) for (const action of ['undo', 'redo']) {
          for (const profile of Object.keys(profiles)) {
            cases.push(scenario(`${kind}.${list}.${length}.${index}.${action}.${profile}`, kind, action, list, entries, index, profile));
          }
        }
      }
    }
    cases.push(scenario(`${kind}.renamed`, kind, 'undo', 'renamed', alpha.slice(0, 3).map(value => renamed[value]), 2, 'afterEvent'));
  }
  const data = { format: 'sbs.storybook-retry-plan/1', program, extraction, cases, upper: upperModes.map(upperExpectation),
    renaming: { mapping: renamed, collapse: { A: 'Q', B: 'Q', C: 'R', D: 'S' },
      original: 'original.distinct.3.2.undo.afterEvent', other: 'original.renamed' },
    nativeScope: { setup: 'public reset/push/undo; fixture equality permits adjacent duplicate labels',
      upper: 'sameProjectContent and structuredClone, isolated synchronous step with synthetic adapters',
      guard: 'non-reentrant, fixed pre-state and no shared writes', readPrivateCursor: 'transpiled-direct-field-for-experiment' } };
  return { ...data, seal: jsonDigest(data) };
}

export function verifyPlan(plan, expected) {
  const { seal, ...data } = plan;
  assert.match(expected, /^[a-f0-9]{64}$/);
  assert.equal(seal, expected, '待执行计划与独立公布的摘要不同');
  assert.equal(seal, jsonDigest(data), '计划内容与摘要不同');
  assert.deepEqual(plan, assemble(plan.extraction, plan.program), '计划场景与预期不一致');
  return plan;
}

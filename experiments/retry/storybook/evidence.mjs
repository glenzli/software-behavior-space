import assert from 'node:assert/strict';
import { prepareInvocation, prepareProgram, runStep } from '../../../src/retry/ir.mjs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { flatState, compare } from './plan.mjs';
import { valueFields } from './frontend.mjs';

function laneModel(program, entry, modes, sourceFiles) {
  const run = (state, op, input = {}, calls = {}) => runStep(program, state, [],
    prepareInvocation(program, { op, input, calls }), { sourceFiles });
  function visible(state) {
    const flag = name => {
      const out = run(state, name);
      assert.equal(out.exit.kind, 'return');
      assert.deepEqual(out.state, state);
      assert.equal(typeof out.exit.result, 'boolean');
      return out.exit.result;
    };
    return { index: state.index, entries: valueFields.map(name => state[name]).slice(0, state.length),
      canUndo: flag('canUndo'), canRedo: flag('canRedo') };
  }
  const observed = [], journals = [];
  let state = flatState(entry);
  for (const [index, mode] of modes.entries()) {
    if (index > 0 && observed.at(-1).status !== 'throw') break;
    const result = run(state, entry.action, { cloneEmits: mode.startsWith('noisy-') },
      { clone: mode.endsWith('-throw') ? 'fail' : 'ok' });
    assert(['return', 'throw'].includes(result.exit.kind));
    assert.deepEqual(result.pending, []);
    let cursor = state.index;
    const calls = [];
    for (const event of result.journal) {
      if (event.op === 'write' && event.target === 'index') cursor = event.to;
      if (event.op === 'call') calls.push({ name: event.name, args: event.args, cursorAtCall: cursor });
    }
    observed.push({ before: visible(state), status: result.exit.kind === 'return' ? 'returned' : 'throw', value: result.exit.result,
      ...(result.exit.reason ? { reason: result.exit.reason } : {}), after: visible(result.state), calls, events: result.events });
    journals.push(result.journal.filter(item => item.op !== 'if'));
    state = result.state;
  }
  return { observed, journals };
}

export function evaluatePlan(plan) {
  const { extraction } = plan;
  const prepared = { original: [prepareProgram(extraction.ir), new Set(extraction.sources.map(item => item.file))],
    control: [prepareProgram(extraction.control.ir), new Set([extraction.control.source.file])] };
  return plan.cases.map(entry => {
    const [program, sourceFiles] = prepared[entry.kind];
    const retry = laneModel(program, entry, entry.retry, sourceFiles);
    const baseline = laneModel(program, entry, entry.baseline, sourceFiles);
    const result = { id: entry.id, retry: retry.observed, baseline: baseline.observed,
      comparison: compare(retry.observed, baseline.observed) };
    assert.deepEqual(result, { id: entry.id, ...entry.expected }, '公共 IR 偏离预先登记的独立预期 ' + entry.id);
    return { record: result, journal: { retry: retry.journals, baseline: baseline.journals } };
  });
}

function checkRenaming(plan, rows) {
  const { original, other, mapping, collapse } = plan.renaming;
  assert.equal(new Set(Object.values(mapping)).size, Object.keys(mapping).length);
  const first = rows.find(row => row.id === original), second = rows.find(row => row.id === other);
  const name = (table, value) => Object.hasOwn(table, value) ? table[value] : value;
  const frame = (table, object) => ({ ...object, entries: object.entries.map(value => name(table, value)) });
  function rename(table, step) {
    return { ...step, before: frame(table, step.before), after: frame(table, step.after),
      value: name(table, step.value), calls: step.calls.map(call => ({ ...call, args: call.args.map(value => name(table, value)) })),
      events: step.events.map(event => ({ ...event, values: event.values.map(value => name(table, value)) })) };
  }
  for (const lane of ['retry', 'baseline']) assert.deepEqual(first[lane].map(step => rename(mapping, step)), second[lane]);
  assert.deepEqual(first.comparison, second.comparison);
  const retried = first.retry.at(-1), once = first.baseline.at(-1);
  assert.notEqual(retried.value, once.value);
  assert.equal(name(collapse, retried.value), name(collapse, once.value));
  assert.notEqual(retried.after.index, once.after.index);
  return { sourceCases: [original, other], bijectionPreserves: ['contents', 'outputs', 'calls', 'events', 'positions', 'comparison'],
    collapse: { returns: [retried.value, once.value], projected: name(collapse, retried.value), indices: [retried.after.index, once.after.index] } };
}

export function replayEvidence(plan, native) {
  const modeled = evaluatePlan(plan);
  assert.deepEqual(native.rows, modeled.map(row => row.record), 'TypeScript 原件与公共 IR 的调用和状态记录不同');
  assert.deepEqual(native.upper, plan.upper, '上层发布观察与预先登记的预期不同');
  const groups = {};
  for (const [index, row] of native.rows.entries()) {
    const { kind, profile } = plan.cases[index];
    const group = groups[kind + '.' + profile] ??= { rows: 0, triggered: 0, equivalent: 0, cursorDifferences: 0,
      sameValueDifferentCursor: 0, eventDifferences: 0, stoppedAtBoundary: 0 };
    const result = row.comparison;
    group.rows++;
    group.triggered += Number(result.triggered);
    group.equivalent += Number(result.equivalent);
    group.cursorDifferences += Number(!result.cursorEqual);
    group.sameValueDifferentCursor += Number(result.returnEqual && !result.cursorEqual);
    group.eventDifferences += Number(!result.eventsEqual);
    group.stoppedAtBoundary += Number(result.retryStopsAtBoundary);
  }
  return { groups, points: native.rows.length, upper: native.upper.length,
    stepComparisons: native.rows.reduce((n, row) => n + row.retry.length + row.baseline.length, 0),
    journals: modeled.map(({ record, journal }) => ({ id: record.id, ...journal })), renaming: checkRenaming(plan, native.rows) };
}

export function sealedEvidence(plan, native, elapsedMs) {
  const { journals, ...summary } = replayEvidence(plan, native);
  const record = { format: 'sbs.storybook-retry-evidence/1', plan: plan.seal, native, journals, summary, nativeMs: elapsedMs };
  return { ...record, seal: jsonDigest(record) };
}

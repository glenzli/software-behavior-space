import assert from 'node:assert/strict';
import test from 'node:test';
import { evidence, read } from '../experiments/async/archive.mjs';
import { history, evaluate } from '../experiments/async/replay.mjs';
import { blocked, blockRules, outcome } from '../experiments/async/challenge.mjs';
import { anchor, dependencies } from '../experiments/async/update.mjs';
import { words, nodes } from '../experiments/async/cases.mjs';
import { infer } from '../experiments/async/operators.mjs';
import { materialize } from '../experiments/async/bridge.mjs';
import { examine } from '../experiments/async/public.mjs';
import { design } from '../experiments/async/contract.mjs';
import { predict, learnContinuations } from '../src/contracts/continuations.mjs';
import { mixedStudy, enabled } from '../experiments/async/mixed-study.mjs';
import { orders } from '../experiments/async/orders.mjs';

const snapshots = Array.from(history(evidence, { until: 493 }));
const [first, old, current] = snapshots;
test('An idle controller with default values can still receive a late completion', () => {
  const { training, model } = first.result;
  const restored = training.find((t) => t.word === 'AFX');
  const f = restored.route[0];
  assert.equal(f.ui.busy, false);
  assert.deepEqual(f.cp, {});
  assert.equal(f.task.returned, true);
  assert.equal(blocked(f, ['ui.busy']), false);
  assert.equal(blocked(f, model.rule), true);
  assert.equal(restored.route[1].ui.query, 'A');
  assert.equal(restored.restored[1].ui.query, '');
  assert.notEqual(outcome(restored.route), outcome(restored.restored));
  const ambiguous = [true, false].map((unsafe) => ({ unsafe, frame: { ui: { busy: true } } }));
  assert.equal(blockRules(ambiguous, ['ui.busy']).length, 0);
  assert.equal(blocked(f, null), true);
});

test('Candidate selection splits indistinguishable histories and the learned guard handles held-out prefixes', () => {
  const v = evaluate(current);
  assert.deepEqual(v.model.selected, ['cp.pending_query_', 'task.input', 'task.running']);
  assert.ok(v.model.alternatives.some((keys) => keys.includes('task.returned')));
  assert.ok(v.held.private.conflicts > 0);
  assert.equal(v.held.learned.conflicts, 0);
  assert.equal(v.held.byPolicy.learned.unsafe, 0);
  assert.equal(v.held.byPolicy.learned.unnecessary, 0);
  const u = evaluate(old);
  assert.equal(u.held.byPolicy.idle.unsafe, 608);
  assert.equal(u.held.byPolicy.learned.unsafe, 0);
  assert.equal(u.errors.all + v.errors.all, 0);
  assert.equal(u.incremental.actions, 222);
  assert.equal(v.incremental.actions, v.rebuild.actions);
});

test('Task dependencies and selected ancestors use the current prefix', () => {
  const { graph, model } = current.result;
  const { frames } = graph;
  const byWord = (w) => frames[words.indexOf(w)];
  assert.deepEqual(dependencies('P', byWord('AF')), ['finishSearch', 'search']);
  assert.deepEqual(dependencies('P', byWord('A')), []);
  assert.deepEqual(dependencies('F', byWord('A')), ['search']);
  let nonroot = 0;
  for (const id of graph.paid) {
    const parent = nodes[id].parent;
    const start = anchor(parent, frames, model.rule);
    assert.equal(graph.proof[id].start, start);
    assert.ok(words[id].startsWith(words[start]));
    assert.equal(blocked(frames[start], model.rule), false);
    if (start && start !== parent) nonroot++;
  }
  assert.equal(nonroot, 68);
});

test('The public-only checker uncovers failures hidden by a later request', () => {
  const traces = materialize(old.actual);
  const { hidden, timing, acceptance } = examine(traces);
  assert.equal(acceptance.counts.fail, 140);
  assert.equal(hidden.length, 32);
  assert.ok(hidden.some((t) => t.script === 'ABA!' && t.schedule === 'held' && t.probe === 'AB!'));
  assert.equal(timing.length, 96);
  assert.equal(examine(materialize(current.actual)).acceptance.verdict, 'pass');
  assert.throws(() => examine([traces[0], traces[0]]), /duplicate/);
  const previous = infer(old.actual.mapped);
  assert.equal(previous.overlap.length, 12);
  assert.equal(previous.table.size, 110);
  assert.equal(infer(current.actual.mapped).table.size, 55);
});

test('Public learning rejects nonrepeatable histories and asks for missing continuations', () => {
  const caseA = { word: 'A!', observations: [0, 1, 2] };
  const caseB = { word: 'B!', observations: [0, 1, 3] };
  assert.throws(
    () => learnContinuations([caseA, { ...caseA, observations: [0, 1, 4] }], enabled),
    /ambiguous history/,
  );
  const partial = learnContinuations([caseA, caseB, { word: 'X', observations: [0, 1] }], enabled);
  assert.equal(partial.kind, 'unknown');
  assert.equal(partial.request, 'X!');
  assert.equal(predict(partial, 'A!'), null);
});

test('Queries chosen from public transitions cover a held-out mix of task timings', () => {
  const result = mixedStudy();
  assert.deepEqual(result, read(evidence, 'mixed'));
  for (const { n, fits, counts } of result) {
    const { active, patched, fixed } = fits;
    assert.equal(active.train, n === 353 ? 48 : 42);
    assert.deepEqual(active.model.probes, ['!']);
    assert.equal(fixed.held.unknown, n === 353 ? 10368 : 0);
    assert.deepEqual(active.held, { total: 13608, wrong: 0, unknown: 0, example: null });
    assert.deepEqual(active.held, patched.held);
    assert.equal(counts[4].onlyMixed.length, n === 353 ? 74 : 0);
    assert.equal(counts[4].failed, n === 353 ? 6152 : 0);
  }
});

test('Existence of a passing order does not establish safety over all schedules', () => {
  const { fits } = read(evidence, 'mixed')[0];
  const model = fits.active.model,
    spec = design();
  assert.equal(orders(spec, fits.fixed.model, 'ABA!').kind, 'unknown');
  assert.equal(orders(spec, model, 'ABA').kind, 'open');
  assert.equal(orders(spec, model, 'A!').kind, 'always');
  assert.deepEqual(orders(spec, model, 'ABA!'), {
    kind: 'sometimes',
    pass: '6',
    fail: '2',
    visits: 18,
    success: 'ABA!',
    failure: 'aBA!',
  });
  assert.equal(predict(model, 'aba!').at(-1)[2], 'A');
  assert.equal(predict(model, 'aBA!').at(-1)[2], 'B');
  const long = orders(spec, model, 'A'.repeat(100) + '!');
  assert.equal(long.pass, String(2n ** 100n));
  assert.ok(long.visits < 410);
});

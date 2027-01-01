import assert from 'node:assert/strict';
import { digest, paths } from './source.mjs';
import { scripts } from './execute.mjs';

const old = 'buffer';
const v0 = 'fixture-A-v0';
const v1 = 'fixture-A-v1';
const events = run => run.steps.flatMap(({ events }) => events);
const at = (run, action) => run.steps.find(step => step.action === action);
const matching = (run, tag) => events(run).filter(([name]) => name === tag);
const attempts = run => matching(run, 'attempt').map(([, target]) => target);
const visible = run => matching(run, 'visible').map(([, target]) => target);
const last = run => run.steps.at(-1).after;
const noUnexpected = new Set(['unsupportedInvoke']);

function checkTrace(run, actions) {
  assert.deepEqual(run.steps.map(({ action }) => action), actions);
  assert.equal(run.steps[0].before.stored, null);
  assert.deepEqual(run.steps[0].before.results, {});
  for (const [index, step] of run.steps.entries()) {
    if (index > 0) assert.deepEqual(step.before, run.steps[index - 1].after);
    assert(step.events.every(([name]) => !noUnexpected.has(name)));
  }
  assert.deepEqual(last(run).gates, []);
  assert.deepEqual(last(run).openTickets, []);
  assert.equal(last(run).writing, false);
  assert.deepEqual(run.payload.map(({ manifest }) => manifest), attempts(run));
  for (const payload of run.payload) {
    const bytes = Buffer.from(payload.prefixHex, 'hex');
    assert.equal(payload.prefixSha256, digest(bytes));
    assert.equal(bytes.toString('ascii', 0, 4), 'PNT1');
    assert.equal(bytes.readUInt32LE(4), bytes.length - 8);
    assert.equal(payload.manifest, JSON.parse(bytes.subarray(8)).name);
  }
}

function afterEncode(version, values) {
  const { facts } = version;
  if (facts.mayEnterWrite.expr === null) return null;
  return (!facts.requiresActive.expr || values.active)
    && (!facts.blocksReplacing.expr || !values.replacing)
    && (!facts.checksGesture.expr || values.sameGesture)
    && (!facts.checksSnapshot.expr || values.sameSnapshot);
}

function runtimeGuard(version, run, values) {
  const step = at(run, 'release:encode');
  const started = step.events.some(([name]) => name === 'attempt');
  const projected = afterEncode(version, values);
  if (projected !== null) assert.equal(started, projected, version.id);
  return { started, projected };
}

function verifyVersion(version) {
  const runs = version.observations;
  const initial = version.id === old;
  assert.equal(version.facts.checksSnapshot.expr, initial);
  assert.equal(version.facts.checksGesture.expr, initial);
  assert.equal(version.facts.revisionIncludesPlan.expr, !initial);
  for (const [name, run] of Object.entries(runs)) checkTrace(run, scripts[name === 'nativeFallback' ? 'nativeAsset' : name]);
  assert.deepEqual(visible(runs.reuse), [v0]);
  assert.deepEqual(visible(runs.restored), []);
  assert.deepEqual(visible(runs.parallel), [v0]);
  assert.deepEqual(last(runs.parallel).results, { a: true, b: true });
  assert.deepEqual(matching(runs.parallel, 'encodeCanvas').map(([, name]) => name), [v0]);
  assert(!at(runs.timed, 'tick:1599').events.some(([name]) => name === 'timer'));
  assert.deepEqual(matching(runs.timed, 'timer'), [['timer', 1600]]);
  assert.deepEqual(visible(runs.plan), initial ? [v0] : [v0, v0]);
  assert.deepEqual(visible(runs.snapshot), initial ? [v1] : [v0, v1]);
  assert.deepEqual(last(runs.snapshot).results, { a: !initial, b: true });
  assert.deepEqual(visible(runs.gesture), initial ? [v1] : [v0, v1]);
  assert.deepEqual(last(runs.gesture).results, { a: false, b: true });
  const stable = { active: true, replacing: false, sameGesture: true, sameSnapshot: true };
  assert.equal(runtimeGuard(version, runs.reuse, stable).started, true);
  assert.equal(runtimeGuard(version, runs.snapshot, { ...stable, sameSnapshot: false }).started, !initial);
  assert.equal(runtimeGuard(version, runs.gesture, { ...stable, sameGesture: false }).started, !initial);
  assert.equal(runtimeGuard(version, runs.stopEncoding, { ...stable, active: false }).started, false);
  assert.equal(runtimeGuard(version, runs.replaceEncoding, { ...stable, replacing: true }).started, false);
  assert.equal(at(runs.replaceWriting, 'replace').after.replacing, true);
  assert.equal(matching(runs.replaceWriting, 'replacement').length, 1);
  assert.deepEqual(events(runs.replaceWriting).filter(([name]) => ['visible', 'clearRequested', 'cleared', 'replacement'].includes(name)),
    [['visible', v0], ['clearRequested', v0], ['cleared'], ['replacement', 'B']]);
  assert.deepEqual(visible(runs.replaceEncoding), []);
  assert.deepEqual(visible(runs.stopEncoding), []);
  assert.deepEqual(visible(runs.stopWriting), [v0]);
  assert.deepEqual(last(runs.stopWriting).results, { a: false });
  assert.deepEqual(last(runs.failedCommit).results, { a: false, b: false, replace: 'done' });
  assert.deepEqual(visible(runs.failedCommit), []);
  assert.deepEqual(matching(runs.failedCommit, 'clearRequested'), []);
  assert.deepEqual(matching(runs.failedCommit, 'cancelTicket'), initial ? [] : [['cancelTicket', 1, false]]);
  if (runs.failedChunk) {
    assert.deepEqual(matching(runs.failedChunk, 'cancelTicket'), [['cancelTicket', 1, true]]);
    assert.deepEqual(attempts(runs.failedChunk), []);
  }
  if (runs.nativeAsset) {
    assert.deepEqual(matching(runs.nativeAsset, 'readRange'), []);
    for (const [, , , , sources] of matching(runs.nativeAsset, 'startTicket')) {
      assert.deepEqual(sources, [{ index: 0, range: { fileId: 31, offset: 7, size: 4 } }]);
    }
    assert.deepEqual(matching(runs.nativeFallback, 'readRange'), [['readRange', 31, 7, 4], ['readRange', 31, 7, 4]]);
  }
  const planTickets = matching(runs.plan, 'startTicket');
  if (planTickets[0]?.[2] === 'update') {
    assert.deepEqual(planTickets.map(([, , , missing]) => missing), [[0], []]);
    assert.deepEqual(matching(runs.plan, 'encodeCanvas').map(([, label]) => label), [v0]);
  }
}

function verifyBridge(bridge, rows) {
  assert.deepEqual(bridge.map(({ id }) => id), rows.map(({ id }) => id));
  for (const [index, { id, run }] of bridge.entries()) {
    const actual = rows[index];
    checkTrace(run, ['start', 'flush:a', 'replace', 'pump', 'stop']);
    assert.deepEqual(run.payload.map(({ prefixSha256 }) => prefixSha256), [actual.prefixSha256]);
    assert.deepEqual(matching(run, 'nativeResult'), [['nativeResult', id, actual.ok ? 'ok' : 'error']]);
    const after = at(run, 'flush:a').after;
    assert.equal(after.hasDraft, actual.ok);
    assert.equal(after.results.a, actual.ok);
    assert.equal(after.stored, actual.present ? v0 : null);
    assert.deepEqual(matching(run, 'clearRequested'), actual.ok ? [['clearRequested', v0]] : []);
    assert.equal(last(run).results.replace, 'done');
    assert.equal(last(run).stored, !actual.ok && actual.present ? v0 : null);
  }
}

export function verifyExecution(evidence, byId, rows) {
  const real = evidence.versions.filter(({ kind }) => kind === 'real');
  for (const version of real) verifyVersion(version);
  const extra = byId.get('drop-snapshot');
  const omitted = byId.get('drop-plan');
  const unknown = byId.get('opaque-guard');
  const changed = extra.observations.snapshot;
  checkTrace(changed, scripts.snapshot);
  assert.deepEqual(visible(changed), [v0, v1]);
  assert.equal(extra.facts.checksSnapshot.expr, false);
  assert.equal(extra.facts.checksGesture.expr, true);
  checkTrace(omitted.observations.plan, scripts.plan);
  assert.deepEqual(visible(omitted.observations.plan), [v0]);
  assert.equal(omitted.facts.revisionIncludesPlan.expr, false);
  checkTrace(unknown.observations.normal, scripts.reuse);
  assert.equal(unknown.facts.mayEnterWrite.expr, null);
  assert.equal(matching(unknown.observations.normal, 'opaque').length, 2);
  assert.deepEqual(attempts(unknown.observations.normal), []);
  verifyBridge(evidence.bridge, rows);

  const oldRuns = byId.get('buffer').observations;
  const left = at(oldRuns.reuse, 'release:encode');
  const right = at(oldRuns.snapshot, 'release:encode');
  const coarse = state => [state.status, state.writing, state.stored];
  assert.deepEqual(coarse(left.before), coarse(right.before));
  assert.equal(left.after.gates.includes('commit'), true);
  assert.equal(right.after.gates.includes('commit'), false);
  const latest = byId.get('expanded-project');
  const newer = at(latest.observations.snapshot, 'release:encode');
  assert.equal(newer.after.gates.includes('commit'), true);
  const prior = byId.get('native-assets');
  for (const key of ['recovery', 'stream']) assert.equal(prior.files[paths[key]], latest.files[paths[key]]);
  assert.notEqual(prior.files[paths.project], latest.files[paths.project]);
  const all = evidence.versions.flatMap(({ observations }) => Object.values(observations));
  return {
    scripts: all.length, steps: all.reduce((total, run) => total + run.steps.length, 0),
    guardChecks: real.length * 5,
    witness: {
      prefixes: [['start', 'flush:a'], ['start', 'flush:a', 'edit']],
      coarse: coarse(left.before), next: 'release:encode', earliestWriteBefore: [true, false], earliestWriteLatest: [true, true],
    },
    publishedAfterFailedFirstWrite: evidence.bridge.some(({ run }) => last(run).stored === v0 && !last(run).hasDraft),
  };
}

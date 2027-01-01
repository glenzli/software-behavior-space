import assert from 'node:assert/strict';
import { jsonDigest } from '../../src/transfer/challenge.mjs';

// Join only after deriving the probe candidates without the controlled observations.
export function confront(records, bundle, actual) {
  const { source, probes: runs } = actual;
  const i = records.findIndex(record => record.id === source.id);
  assert(i >= 0);
  const record = records[i];
  for (const key of ['repo', 'revision', 'file', 'sha256', 'blob']) assert.equal(record[key], source[key]);
  assert.deepEqual(record.context.compiler, actual.compiler);
  assert.equal(bundle.inputs.records[i], jsonDigest(record));
  const { slices, anchors } = source;
  const inRange = (site, slice) => site.line >= slice.line && site.line <= slice.endLine;
  const matches = bundle.related[i].filter(row => inRange(row, slices.promote))
    .flatMap(row => row.probes.filter(plan => plan.check.line === anchors.guard.line));
  assert.equal(matches.length, 1, '原件与自动提取的跨入口候选未能唯一对齐');
  const [plan] = matches;
  const other = record.sites.find(site => site.line === plan.check.line && site.column === plan.check.column);
  assert(inRange(other, slices.setIllustrationBaseline));
  assert.equal(plan.write.line, anchors.register.line);
  assert.equal(other.protection.tryAt.line, anchors.enterTry.line);
  assert.equal(other.protection.finallyFirstDelete.at.line, anchors.cleanup.line);
  const locate = (mode, mark) => {
    const candidate = plan.controls.find(option => option.mode === mode);
    assert(candidate?.sites.some(site => site.line === mark.line), '注入位置不属于该候选');
    return candidate.trace;
  };
  function compare(trace, attempt) {
    const check = trace.find(step => step.event === 'check' && step.actor === 'retry');
    const forecast = { held: check.occupied, pending: check.active.length, canEnter: check.admissible };
    const measured = { held: attempt.afterBaseline.keys.length !== 0, pending: attempt.afterBaseline.inFlight,
      canEnter: attempt.entered.calls.stub > attempt.afterBaseline.calls.stub };
    assert.deepEqual(measured, forecast, '夹具读数与条件推论不符');
    return { forecast, measured };
  }
  const early = locate('throw-before-try', anchors.pending);
  const reentry = locate('reentry-before-registration', anchors.readPrior);
  assert.equal(reentry.at(-1).active.length, runs.getterReentry.entered.inFlight);
  return { source: record.id, revision: record.revision, certificate: bundle.seal, receipt: actual.seal,
    scope: actual.scope, reachable: plan.reachable, externalEffects: plan.externalEffects,
    insideTry: compare(plan.control, runs.insideTry),
    beforeTry: compare(early, runs.beforeTry),
    getterReentry: compare(reentry, runs.getterReentry),
    simultaneous: runs.getterReentry.entered.inFlight };
}

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { project, published, readContract, verifyBundle } from './engine.mjs';
import { report } from './report.mjs';

const announced = {
  history: {
    plan: '766943751b13d2f346a33dd06ab5d4be565083b871d9a37bb6175d0e7eac2eea',
    run: 'f4c5d7a8bd49eadf205b4f63c63a6e147749b6118a3fb93b85d9230692e8a6be',
    audit: 'ba5fe69c0acc04c9a2047079c079c1bead0fd782c2fd52e63b6e9b963dffcffd',
  },
  writer: {
    plan: '5316a5397b2aa4335b167982633e54de3e613e9bc9ddb62ba56490cc61ae67f4',
    run: '4e5ab9deb77890c2c76ea7c06e7cc463285d3e2af34c1d04d351a23f04f4648d',
    audit: '1e70c4204203355aefb8b94e8786acdde62d7f7922729e623f58e7b767bf18f1',
  },
};

export function anchorsFor(track, directory, overrides = {}) {
  if (path.resolve(directory) !== path.resolve(published(track))) return overrides;
  const fixed = announced[track];
  assert(fixed, '默认发布路径没有公布的外部摘要');
  for (const [phase, digest] of Object.entries(overrides)) {
    if (digest !== undefined) assert.equal(digest, fixed[phase], '给出的摘要不同于正式公布记录 ' + phase);
  }
  return fixed;
}

export function checkTrack(track, directory, anchors = {}) {
  const binding = anchorsFor(track, directory, anchors);
  const bundle = verifyBundle(directory, track, binding);
  if (path.resolve(directory) === path.resolve(published(track))) {
    assert.equal(readContract(track).contractBytes, bundle.plan.contractBytes, '当前默认验收契约字节与封存不同');
  }
  const evidence = report(bundle);
  return {
    track, verified: true, externallyBound: Object.keys(binding).filter(key => binding[key]),
    plan: evidence.plan, run: evidence.run, audit: evidence.audit, decision: evidence.decision, feedback: evidence.feedback,
    planCosts: evidence.planCosts, versions: evidence.versions.map(({ revision, scope, verdict, model, original, risk, changed, comparison, timing }) => ({
      revision, scope, verdict, model: model.work, original: original.distribution, requested: original.requested,
      mismatches: original.mismatch, risk, changed, comparison, timing,
    })),
  };
}

export function checkOlder() {
  return [
    ['compile', 'experiments/compile/check.mjs'],
    ['retry', 'experiments/retry/check.mjs'],
  ].map(([stage, entry]) => {
    const report = JSON.parse(execFileSync(process.execPath, [entry, '--json'], {
      cwd: project, encoding: 'utf8', timeout: 30000, maxBuffer: 4_000_000,
    }));
    return { stage, verified: true, checks: report.checks?.length ?? report.native?.length ?? null };
  });
}

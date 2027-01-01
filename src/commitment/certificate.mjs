import assert from 'node:assert/strict';
import { jsonDigest } from '../transfer/challenge.mjs';
import { verify } from './check.mjs';
import { compile, validate, sinks, sensors, eligibility } from './obligations.mjs';
import { explain, suffixProblem, summarize } from './observation.mjs';

const scope = {
  horizon: 'Rejected first outer call plus at most one recovery action, with no further injected failure.',
  observation: 'Counts are controlled evidence of this intent only. installed and applied require reliable readback.',
  resumeLocal: 'A proposed local-only application with a validated installed asset and target. Not a verified production route.',
  accept: 'Accept the already complete effects without writing again.',
  unqualified: 'Keep the same first histories. Withdraw the external postcondition of a repeated command. One additional local effect on a successful retry is still assumed.',
  eligibility: 'Separate binary classification over the fixed sensor family including one late command that drains after the repeat. The negative label is not a recovery action.',
  continuation: 'Independent proposed exact completion of missing steps. No repair action is executed.',
  liveRuntime: 'UNKNOWN',
};

export function problems(doc, request) {
  validate(request);
  const problems = {};
  for (const sink of sinks) {
    const first = doc.records.filter(h => h.sink === (sink === 'unqualified' ? 'append' : sink));
    problems[sink] = compile(first, request, sink);
    if (doc.delayed[sink]) problems['eligibility-' + sink] = eligibility(first, doc.delayed[sink], sink);
  }
  if (doc.local) problems.continuation = suffixProblem(['active', 'undo', 'published', 'dirty'], doc.local);
  return problems;
}

export function issue(doc, request, tools, cases, solve) {
  const claims = {};
  for (const [name, problem] of Object.entries(cases)) claims[name] = { problem, certificate: solve(problem) };
  const payload = { format: 'sbs.recovery-certificate/1', evidence: doc.seal, request, scope, tools, claims };
  return { ...payload, seal: jsonDigest(payload) };
}

// Does not invoke the search. Rebuild the obligation matrices from the accepted
// histories, check all fixed projections, then check the bindings and envelope.
export function check(doc, request, tools, proof) {
  assert.equal(proof.evidence, doc.seal, 'STALE_EVIDENCE');
  assert.equal(jsonDigest(proof.request), jsonDigest(request), 'STALE_REQUEST');
  const claims = {};
  for (const [name, problem] of Object.entries(problems(doc, request))) {
    const { certificate } = proof.claims[name];
    assert(verify(problem, certificate));
    claims[name] = { problem, certificate };
  }
  const payload = { format: 'sbs.recovery-certificate/1', evidence: doc.seal, request, scope, tools, claims };
  assert.equal(jsonDigest(proof), jsonDigest({ ...payload, seal: jsonDigest(payload) }), 'STALE_CERTIFICATE');
  return true;
}

export function summary(doc, proof) {
  const verdicts = {};
  for (const [name, claim] of Object.entries(proof.claims)) {
    const { problem, certificate } = claim;
    verdicts[name] = { ...summarize(claim),
      prefixOnly: explain(problem, certificate, name === 'continuation'
        ? ['retried', 'active'] : ['released', 'invoked', 'receipt', 'applyAttempt']) };
    if (name.startsWith('eligibility-')) verdicts[name].withoutOutstanding = explain(problem, certificate, sensors);
  }
  return { checked: true, version: doc.ir.version, localRetry: doc.ir.localRetry,
    liveRuntime: 'UNKNOWN', evidence: doc.seal, seal: proof.seal, verdicts, counts: doc.counts, local: doc.local };
}

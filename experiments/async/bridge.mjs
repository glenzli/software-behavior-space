import assert from 'node:assert/strict';
import { design, check, assess, policies } from './contract.mjs';
import { distinguish } from '../../src/contracts/finite.mjs';
import { contracts, expand } from './external.mjs';
import { compare } from './replay.mjs';

// Only public samples cross this boundary. The same file can be supplied
// by an external driver without linking Qt or opening any implementation.
export function trace(contract, original) {
  const { steps, ops } = expand(contract);
  assert.equal(original.length, ops.length + 1);
  const offsets = [0];
  for (const step of steps) offsets.push(offsets.at(-1) + step.length);
  const samples = offsets.map((i) => {
    const { busy, results, query } = original[i].ui;
    return { busy, results, query };
  });
  return { ...contract, samples };
}

// A proposed abstraction of the *implementation*. This projection can
// disagree with the contract, and never determines a black-box verdict.
export function project(frame) {
  const { cp, task } = frame;
  if (cp.pending_query_) return 'wait.' + cp.pending_query_;
  if (task.input) return cp.discard_result_ ? 'clearing' : 'wait.' + task.input;
  if (cp.has_results_) return 'show.' + cp.active_query_;
  return 'idle';
}

export function align(contract, frames, verdict) {
  const { steps } = expand(contract);
  let start = 0;
  return verdict.steps.map((step, i) => {
    const end = i ? start + steps[i - 1].length : 0;
    const frame = frames[end],
      state = project(frame);
    const compatible = step.state === state || (step.state === 'clearing' && state === 'idle');
    const row = { state, compatible, from: start, to: end };
    start = end;
    return row;
  });
}

export function materialize(actual) {
  compare(actual.mapped, actual.original);
  return contracts.map((contract, i) => trace(contract, actual.original[i]));
}

export function evaluateDesign(actual) {
  const traces = materialize(actual);
  const byPolicy = {};
  for (const policy of policies.slice(0, 2)) {
    const spec = design(policy),
      schedules = {};
    for (const schedule of ['held', 'returned']) {
      const only = (row) => row.schedule === schedule;
      schedules[schedule] = assess(spec, traces.filter(only), contracts.filter(only));
    }
    let diverged = 0,
      earlier = 0,
      latent = 0,
      missed = 0;
    for (const [i, t] of traces.entries()) {
      const result = check(spec, t);
      const mismatch = align(t, actual.mapped[i], result).findIndex((s) => !s.compatible);
      if (mismatch !== -1) {
        diverged++;
        if (result.first === null) latent++;
        else if (mismatch < result.first) earlier++;
      } else if (result.first !== null) missed++;
    }
    byPolicy[policy] = { ...assess(spec, traces, contracts), schedules, diverged, earlier, latent, missed };
  }
  return byPolicy;
}
export function designs() {
  return {
    models: Object.fromEntries(
      policies.map((p) => {
        const d = design(p);
        return [p, { states: d.states.length, edges: d.transitions.length, issues: d.issues }];
      }),
    ),
    separating: distinguish(design('latest'), design('first')),
  };
}

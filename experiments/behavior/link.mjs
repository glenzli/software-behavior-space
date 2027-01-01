import assert from 'node:assert/strict';
import { max, compute } from './actions.mjs';

// Enumerate the caller language independently of either translation. A
// delivery of the original callback is always possible at the end.
export function jobs() {
  const inputs = [];
  function extend(prefix, live, depth) {
    inputs.push(['0', 'AF' + prefix + 'D']);
    if (!depth) return;
    for (const k of live ? 'FCXS' : 'AXRS') {
      extend(prefix + k, k === 'A' || (k === 'S' && live), depth - 1);
    }
  }
  extend('', false, 5);
  for (const s of ['AFA', 'AFSA', 'AFRA', 'AFRXA', 'AFSS', 'AFSRA'])
    inputs.push([String(BigInt(max) - 1n), s + 'D']);
  return inputs;
}
export function compose(mask, issuer, seed, word) {
  let state = mask.initial,
    source = { '@sequence': seed },
    watch = null;
  const frames = [];
  function call(name, ...args) {
    const step = compute(mask, state, [name, ...args]);
    state = step.state;
    return step.out;
  }
  for (const op of word) {
    let event = '-';
    if (op === 'R') {
      assert.ok(!state['@active_request_']);
      source = issuer.initial;
    } else if (op === 'A' || op === 'S') {
      const issued = compute(issuer, source, ['next_token']);
      source = issued.state;
      if (issued.out === null) event = 'E';
      else if (op === 'S') event = 'S';
      else {
        const accepted = call('begin_request', issued.out, true);
        assert.ok(accepted);
        watch ??= accepted;
        event = 'A';
      }
    } else if (op === 'F' || op === 'D') {
      const { job_token, generation } = op === 'D' ? watch : state['@active_request_'];
      event = call('complete_request', job_token, generation) === 'Current' ? 'Y' : 'N';
    } else if (op === 'C' || op === 'X') {
      if (call(op === 'C' ? 'cancel_active_request' : 'reset_context') !== null) event = op;
    } else throw Error('unknown input');
    frames.push(
      [event, source['@sequence'], state['@generation_'], state['@active_request_']?.job_token ?? '0'].join(
        ':',
      ) + ';',
    );
  }
  return frames.join('');
}

export function compareLink(mask, issuer, records) {
  const inputs = jobs();
  assert.equal(records.length, inputs.length);
  const classes = {},
    examples = {};
  let steps = 0;
  for (const [i, trace] of records.entries()) {
    const [seed, word] = inputs[i];
    assert.equal(compose(mask, issuer, seed, word), trace, word);
    const cohort =
      seed !== '0'
        ? 'exhaustion'
        : !word.includes('R')
          ? 'same'
          : word.includes('X')
            ? 'restartAndReset'
            : 'restartOnly';
    const group = (classes[cohort] ??= { words: 0, accepted: 0, shortest: null });
    steps += word.length;
    group.words++;
    if (trace.split(';').at(-2).startsWith('Y:')) {
      group.accepted++;
      if (!group.shortest || group.shortest.length > word.length) group.shortest = word;
    }
    if (seed !== '0' || ['AFAD', 'AFRAD', 'AFRXAD', 'AFRSAD'].includes(word))
      examples[seed + '/' + word] = trace;
  }
  assert.equal(classes.same.accepted, 0);
  assert.equal(classes.restartAndReset.accepted, 0);
  assert.equal(classes.restartOnly.shortest, 'AFRAD');
  return { kind: 'observed', words: inputs.length, steps, classes, examples };
}

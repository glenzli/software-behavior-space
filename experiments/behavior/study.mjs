import assert from 'node:assert/strict';
import { cases, timers, trace, max } from './actions.mjs';
import { study } from './model.mjs';
import { storeStudy } from './store-model.mjs';
import { distance } from './domains.mjs';
import { execute } from '../../src/behavior/ir.mjs';

export function compare(ir, key, records) {
  const words = cases(key),
    seen = new Set();
  assert.equal(records.length, words.length);
  assert.equal(new Set(words).size, words.length);
  let steps = 0;
  for (const [i, [word, actual]] of records.entries()) {
    assert.equal(words[i], word);
    assert.equal(trace(ir, key, word, seen), actual, key + ' ' + word);
    steps += word.length;
  }
  const missing = [],
    unknown = [];
  let count = 0;
  for (const [name, m] of Object.entries(ir.methods)) {
    if (m.unknown) {
      unknown.push(name);
      continue;
    }
    for (const [pc, op] of m.code.entries())
      if (op.op === 'branch') {
        for (const bit of [0, 1]) {
          const label = [name, pc, bit].join('/');
          count++;
          if (!seen.has(label)) missing.push({ label, line: op.line });
        }
      }
  }
  assert.equal(count - missing.length, seen.size);
  return {
    kind: 'observed',
    words: words.length,
    steps,
    agreement: steps,
    subjects: Object.keys(ir.methods).length,
    unknown,
    irBranchOutcomes: count,
    seen: seen.size,
    missing,
  };
}

export function results(programs, records, observedTimers, tokens) {
  const observations = {};
  for (const key of ['early', 'mask', 'store', 'near', 'cap', 'mutant']) {
    const ir = programs[key];
    observations[key] = compare(ir, key, records[key]);
    if (key !== 'store') assert.deepEqual(observations[key].unknown, []);
    if (Object.hasOwn(distance, key)) {
      assert.deepEqual(ir.methods, programs.mask.methods);
      assert.equal(ir.initial['@generation_'], String(BigInt(max) - BigInt(distance[key])));
    }
  }
  const samples = Object.fromEntries(
    Object.entries(records).map(([k, rows]) => [k, Object.fromEntries(rows)]),
  );
  const examples = {};
  for (const [key, paths] of Object.entries({
    early: ['A', 'PAFAV'],
    mask: ['A', 'AFAD', 'ACAD', 'AXAD', 'AFXAD', 'AFBCFAD', 'PAFAV'],
    near: ['AFXAD', 'AFBCFAD'],
    cap: ['AFXAD', 'ACAD', 'AXAD', 'I'],
    store: ['SsUU', 'SSUU', 'RDRC'],
    mutant: ['AF', 'AXAD'],
  })) {
    examples[key] = {};
    for (const w of paths) {
      assert.ok(samples[key][w]);
      examples[key][w] = samples[key][w];
    }
  }
  const common = Object.keys(samples.early).filter((w) => Object.hasOwn(samples.mask, w));
  const changed = common.filter((w) => samples.mask[w] !== samples.early[w]);
  const sharedCall = (w) => !/[ABM0]/.test(w);
  const change = {
    common: common.length,
    changed: changed.length,
    commonDefault: common.filter(sharedCall).length,
    changedDefault: changed.filter(sharedCall).length,
    shortest: changed.toSorted((a, b) => a.length - b.length)[0],
  };
  const drift = records.mutant
    .filter(([w, obs]) => trace(programs.mask, 'mask', w) !== obs)
    .map(([w]) => w);
  assert.ok(drift.includes('AF'));
  const unknown = execute(programs.store, programs.store.initial, 'scheduleAutosave', [0]);
  assert.equal(unknown.kind, 'unknown');
  assert.deepEqual(Object.keys(observedTimers), timers);
  assert.equal(tokens, ['4096', max, 'true', max, '1'].join(' '));
  const tails = {};
  for (const [key, n] of Object.entries(distance)) tails[key] = study(programs.mask, n);
  const bigger = study(programs.mask, 8);
  return {
    observations,
    examples,
    change,
    drift,
    allocator: { kind: 'observed', tokens },
    timer: { model: unknown, kind: 'observed', observedTimers },
    store: { kind: 'computed', ...storeStudy(programs.store) },
    tails,
    larger: {
      kind: 'computed',
      remaining: 8,
      monitor: bigger.monitor.rows.length,
      lengths: bigger.lengths,
    },
    scope: {
      proof: {
        target: 'Replay.lean / extracted + allocate',
        claims: [
          'one_step',
          'invariant',
          'no_replay',
          'later',
          'fresh',
          'barrier_sound',
          'accepted_iff',
          'allocation',
          'supply_bound',
          'session_no_replay',
        ],
        premises: [
          'empty points',
          'allow_empty',
          'serialized transitions',
          'no new issue of the watched pair while idle for no_replay',
          'strict generation headroom for barrier_sound',
          'one linearized counter in issue order with no reset for session_no_replay',
        ],
      },
      cover: {
        kind: 'overapprox',
        target: 'finite tail labelled traces; output and action, no intermediate state observations',
      },
      solver: { kind: 'computed', target: 'IR reachable graph and constrained finite products' },
      external: {
        kind: 'unknown',
        target:
          'compiler correspondence, whole application, real callback order, service lifetime and time bounds',
      },
    },
  };
}

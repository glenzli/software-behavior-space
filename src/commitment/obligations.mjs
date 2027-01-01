import assert from 'node:assert/strict';

// One intent, one binding and one outstanding invocation at a time. Counts
// are occurrences, not inferred writes from a fulfilled Promise or UI state.
export const sensors = ['released', 'invoked', 'receipt', 'applyAttempt', 'installed', 'applied'];
export const actions = ['repeat', 'resumeLocal', 'accept'];
export const sinks = ['append', 'ensure', 'unqualified'];

export function readAttempt(attempt) {
  assert.deepEqual(Object.keys(attempt).sort(), ['events', 'held', 'result']);
  const { events, held, result } = attempt;
  assert(Array.isArray(events) && events[0] === 'add' && events.at(-1) === 'delete'
    && held === false && ['error', 'ok'].includes(result), 'OUTSIDE_SETTLED_CUT');
  let invoked = false, receipt = false, installs = 0, tries = 0, writes = 0, applying = false;
  for (const event of events.slice(1, -1)) {
    if (event === 'invoke' && !invoked) invoked = true;
    else if (event === 'commit' && invoked && !receipt && !installs) installs++;
    else if (event === 'receipt' && invoked && !receipt) receipt = true;
    else if (event === 'apply' && receipt) { tries++; applying = true; }
    else if (event === 'local' && applying) { writes++; applying = false; }
    else assert.fail('OUT_OF_ORDER_OR_UNKNOWN_EVENT');
  }
  return { installs, writes, tries, read: { released: !held, invoked, receipt,
    applyAttempt: tries > 0, installed: installs > 0, applied: writes > 0 } };
}

export function validate(request) {
  assert.deepEqual(Object.keys(request).sort(), ['actions', 'format', 'goal', 'sensors']);
  assert(request.format === 'sbs.recovery/1' && request.goal === 'one-install-one-local', 'UNSUPPORTED_GOAL');
  for (const [key, domain] of [['actions', actions], ['sensors', sensors]]) {
    const list = request[key];
    assert(Array.isArray(list) && (key !== 'actions' || list.length > 0) && list.length <= domain.length
      && new Set(list).size === list.length && list.every(x => domain.includes(x)), 'UNKNOWN_OR_DUPLICATE_FIELD');
  }
}

// Reliable counts, no other writer, frozen target, one successful recovery step.
// resumeLocal and accept are design alternatives. An unqualified external
// effect has no assumed relationship to successful delivery.
export function obligation({ installs, writes }, action, sink) {
  assert(actions.includes(action) && sinks.includes(sink), 'UNKNOWN_CONTRACT');
  assert([installs, writes].every(v => Number.isSafeInteger(v) && v >= 0), 'EFFECT_COUNT');
  if (installs > 1 || writes > 1) return 'NO';
  if (action === 'accept') return installs === 1 && writes === 1 ? 'YES' : 'NO';
  if (writes !== 0) return 'NO';
  if (action === 'resumeLocal') return installs === 1 ? 'YES' : 'NO';
  if (sink === 'unqualified') return 'UNKNOWN';
  return sink === 'ensure' || installs === 0 ? 'YES' : 'NO';
}

export function compile(histories, request, sink) {
  validate(request);
  const rows = histories.filter(h => h.attempts[0].result === 'error').map(h => {
    const before = readAttempt(h.attempts[0]);
    return { id: h.fault, read: request.sensors.map(name => before.read[name]),
      verdict: request.actions.map(action => obligation(before, action, sink)) };
  });
  assert(rows.length > 0, 'EMPTY_FAILURE_DOMAIN');
  return { sensors: request.sensors, actions: request.actions, rows };
}

// Classify whether ONE clean repeat would meet the target. A negative answer
// does not promise that a different recovery would succeed. In this separate
// schedule an outstanding provider always drains after the clean retry.
export function eligibility(histories, late, sink) {
  assert(['ensure', 'append'].includes(sink));
  const rejected = histories.filter(h => h.attempts[0].result === 'error');
  const records = [...rejected, { fault: 'delayed', attempts: late.attempts }];
  const rows = records.map(({ fault, attempts }) => {
    const first = readAttempt(attempts[0]);
    const outstanding = fault === 'delayed';
    const safe = obligation(first, 'repeat', sink) === 'YES' && (!outstanding || sink === 'ensure');
    const second = readAttempt(attempts[1]);
    const installs = first.installs + second.installs + (outstanding ? late.late.events.length : 0);
    assert.equal(safe, installs === 1 && first.writes + second.writes === 1);
    return { id: fault, read: [...sensors.map(s => first.read[s]), outstanding],
      verdict: safe ? ['YES', 'NO'] : ['NO', 'YES'] };
  });
  return { sensors: [...sensors, 'outstanding'], actions: ['repeat-meets-goal', 'repeat-violates-goal'], rows };
}

import assert from 'node:assert/strict';
import test from 'node:test';
import { verify } from '../../src/closure/check.mjs';

const ir = {
  format: 'sbs.closure-ir/1',
  ops: ['key', 'has', 'busyTranslate', 'busyThrow', 'add', 'staleTranslate', 'invoke', 'await', 'delete'],
  predicate: ['and', ['read', 'mounted'], ['or', ['not', ['read', 'hasCurrent']], ['call', 'current']]],
};

function row(when, events, result, held = false, gap = null) {
  return { when, events, result, held, gap };
}

function released(when, events, result) {
  return row(when, [...events, 'delete'], result);
}

// Hand-built cubes for the small synthetic predicate, independent of the issuer.
function cover(mode) {
  const entered = ['has', 'add', 't.stale'];
  const invoked = [...entered, 'invoke'];
  const called = [...invoked, 'callback'];
  const queried = [...called, 'current'];
  const reaching = { busy: false, translate: 'ok' };
  const present = { ...reaching, mounted: true, hasCurrent: true };
  const rows = [
    row({ busy: true, translate: 'ok' }, ['has', 't.busy'], 'busy', true),
    row({ busy: true, translate: 'throw' }, ['has', 't.busy'], 'translation-error', true),
    released({ busy: false, translate: 'throw' }, entered, 'translation-error'),
  ];
  if (mode === 'opaque-invoke') return [...rows, row(reaching, invoked, 'UNKNOWN', true, 'invoke')];

  function accepts(when, prefix) {
    const gated = [...prefix, 'callback.yes', 'gate'];
    return [row({ ...when, delivery: 'pending' }, gated, 'pending', true),
      released({ ...when, delivery: 'fulfill' }, gated, 'success'),
      released({ ...when, delivery: 'reject' }, gated, 'delivery-error')];
  }
  rows.push(released({ ...reaching, mounted: false }, [...called, 'callback.no'], 'veto'),
    ...accepts({ ...reaching, mounted: true, hasCurrent: false }, called));
  if (mode === 'opaque-current') return [...rows, row(present, queried, 'UNKNOWN', true, 'current')];
  return [...rows, released({ ...present, current: 'no' }, [...queried, 'callback.no'], 'veto'),
    released({ ...present, current: 'throw' }, [...queried, 'callback.throw'], 'current-error'),
    ...accepts({ ...present, current: 'yes' }, queried)];
}

test('three hand-built covers check short-circuiting, real terminal labels and both unknown prefixes', () => {
  for (const mode of ['controlled', 'opaque-current', 'opaque-invoke']) {
    assert.equal(verify(ir, mode, cover(mode)), true);
  }
  const rows = cover('controlled');
  const first = rows.shift();
  for (const enabled of [true, false]) rows.unshift({ ...first, when: { ...first.when, enabled } });
  assert.equal(verify(ir, 'controlled', rows.toReversed()), true);
});

test('coverage is pointwise and rejects omissions or overlap even at the same leaf count', () => {
  const rows = cover('controlled');
  assert.throws(() => verify(ir, 'controlled', rows.slice(1)), /uncovered input/);
  assert.throws(() => verify(ir, 'controlled', [...rows, rows[0]]), /overlapping coverage/);
  const replaced = [...rows.slice(0, -1), rows[0]];
  assert.equal(replaced.length, rows.length);
  assert.throws(() => verify(ir, 'controlled', replaced), /overlapping coverage|uncovered input/);
});

test('a correct label with the wrong trace, or an incorrect unknown cut, fails verification', () => {
  const controlled = cover('controlled');
  const threw = controlled.find(row => row.result === 'current-error');
  threw.events = threw.events.filter(event => event !== 'delete');
  assert.throws(() => verify(ir, 'controlled', controlled), /observation differs/);
  for (const update of [{ gap: 'invoke' }, { held: false }, { result: 'veto' }]) {
    const wrong = cover('opaque-current');
    Object.assign(wrong.find(row => row.gap === 'current'), update);
    assert.throws(() => verify(ir, 'opaque-current', wrong), /observation differs/);
  }
  const invoke = cover('opaque-invoke');
  invoke.find(row => row.gap).events.push('callback');
  assert.throws(() => verify(ir, 'opaque-invoke', invoke), /observation differs/);
});

test('conditions and the independently interpreted IR are restricted to the declared vocabulary', () => {
  const rows = cover('controlled');
  for (const invalid of [{ busy: 1 }, { madeUp: false }, { delivery: 'eventually' }]) {
    const wrong = [{ ...rows[0], when: { ...rows[0].when, ...invalid } }, ...rows.slice(1)];
    assert.throws(() => verify(ir, 'controlled', wrong), /condition outside/);
  }
  assert.throws(() => verify({ ...ir, ops: ir.ops.toReversed() }, 'controlled', rows), /operation order/);
  assert.throws(() => verify({ ...ir, predicate: ['read', 'busy'] }, 'controlled', rows), /unsupported predicate read/);
  assert.throws(() => verify({ ...ir, predicate: ['or', ['read', 'mounted'], ['call', 'other']] }, 'controlled', rows),
    /unsupported predicate call/);
  assert.throws(() => verify(ir, 'inferred', rows), /unsupported closure mode/);
});

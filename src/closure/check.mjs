import assert from 'node:assert/strict';
import { domains, modes } from './domain.mjs';

const ops = ['key', 'has', 'busyTranslate', 'busyThrow', 'add', 'staleTranslate', 'invoke', 'await', 'delete'];
const inputs = new Set(['mounted', 'automatic', 'enabled', 'hasCurrent', 'invalidated']);
const rowFields = ['events', 'gap', 'held', 'result', 'when'];
const axes = Object.entries(domains);
const openCurrent = Symbol('unknown current');
const failedCurrent = Symbol('throwing current');

function plain(value) {
  return value !== null && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value));
}

function validatePredicate(expr) {
  assert(Array.isArray(expr) && expr.length > 0, 'invalid predicate expression');
  const [op, left, right] = expr;
  switch (op) {
    case 'and':
    case 'or':
      assert.equal(expr.length, 3, 'invalid binary predicate');
      validatePredicate(left);
      validatePredicate(right);
      break;
    case 'not':
      assert.equal(expr.length, 2, 'invalid negation');
      validatePredicate(left);
      break;
    case 'read':
      assert(expr.length === 2 && inputs.has(left), 'unsupported predicate read');
      break;
    case 'call':
      assert(expr.length === 2 && left === 'current', 'unsupported predicate call');
      break;
    default:
      throw Error('unsupported predicate expression');
  }
}

function evaluate(expr, point, mode, events) {
  const [op, left, right] = expr;
  switch (op) {
    case 'and': return evaluate(left, point, mode, events) && evaluate(right, point, mode, events);
    case 'or': return evaluate(left, point, mode, events) || evaluate(right, point, mode, events);
    case 'not': return !evaluate(left, point, mode, events);
    case 'read': return point[left];
    case 'call':
      events.push('current');
      if (mode === 'opaque-current') throw openCurrent;
      if (point.current === 'throw') throw failedCurrent;
      return point.current === 'yes';
    default: throw Error('unsupported predicate expression');
  }
}

function observe(ir, mode, point) {
  const events = ['has'];
  const halt = (result, held, gap = null) => ({ events, result, held, gap });
  const release = result => {
    events.push('delete');
    return halt(result, false);
  };
  if (point.busy) {
    events.push('t.busy');
    return halt(point.translate === 'throw' ? 'translation-error' : 'busy', true);
  }
  events.push('add', 't.stale');
  if (point.translate === 'throw') return release('translation-error');
  events.push('invoke');
  if (mode === 'opaque-invoke') return halt('UNKNOWN', true, 'invoke');
  events.push('callback');
  let allowed;
  try {
    allowed = evaluate(ir.predicate, point, mode, events);
  } catch (error) {
    if (error === openCurrent) return halt('UNKNOWN', true, 'current');
    if (error !== failedCurrent) throw error;
    events.push('callback.throw');
    return release('current-error');
  }
  events.push(allowed ? 'callback.yes' : 'callback.no');
  if (!allowed) return release('veto');
  events.push('gate');
  if (point.delivery === 'pending') return halt('pending', true);
  return release(point.delivery === 'fulfill' ? 'success' : 'delivery-error');
}

function verifyRow(row) {
  assert(plain(row), 'invalid coverage row');
  assert.deepEqual(Object.keys(row).sort(), rowFields, 'unexpected coverage row fields');
  const { when, events, held, gap, result } = row;
  assert(plain(when), 'coverage condition must be a partial assignment');
  const tests = Object.entries(when);
  for (const [name, value] of tests) {
    assert(Object.hasOwn(domains, name) && domains[name].includes(value), 'condition outside declared domain');
  }
  assert(Array.isArray(events) && [...events].every(event => typeof event === 'string')
    && typeof held === 'boolean' && typeof result === 'string' && [null, 'current', 'invoke'].includes(gap),
  'invalid observation fields');
  return { tests, observation: { events, result, held, gap } };
}

function* points(index = 0, partial = {}) {
  if (index === axes.length) {
    yield partial;
    return;
  }
  const [name, values] = axes[index];
  for (const value of values) yield* points(index + 1, { ...partial, [name]: value });
}

export function verify(ir, mode, rows) {
  assert(plain(ir) && ir.format === 'sbs.closure-ir/1', 'unsupported closure IR');
  assert.deepEqual(ir.ops, ops, 'unsupported outer operation order');
  validatePredicate(ir.predicate);
  assert(modes.includes(mode), 'unsupported closure mode');
  assert(Array.isArray(rows), 'coverage must be a list');
  const cases = [...rows].map(verifyRow);
  for (const point of points()) {
    let match = null;
    for (const row of cases) {
      if (!row.tests.every(([name, value]) => point[name] === value)) continue;
      assert(match === null, `overlapping coverage at ${JSON.stringify(point)}`);
      match = row;
    }
    assert(match, `uncovered input ${JSON.stringify(point)}`);
    assert.deepEqual(match.observation, observe(ir, mode, point), `observation differs at ${JSON.stringify(point)}`);
  }
  return true;
}

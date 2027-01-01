import assert from 'node:assert/strict';
import { sha256 } from '../../retry/storybook/source.mjs';
import { fixture } from './fixtures.mjs';

const hash = value => sha256(JSON.stringify(value));
const copyFault = Object.freeze({});

function deepJSON(left, right) {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length
      && left.every((value, index) => deepJSON(value, right[index]));
  }
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  const a = Object.keys(left), b = Object.keys(right);
  return a.length === b.length && a.every(key => Object.hasOwn(right, key) && deepJSON(left[key], right[key]));
}

function evaluateEquality(comparator, left, right) {
  const strip = object => Object.fromEntries(Object.entries(object).filter(([key]) => !comparator.ignoresTopLevel.includes(key)));
  const a = strip(left), b = strip(right);
  if (comparator.strategy === 'serialization') return JSON.stringify(a) === JSON.stringify(b);
  assert.equal(comparator.strategy, 'recursive-json');
  return deepJSON(a, b);
}

export function evaluate(ir, input) {
  const seeded = fixture(input);
  const state = { entries: [], index: -1 };
  const visited = [], fields = new Set(), events = [];
  let compareUsed = false, measuring = false, pushCloneCalls = 0;

  function field(name) {
    fields.add(name);
    return state[name];
  }
  function can(name) {
    visited.push([name, ir.observations[name].fingerprint]);
    const index = field('index');
    return name === 'canUndo' ? index > 0 : index >= 0 && index < field('entries').length - 1;
  }
  function clone(value) {
    if (measuring) {
      pushCloneCalls++;
      if (seeded.clone === 'after') events.push('clone-notice');
      if (seeded.clone === 'before' || seeded.clone === 'after') throw copyFault;
    }
    return JSON.parse(JSON.stringify(value));
  }
  function condition(op, value) {
    if (op === 'cannotUndo') return !can('canUndo');
    if (op === 'cannotRedo') return !can('canRedo');
    if (op === 'overCapacity') return field('entries').length > ir.storage.maxEntries;
    assert.equal(op, 'equivalentAtCursor');
    if (field('index') < 0) return false;
    compareUsed = true;
    return evaluateEquality(ir.comparator, field('entries')[field('index')], value);
  }

  function sequence(body, value, existing = {}) {
    const locals = { ...existing };
    for (const row of body) {
      visited.push([row.op, row.fingerprint]);
      switch (row.op) {
        case 'if': {
          const result = sequence(condition(row.test, value) ? row.then : row.else, value, locals);
          if (result) return result;
          break;
        }
        case 'resetEntries':
          state.entries = value === undefined ? [] : [clone(value)];
          break;
        case 'setTip':
          state.index = field('entries').length - 1;
          break;
        case 'replaceCurrent': {
          const items = field('entries'), index = field('index');
          items[index] = clone(value);
          break;
        }
        case 'truncateFuture':
          state.entries = field('entries').slice(0, field('index') + 1);
          break;
        case 'append':
          field('entries').push(clone(value));
          break;
        case 'captureClone':
          assert(!Object.hasOwn(locals, 'copied'), '局部快照绑定重复');
          locals.copied = clone(value);
          break;
        case 'appendCaptured':
          assert(Object.hasOwn(locals, 'copied'), '局部快照还未求值');
          field('entries').push(locals.copied);
          break;
        case 'trimCapacity':
          state.entries = field('entries').slice(-ir.storage.maxEntries);
          break;
        case 'moveBack':
          state.index = field('index') - 1;
          break;
        case 'moveForward':
          state.index = field('index') + 1;
          break;
        case 'returnSnapshot':
          return { value: clone(field('entries')[field('index')]) };
        case 'returnNull':
          return { value: null };
        case 'returnVoid':
          return { value: undefined };
        default:
          throw Error('未知历史动作 ' + row.op);
      }
    }
    return null;
  }

  const doAction = (name, value) => sequence(ir.actions[name].body, value)?.value;
  doAction('reset', seeded.history[0]);
  for (const item of seeded.history.slice(1)) doAction('push', item);
  if (seeded.rewind) doAction('undo');
  const beforeCanRedo = can('canRedo');
  assert(field('entries').length === 3 && field('index') === (seeded.rewind ? 1 : 2) && beforeCanRedo === seeded.rewind,
    '前缀不能建立已登记的历史和游标');
  measuring = true;
  let push = 'ok';
  try { doAction('push', seeded.draft); }
  catch (error) {
    if (error !== copyFault) throw error;
    push = 'throw';
  }
  measuring = false;
  const canRedoAfterPush = can('canRedo'), canUndoAfterPush = can('canUndo');
  const cursorAfterPush = field('index'), lengthAfterPush = field('entries').length;
  const current = field('entries')[cursorAfterPush];
  assert(current && typeof current.global_script === 'string' && typeof current.project_name === 'string');
  const redo = doAction('redo');
  const cursorAfterRedo = field('index');
  return {
    predicted: { facts: { push, beforeCanRedo, canRedoAfterPush, canUndoAfterPush, cursorAfterPush, lengthAfterPush, pushCloneCalls,
      currentValue: current.global_script, currentName: current.project_name, redoValue: redo === null ? 'none' : redo.global_script,
      cursorAfterRedo, noticeCount: events.length }, events },
    deps: { layout: ir.storage.fingerprint, orderedStatements: hash(visited), readFields: [...fields].sort(),
      ...(compareUsed ? { compareClosure: ir.comparator.fingerprint } : {}), fixture: hash(seeded) },
  };
}

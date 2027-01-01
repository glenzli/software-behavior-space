import assert from 'node:assert/strict';
import { jsonDigest } from '../../src/transfer/challenge.mjs';

// Complete IR identities from the independently sealed assurance History plan.
// Admission covers statement order, source anchors, getter shapes, and comparator closure.
const admitted = new Set([
  'c043dc3a188073c47d641a1ea69fc15571928816b5f05fb40825ed2cf88a4c47',
  'f63a364423baa15c0749f0159b3e05ffaa35bdde87641e495f220cf670e7cb79',
]);

const moves = Object.freeze([
  { name: 'undo', action: 'undo' },
  { name: 'redo', action: 'redo' },
  { name: 'edit', action: 'edit' },
  { name: 'metadata', action: 'refresh' },
  { name: 'keys', action: 'refresh' },
].map(Object.freeze));
const environments = new Set(['normal', 'fail', 'notifyFail']);
const cloneFault = Object.freeze({});

// Every representative has two present ordinary nonmetadata keys. Edit changes
// one string, metadata changes one projected field, and keys swaps exactly the
// two ordinary keys. These relations to the current value survive erasure of
// the payloads in this plain JSON domain.
const snapshot = index => ({
  project_name: 'Synthetic', last_modified: '1', global_script: 'snapshot-' + index, stage: 'draft',
});
function draft(name, current) {
  switch (name) {
    case 'edit': return { ...current, global_script: 'edited' };
    case 'metadata': return { ...current, project_name: 'Renamed' };
    case 'keys': {
      const { global_script, stage, ...metadata } = current;
      return { ...metadata, stage, global_script };
    }
    default: throw Error('未知历史草稿 ' + name);
  }
}

function compare({ strategy, ignoresTopLevel }, left, right) {
  const content = value => Object.fromEntries(Object.entries(value).filter(([name]) => !ignoresTopLevel.includes(name)));
  const a = content(left), b = content(right);
  if (strategy === 'serialization') return JSON.stringify(a) === JSON.stringify(b);
  assert.equal(strategy, 'recursive-json', '未知比较策略');
  // The projected witnesses have only scalar fields.
  return Object.keys(a).length === Object.keys(b).length
    && Object.keys(a).every(name => Object.hasOwn(b, name) && Object.is(a[name], b[name]));
}

// Both getter formulas were checked by the AST front end and are bound by the
// admitted IR fingerprints. The second formula also covers the empty pre-reset state.
const observe = ({ n, i }) => ({ canUndo: i > 0, canRedo: i >= 0 && i < n - 1 });

export function historyMachine(ir) {
  const program = structuredClone(ir);
  assert(admitted.has(jsonDigest(program)), 'History IR 形状或封存摘要未获支持');
  const capacity = program.storage.maxEntries;

  function execute(input, action, value, environment) {
    let entries = Array.from({ length: input.n }, (_, index) => snapshot(index));
    let i = input.i;
    let calls = 0;
    let evicted = false;
    const events = [];

    function clone(item) {
      assert(item !== undefined, 'clone 的输入不在已装入的 JSON 快照内');
      calls++;
      if (environment === 'notifyFail') events.push('clone-notice');
      if (environment !== 'normal') throw cloneFault;
      return JSON.parse(JSON.stringify(item));
    }

    function test(op) {
      switch (op) {
        case 'cannotUndo': return !observe({ n: entries.length, i }).canUndo;
        case 'cannotRedo': return !observe({ n: entries.length, i }).canRedo;
        case 'equivalentAtCursor': return i >= 0 && compare(program.comparator, entries[i], value);
        case 'overCapacity': return entries.length > capacity;
        default: throw Error('未知历史条件 ' + op);
      }
    }

    function sequence(body) {
      for (const item of body) {
        switch (item.op) {
          case 'if': {
            const outcome = sequence(test(item.test) ? item.then : item.else);
            if (outcome) return outcome;
            break;
          }
          case 'resetEntries': entries = [clone(value)]; break;
          case 'setTip': i = entries.length - 1; break;
          case 'replaceCurrent': entries[i] = clone(value); break;
          case 'truncateFuture': entries = entries.slice(0, i + 1); break;
          case 'append': entries.push(clone(value)); break;
          case 'trimCapacity':
            evicted ||= entries.length > capacity;
            entries = entries.slice(-capacity);
            break;
          case 'moveBack': i--; break;
          case 'moveForward': i++; break;
          case 'returnSnapshot':
            clone(entries[i]);
            return 'ok';
          case 'returnVoid': return 'ok';
          case 'returnNull': return 'blocked';
          default: throw Error('未知历史语句 ' + item.op);
        }
      }
      return undefined;
    }

    let exit;
    try {
      exit = sequence(program.actions[action].body) ?? 'ok';
    } catch (error) {
      if (error !== cloneFault) throw error;
      exit = 'throw';
    }
    const state = { n: entries.length, i };
    checkState(state);
    assert(calls <= 1 && (exit !== 'blocked' || calls === 0), '复制次数越出受检形状');
    return { state, exit, events, calls, evicted };
  }

  function checkState(state) {
    assert(Number.isInteger(state?.n) && Number.isInteger(state.i)
      && state.n >= 1 && state.n <= capacity && state.i >= 0 && state.i < state.n,
    '历史细状态越界');
  }

  const reset = execute({ n: 0, i: -1 }, 'reset', snapshot(0), 'normal');
  assert.deepEqual(reset, { state: { n: 1, i: 0 }, exit: 'ok', events: [], calls: 1, evicted: false },
    '一次带快照 reset 未建立设计初态');
  const initial = Object.freeze(reset.state);
  const states = [];
  for (let n = 1; n <= capacity; n++) {
    for (let i = 0; i < n; i++) states.push(Object.freeze({ n, i }));
  }

  function step(state, name, environment) {
    checkState(state);
    assert(environments.has(environment), '未知复制环境');
    const move = moves.find(move => move.name === name);
    assert(move, '未知历史动作');
    if (move.name === 'undo' || move.name === 'redo') return execute(state, move.name, undefined, environment);
    return execute(state, 'push', draft(move.name, snapshot(state.i)), environment);
  }

  return Object.freeze({ initial, capacity, states: Object.freeze(states), moves, observe, rank: state => state.i, step });
}

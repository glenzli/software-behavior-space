// Specialize the prompt CFG to the empty-vector protocol. Split on optional
// presence, fork on symbolic tests and inline internal calls with state.
// The output observes (generation, active pair, successful return flag).
import assert from 'node:assert/strict';
import { max } from './actions.mjs';

const sym = (term) => ({ term });
const nat = (x) => {
  if (x === max) return 'm';
  if (typeof x === 'string' && /^\d+$/.test(x)) return x;
  assert.equal(typeof x?.term, 'string');
  return x.term;
};
function evalOp(i, [x, y], all) {
  switch (i.op) {
    case 'copy':
      return x;
    case 'eq':
    case 'ne':
      return sym('(' + nat(x) + (i.op === 'eq' ? ' == ' : ' != ') + nat(y) + ')');
    case 'not':
      return typeof x === 'boolean' ? !x : sym('(!' + x.term + ')');
    case 'inc64':
      return sym('(' + nat(x) + ' + 1)');
    case 'present':
      return x !== null;
    case 'empty':
      assert.ok(Array.isArray(x));
      return x.length === 0;
    case 'get':
      assert.ok(Object.hasOwn(x, i.key));
      return x[i.key];
    case 'record':
      return Object.fromEntries(i.keys.map((k, j) => [k, all[j]]));
    default:
      throw Error('unsupported symbolic instruction ' + i.op);
  }
}

// Symbolically execute the normal continuation and the exhausted branch.
// For a mapped addition, bounds must follow from the checked addition.
export function emitAllocator(program) {
  const m = program.methods.next_token;
  assert.ok(m.flow && !m.unknown);
  assert.deepEqual(m.flow.writes, ['@sequence']);
  const lines = ['def allocate (limit previous : Nat) : Nat × Option Nat :='];
  function literal(x) {
    if (x.v === null) return null;
    assert.match(x.v, /^(0|[1-9][0-9]*)$/);
    return x.v;
  }
  function walk(pc, env, guard) {
    const i = m.code[pc];
    const [x, y] = i.args.map((t) => (typeof t === 'string' ? env[t] : literal(t)));
    const put = (value) => walk(pc + 1, { ...env, [i.dst]: value }, guard);
    switch (i.op) {
      case 'copy':
        assert.ok(x);
        return put(x);
      case 'checkedAdd64':
        assert.equal(x, 'previous');
        return put({ sum: '(previous + ' + y + ')', amount: y });
      case 'present':
        assert.ok(x?.sum);
        return put({ guard: x, slot: i.args[0] });
      case 'branch': {
        assert.ok(x.guard);
        const yes = walk(pc + 1, { ...env, [x.slot]: x.guard.sum }, x.guard.amount);
        const no = walk(i.no, { ...env, [x.slot]: null }, null);
        return 'if ' + x.guard.sum + ' ≤ limit then ' + yes + ' else ' + no;
      }
      case 'add64':
        assert.equal(x, 'previous');
        assert.ok(guard !== null && BigInt(y) <= BigInt(guard));
        return put('(previous + ' + y + ')');
      case 'return': {
        const next = env['@sequence'];
        assert.equal(typeof next, 'string');
        assert.ok(x === null || typeof x === 'string');
        return '(' + next + ', ' + (x === null ? 'none' : 'some ' + x) + ')';
      }
      default:
        throw Error('unsupported allocator instruction ' + i.op);
    }
  }
  lines.push('  ' + walk(0, { '@sequence': 'previous' }, null));
  return lines.join('\n');
}

export function emitLean(ir) {
  assert.deepEqual(ir.initial, { '@generation_': '1', '@points_': [], '@active_request_': null });
  function run(name, args, s, done) {
    const m = ir.methods[name];
    assert.ok(!m.unknown && m.flow);
    assert.equal(m.params.length, args.length);
    function next(pc, env) {
      const i = m.code[pc];
      const xs = (i.args ?? []).map((x) => {
        if (typeof x !== 'string') return x.v;
        assert.ok(Object.hasOwn(env, x));
        return env[x];
      });
      if (i.op === 'return') {
        const state = Object.fromEntries(Object.keys(ir.initial).map((k) => [k, env[k]]));
        return done(state, xs[0]);
      }
      if (i.op === 'jump') return next(i.to, env);
      if (i.op === 'branch') {
        const [test] = xs;
        if (typeof test === 'boolean') return next(test ? pc + 1 : i.no, env);
        assert.equal(typeof test.term, 'string');
        return '(if ' + test.term + ' then ' + next(pc + 1, env) + ' else ' + next(i.no, env) + ')';
      }
      if (i.op === 'call')
        return run(i.name, xs, env, (after, out) => next(pc + 1, { ...env, ...after, [i.dst]: out }));
      return next(pc + 1, { ...env, [i.dst]: evalOp(i, xs, xs) });
    }
    return next(0, { ...s, ...Object.fromEntries(m.params.map((p, j) => [p, args[j]])) });
  }
  const lines = [
    'def extracted (m : Nat) (s : State) (a : Act) : State × Bool :=',
    '  match a, s.active with',
  ];
  for (const [pattern, name, ...args] of [
    ['.issue t', 'begin_request', sym('t'), true],
    ['.finish t g', 'complete_request', sym('t'), sym('g')],
    ['.cancel', 'cancel_active_request'],
    ['.reset', 'reset_context'],
  ])
    for (const active of [null, { job_token: sym('u'), generation: sym('v') }]) {
      const s = { '@generation_': sym('s.gen'), '@points_': [], '@active_request_': active };
      const body = run(name, args, s, (after, out) => {
        assert.deepEqual(after['@points_'], []);
        const live = after['@active_request_'];
        const slot =
          live === null ? 'none' : 'some (' + nat(live.job_token) + ', ' + nat(live.generation) + ')';
        if (name === 'complete_request') assert.ok(['Current', 'Stale'].includes(out));
        const ok = name === 'complete_request' ? out === 'Current' : out !== null;
        return '(⟨' + nat(after['@generation_']) + ', ' + slot + '⟩, ' + ok + ')';
      });
      const tag = !active && name === 'complete_request' ? '.finish _ _' : pattern;
      lines.push('  | ' + tag + ', ' + (active ? 'some (u, v)' : 'none') + ' =>', '    ' + body);
    }
  return lines.join('\n');
}

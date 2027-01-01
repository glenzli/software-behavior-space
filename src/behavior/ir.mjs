// Flat, forward-only CFG. State slots start with @. Local registers live in
// one invocation. A literal has the shape {v: ...}. Values are immutable.
const unique = (xs) => [...new Set(xs)].sort();
const fields = (xs) => xs.filter((x) => typeof x === 'string' && x.startsWith('@'));

export function successors(code, pc) {
  const i = code[pc];
  if (i.op === 'return' || i.op === 'reject') return [];
  if (i.op === 'jump') return [i.to];
  return i.op === 'branch' ? [pc + 1, i.no] : [pc + 1];
}

// May-read and may-write summaries follow internal calls. Track reaching
// definitions for registers through joins, including short-circuit results.
export function analyze(program) {
  const { methods } = program;
  const stack = new Set();
  function visit(name) {
    const m = methods[name];
    if (!m || m.unknown || stack.has(name)) throw Error(m?.unknown ?? 'unknown or recursive call ' + name);
    if (m.flow) return m.flow;
    stack.add(name);
    try {
      const reads = [],
        writes = [],
        calls = [],
        joins = [];
      const at = [new Map(m.params.map((p) => [p, [-1]]))];
      for (const [pc, i] of m.code.entries()) {
        if (!at[pc]) continue;
        const defs = new Map(at[pc]);
        for (const arg of i.args ?? []) {
          if (typeof arg !== 'string') continue;
          if (arg.startsWith('@')) reads.push(arg);
          else if (!defs.has(arg)) throw Error('undefined register ' + arg);
          else if (defs.get(arg).length > 1) joins.push({ pc, arg, from: defs.get(arg) });
        }
        if (i.dst) {
          writes.push(...fields([i.dst]));
          defs.set(i.dst, [pc]);
        }
        if (i.op === 'call') {
          calls.push(i.name);
          const f = visit(i.name);
          reads.push(...f.reads);
          writes.push(...f.writes);
        }
        for (const to of successors(m.code, pc)) {
          if (!(to > pc && to < m.code.length)) throw Error('missing return or unsupported back edge');
          if (!at[to]) at[to] = new Map(defs);
          else
            for (const [reg, sources] of at[to]) {
              if (!defs.has(reg)) at[to].delete(reg);
              else at[to].set(reg, unique([...sources, ...defs.get(reg)]));
            }
        }
      }
      return (m.flow = { reads: unique(reads), writes: unique(writes), calls: unique(calls), joins });
    } finally {
      stack.delete(name);
    }
  }
  for (const [name, m] of Object.entries(methods)) {
    try {
      visit(name);
    } catch (e) {
      m.unknown = e.message;
    }
  }
  return program;
}

const U64 = (1n << 64n) - 1n;
function checkedAdd64(x, delta) {
  for (const v of [x, delta])
    if (typeof v !== 'string' || !/^(0|[1-9][0-9]*)$/.test(v) || BigInt(v) > U64)
      throw Error('expected u64 decimal');
  const sum = BigInt(x) + BigInt(delta);
  return sum > U64 ? null : String(sum);
}
function add64(x, delta) {
  const value = checkedAdd64(x, delta);
  if (value === null) throw Error('unmodeled overflow');
  return value;
}
function ordered(a, b, compare) {
  if (typeof a === 'number' && typeof b === 'number') return compare(a, b);
  if (typeof a === 'string' && typeof b === 'string') return compare(BigInt(a), BigInt(b));
  throw Error('unmodeled ordered comparison');
}
const ops = {
  copy: (x) => x,
  move: (x) => x,
  present: (x) => x !== null,
  empty: (x) => !x.length,
  length: (x) => x.length,
  finite: Number.isFinite,
  not: (x) => !x,
  eq: (a, b) => a === b,
  ne: (a, b) => a !== b,
  lt: (a, b) => ordered(a, b, (x, y) => x < y),
  gt: (a, b) => ordered(a, b, (x, y) => x > y),
  ge: (a, b) => ordered(a, b, (x, y) => x >= y),
  append: (xs, x) => [...xs, x],
  pop: (xs) => {
    if (!xs.length) throw Error('empty pop');
    return xs.slice(0, -1);
  },
  checkedAdd64,
  add64,
  inc64: (x) => add64(x, '1'),
};

// Low-level interface for typed adapters. No partial successor escapes an
// opaque call, failed assertion, missing observation or undefined operation.
export function execute(program, input, name, values = [], cover, inspect) {
  const state = { ...input };
  function run(method, args) {
    const m = Object.hasOwn(program.methods, method) && program.methods[method];
    if (!m || m.unknown) throw Error(m?.unknown ?? 'missing method ' + method);
    if (m.params.length !== args.length) throw Error('wrong arity ' + method);
    const regs = Object.create(null);
    m.params.forEach((key, j) => {
      regs[key] = args[j];
    });
    const env = (key) => (key.startsWith('@') ? state : regs);
    function read(x) {
      if (typeof x !== 'string') return x.v;
      const v = env(x)[x];
      if (v === undefined) throw Error('undefined ' + x);
      return v;
    }
    for (let pc = 0; pc < m.code.length;) {
      const i = m.code[pc];
      if ((i.op === 'branch' && !(i.no > pc)) || (i.op === 'jump' && !(i.to > pc)))
        throw Error('unsupported back edge');
      const a = (i.args ?? []).map(read);
      inspect?.(method, pc, i, a);
      let value;
      if (i.op === 'return') return a[0] ?? null;
      if (i.op === 'reject') throw new Rejected(i.reason);
      if (i.op === 'branch') {
        if (typeof a[0] !== 'boolean') throw Error('nonboolean condition');
        cover?.add(method + '/' + pc + '/' + Number(a[0]));
        pc = a[0] ? pc + 1 : i.no;
        continue;
      }
      if (i.op === 'jump') {
        pc = i.to;
        continue;
      }
      if (i.op === 'call') value = run(i.name, a);
      else if (i.op === 'record') value = Object.fromEntries(i.keys.map((k, j) => [k, a[j]]));
      else if (i.op === 'get') {
        if (!a[0] || !Object.hasOwn(a[0], i.key)) throw Error('missing member ' + i.key);
        value = a[0][i.key];
      } else {
        if (!Object.hasOwn(ops, i.op)) throw Error('unknown op ' + i.op);
        value = ops[i.op](...a);
      }
      if (i.dst) env(i.dst)[i.dst] = value;
      pc++;
    }
    throw Error('no return');
  }
  try {
    const out = run(name, values);
    return { kind: 'computed', state, out };
  } catch (e) {
    return { kind: e instanceof Rejected ? 'rejected' : 'unknown', reason: e.message };
  }
}
class Rejected extends Error {}

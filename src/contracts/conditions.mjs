import { compose, image } from './relations.mjs';

// Exact-length reachability. Keep three backward sets: some success,
// some failure, and no admissible completion. A start class is arbitrary.
function mask(rows, accept) {
  if (rows.length > 30 || !rows.length) throw Error('domain must have 1..30 states');
  return rows.reduce((set, r, i) => (accept(r, i) ? set | (1 << i) : set), 0);
}
export function postcondition(machine, length, initial, domain, goal) {
  if (typeof length === 'number' && !Number.isSafeInteger(length))
    throw Error('pass an exact length as bigint or digits');
  let n = BigInt(length);
  if (n < 0n) throw Error('expected nonnegative length');
  const rows = machine.rows;
  const start = mask(rows, initial),
    valid = mask(rows, domain),
    good = valid & mask(rows, goal),
    bad = valid & ~good;
  let power = rows.map((r) => Object.values(r.edges).reduce((set, e) => set | (1 << e.to), 0));
  let reach = rows.map((_, i) => 1 << i);
  let products = 0;
  while (n) {
    if (n & 1n) {
      reach = compose(reach, power);
      products++;
    }
    n >>= 1n;
    if (n) {
      power = compose(power, power);
      products++;
    }
  }
  const pre = (target) => mask(rows, (_, i) => !!(reach[i] & target));
  const destinations = image(start, reach) & valid;
  const pass = !!(destinations & good),
    fail = !!(destinations & bad);
  const kind = pass ? (fail ? 'sometimes' : 'always') : fail ? 'never' : 'unreachable';
  return {
    kind,
    products,
    start,
    valid,
    good,
    bad,
    destinations,
    mayPass: pre(good),
    mayFail: pre(bad),
    mustPass: pre(valid) & ~pre(bad),
    mustFail: pre(valid) & ~pre(good),
  };
}

const covers = (a, b) => a.length === b.length && a.every((v, i) => v === '*' || v === b[i]);
const dominates = (a, b) => (a.pre & b.pre) === b.pre && covers(a.bits, b.bits);
function add(terms, candidate) {
  if (!candidate.pre || terms.some((t) => dominates(t, candidate))) return;
  for (let i = terms.length - 1; i >= 0; i--) if (dominates(candidate, terms[i])) terms.splice(i, 1);
  terms.push(candidate);
}

// For a rectangular set of permitted choices at each step, calculate
// exactly which states force the goal for EVERY such choice. Each option
// supplies a partial assignment (bits) and all its matching action labels.
// Missing actions reject that start rather than making a universal vacuous.
function before(rows, actions, post) {
  if (!actions.length) throw Error('empty action choice');
  return mask(rows, (r) =>
    actions.every((a) => {
      const edge = r.edges[a];
      return edge !== undefined && !!(post & (1 << edge.to));
    }),
  );
}
export function sufficient(machine, initial, stages, goal) {
  const rows = machine.rows;
  const start = mask(rows, initial);
  if (!start) throw Error('empty start');
  let layer = [{ pre: mask(rows, goal), bits: [] }];
  let work = 0,
    width = 1;
  for (const options of stages.toReversed()) {
    const next = [];
    for (const { pre, bits } of layer)
      for (const option of options) {
        const condition = before(rows, option.actions, pre);
        work++;
        add(next, { pre: condition, bits: [...option.bits, ...bits] });
      }
    width = Math.max(width, next.length);
    layer = next;
  }
  const selected = [];
  for (const t of layer) if ((t.pre & start) === start) add(selected, { pre: start, bits: t.bits });
  return { patterns: selected.map((t) => t.bits.join('')).sort(), work, width };
}

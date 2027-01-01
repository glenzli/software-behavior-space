// Boolean relation powers with arbitrary-width rows. Keep the full
// image for each start; do not merge states merely to fit a word.
export function power(machine, length) {
  if (typeof length === 'number' && !Number.isSafeInteger(length)) throw Error('inexact length');
  let n = BigInt(length);
  if (n < 0n || !machine.rows.length) throw Error('invalid length or domain');
  const bits = machine.rows.map((_, i) => 1n << BigInt(i));
  const index = new Map(bits.map((x, i) => [x, i]));
  function ids(set) {
    const out = [];
    for (let s = set; s; s &= s - 1n) out.push(index.get(s & -s));
    return out;
  }
  let base = machine.rows.map((row) =>
    Object.values(row.edges).reduce((mask, { to }) => {
      if (!Number.isInteger(to) || bits[to] === undefined) throw Error('edge outside domain');
      return mask | bits[to];
    }, 0n),
  );
  let result = bits,
    products = 0;
  function compose(left, right) {
    products++;
    const cache = new Map();
    return left.map((input) => {
      if (!cache.has(input)) {
        let out = 0n;
        for (let s = input; s; s &= s - 1n) out |= right[index.get(s & -s)];
        cache.set(input, out);
      }
      return cache.get(input);
    });
  }
  while (n) {
    if (n & 1n) result = compose(result, base);
    n >>= 1n;
    if (n) base = compose(base, base);
  }
  function from(i) {
    if (!Number.isInteger(i) || result[i] === undefined) throw Error('start outside domain');
    return ids(result[i]);
  }
  function predecessors(goal) {
    const target = machine.rows.reduce((set, r, i) => (goal(r, i) ? set | bits[i] : set), 0n);
    const may = [],
      must = [],
      unreachable = [];
    for (const [i, r] of result.entries()) {
      if (!r) unreachable.push(i);
      else {
        if (r & target) may.push(i);
        if (!(r & ~target)) must.push(i);
      }
    }
    return { may, must, unreachable };
  }
  return { from, predecessors, products };
}

// Exact-length forward images. Unlike relation powering this only answers
// the question from one fixed initial set. Worst-case orbit is exponential.
export function orbit(machine, length, goal, budget = 4096) {
  if (typeof length === 'number' && !Number.isSafeInteger(length)) throw Error('inexact length');
  const n = BigInt(length);
  if (n < 0n) throw Error('negative length');
  const visited = new Map(),
    sets = [];
  let current = [machine.initial];
  function answer(destinations, period = null) {
    const good = destinations.filter((i) => goal(machine.rows[i]));
    return {
      kind: 'computed',
      outcome: !destinations.length
        ? 'unreachable'
        : !good.length
          ? 'never'
          : good.length === destinations.length
            ? 'always'
            : 'sometimes',
      destinations,
      period,
      images: sets.length,
    };
  }
  for (;;) {
    if (n === BigInt(sets.length)) return answer(current);
    const k = current.join(',');
    if (visited.has(k)) {
      const head = visited.get(k),
        period = sets.length - head;
      return answer(sets[head + Number((n - BigInt(head)) % BigInt(period))], period);
    }
    if (sets.length >= budget) return { kind: 'unknown', reason: 'orbit budget', images: sets.length };
    visited.set(k, sets.length);
    sets.push(current);
    const next = new Set();
    for (const i of current) for (const e of Object.values(machine.rows[i].edges)) next.add(e.to);
    current = [...next].sort((a, b) => a - b);
  }
}

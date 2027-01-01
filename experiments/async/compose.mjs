import { inputs, schedules } from './external.mjs';

// Propagate prefix multiplicities in the product of the specification and
// learned implementation. Keep failure sticky even if later outputs converge.
export function countWords(expected, machine, depth) {
  let visits = 0;
  function advance(current, op) {
    const [schedule, a, b, bad] = current;
    const left = expected.table.get(a + '/' + op);
    if (!left) return null;
    const right = machine.table.get((machine.conditional ? schedule + '/' : '') + b + '/' + op);
    if (!right) throw Error('unknown implementation successor');
    visits++;
    return [schedule, left.to, right.to, bad || left.out !== right.out];
  }
  let layer = schedules.map((schedule) => ({ key: [schedule, 'idle', 'idle', false], weight: 1n }));
  for (let i = 0; i < depth; i++) {
    const next = new Map();
    for (const { key, weight } of layer)
      for (const op of inputs) {
        const target = advance(key, op);
        if (!target) continue;
        const id = JSON.stringify(target);
        if (!next.has(id)) next.set(id, { key: target, weight: 0n });
        next.get(id).weight += weight;
      }
    layer = [...next.values()];
  }
  let total = 0n,
    fail = 0n;
  for (const { key, weight } of layer) {
    const last = advance(key, '!') ?? key;
    total += weight;
    if (last[3]) fail += weight;
  }
  return { total: String(total), fail: String(fail), visits };
}

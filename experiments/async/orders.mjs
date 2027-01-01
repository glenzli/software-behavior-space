// Eliminate the hidden scheduling choice after each action. Merge equivalent
// futures, remembering any previous violation. Counts are for sampled input
// assignments (two choices per user action), not probabilities.
export function orders(design, machine, script) {
  if (!design.ok || machine.kind !== 'table') throw Error('need two valid tables');
  const matches = (state, row) => {
    const [busy, results, query] = machine.rows[row].output;
    const view = { busy, results, query };
    return Object.entries(design.spec.view(state)).every(([key, v]) => view[key] === v);
  };
  let s = design.spec.initial;
  let layer = [{ row: machine.initial, bad: !matches(s, machine.initial), count: 1n, witness: '' }];
  let visits = 0;
  for (const action of script) {
    const edge = design.edges.get(s).get(action);
    if (!edge || !'ABX!'.includes(action)) throw Error('unknown or illegal input');
    s = edge.to;
    const next = new Map();
    for (const { row, bad, count, witness } of layer) {
      for (const op of action === '!' ? ['!'] : [action, action.toLowerCase()]) {
        const to = machine.rows[row].edges[op];
        if (to === undefined) return { kind: 'unknown', request: witness + op };
        visits++;
        const failed = bad || !matches(s, to);
        const key = to + '/' + failed;
        if (!next.has(key)) next.set(key, { row: to, bad: failed, count: 0n, witness: witness + op });
        next.get(key).count += count;
      }
    }
    layer = [...next.values()];
  }
  if (design.spec.owed(s)) return { kind: 'open' };
  const count = (bad) => layer.filter((r) => r.bad === bad).reduce((sum, r) => sum + r.count, 0n);
  const fail = count(true),
    pass = count(false);
  return {
    kind: fail === 0n ? 'always' : pass === 0n ? 'never' : 'sometimes',
    pass: String(pass),
    fail: String(fail),
    visits,
    success: layer.find((r) => !r.bad)?.witness ?? null,
    failure: layer.find((r) => r.bad)?.witness ?? null,
  };
}

// Check the closed-form prediction against the *unminimized* public model.
// Null is a free slot. The set contains all possible synchronized states
// of the learned machine and the proposed two-register recurrence.
export function certify(machine, policy) {
  if (!['always', 'after-release'].includes(policy)) return false;
  const pending = machine.rows.flatMap((r, i) => (Object.hasOwn(r.edges, '!') ? [] : [[i, null, true]]));
  if (!pending.length) return false;
  const reached = new Set();
  for (const [i, q, free] of pending) {
    const id = JSON.stringify([i, q, free]);
    if (reached.has(id)) continue;
    reached.add(id);
    const r = machine.rows[i];
    if (!r) return false;
    if (q !== null) {
      const final = machine.rows[r.edges['!']];
      if (!final || JSON.stringify(final.output) !== JSON.stringify([false, true, q])) return false;
    }
    for (const a of 'AaBb') {
      const next = r.edges[a];
      if (next === undefined) return false;
      const released = a === a.toLowerCase();
      pending.push([next, free ? a.toUpperCase() : q, policy === 'always' || released]);
    }
  }
  return true;
}
export function prediction(policy, queries) {
  if (!/^[AaBb]+$/.test(queries)) throw Error('expected a non-empty run of submissions');
  if (policy === 'always') return queries.at(-1).toUpperCase();
  if (policy !== 'after-release') throw Error('unknown policy');
  let i = queries.length - 1;
  while (i > 0 && !/[ab]/.test(queries[i - 1])) i--;
  return queries[i].toUpperCase();
}

// Independent finite-set checker. No masks, search, composition or cache.
export function checkProof({ states, initial, layers }, proof) {
  if (!proof) return false;
  const ids = new Set(layers.flatMap((row) => row.clauses.map((c) => c.id)));
  function allows(step, source, target, active) {
    return (
      step.guard(source, target) && step.clauses.every((c) => !active.has(c.id) || c.accept(source, target))
    );
  }
  function path(w, active) {
    return (
      Array.isArray(w) &&
      w.length === layers.length &&
      layers.every(
        (layer, i) => states.includes(w[i]) && allows(layer, i ? w[i - 1] : initial, w[i], active),
      )
    );
  }
  if (proof.kind === 'sat') return path(proof.witness, ids);
  if (proof.kind !== 'unsat' || proof.reachable?.length !== layers.length) return false;
  if (!Array.isArray(proof.core) || !Array.isArray(proof.deletions)) return false;
  const active = new Set(proof.core);
  if (
    active.size !== proof.core.length ||
    proof.deletions?.length !== active.size ||
    proof.core.some((id) => !ids.has(id))
  )
    return false;
  let previous = [initial];
  for (const [i, step] of layers.entries()) {
    const next = states.filter((to) => previous.some((from) => allows(step, from, to, active)));
    if (JSON.stringify(next) !== JSON.stringify(proof.reachable[i])) return false;
    previous = next;
  }
  if (previous.length) return false;
  return proof.core.every((id) => {
    const cut = new Set(active);
    cut.delete(id);
    return path(proof.deletions.find((row) => row?.id === id)?.witness, cut);
  });
}

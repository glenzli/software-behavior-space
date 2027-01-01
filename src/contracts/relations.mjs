// Relations on up to 30 symbols. Row i encodes all permitted successors
// of symbol i. Adjacent relations compose by existential elimination.
export function image(set, relation) {
  let result = 0;
  while (set) {
    const bit = set & -set;
    result |= relation[31 - Math.clz32(bit)];
    set ^= bit;
  }
  return result;
}
export const compose = (left, right) => left.map((row) => image(row, right));

// Local assumptions are intersected at a step. A change rebuilds only
// its leaf and its ancestors in the tree of composed intervals.
export function compile(problem) {
  const { states, initial, layers } = problem;
  const n = states.length;
  if (n > 30 || !n || new Set(states).size !== n || !states.includes(initial) || !layers.length)
    throw Error('invalid finite domain');
  let size = 1;
  while (size < layers.length) size *= 2;
  const identity = states.map((_, i) => 1 << i);
  const root = 1 << states.indexOf(initial);
  const all = (1 << n) - 1;
  const matrix = (predicate) =>
    states.map((from) => states.reduce((set, to, j) => (predicate(from, to) ? set | (1 << j) : set), 0));
  const positions = new Map(),
    disabled = new Set();
  const data = layers.map(({ guard, clauses }, i) => {
    const terms = clauses.map(({ id, accept }) => {
      if (!positions.has(id)) positions.set(id, new Set());
      positions.get(id).add(i);
      return { id, mask: matrix(accept) };
    });
    return { base: matrix(guard), terms };
  });
  const tree = Array(2 * size).fill(identity);
  function leaf(i) {
    const { base, terms } = data[i];
    const allowed = base.slice();
    for (const { id, mask } of terms)
      if (!disabled.has(id)) for (let j = 0; j < n; j++) allowed[j] &= mask[j];
    tree[i + size] = allowed;
  }
  const join = (i) => {
    tree[i] = compose(tree[i * 2], tree[i * 2 + 1]);
  };
  for (let i = 0; i < layers.length; i++) leaf(i);
  for (let i = size - 1; i > 0; i--) join(i);
  function set(id, active) {
    if (!positions.has(id)) throw Error('unknown constraint ' + id);
    if (disabled.has(id) !== active) return 0;
    if (active) disabled.delete(id);
    else disabled.add(id);
    let level = new Set();
    for (const i of positions.get(id)) {
      leaf(i);
      if (size > 1) level.add((size + i) >> 1);
    }
    let work = 0;
    while (level.size) {
      const next = new Set();
      for (const i of level) {
        join(i);
        work++;
        if (i > 1) next.add(i >> 1);
      }
      level = next;
    }
    return work;
  }
  const possible = () => image(root, tree[1]) !== 0;
  function scan() {
    let set = root;
    for (let i = 0; i < layers.length; i++) set = image(set, tree[size + i]);
    return set !== 0;
  }
  function reached() {
    let set = root;
    return layers.map((_, i) => {
      set = image(set, tree[size + i]);
      return states.filter((_, k) => set & (1 << k));
    });
  }
  function witness() {
    if (!possible()) return null;
    const sets = reached();
    let target = sets.at(-1)[0];
    const result = Array(layers.length);
    for (let i = result.length - 1; i >= 0; i--) {
      result[i] = target;
      const bit = 1 << states.indexOf(target);
      target = (i === 0 ? [initial] : sets[i - 1]).find((v) => tree[i + size][states.indexOf(v)] & bit);
    }
    return result;
  }
  return { set, possible, scan, reached, witness, ids: [...positions.keys()] };
}

export function prove(problem) {
  const solver = compile(problem);
  if (solver.possible()) return { kind: 'sat', witness: solver.witness() };
  const core = [];
  for (const id of solver.ids) {
    solver.set(id, false);
    if (solver.possible()) {
      core.push(id);
      solver.set(id, true);
    }
  }
  const reachable = solver.reached();
  const deletions = core.map((id) => {
    solver.set(id, false);
    const witness = solver.witness();
    solver.set(id, true);
    return { id, witness };
  });
  return { kind: 'unsat', core, reachable, deletions };
}

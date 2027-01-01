// Reduced ordered Boolean decision diagram. Two terminal identifiers denote
// false and true. Compile backwards, sharing every repeated suffix function
// instead of visiting words in the product of all choices.
export function decide(machine, stages, goal) {
  const rows = machine.rows,
    intern = new Map(),
    all = [null, null];
  function branch(index, low, high) {
    if (low === high) return low;
    const key = [index, low, high].join('/');
    if (!intern.has(key)) {
      intern.set(key, all.length);
      all.push({ index, low, high });
    }
    return intern.get(key);
  }
  let next = rows.map((r) => Number(!!goal(r)));
  let variables = stages.reduce((n, actions) => n + Math.log2(actions.length), 0),
    offset = variables;
  for (const actions of stages.toReversed()) {
    const bits = Math.log2(actions.length);
    if (!Number.isInteger(bits)) throw Error('expected a total assignment for a binary vector');
    offset -= bits;
    next = rows.map((row) => {
      let level = actions.map((a) => {
        if (!Object.hasOwn(row.edges, a)) throw Error('missing transition in decision domain');
        return next[row.edges[a].to];
      });
      for (let k = bits - 1; k >= 0; k--) {
        const parents = [];
        for (let j = 0; j < level.length; j += 2) parents.push(branch(offset + k, level[j], level[j + 1]));
        level = parents;
      }
      return level[0];
    });
  }
  const nodes = [null, null],
    known = new Map([
      [0, 0],
      [1, 1],
    ]);
  function pack(id) {
    if (!known.has(id)) {
      const node = all[id];
      const low = pack(node.low),
        high = pack(node.high);
      known.set(id, nodes.length);
      nodes.push({ index: node.index, low, high });
    }
    return known.get(id);
  }
  const root = pack(next[machine.initial]);
  return { variables, root, nodes };
}

// Count assignments in a partial restriction, including bits eliminated by
// reduction. '*' is free. Every other bit has exactly one admissible value.
export function assignments({ variables, root, nodes }, pattern = '*'.repeat(variables)) {
  if (pattern.length !== variables || /[^01*]/.test(pattern)) throw Error('bad partial assignment');
  const free = [0];
  for (const bit of pattern) free.push(free.at(-1) + Number(bit === '*'));
  const counts = new Map([
    [0, 0n],
    [1, 1n],
  ]);
  function from(id, offset) {
    const index = nodes[id]?.index ?? variables;
    if (!counts.has(id)) {
      const { low, high } = nodes[id];
      const left = pattern[index] === '1' ? 0n : from(low, index + 1);
      const right = pattern[index] === '0' ? 0n : from(high, index + 1);
      counts.set(id, left + right);
    }
    return counts.get(id) << BigInt(free[index] - free[offset]);
  }
  return { total: String(1n << BigInt(free.at(-1))), matched: String(from(root, 0)) };
}

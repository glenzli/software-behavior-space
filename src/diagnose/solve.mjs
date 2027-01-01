import assert from 'node:assert/strict';
import { format } from './input.mjs';

// Settle a belief when a whole action first has settled successors. The queue
// is monotone in depth: the last successor supplies the maximum of that action.
function settle(rows, done, children) {
  const index = new Map(rows.map(({ id }, i) => [id, i]));
  const incoming = rows.map(() => []);
  const depths = new Array(rows.length).fill(null);
  const queue = [];
  for (const [from, row] of rows.entries()) {
    if (done(row)) {
      depths[from] = 0;
      queue.push(from);
    }
    for (const action of row.actions) {
      const outcomes = children(action);
      const owner = { from, remaining: outcomes.length };
      for (const to of outcomes) incoming[index.get(to)].push(owner);
    }
  }
  for (let head = 0; head < queue.length; head++) {
    const successor = queue[head];
    for (const action of incoming[successor]) {
      action.remaining--;
      if (action.remaining !== 0 || depths[action.from] !== null) continue;
      depths[action.from] = depths[successor] + 1;
      queue.push(action.from);
    }
  }
  return new Map(rows.map(({ id }, i) => [id, depths[i]]));
}

function worstBranch(branches, depths) {
  let worst;
  for (const { seen, to } of branches) {
    const depth = depths.get(to);
    if (!worst || (worst.depth !== null && (depth === null || depth > worst.depth))) worst = { seen, to, depth };
  }
  return worst;
}

export function solve(arena) {
  const adaptive = settle(arena.beliefs, belief => belief.labels.length === 1, action => action.branches.map(branch => branch.to));
  const fixedDepths = settle(arena.fixed.states, state => state.pending.length === 0, action => [action.to]);
  const beliefs = arena.beliefs.map(({ id, actions }) => {
    const depth = adaptive.get(id);
    const counters = actions.map(({ probe, branches }) => ({ probe, ...worstBranch(branches, adaptive) }));
    const first = depth > 0 ? counters.find(action => action.depth === depth - 1).probe : null;
    return { id, depth, first, counters };
  });
  const fixed = arena.fixed.states.map(({ id, actions }) => {
    const depth = fixedDepths.get(id);
    const first = depth > 0 ? actions.find(action => fixedDepths.get(action.to) === depth - 1).probe : null;
    return { id, depth, first };
  });
  return { beliefs, fixed };
}

export function certify(arena, solution) {
  function combine(rows, claims) {
    assert.equal(rows.length, claims.length, '解与范围不一致');
    return rows.map((row, index) => {
      assert.equal(row.id, claims[index].id, '解与节点未对齐');
      return { ...row, ...claims[index] };
    });
  }
  return structuredClone({ format, problem: arena.problem, start: arena.start, beliefs: combine(arena.beliefs, solution.beliefs),
    fixed: { start: arena.fixed.start, states: combine(arena.fixed.states, solution.fixed) } });
}

export function summarize(certificate) {
  const { beliefs, fixed } = certificate;
  const start = beliefs.find(row => row.id === certificate.start);
  const layouts = new Map(fixed.states.map(row => [row.id, row]));
  const initial = layouts.get(fixed.start);
  assert(start && initial, '证书缺少初始节点');
  const fixedWord = initial.depth === null ? null : [];
  for (let cursor = initial; cursor.depth > 0;) {
    const action = cursor.actions.find(row => row.probe === cursor.first);
    const next = layouts.get(action?.to);
    assert(next?.depth === cursor.depth - 1, '固定问序的深度未严格下降');
    fixedWord.push(action.probe);
    cursor = next;
  }
  return { depth: start.depth, fixed: initial.depth, first: start.first, beliefs: beliefs.length,
    fixedStates: fixed.states.length, fixedWord,
    unknown: beliefs.filter(row => row.depth === null).length, fixedUnknown: fixed.states.filter(row => row.depth === null).length };
}

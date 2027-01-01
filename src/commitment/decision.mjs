// Solve for one uniform recovery choice per observable class. The verifier
// checks every mask independently of the partition refinement used here.
import assert from 'node:assert/strict';

export function solve(problem) {
  const { rows, sensors, actions } = problem;
  assert(sensors.length <= 8 && actions.length <= 8 && rows.length <= 64, 'DECISION_BUDGET');
  const all = actions.map((_, i) => i);
  const profiles = [];
  const minimal = [];
  for (let mask = 0; mask < 2 ** sensors.length; mask++) {
    const groups = new Map();
    for (const [i, row] of rows.entries()) {
      const key = row.read.reduce((bits, v, j) => v ? bits | (1 << j) : bits, 0) & mask;
      if (!groups.has(key)) groups.set(key, { members: [], certain: all, possible: all });
      const block = groups.get(key);
      block.members.push(i);
      block.certain = block.certain.filter(j => row.verdict[j] === 'YES');
      block.possible = block.possible.filter(j => row.verdict[j] !== 'NO');
    }
    const blocks = [...groups.values()];
    const status = blocks.some(b => !b.possible.length) ? 'UNSAT'
      : blocks.every(b => b.certain.length) ? 'SAT' : 'UNKNOWN';
    profiles.push({ mask, status, blocks });
    if (status === 'SAT' && !minimal.some(m => (mask & m) === m)) minimal.push(mask);
  }
  return { profiles, minimal };
}

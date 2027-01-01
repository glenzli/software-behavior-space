import assert from 'node:assert/strict';
import test from 'node:test';

function bitCount(mask) {
  let count = 0;
  while (mask !== 0) {
    mask &= mask - 1;
    count++;
  }
  return count;
}

function tables(n) {
  const rows = [];
  const pairs = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) pairs.push([i, j]);
  }

  // Label keys in order of first use. With at least n keys, every partition
  // is realizable and every used key can be colored independently.
  function partition(keys, blocks) {
    if (keys.length === n) {
      for (let colors = 0; colors < 2 ** blocks; colors++) {
        const responses = [
          ...keys.map(key => Boolean(colors & (1 << key))),
          ...pairs.map(([i, j]) => keys[i] === keys[j]),
        ];
        const signature = responses.reduce((bits, value, probe) => bits | (Number(value) << probe), 0);
        rows.push({ signature, goal: bitCount(colors) <= 1 });
      }
      return;
    }
    for (let key = 0; key <= blocks; key++) {
      partition([...keys, key], Math.max(blocks, key + 1));
    }
  }
  partition([], 0);
  return { rows, probeCount: n + pairs.length };
}

function adaptiveMinimum(rows, probeCount) {
  const yes = Array(probeCount).fill(0n);
  let goals = 0n;
  for (const [index, { signature, goal }] of rows.entries()) {
    const world = 1n << BigInt(index);
    if (goal) goals |= world;
    for (let p = 0; p < probeCount; p++) {
      if (signature & (1 << p)) yes[p] |= world;
    }
  }
  const memo = new Map();
  function remaining(worlds) {
    const passing = worlds & goals;
    if (passing === 0n || passing === worlds) return 0;
    if (memo.has(worlds)) return memo.get(worlds);
    let best = Infinity;
    for (const answers of yes) {
      const positive = worlds & answers;
      if (positive === 0n || positive === worlds) continue;
      best = Math.min(best, 1 + Math.max(remaining(positive), remaining(worlds ^ positive)));
    }
    memo.set(worlds, best);
    return best;
  }
  return remaining((1n << BigInt(rows.length)) - 1n);
}

function fixedMinimum(rows, probeCount) {
  let best = Infinity;
  for (let reads = 0; reads < 2 ** probeCount; reads++) {
    const cost = bitCount(reads);
    if (cost >= best) continue;
    const groups = new Map();
    let separates = true;
    for (const { signature, goal } of rows) {
      const view = signature & reads;
      if (groups.has(view) && groups.get(view) !== goal) {
        separates = false;
        break;
      }
      groups.set(view, goal);
    }
    if (separates) best = cost;
  }
  return best;
}

for (const [n, expectedWorlds] of [[1, 2], [2, 6], [3, 22], [4, 94]]) {
  test(`stable identity bound for ${n} inputs`, t => {
    const start = performance.now();
    const { rows, probeCount } = tables(n);
    assert.equal(rows.length, expectedWorlds);
    assert.equal(new Set(rows.map(row => row.signature)).size, rows.length);
    const adaptive = adaptiveMinimum(rows, probeCount);
    const fixed = fixedMinimum(rows, probeCount);
    assert.equal(adaptive, n === 1 ? 0 : 2 * n - 1);
    assert.equal(fixed, n === 1 ? 0 : n + n * (n - 1) / 2);
    t.diagnostic(`${rows.length} worlds, ${adaptive} adaptive, ${fixed} fixed, ${(performance.now() - start).toFixed(3)} ms`);
  });
}

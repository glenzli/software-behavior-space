import assert from 'node:assert/strict';
import { indexCoverage, choosePaths, triplesIn } from '../../../src/refinement/greedy.mjs';
import { sampleActions } from '../../../src/sequences.mjs';
import { full } from '../model.mjs';

export const budgets = [512, 2224];
const trials = 16;
const seed = (i) => Math.imul(i, 0x9e3779b1);
const alphabetSize = 8;

function symbols(g, guards, method) {
  const actions = Object.keys(g.model.rules);
  assert.equal(actions.length, alphabetSize);
  const codes = Object.fromEntries(actions.map((a, i) => [a, i]));
  const contexts = g.nodes.map((n) => JSON.stringify(full.state(n.state)));
  return (path) => {
    if (method === 'four') {
      const ids = path.map((a) => codes[a]),
        out = [];
      for (let i = 0; i < ids.length; i++)
        for (let j = 0; j < i; j++)
          for (let k = 0; k < j; k++)
            for (let l = 0; l < k; l++) out.push(((ids[l] * 8 + ids[k]) * 8 + ids[j]) * 8 + ids[i]);
      return out;
    }
    let node = g.root;
    const counts = Array(actions.length).fill(0);
    return path.map((a) => {
      let marker = '';
      if (method === 'learned')
        marker = (guards[a] ?? []).map((c) => Number(counts[codes[c.action]] >= c.threshold)).join('');
      if (method === 'allCounts') marker = counts.join('');
      const token = contexts[node.id] + a + marker;
      node = node.edges.get(a).to;
      counts[codes[a]] = Math.min(3, counts[codes[a]] + 1);
      return token;
    });
  };
}

// Keeping suite construction independent of every scoring catalog is intentional.
export function selectSuites(g, tree, triples, guards) {
  const max = budgets.at(-1);
  assert.ok(tree.every((p) => p.length === g.depth));
  assert.ok(budgets.every((b) => b % g.depth === 0));
  const plain = tree.map((_, i) => i);
  const permuted = [
    plain,
    ...Array.from({ length: trials }, (_, i) =>
      sampleActions(
        plain.map((j) => [j]),
        plain.length,
        seed(i + 1),
      ).flat(),
    ),
  ];
  const methods = {};
  const three = indexCoverage(tree, [], triplesIn);
  const packed = permuted.map((order) => {
    const { ids, gains } = choosePaths(three, order, max / g.depth, { stopAtZero: true });
    assert.equal(
      gains.reduce((a, b) => a + b, 0),
      512,
    );
    return ids;
  });
  for (const method of ['four', 'visible', 'learned', 'allCounts']) {
    const index = indexCoverage(tree, triples, symbols(g, guards, method));
    const runs = permuted.map((order) => choosePaths(index, order, max / g.depth));
    const standalone = indexCoverage(tree, [], symbols(g, guards, method));
    const filled = permuted.map(
      (order, i) => choosePaths(standalone, order, max / g.depth, { prefix: packed[i] }).ids,
    );
    methods[method] = { prior: index.fixed, available: index.owners.length, runs, filled };
  }
  const id = new Map(tree.map((p, i) => [p, i]));
  const random = Array.from({ length: 64 }, (_, i) =>
    sampleActions(tree, max, seed(i + 1)).map((p) => id.get(p)),
  );
  return { methods, random, packed };
}

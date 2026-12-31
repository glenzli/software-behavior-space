import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { paths, trie } from './cases.mjs';
const { nodes, routes } = trie();

// Fresh objects, untouched QML sources, continuous paths, no restored
// checkpoints. Deduplicate only after testing repeated prefixes for equality.
export async function audit(request, version) {
  const start = performance.now();
  const initial = await request([]);
  const steps = Array(nodes.length).fill(null);
  const checksums = createHash('sha256');
  for (const [i, { ops }] of paths.entries()) {
    const results = await request(ops);
    assert.equal(results.length, ops.length);
    let prior = initial;
    for (const [k, { after, reply, events }] of results.entries()) {
      const id = routes[i][k];
      checksums.update(JSON.stringify([id, after, reply, events]) + '\n');
      const patch = {};
      assert.deepEqual(Object.keys(after), Object.keys(initial));
      for (const field in after) if (after[field] !== prior[field]) patch[field] = after[field];
      const value = { patch, reply, events };
      if (steps[id]) assert.deepEqual(value, steps[id], 'unstable prefix ' + id);
      steps[id] = value;
      prior = after;
    }
  }
  return {
    version,
    initial,
    steps,
    checksum: checksums.digest('hex'),
    ms: Math.round(performance.now() - start),
  };
}

export function unpack({ initial, steps, checksum }) {
  const states = [initial];
  assert.equal(steps.length, nodes.length);
  for (let i = 1; i < steps.length; i++) {
    const next = { ...states[nodes[i].parent], ...steps[i].patch };
    states.push(next);
  }
  const check = createHash('sha256');
  for (const route of routes)
    for (const id of route)
      check.update(JSON.stringify([id, states[id], steps[id].reply, steps[id].events]) + '\n');
  assert.equal(check.digest('hex'), checksum, 'lost continuous audit evidence');
  return { states, edges: steps };
}

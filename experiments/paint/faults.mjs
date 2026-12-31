import assert from 'node:assert/strict';
import { contains, sampleActions } from '../../src/sequences.mjs';
import { actions } from './model-report.mjs';

// Necessary conditions for reaching the perturbation site. Detection is measured by replay.
// They are kept separate from the generation of both graph-based and ordered suites.
export const mutations = {
  'ack-current': ['ok'],
  'write-current': ['ok'],
  'drop-redo': ['ok', 'redo'],
  'clear-draft': ['flush', 'ok'],
  'fail-mark': ['fail'],
  'lose-draft': ['interrupt'],
  'retry-mark': ['fail', 'ok'],
  'third-save': ['ok', 'ok', 'ok'],
  'retry-draft': ['interrupt', 'flush'],
};

const key = (path) => path.join(' ');
function detected(failures, path) {
  for (let i = 1; i <= path.length; i++) if (failures.has(key(path.slice(0, i)))) return true;
  return false;
}

// For each deterministic fault, collect observed first-failing prefixes of all maximal traces.
// This allows re-scoring different suites without pretending that each random seed was run live.
export async function auditFaults(graph, suites, replay) {
  const masks = new Map();
  const results = {};
  let index = 0;
  for (const [mutation, required] of Object.entries(mutations)) {
    const failures = new Set();
    let shortest = null,
      attempts = 0;
    for (const path of suites.tree) {
      if (!contains(path, required) || detected(failures, path)) continue;
      const { mismatch } = await replay(graph, path, { mutation });
      attempts++;
      if (!mismatch) continue;
      failures.add(key(mismatch.path));
      if (!shortest || shortest.path.length > mismatch.path.length) shortest = mismatch;
    }
    assert.ok(shortest, 'inactive control ' + mutation);
    const hits = {};
    for (const [name, paths] of Object.entries(suites)) {
      const witness = paths.find((p) => detected(failures, p));
      hits[name] = !!witness;
      if (witness) assert.ok((await replay(graph, witness, { mutation })).mismatch);
    }
    for (const prefix of failures) masks.set(prefix, (masks.get(prefix) ?? 0) | (1 << index));
    results[mutation] = { attempts, distinctFailurePrefixes: failures.size, shortest, hits };
    index++;
  }
  const count = (mask) => mask.toString(2).replaceAll('0', '').length;
  const score = (path) => {
    let mask = 0;
    for (let i = 1; i <= path.length; i++) mask |= masks.get(key(path.slice(0, i))) ?? 0;
    return mask;
  };
  const totals = Object.fromEntries(
    Object.keys(suites).map((name) => [name, Object.values(results).filter((r) => r.hits[name]).length]),
  );
  const catalog = suites.tree.map(score);
  const ids = new Map(suites.tree.map((path, i) => [path, i]));
  const random = {};
  for (const name of ['triples', 'flag', 'full', 'hybrid']) {
    const budget = actions(suites[name]);
    const seeds = [];
    for (let seed = 1; seed <= 64; seed++) {
      // Uniform sampling over maximal trajectories, not over actions at each node.
      const sample = sampleActions(suites.tree, budget, Math.imul(seed, 0x9e3779b1));
      let mask = 0;
      for (const path of sample) {
        mask |= ids.has(path) ? catalog[ids.get(path)] : score(path);
        if (mask === (1 << index) - 1) break;
      }
      seeds.push(count(mask));
    }
    random[name] = {
      budget,
      mean: seeds.reduce((a, b) => a + b, 0) / seeds.length,
      min: Math.min(...seeds),
      max: Math.max(...seeds),
      seeds,
    };
  }
  return { results, totals, random, failureMasks: Object.fromEntries(masks) };
}

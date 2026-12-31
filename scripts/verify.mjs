import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hash, paintRoot } from '../experiments/paint/load.mjs';
import { modelReport, plans } from '../experiments/paint/model-report.mjs';
import { explore } from '../src/graph.mjs';
import { orderedCover } from '../src/sequences.mjs';
import { design, full } from '../experiments/paint/model.mjs';
import { passedPrefixes, selectReruns } from '../src/evolution.mjs';
import { coverage } from '../experiments/paint/coverage.mjs';
import { describe } from '../experiments/paint/benchmark.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = resolve(root, 'experiments/paint/evidence');
const read = (name) => JSON.parse(readFileSync(resolve(dir, name + '.json'), 'utf8'));
const manifest = read('manifest');
for (const [name, digest] of Object.entries(read('supplements')))
  assert.equal(hash(readFileSync(resolve(dir, name))), digest, name);
assert.equal(hash(JSON.stringify(manifest.environment)), manifest.identity);
for (const [name, digest] of Object.entries(manifest.files))
  assert.equal(hash(readFileSync(resolve(dir, name))), digest, name);
for (const [name, digest] of Object.entries(manifest.environment.harness))
  assert.equal(hash(readFileSync(resolve(root, name))), digest, 'experiment changed: ' + name);
assert.deepEqual(modelReport(), read('model'));
const native = read('native');
assert.deepEqual(native.paint, manifest.environment.paint);
for (const [file, digest] of [
  ['src/main.rs', native.harness],
  ['Cargo.lock', native.lock],
  ['run.mjs', native.driver],
])
  assert.equal(hash(readFileSync(resolve(root, 'experiments/paint/native', file))), digest, file);
assert.deepEqual(
  [native.native.before, native.native.afterExit, native.native.afterRetry],
  ['L1', 'L1', 'L2'],
);
const history = read('history');
assert.equal(history[1].common, history[0].paths);
assert.equal(history[1].reused, 0);
const reference = read('selection-baseline');
const failures = read('failure-prefixes');
const faults = read('faults');
let previous;
for (const b of read('benchmark')) {
  const g = explore(design(b.design), 8);
  const suites = plans(g);
  const archived = history.find((x) => x.design === b.design);
  if (archived) {
    // Rebuild the expected word digest independently of the historical adapter.
    let dirtyAfterOK = 0;
    const traces = suites.tree.map((path) => {
      let node = g.root;
      const trace = path.map((action) => {
        const edge = node.edges.get(action);
        node = edge.to;
        return { state: full.state(node.state), output: edge.output };
      });
      if (trace.some((r, i) => path[i] === 'ok' && r.state.dirty)) dirtyAfterOK++;
      return [path.join(' '), hash(JSON.stringify(trace))];
    });
    assert.equal(hash(JSON.stringify(traces)), archived.transcriptDigest);
    assert.equal(dirtyAfterOK, archived.dirtyAfterOK);
    assert.equal(traces.length, archived.paths);
  }
  if (previous) {
    for (const [source, method, field] of [
      ['exact', 'exactIncremental', 'exactReusable'],
      ['full', 'incremental', 'reusable'],
    ]) {
      const cache = passedPrefixes(previous.g, previous.suites[source], full, manifest.identity);
      const selection = selectReruns(g, suites[source], full, manifest.identity, cache);
      assert.deepEqual(describe(selection.reuse), b.evidence[field]);
      suites[method] = selection.run;
    }
  }
  previous = { g, suites };
  if (b.design === 'recovery') {
    const extra = orderedCover(g, 3, suites.full).added;
    suites.triples = orderedCover(g, 3).added;
    suites.hybrid = [...suites.full, ...extra];
    assert.equal(hash(JSON.stringify(extra)), reference.supplementDigest);
    assert.equal(hash(JSON.stringify(suites.triples)), reference.triplesDigest);
  }
  const c = coverage(g, suites);
  for (const [name, paths] of Object.entries(suites)) {
    assert.deepEqual(c.covered[name], b.coverage.covered[name]);
    const details = describe(paths);
    for (const [k, v] of Object.entries(details)) assert.deepEqual(b.results[name][k], v);
    if (b.design !== 'recovery' || name.toLowerCase().endsWith('incremental')) continue;
    let mask = 0;
    for (const path of paths)
      for (let i = 1; i <= path.length; i++) mask |= failures[path.slice(0, i).join(' ')] ?? 0;
    const hits = Object.values(faults.results).map((r, i) => {
      const hit = Boolean(mask & (1 << i));
      assert.equal(hit, r.hits[name]);
      return hit;
    });
    assert.equal(faults.totals[name], hits.filter(Boolean).length);
  }
}
if (process.argv.includes('--current')) {
  for (const [file, digest] of Object.entries(manifest.environment.paint.sources))
    assert.equal(hash(readFileSync(resolve(paintRoot, file))), digest, 'Paint changed: ' + file);
  assert.equal(
    hash(readFileSync(resolve(paintRoot, 'src-tauri/src/recovery_store.rs'))),
    native.recoveryStore,
  );
  console.log('Paint source fingerprints match this snapshot.');
}
console.log('Evidence, state graphs, suite counts, coverage and fault scores agree.');

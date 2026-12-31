import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpus } from 'node:os';
import assert from 'node:assert/strict';
import { explore } from '../../src/graph.mjs';
import { orderedCover } from '../../src/sequences.mjs';
import { loadPaint, hash } from './load.mjs';
import { controlledIO } from './port.mjs';
import { driver } from './driver.mjs';
import { design, designs } from './model.mjs';
import { modelReport } from './model-report.mjs';
import { buildSuites, measureRuns, graphCosts } from './benchmark.mjs';
import { auditFaults } from './faults.mjs';
import { coverage } from './coverage.mjs';

const project = fileURLToPath(new URL('../../', import.meta.url));
const root = resolve(project, 'runs');
mkdirSync(root, { recursive: true });
const out = mkdtempSync(resolve(root, 'paint-'));
console.log('Evidence directory', out);
function save(name, result) {
  writeFileSync(resolve(out, name), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
}
function harness() {
  const files = {};
  for (const dir of ['src', 'experiments/paint']) {
    for (const file of readdirSync(resolve(project, dir)).sort()) {
      if (file.endsWith('.mjs') || file === 'protocol.md') {
        const path = resolve(project, dir, file);
        files[relative(project, path)] = hash(readFileSync(path));
      }
    }
  }
  return files;
}
const api = await loadPaint();
const environment = {
  paint: api.evidence,
  harness: harness(),
  cpu: cpus()[0].model,
  platform: process.platform,
  arch: process.arch,
  gate: 'finish',
  timers: 'manual',
  depth: 8,
};
const identity = hash(JSON.stringify(environment));
const model = modelReport();
save('model.json', model);
const benchmark = [];
const witnesses = {};
let controls;
await controlledIO(async (select) => {
  const replay = driver(api, select);
  let prior = null;
  for (const [i, name] of designs.entries()) {
    const graph = explore(design(name), 8);
    const plans = buildSuites(graph, prior, identity);
    const stats = await measureRuns(graph, plans, replay);
    stats.coverage = coverage(graph, plans.suites);
    assert.equal(stats.coverage.covered.full.full, stats.coverage.full);
    if (prior) stats.graphBuildMs = graphCosts(prior.graph, graph);
    benchmark.push(stats);
    console.log(name, Object.fromEntries(Object.entries(stats.results).map(([k, v]) => [k, v.replayMs])));
    const paths = [];
    const d = model.ambiguity[i];
    if (d.oldAlwaysCleanCounterexample) paths.push(d.oldAlwaysCleanCounterexample);
    if (d.staleSuccessWithDraft) paths.push(d.staleSuccessWithDraft);
    for (const p of [d.omit.file.example, d.bit.undoDirty.example]) {
      if (p) for (const x of [p.left, p.right]) paths.push([...x.path, ...p.suffix]);
    }
    if (i)
      for (const view of ['full', 'flag']) {
        const split = model.changes[i - 1][view].witness;
        if (split)
          for (const path of [split.historyA, split.historyB]) paths.push([...path, ...split.suffix]);
      }
    if (name === 'recovery') paths.push(['edit', 'flush', 'edit', 'interrupt', 'flush', 'start', 'ok']);
    witnesses[name] = [];
    for (const path of paths)
      for (const gate of ['start', 'finish']) {
        const { mismatch, log } = await replay(graph, path, { log: true, gate, checkBusy: true });
        assert.equal(mismatch, null);
        witnesses[name].push({ path, gate, log });
      }
    prior = { graph, suites: plans.suites, identity };
    if (name === 'recovery') {
      const tuples = orderedCover(graph, 3, plans.suites.full);
      stats.triples = {
        feasible: tuples.feasible,
        coveredByFull: tuples.already,
        added: tuples.added.length,
      };
      const { incremental, exactIncremental, ...candidates } = plans.suites;
      controls = await auditFaults(graph, candidates, replay);
      console.log('Detected controls', controls.totals);
    }
  }
});
api.checkSources();
assert.deepEqual(environment.harness, harness());
const { failureMasks, ...faults } = controls;
save('witnesses.json', witnesses);
save('benchmark.json', benchmark);
save('faults.json', faults);
save('failure-prefixes.json', failureMasks);
const files = Object.fromEntries(
  readdirSync(out)
    .sort()
    .map((name) => [name, hash(readFileSync(resolve(out, name)))]),
);
save('manifest.json', { completed: new Date().toISOString(), identity, environment, files });
console.log('Verified inputs and recorded', Object.keys(files).length, 'evidence files.');

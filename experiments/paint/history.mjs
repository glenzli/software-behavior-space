import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { explore } from '../../src/graph.mjs';
import { allPaths, plan } from '../../src/quotient.mjs';
import { passedPrefixes, selectReruns } from '../../src/evolution.mjs';
import { design, full } from './model.mjs';
import { loadPaint, paintRoot, hash } from './load.mjs';
import { controlledIO } from './port.mjs';
import { driver } from './driver.mjs';

const pair = ['ddbf9b51413aa562acc8ea641924c58222533c31', '06ae83d1283433fae8de13225d15435922063dde'];
assert.equal(
  execFileSync('git', ['-C', paintRoot, 'rev-parse', pair[1] + '^'], { encoding: 'utf8' }).trim(),
  pair[0],
);
const summaries = [];
let prior;
for (const [i, revision] of pair.entries()) {
  const serial = i === 0;
  const api = await loadPaint(paintRoot, revision, serial);
  const graph = explore(design(serial ? 'serial' : 'background'), 8);
  const traces = allPaths(graph);
  const paths = plan(graph, full).paths;
  const transcripts = new Map();
  let dirtyAfterOK = 0,
    common = 0;
  const seenBusy = new Set();
  let example = null;
  await controlledIO(async (select) => {
    const replay = driver(api, select);
    for (const path of traces) {
      const { log, mismatch } = await replay(graph, path, {
        log: true,
        checkBusy: true,
        busyDuringSave: serial,
        onBusy: (b) => seenBusy.add(b),
      });
      assert.equal(mismatch, null);
      const key = path.join(' ');
      const transcript = hash(JSON.stringify(log.map((e) => e.actual)));
      transcripts.set(key, transcript);
      if (prior?.transcripts.has(key)) {
        common++;
        assert.equal(prior.transcripts.get(key), transcript);
      }
      const stale = log.findIndex((e) => e.action === 'ok' && e.actual.state.dirty);
      if (stale >= 0) {
        dirtyAfterOK++;
        if (!example || example.length > stale + 1) example = log.slice(0, stale + 1);
      }
    }
  });
  assert.deepEqual([...seenBusy], [serial]);
  if (prior) assert.equal(common, prior.transcripts.size);
  api.checkSources();
  const identity = hash(JSON.stringify(api.evidence));
  const reused = prior ? selectReruns(graph, paths, full, identity, prior.cache).reuse.length : 0;
  assert.equal(reused, 0);
  summaries.push({
    revision,
    design: graph.model.name,
    depth: 8,
    paths: traces.length,
    common,
    newlyAdmitted: prior ? traces.length - common : null,
    fullPlan: paths.length,
    reused,
    observedBusyAtSave: [...seenBusy],
    dirtyAfterOK,
    example,
    transcriptDigest: hash(JSON.stringify([...transcripts])),
    paint: api.evidence,
  });
  prior = { transcripts, cache: passedPrefixes(graph, paths, full, identity) };
}
console.log(JSON.stringify(summaries, null, 2));

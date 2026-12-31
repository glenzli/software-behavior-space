import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { hash } from '../experiments/paint/load.mjs';
import { archive, readJSON, readData, codeHashes, small } from '../experiments/paint/discovery/storage.mjs';
import { analyse } from '../experiments/paint/discovery/analysis.mjs';
import { commits, compiler, snapshot } from '../experiments/paint/discovery/source.mjs';

const args = process.argv.slice(2);
const dir = resolve(args.find((a) => !a.startsWith('--')) ?? archive);
const manifest = readJSON(dir, 'manifest.json');
assert.deepEqual(codeHashes(), manifest.sources);
for (const [name, sha] of Object.entries(manifest.files))
  assert.equal(hash(readFileSync(resolve(dir, name))), sha, name);
const versions = manifest.inputs.map((name) => readData(dir, name));
assert.deepEqual(
  versions.map((v) => v.source.ref),
  [...commits, 'worktree'],
);
const result = analyse(versions);
assert.deepEqual(JSON.parse(JSON.stringify(result)), readData(dir, 'index.json.gz'));
assert.deepEqual(JSON.parse(JSON.stringify(small(result))), readJSON(dir, 'summary.json'));
if (args.includes('--live') || args.includes('--historical')) {
  const { record } = await import('../experiments/paint/discovery/record.mjs');
  assert.deepEqual(compiler(), manifest.typescript);
  for (const v of versions) {
    const ref = v.source.ref;
    if (ref === 'worktree' && !args.includes('--live')) continue;
    const repo = snapshot(ref);
    for (const [file, sha] of Object.entries(v.source.files))
      assert.equal(hash(repo.read(file)), sha, 'source drift ' + file);
    const fresh = await record(ref);
    assert.equal(hash(JSON.stringify(fresh)), hash(JSON.stringify(v)), ref);
    console.log('Replayed', ref);
  }
}
console.log(
  'Recomputed',
  versions.length,
  'snapshots,',
  versions.reduce((n, v) => n + v.cost.terminals, 0),
  'probes,',
  versions.reduce((n, v) => n + v.carry.length, 0),
  'persistence paths',
);

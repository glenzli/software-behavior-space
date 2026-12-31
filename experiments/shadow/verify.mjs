import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { hash, nativeRun } from './native.mjs';
import { bridge } from './bridge.mjs';
import { ids, diskIds } from './cases.mjs';
import { analysis, archive, json, load, refs, short, unpack } from './study.mjs';

const args = process.argv.slice(2);
const dir = resolve(args.find((s) => !s.startsWith('--')) ?? archive);
const expected = json(join(archive, 'summary.json'));
for (const [file, sha] of Object.entries(expected.sources)) {
  assert.equal(hash(readFileSync(join(archive, '..', file))), sha, file);
}
const data = load(dir);
const desktop = unpack(archive, 'bridge', expected.desktop);
const actual = analysis(data, desktop);
assert.deepEqual(actual, expected.results);
console.log(
  'Verified SBS · Shadow',
  actual.paths * 3,
  'queue paths,',
  diskIds.length * 3,
  'disk paths,',
  desktop.rows.length,
  'desktop bridge paths and',
  actual.scores.rounds,
  'paired-budget rounds',
);
if (args.includes('--live')) {
  for (const [i, ref] of refs.entries())
    nativeRun(ref, (info, run) => {
      const previous = data.manifest.versions[short(ref)];
      for (const key of ['ref', 'queueTree', 'cargoLock', 'archive', 'api', 'probe'])
        assert.deepEqual(info[key], previous[key], key);
      assert.deepEqual(run(ids).rows, data.data[i].rows);
      assert.deepEqual(run(diskIds, true).rows, data.data[i].disk);
      console.log('Replayed', short(ref));
    });
}
if (args.includes('--bridge')) {
  const fresh = bridge();
  for (const key of ['ref', 'archive', 'cargoLock', 'probe', 'cpp'])
    assert.equal(fresh.sources[key], desktop.sources[key], key);
  assert.deepEqual(fresh.rows, desktop.rows);
  console.log('Replayed the desktop bridge and CPU renderer.');
}

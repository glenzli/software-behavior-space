import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { base, next, control, nativeRun, root, hash } from './native.mjs';
import { ids, diskIds } from './cases.mjs';
import { freeze, choose } from './policies.mjs';

const runs = join(root, 'runs');
mkdirSync(runs, { recursive: true });
const dir = mkdtempSync(join(runs, 'shadow-'));
console.log('Evidence', dir);
const sources = [
  'cases.mjs',
  'native.mjs',
  'model.mjs',
  'policies.mjs',
  'probe.rs',
  'capture.mjs',
  'protocol.md',
]
  .map((f) => 'experiments/shadow/' + f)
  .concat(
    [
      'observation/selection',
      'observation/separate',
      'refinement/table',
      'refinement/learn',
      'refinement/greedy',
      'discovery/search',
      'versions/transfer',
    ].map((f) => 'src/' + f + '.mjs'),
  );
const fingerprints = () => Object.fromEntries(sources.map((f) => [f, hash(readFileSync(join(root, f)))]));
const manifest = { sources: fingerprints(), versions: {} };
function save(name, value) {
  const bytes = gzipSync(JSON.stringify(value));
  writeFileSync(join(dir, name + '.json.gz'), bytes, { flag: 'wx' });
  return hash(bytes);
}
let old, frozen;
for (const ref of [base, next, control]) {
  const short = ref.slice(0, 8);
  console.log('Build', short);
  nativeRun(ref, (info, execute) => {
    const full = execute(ids);
    const disk = execute(diskIds, true);
    const digest = save(short, { rows: full.rows, disk: disk.rows });
    manifest.versions[short] = { ...info, digest, mainMs: full.ms, diskMs: disk.ms };
    console.log('Recorded', short, full.rows.length, full.ms, disk.rows.length, disk.ms);
    if (ref === base) {
      old = full.rows;
      frozen = freeze(old);
      manifest.frozen = save('frozen', frozen);
      console.log('Frozen before target', manifest.frozen);
    }
    if (ref === next) {
      const plan = frozen.plans[0];
      const diff = (i) => full.rows[i].accepted !== old[i].accepted;
      const selected = {
        ...plan,
        feedback: choose(plan, frozen.keys, false, diff),
        hybrid: choose(plan, frozen.keys, true, diff),
      };
      const replays = {};
      for (const [method, order] of Object.entries(selected)) {
        const subset = order.slice(0, 8);
        const { ms, rows } = execute(subset);
        assert.deepEqual(
          rows,
          subset.map((i) => full.rows[i]),
        );
        replays[method] = { subset, ms, digest: hash(JSON.stringify(rows)) };
      }
      manifest.replays = replays;
      console.log('Replayed', Object.keys(replays).length, 'suites');
    }
  });
  assert.deepEqual(fingerprints(), manifest.sources);
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
}

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { read, evidence, here } from './archive.mjs';
import { explore, fixedSeed, mixedStudy } from './mixed-study.mjs';
import { requests, sample } from './mixed.mjs';
import { build } from './native.mjs';
import { sources, revisions } from './source.mjs';
import { study } from './quotients.mjs';

const saved = read(evidence, 'mixed');
assert.deepEqual(mixedStudy(), saved);
assert.deepEqual(study(), read(evidence, 'quotients'));
console.log('Checked quotient maps, induction, decision diagrams and native counterexamples.');
console.log('Verified public learning rounds and order counts on two histories.');
if (process.argv[2] === '--live') {
  // Repeat the choices online, with no access to the archived test outcomes.
  for (const version of revisions().filter((v) => [353, 493].includes(v.n))) {
    const driver = build(sources(version), false);
    try {
      const run = (words) =>
        driver
          .run(words.map((w) => ({ ops: requests(w).join('') })))
          .map((frames, i) => sample(words[i], frames));
      const active = explore(run),
        patched = explore(run, fixedSeed());
      const { fits } = saved.find((r) => r.n === version.n);
      for (const [mode, value] of Object.entries({ active, patched })) {
        const { held, ...fit } = fits[mode];
        assert.deepEqual(value, fit);
      }
      console.log('Live exploration', version.n, active.train, patched.train);
    } finally {
      driver.close();
    }
  }
  const out = execFileSync(process.execPath, [join(here, 'collect-mixed.mjs')], {
    encoding: 'utf8',
    timeout: 480000,
  });
  const dir = out.split('\n')[0];
  console.log(out);
  assert.deepEqual(read(dir, 'mixed-runs').batches, read(evidence, 'mixed-runs').batches);
  assert.deepEqual(mixedStudy(dir), saved);
  console.log('New native observations and task counts match the recorded ones.');
}

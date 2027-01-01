import { mkdtempSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { here, write, put, digest } from './archive.mjs';
import { sources, revisions } from './source.mjs';
import { compileClock } from './timing.mjs';
import { build } from './native.mjs';
import { contracts, expand, suite } from './external.mjs';
import { infer, describe } from './operators.mjs';
import { environment } from '../blind/native.mjs';
import { representatives, typesFromTraining, weak } from './symmetry.mjs';
import { benchmarkCode } from './performance.mjs';
const root = join(here, '../../runs');
mkdirSync(root, { recursive: true });
const dir = mkdtempSync(join(root, 'actions-'));
console.log(dir);
const versions = [];
for (const v of revisions().filter((v) => [353, 493].includes(v.n))) {
  const text = sources(v);
  const trainer = build(text);
  const jobs = contracts.map((t) => ({ ops: expand(t).ops }));
  const learning = [];
  let machine;
  try {
    for (let repeat = 0; repeat < 3; repeat++) {
      const start = performance.now();
      machine = infer(trainer.run(jobs));
      learning.push(performance.now() - start);
    }
  } finally {
    trainer.close();
  }
  const model = digest(describe(machine));
  const clock = compileClock(text);
  const times = [];
  const reduced = [];
  let types;
  try {
    for (const depth of [1, 2, 3, 4, 5]) {
      const items = suite(depth);
      const { ms, lines } = clock.time(items);
      if (depth === 3) types = typesFromTraining(lines);
      const trace = put(dir, 'cost-' + v.n + '-' + depth, lines);
      times.push({ depth, ms, trace, workload: digest(items) });
      console.log(v.n, depth, items.length, ms.map(Math.round));
    }
    for (const groups of [weak, types]) {
      const items = representatives(5, groups);
      const { ms, lines } = clock.time(items);
      reduced.push({ ms, workload: digest(items), results: digest(lines) });
      console.log(v.n, 'orbits', items.length, ms.map(Math.round));
    }
  } finally {
    clock.close();
  }
  versions.push({ ...v, learning, model, times, reduced });
}
write(dir, 'native-cost', { environment: environment(), versions, code: benchmarkCode() });

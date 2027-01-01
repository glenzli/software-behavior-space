import { mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { sources, revisions } from './source.mjs';
import { here, write, put, digest } from './archive.mjs';
import { build } from './native.mjs';
import { mixed, requests, sample } from './mixed.mjs';
import { environment } from '../blind/native.mjs';
const root = join(here, '../../runs');
mkdirSync(root, { recursive: true });
const dir = mkdtempSync(join(root, 'schedules-'));
console.log(dir);
const batches = [];
for (const version of revisions().filter((v) => [353, 493].includes(v.n))) {
  const driver = build(sources(version), false);
  try {
    for (const depth of [1, 2, 3, 4, 5]) {
      const words = mixed(depth);
      const data = [];
      let workers = 0;
      for (let i = 0; i < words.length; i += 256) {
        const batch = words.slice(i, i + 256);
        const routes = driver.run(batch.map((word) => ({ ops: requests(word).join('') })));
        for (const [j, route] of routes.entries()) {
          workers += route.filter((f) => f.events.includes('W')).length;
          data.push(sample(batch[j], route));
        }
      }
      const name = 'mixed-' + version.n + '-' + depth;
      const hash = put(dir, name, data);
      batches.push({ ...version, depth, workload: digest(words), hash, workers });
      console.log(name, words.length, workers);
    }
  } finally {
    driver.close();
  }
}
write(dir, 'mixed-runs', { environment: environment(), batches });

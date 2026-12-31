import { mkdirSync, mkdtempSync } from 'node:fs';
import { resolve } from 'node:path';
import { capture } from './bundle.mjs';
import { config, key, refs, store, processArchive } from './study.mjs';

mkdirSync('runs', { recursive: true });
const dir = mkdtempSync(resolve('runs', 'observation-'));
console.log(dir);
for (const ref of refs) {
  const result = capture(ref, config);
  store(dir, ref, result);
  console.log(key(ref), result.data.rows.length, 'histories', result.data.capacity.steps.at(-1));
}
processArchive(dir, true);

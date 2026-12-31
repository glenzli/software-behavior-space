import { mkdtempSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { root, write, codeHashes, small } from './storage.mjs';
import { commits, compiler } from './source.mjs';
import { record } from './record.mjs';
import { analyse } from './analysis.mjs';
import assert from 'node:assert/strict';

mkdirSync(resolve(root, 'runs'), { recursive: true });
const dir = mkdtempSync(resolve(root, 'runs/discovery-'));
console.log(dir);
const versions = [],
  sources = codeHashes(),
  inputs = [],
  files = {};
for (const ref of [...commits, 'worktree']) {
  const v = await record(ref);
  const name = (ref === 'worktree' ? ref : ref.slice(0, 7)) + '.json.gz';
  files[name] = write(dir, name, v);
  inputs.push(name);
  versions.push(v);
  console.log(ref, v.cost.terminals, 'queries', v.carry.length, 'history checks');
}
const result = analyse(versions);
files['index.json.gz'] = write(dir, 'index.json.gz', result);
files['summary.json'] = write(dir, 'summary.json', small(result));
assert.deepEqual(sources, codeHashes());
write(dir, 'manifest.json', { node: process.version, typescript: compiler(), sources, inputs, files });

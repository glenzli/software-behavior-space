import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { hash } from '../load.mjs';

export const root = fileURLToPath(new URL('../../../', import.meta.url));
export const here = fileURLToPath(new URL('./', import.meta.url));
export const evidence = resolve(here, 'evidence');
const digest = (p) => hash(readFileSync(p));
export const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
export const loadData = (dir, tag) => JSON.parse(gunzipSync(readFileSync(resolve(dir, tag + '.json.gz'))));
const sourceList = ['collect', 'record', 'replay', 'port', 'storage', 'revisions', 'schedule'];
export const collectorIdentity = () =>
  Object.fromEntries(
    [
      ...sourceList.map((n) => 'experiments/paint/versions/' + n + '.mjs'),
      ...['load', 'port', 'driver', 'model'].map((n) => 'experiments/paint/' + n + '.mjs'),
      'src/graph.mjs',
      'experiments/paint/versions/protocol.md',
    ].map((n) => [n, digest(resolve(root, n))]),
  );
export function saveSnapshot(dir, source) {
  assert.deepEqual(collectorIdentity(), source);
  const files = Object.fromEntries(
    readdirSync(dir)
      .sort()
      .map((n) => [n, digest(resolve(dir, n))]),
  );
  const identity = hash(JSON.stringify({ source, files }));
  writeFileSync(
    resolve(dir, 'snapshot.json'),
    JSON.stringify({ identity, source, files }, null, 2) + '\n',
    { flag: 'wx' },
  );
  console.log('recorded', identity);
}
export function checkSnapshot(dir) {
  const { identity, source, files } = read(resolve(dir, 'snapshot.json'));
  assert.equal(identity, hash(JSON.stringify({ source, files })));
  assert.deepEqual(source, collectorIdentity());
  for (const [file, h] of Object.entries(files)) assert.equal(digest(resolve(dir, file)), h, file);
  return identity;
}

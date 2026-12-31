import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { here, hash } from './native.mjs';

const sealed = [
  'protocol.md',
  'cases.mjs',
  'policies.mjs',
  'detect.mjs',
  'native.mjs',
  'probe.cpp',
  'targets.mjs',
  'ledger.mjs',
  'freeze.mjs',
  'capture.mjs',
  'oracle.mjs',
  '../../src/versions/transfer.mjs',
  '../../src/refinement/table.mjs',
  '../../src/refinement/learn.mjs',
  '../../src/refinement/greedy.mjs',
  '../../src/discovery/search.mjs',
  '../../src/observation/selection.mjs',
];
export const code = () => Object.fromEntries(sealed.map((f) => [f, hash(readFileSync(join(here, f)))]));
export const digest = (value) => hash(JSON.stringify(value));
export function fresh() {
  const runs = join(here, '../../runs');
  mkdirSync(runs, { recursive: true });
  return mkdtempSync(join(runs, 'blind-'));
}
export function put(dir, name, data) {
  const bytes = Buffer.from(JSON.stringify(data));
  writeFileSync(join(dir, name + '.json.gz'), gzipSync(bytes, { level: 9 }), { flag: 'wx' });
  return hash(bytes);
}
export function get(dir, name, expected) {
  assert.match(expected, /^[a-f0-9]{64}$/);
  const bytes = gunzipSync(readFileSync(join(dir, name + '.json.gz')));
  assert.equal(hash(bytes), expected, name + ' fingerprint');
  return JSON.parse(bytes);
}
export function openFreeze(dir, sha) {
  const frozen = get(dir, 'frozen', sha);
  assert.deepEqual(frozen.code, code(), 'protocol or implementation changed');
  return frozen;
}
export function storeTraces(dir, rows) {
  const id = digest(rows);
  if (!existsSync(join(dir, id + '.json.gz'))) put(dir, id, rows);
  return id;
}

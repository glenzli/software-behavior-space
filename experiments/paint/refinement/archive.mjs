import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, readdirSync, mkdirSync, mkdtempSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hash, paintRoot } from '../load.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
export const baseline = resolve(root, 'experiments/paint/refinement/evidence');
const prior = resolve(root, 'experiments/paint/evidence');
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const phase1 = read(resolve(prior, 'manifest.json'));
const digest = (path) => hash(readFileSync(path));
const pairs = (o) => Object.entries(o);

export function getMasks() {
  const name = 'failure-prefixes.json',
    file = resolve(prior, name);
  assert.equal(digest(file), phase1.files[name]);
  return read(file);
}

export function environment(paint = phase1.environment.paint) {
  assert.deepEqual(paint, phase1.environment.paint, 'recovery masks require the original Paint snapshot');
  assert.equal(hash(JSON.stringify(phase1.environment)), phase1.identity);
  for (const [file, h] of pairs(phase1.environment.harness))
    assert.equal(digest(resolve(root, file)), h, file);
  const files = ['experiments/paint/refinement/protocol.md', 'scripts/verify-refinement.mjs'];
  for (const dir of ['src/refinement', 'experiments/paint/refinement']) {
    for (const file of readdirSync(resolve(root, dir)))
      if (file.endsWith('.mjs')) files.push(dir + '/' + file);
  }
  return {
    paint,
    prior: phase1.identity,
    priorManifest: digest(resolve(prior, 'manifest.json')),
    harness: Object.fromEntries(files.sort().map((f) => [f, digest(resolve(root, f))])),
  };
}

export function createArchive(env) {
  const parent = resolve(root, 'runs');
  mkdirSync(parent, { recursive: true });
  const dir = mkdtempSync(resolve(parent, 'refinement-'));
  const files = {};
  function save(name, data, compressed = true) {
    const file = name + (compressed ? '.json.gz' : '.json');
    const encoded = compressed
      ? gzipSync(JSON.stringify(data), { level: 6 })
      : JSON.stringify(data, null, 2) + '\n';
    writeFileSync(resolve(dir, file), encoded, { flag: 'wx' });
    files[file] = hash(encoded);
  }
  function close() {
    assert.deepEqual(environment(), env);
    const identity = hash(JSON.stringify({ env, files }));
    writeFileSync(
      resolve(dir, 'manifest.json'),
      JSON.stringify({ completed: new Date().toISOString(), env, files, identity }, null, 2) + '\n',
      { flag: 'wx' },
    );
    return { dir, identity };
  }
  return { save, close };
}

export function openArchive(dir = baseline, current = false) {
  const { env, files, identity } = read(resolve(dir, 'manifest.json'));
  assert.equal(identity, hash(JSON.stringify({ env, files })));
  assert.deepEqual(env, environment());
  if (current)
    for (const [file, h] of pairs(env.paint.sources))
      assert.equal(digest(resolve(paintRoot, file)), h, file);
  for (const [file, h] of pairs(files)) assert.equal(digest(resolve(dir, file)), h, file);
  function load(name) {
    const plain = name + '.json';
    if (files[plain]) return read(resolve(dir, plain));
    assert.ok(files[plain + '.gz'], name);
    return JSON.parse(gunzipSync(readFileSync(resolve(dir, plain + '.gz'))));
  }
  return { identity, load };
}

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { hash } from '../load.mjs';
import { commits } from '../discovery/source.mjs';
import { evaluatePixels } from './pixels.mjs';
import { assessFeather, localRules } from './local.mjs';
import { evaluateCapacity } from './capacity.mjs';
import { acquire } from './active.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(here, '../../..');
export const archive = resolve(here, 'evidence');
export const refs = [commits[3], commits[4], 'worktree'];
export const config = { side: 12, axes: ['x', 'y'], limit: 512 };
export const key = (ref) => (ref === 'worktree' ? ref : ref.slice(0, 7));
export const filename = (ref) => key(ref) + '.json.gz';
export function raw(dir, ref) {
  return JSON.parse(gunzipSync(readFileSync(resolve(dir, filename(ref)))));
}
export function store(dir, ref, record) {
  writeFileSync(resolve(dir, filename(ref)), gzipSync(JSON.stringify(record)), { flag: 'wx' });
}
export function assess(r) {
  const { rows, capacity, feather } = r.data;
  assert.deepEqual(r.options, config);
  const pixels = evaluatePixels(rows),
    local = localRules(rows);
  const limits = evaluateCapacity(capacity, r.hints);
  const results = assessFeather(feather, r.options.side);
  const radius = results[3].radius;
  return {
    ref: r.source.ref,
    compiler: r.compiler.version,
    engine: r.chromium,
    playwright: r.playwright,
    samples: rows.length,
    pixels,
    local,
    limits,
    feather: results,
    acquisition: radius === undefined ? null : acquire(feather, r.options.side, 3, radius),
  };
}
function sources() {
  const paths = [
    'experiments/paint/load.mjs',
    'experiments/paint/versions/revisions.mjs',
    'experiments/paint/discovery/source.mjs',
    'src/discovery/search.mjs',
    'src/refinement/learn.mjs',
    'src/refinement/table.mjs',
  ];
  for (const dir of [here, resolve(root, 'src/observation')]) {
    for (const name of readdirSync(dir))
      if (/\.(mjs|py)$/.test(name)) paths.push(relative(root, resolve(dir, name)));
  }
  return Object.fromEntries(paths.sort().map((f) => [f, hash(readFileSync(resolve(root, f)))]));
}
export function processArchive(dir, initial = false) {
  const summary = {},
    inputs = {},
    products = {};
  const ensure = (name, doc) => {
    const path = resolve(dir, name);
    if (initial) writeFileSync(path, JSON.stringify(doc, null, 2) + '\n', { flag: 'wx' });
    else assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), JSON.parse(JSON.stringify(doc)), name);
  };
  for (const ref of refs) {
    const record = raw(dir, ref);
    assert.equal(record.source.ref, ref);
    summary[key(ref)] = assess(record);
    inputs[filename(ref)] = hash(readFileSync(resolve(dir, filename(ref))));
    products[key(ref)] = hash(JSON.stringify(record.data));
  }
  ensure('summary.json', summary);
  ensure('manifest.json', {
    sources: sources(),
    inputs,
    products,
    summary: hash(readFileSync(resolve(dir, 'summary.json'))),
  });
  return summary;
}

import { readFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { hash, environment, modules } from '../blind/native.mjs';
import { code as blindCode, get, put } from '../blind/ledger.mjs';
import { population } from '../blind/cases.mjs';
import { schedule } from '../blind/policies.mjs';
import { prepare, start, timeline } from './shadow.mjs';
import { initialize } from './run.mjs';

export const here = fileURLToPath(new URL('.', import.meta.url)),
  archive = join(here, 'evidence');
const sealed = [
  'protocol.md',
  'shadow.mjs',
  'run.mjs',
  'record.mjs',
  'capture.mjs',
  'judge.mjs',
  '../../src/versions/space.mjs',
  '../../src/versions/advance.mjs',
];
export function fingerprints() {
  return {
    blind: blindCode(),
    rolling: Object.fromEntries(sealed.map((f) => [f, hash(readFileSync(join(here, f)))])),
  };
}
export function loadBase(dir, id) {
  const data = get(dir, 'initial', id);
  assert.deepEqual(fingerprints(), data.code);
  return data;
}
export function create() {
  const base = join(here, '../../runs');
  mkdirSync(base, { recursive: true });
  return mkdtempSync(join(base, 'rolling-'));
}
export function freeze(dir) {
  const refs = timeline(),
    paths = population();
  const data = { code: fingerprints(), environment: environment(), refs, paths, groups: {} };
  for (const module of Object.keys(modules)) {
    const { source, build } = prepare(module, start);
    const bin = build();
    try {
      bin.run([paths[0]]);
      const begin = performance.now();
      const { rows: old } = bin.run(paths);
      const collectMs = performance.now() - begin;
      const t = performance.now();
      const { space } = initialize(module, paths, old);
      const graphMs = performance.now() - t;
      const { plans, sizes, ms } = schedule(module, paths, old, space.rules, 1);
      const { sbs, triples, quads } = plans[0];
      const plan = { sbs, triples, quads };
      const costs = { buildMs: bin.buildMs, collectMs, graphMs, selectMs: ms };
      data.groups[module] = { source, old, plan, costs, sizes };
      console.log(
        module,
        space.edges.size,
        'edges',
        Object.keys(space.rules).length,
        'rules',
        sbs.length,
        triples.length,
        quads.length,
      );
    } finally {
      bin.close();
    }
  }
  data.sealedAt = new Date().toISOString();
  return put(dir, 'initial', data);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = create();
  console.log('Freeze', dir, freeze(dir));
}
